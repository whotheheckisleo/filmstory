import { unzipSync } from 'fflate';
import Papa from 'papaparse';
import type {
  DiaryEntry,
  Film,
  ImportIssue,
  ImportReceipt,
  IsoDate,
  Library,
  Profile,
  Review,
} from '../types';

export class LetterboxdImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LetterboxdImportError';
  }
}

const RECOGNIZED_FILES = [
  'watched.csv',
  'ratings.csv',
  'diary.csv',
  'reviews.csv',
  'watchlist.csv',
  'likes/films.csv',
  'profile.csv',
] as const;

interface CsvRow {
  [key: string]: string | undefined;
}

interface ParsedCsv {
  headers: string[];
  rows: Array<{ values: CsvRow; rowNumber: number }>;
}

function normalizeTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function filmIdFor(title: string, year: number | null): string {
  const slug = normalizeTitle(title) || 'untitled';
  return `${slug}::${year ?? 'unknown'}`;
}

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseYear(value: string | undefined): number | null {
  const clean = (value ?? '').trim();
  if (!/^\d{4}$/.test(clean)) return null;
  const year = Number(clean);
  return year >= 1870 && year <= 2100 ? year : null;
}

function parseRating(value: string | undefined): number | null | 'invalid' {
  const clean = (value ?? '').trim();
  if (!clean) return null;
  const rating = Number(clean);
  if (!Number.isFinite(rating) || rating < 0.5 || rating > 5) return 'invalid';
  const halfSteps = Math.round(rating * 2);
  if (Math.abs(rating * 2 - halfSteps) > 0.0001) return 'invalid';
  return halfSteps;
}

function parseRewatch(value: string | undefined): boolean {
  return (value ?? '').trim().toLowerCase() === 'yes';
}

function parseTags(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function parseCsv(text: string, file: string, issues: ImportIssue[]): ParsedCsv {
  const parsed = Papa.parse<CsvRow>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.replace(/^\uFEFF/, '').trim(),
  });

  for (const error of parsed.errors) {
    if (error.code === 'TooFewFields' || error.code === 'TooManyFields' || error.code === 'UndetectableDelimiter') {
      issues.push({
        file,
        row: typeof error.row === 'number' ? error.row + 2 : 0,
        message: error.message,
      });
    }
  }

  const headers = parsed.meta.fields ?? [];
  const rows = parsed.data
    .map((values, index) => ({ values, rowNumber: index + 2 }))
    .filter(({ values }) =>
      Object.values(values).some((value) => typeof value === 'string' && value.trim() !== ''),
    );

  return { headers, rows };
}

function requireColumns(file: string, headers: string[], required: string[]): void {
  const missing = required.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    throw new LetterboxdImportError(
      `${file} is missing the column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`,
    );
  }
}

function normalizeZipPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

function readZipEntries(data: Uint8Array): { entries: Map<string, string>; ignored: string[] } {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new LetterboxdImportError('That file is not a readable ZIP archive.');
  }

  const nonEmpty = Object.entries(files).filter(([path, bytes]) => !path.endsWith('/') && bytes.length > 0);
  if (nonEmpty.length === 0) {
    throw new LetterboxdImportError('That ZIP archive is empty.');
  }

  const normalized = new Map<string, Uint8Array>();
  for (const [path, bytes] of nonEmpty) {
    normalized.set(normalizeZipPath(path), bytes);
  }

  let rootPrefix = '';
  if (!normalized.has('watched.csv')) {
    const nested = [...normalized.keys()].find((path) => path.endsWith('/watched.csv'));
    if (nested) rootPrefix = nested.slice(0, nested.length - 'watched.csv'.length);
  }

  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, string>();
  const ignored: string[] = [];

  for (const [path, bytes] of normalized) {
    const relative = rootPrefix && path.startsWith(rootPrefix) ? path.slice(rootPrefix.length) : path;
    const text = decoder.decode(bytes);
    entries.set(relative, text);
    if (!(RECOGNIZED_FILES as readonly string[]).includes(relative)) {
      ignored.push(relative);
    }
  }

  return { entries, ignored };
}

export function importLetterboxdZip(data: Uint8Array): Library {
  const { entries, ignored } = readZipEntries(data);

  const missingRequired = (['watched.csv', 'diary.csv'] as const).filter((name) => !entries.has(name));
  if (missingRequired.length > 0) {
    throw new LetterboxdImportError(
      `This ZIP is missing ${missingRequired.join(' and ')}. Use the full Letterboxd export ZIP.`,
    );
  }

  const issues: ImportIssue[] = [];
  const films = new Map<string, Film>();
  const diaryEntries: DiaryEntry[] = [];
  const reviews: Review[] = [];
  const recognizedFiles: ImportReceipt['recognizedFiles'] = [];

  function getFilm(
    titleValue: string | undefined,
    yearValue: string | undefined,
    context: { file: string; row: number },
  ): Film | null {
    const title = (titleValue ?? '').trim();
    const year = parseYear(yearValue);
    if (!title) {
      issues.push({ file: context.file, row: context.row, message: 'Missing film title; row skipped.' });
      return null;
    }
    const id = filmIdFor(title, year);
    let film = films.get(id);
    if (!film) {
      film = {
        id,
        title,
        year,
        filmUri: null,
        watched: false,
        markedWatchedDate: null,
        ratingHalfSteps: null,
        ratingDate: null,
        ratingSource: null,
        liked: false,
        likedDate: null,
        watchlist: false,
        watchlistDate: null,
      };
      films.set(id, film);
    }
    return film;
  }

  function parseLogDate(
    value: string | undefined,
    file: string,
    row: number,
    required: boolean,
  ): IsoDate | null {
    const clean = (value ?? '').trim();
    if (!clean) {
      if (required) issues.push({ file, row, message: 'Missing date; row skipped.' });
      return null;
    }
    if (!isRealIsoDate(clean)) {
      issues.push({ file, row, message: `Invalid date "${clean}" (expected YYYY-MM-DD); row skipped.` });
      return null;
    }
    return clean;
  }

  function parseWatchedDate(value: string | undefined, file: string, row: number): IsoDate | null {
    const clean = (value ?? '').trim();
    if (!clean) return null;
    if (!isRealIsoDate(clean)) {
      issues.push({ file, row, message: `Invalid watched date "${clean}"; viewing treated as undated.` });
      return null;
    }
    return clean;
  }

  function parseRatingValue(
    value: string | undefined,
    file: string,
    row: number,
  ): number | null {
    const parsed = parseRating(value);
    if (parsed === 'invalid') {
      issues.push({ file, row, message: `Invalid rating "${value ?? ''}"; rating ignored.` });
      return null;
    }
    return parsed;
  }

  // watched.csv
  {
    const csv = parseCsv(entries.get('watched.csv') ?? '', 'watched.csv', issues);
    requireColumns('watched.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI']);
    recognizedFiles.push({ name: 'watched.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const film = getFilm(values.Name, values.Year, { file: 'watched.csv', row: rowNumber });
      if (!film) continue;
      const date = parseLogDate(values.Date, 'watched.csv', rowNumber, false);
      film.watched = true;
      if (!film.markedWatchedDate && date) film.markedWatchedDate = date;
      const uri = (values['Letterboxd URI'] ?? '').trim();
      if (uri && !film.filmUri) film.filmUri = uri;
    }
  }

  // ratings.csv
  if (entries.has('ratings.csv')) {
    const csv = parseCsv(entries.get('ratings.csv') ?? '', 'ratings.csv', issues);
    requireColumns('ratings.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating']);
    recognizedFiles.push({ name: 'ratings.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const film = getFilm(values.Name, values.Year, { file: 'ratings.csv', row: rowNumber });
      if (!film) continue;
      film.watched = true;
      const uri = (values['Letterboxd URI'] ?? '').trim();
      if (uri && !film.filmUri) film.filmUri = uri;
      const date = parseLogDate(values.Date, 'ratings.csv', rowNumber, false);
      const rating = parseRatingValue(values.Rating, 'ratings.csv', rowNumber);
      if (rating !== null) {
        film.ratingHalfSteps = rating;
        film.ratingDate = date;
        film.ratingSource = 'ratings.csv';
      }
    }
  }

  // watchlist.csv (does not mark a film watched)
  if (entries.has('watchlist.csv')) {
    const csv = parseCsv(entries.get('watchlist.csv') ?? '', 'watchlist.csv', issues);
    requireColumns('watchlist.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI']);
    recognizedFiles.push({ name: 'watchlist.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const film = getFilm(values.Name, values.Year, { file: 'watchlist.csv', row: rowNumber });
      if (!film) continue;
      const uri = (values['Letterboxd URI'] ?? '').trim();
      if (uri && !film.filmUri) film.filmUri = uri;
      const date = parseLogDate(values.Date, 'watchlist.csv', rowNumber, false);
      film.watchlist = true;
      if (!film.watchlistDate) film.watchlistDate = date;
    }
  }

  // likes/films.csv
  if (entries.has('likes/films.csv')) {
    const csv = parseCsv(entries.get('likes/films.csv') ?? '', 'likes/films.csv', issues);
    requireColumns('likes/films.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI']);
    recognizedFiles.push({ name: 'likes/films.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const film = getFilm(values.Name, values.Year, { file: 'likes/films.csv', row: rowNumber });
      if (!film) continue;
      const uri = (values['Letterboxd URI'] ?? '').trim();
      if (uri && !film.filmUri) film.filmUri = uri;
      const date = parseLogDate(values.Date, 'likes/films.csv', rowNumber, false);
      film.liked = true;
      if (!film.likedDate) film.likedDate = date;
    }
  }

  // diary.csv
  {
    const csv = parseCsv(entries.get('diary.csv') ?? '', 'diary.csv', issues);
    requireColumns('diary.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI']);
    recognizedFiles.push({ name: 'diary.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const loggedDate = parseLogDate(values.Date, 'diary.csv', rowNumber, true);
      if (!loggedDate) continue;
      const film = getFilm(values.Name, values.Year, { file: 'diary.csv', row: rowNumber });
      if (!film) continue;
      film.watched = true;
      const watchedDate = parseWatchedDate(values['Watched Date'], 'diary.csv', rowNumber);
      const rating = parseRatingValue(values.Rating, 'diary.csv', rowNumber);
      const entryUri = (values['Letterboxd URI'] ?? '').trim() || null;
      const entry: DiaryEntry = {
        id: `diary:${diaryEntries.length + 1}:${film.id}`,
        filmId: film.id,
        entryUri,
        loggedDate,
        watchedDate,
        ratingHalfSteps: rating,
        rewatch: parseRewatch(values.Rewatch),
        tags: parseTags(values.Tags),
        sourceRow: rowNumber,
      };
      diaryEntries.push(entry);
    }
  }

  // reviews.csv
  if (entries.has('reviews.csv')) {
    const csv = parseCsv(entries.get('reviews.csv') ?? '', 'reviews.csv', issues);
    requireColumns('reviews.csv', csv.headers, ['Date', 'Name', 'Year', 'Letterboxd URI', 'Review']);
    recognizedFiles.push({ name: 'reviews.csv', rows: csv.rows.length });
    for (const { values, rowNumber } of csv.rows) {
      const loggedDate = parseLogDate(values.Date, 'reviews.csv', rowNumber, true);
      if (!loggedDate) continue;
      const film = getFilm(values.Name, values.Year, { file: 'reviews.csv', row: rowNumber });
      if (!film) continue;
      film.watched = true;
      const watchedDate = parseWatchedDate(values['Watched Date'], 'reviews.csv', rowNumber);
      const rating = parseRatingValue(values.Rating, 'reviews.csv', rowNumber);
      const entryUri = (values['Letterboxd URI'] ?? '').trim() || null;
      const text = values.Review ?? '';

      let diaryEntryId: string | null = null;
      if (entryUri) {
        diaryEntryId = diaryEntries.find((entry) => entry.entryUri === entryUri)?.id ?? null;
      }
      if (!diaryEntryId) {
        const match = diaryEntries.find((entry) => {
          if (entry.filmId !== film.id || entry.loggedDate !== loggedDate) return false;
          return !watchedDate || !entry.watchedDate || entry.watchedDate === watchedDate;
        });
        diaryEntryId = match?.id ?? null;
      }

      reviews.push({
        id: `review:${reviews.length + 1}:${film.id}`,
        filmId: film.id,
        entryUri,
        loggedDate,
        watchedDate,
        ratingHalfSteps: rating,
        rewatch: parseRewatch(values.Rewatch),
        tags: parseTags(values.Tags),
        text,
        diaryEntryId,
        sourceRow: rowNumber,
      });
    }
  }

  // Film-level rating fallback when ratings.csv is absent or lacks a film.
  for (const film of films.values()) {
    if (film.ratingHalfSteps !== null) continue;
    const filmEntries = diaryEntries
      .filter((entry) => entry.filmId === film.id && entry.ratingHalfSteps !== null)
      .sort((a, b) =>
        (b.watchedDate ?? b.loggedDate).localeCompare(a.watchedDate ?? a.loggedDate),
      );
    if (filmEntries[0]?.ratingHalfSteps != null) {
      film.ratingHalfSteps = filmEntries[0].ratingHalfSteps;
      film.ratingDate = filmEntries[0].watchedDate ?? filmEntries[0].loggedDate;
      film.ratingSource = 'diary.csv';
      continue;
    }
    const filmReviews = reviews
      .filter((review) => review.filmId === film.id && review.ratingHalfSteps !== null)
      .sort((a, b) =>
        (b.watchedDate ?? b.loggedDate).localeCompare(a.watchedDate ?? a.loggedDate),
      );
    if (filmReviews[0]?.ratingHalfSteps != null) {
      film.ratingHalfSteps = filmReviews[0].ratingHalfSteps;
      film.ratingDate = filmReviews[0].watchedDate ?? filmReviews[0].loggedDate;
      film.ratingSource = 'reviews.csv';
    }
  }

  // profile.csv — optional owner profile for personalisation.
  let profile: Profile | undefined;
  if (entries.has('profile.csv')) {
    const csv = parseCsv(entries.get('profile.csv') ?? '', 'profile.csv', issues);
    recognizedFiles.push({ name: 'profile.csv', rows: csv.rows.length });
    const values = csv.rows[0]?.values;
    if (values) {
      const username = (values.Username ?? '').trim();
      const givenName = (values['Given Name'] ?? '').trim();
      const familyName = (values['Family Name'] ?? '').trim();
      const favoriteUris = (values['Favorite Films'] ?? '')
        .split(',')
        .map((uri) => uri.trim())
        .filter(Boolean);
      const filmByUri = new Map(
        [...films.values()].filter((film) => film.filmUri).map((film) => [film.filmUri, film.id]),
      );
      const joined = (values['Date Joined'] ?? '').trim();
      profile = {
        username,
        givenName,
        familyName,
        displayName: [givenName, familyName].filter(Boolean).join(' ') || username,
        location: (values.Location ?? '').trim(),
        bio: (values.Bio ?? '')
          .trim()
          .replace(/^["“]+|["”]+$/g, '')
          .trim(),
        pronouns: (values.Pronoun ?? '').trim(),
        joinedDate: isRealIsoDate(joined) ? joined : null,
        favoriteFilmIds: favoriteUris
          .map((uri) => filmByUri.get(uri))
          .filter((id): id is string => Boolean(id)),
      };
    }
  }

  const cleanFilms: Film[] = [...films.values()].sort(
    (a, b) => a.title.localeCompare(b.title) || (a.year ?? 0) - (b.year ?? 0),
  );

  return {
    schemaVersion: 1,
    films: cleanFilms,
    diaryEntries,
    reviews,
    profile,
    receipt: {
      importedAt: new Date().toISOString(),
      recognizedFiles,
      ignoredFiles: ignored.sort(),
      issues,
    },
  };
}
