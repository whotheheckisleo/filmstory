import type { DiaryEntry, Film as LibraryFilm, Library } from './types';
import { summarizeLibrary } from './stats/summary';
import { backdropUrl, personImageUrl, posterUrl } from './tmdb';
import { WORLD_COUNTRIES, WORLD_MAP_VIEWBOX } from './worldMap';
import { LETTERBOXD_COUNTRIES } from './letterboxdCountries';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const RATING_VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function ratingWord(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function averageRating(films: LegacyFilm[]): number | null {
  const rated = films.filter((film) => film.rating !== null);
  if (!rated.length) return null;
  return round2(rated.reduce((sum, film) => sum + (film.rating ?? 0), 0) / rated.length);
}

function ratingDist(films: LegacyFilm[]) {
  return RATING_VALUES.map((value) => ({
    value,
    label: ratingWord(value),
    count: films.filter((film) => film.rating === value).length,
  }));
}

interface Group {
  label: string;
  count: number;
  avg: number | null;
}

function valueGroups(films: LegacyFilm[], valuesFor: (film: LegacyFilm) => string[]): Group[] {
  const map = new Map<string, LegacyFilm[]>();
  for (const film of films) {
    const values = [...new Set(valuesFor(film).filter(Boolean))];
    for (const label of values) {
      const list = map.get(label) ?? [];
      list.push(film);
      map.set(label, list);
    }
  }
  return [...map.entries()]
    .map(([label, list]) => ({ label, count: list.length, avg: averageRating(list) }))
    .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0) || a.label.localeCompare(b.label));
}

function decadeGroups(films: LegacyFilm[]): Group[] {
  const map = new Map<string, LegacyFilm[]>();
  for (const film of films) {
    if (!film.year) continue;
    const label = `${Math.floor(film.year / 10) * 10}s`;
    const list = map.get(label) ?? [];
    list.push(film);
    map.set(label, list);
  }
  return [...map.entries()]
    .map(([label, list]) => ({ label, count: list.length, avg: averageRating(list) }))
    .sort((a, b) => b.count - a.count || b.label.localeCompare(a.label));
}

interface LegacyFilm {
  id: string;
  title: string;
  year: number;
  rating: number | null;
  director: string;
  directors: string[];
  genres: string[];
  country: string;
  language: string;
  cast: string[];
  castCharacters?: Record<string, string>;
  writers: string[];
  composers: string[];
  cinematographers: string[];
  studios: string[];
  runtime: number | null;
  poster: string | null;
  posterLarge: string | null;
  backdrop: string | null;
  liked: boolean;
  releaseDate: string | null;
  popularity: number | null;
  voteAverage: number | null;
  voteCount: number | null;
  dated: boolean;
  firstWatched: string | null;
  firstWatchedLoggedDate: string | null;
  firstWatchedRow: number;
  lastWatched: string | null;
  lastWatchedLoggedDate: string | null;
  lastWatchedRow: number;
  watchCount: number;
  countries: string[];
  languages: string[];
  filmUri: string | null;
  watchlistDate: string | null;
}

interface LegacyDiaryEntry {
  key: string;
  filmId: string;
  date: string;
  loggedDate: string;
  row: number;
  rewatch: boolean;
  review: boolean;
}

function compareDiaryEntries(a: LegacyDiaryEntry, b: LegacyDiaryEntry): number {
  return (
    a.date.localeCompare(b.date) ||
    a.loggedDate.localeCompare(b.loggedDate) ||
    a.row - b.row ||
    a.filmId.localeCompare(b.filmId)
  );
}

interface LegacyScope {
  isAll: boolean;
  year: number | null;
  films: LegacyFilm[];
  entries: LegacyDiaryEntry[];
  entryCount: number;
  filmCount: number;
  ratedCount: number;
  unratedCount: number;
  avgRating: number | null;
  rewatchCount: number;
  days: Map<string, number>;
  monthly: Array<{ month: number; short: string; count: number }>;
  ratingDist: ReturnType<typeof ratingDist>;
  directors: Group[];
  actors: Group[];
  genres: Group[];
  countries: Group[];
  languages: Group[];
  writers: Group[];
  composers: Group[];
  cinematographers: Group[];
  studios: Group[];
  decades: Group[];
}

function emptyMonthly() {
  return MONTHS_SHORT.map((short, index) => ({ month: index + 1, short, count: 0 }));
}

export function buildLegacyData(library: Library) {
  const summary = summarizeLibrary(library);
  const watched = library.films.filter((film) => film.watched);
  const watchedIds = new Set(watched.map((film) => film.id));

  const datedLibraryEntries = library.diaryEntries.filter(
    (entry): entry is DiaryEntry & { watchedDate: string } => entry.watchedDate !== null,
  );
  const entriesByFilm = new Map<string, Array<DiaryEntry & { watchedDate: string }>>();
  for (const entry of datedLibraryEntries) {
    const list = entriesByFilm.get(entry.filmId) ?? [];
    list.push(entry);
    entriesByFilm.set(entry.filmId, list);
  }

  const reviewEntryIds = new Set(
    library.reviews
      .map((review) => review.diaryEntryId)
      .filter((id): id is string => id !== null),
  );

  const legacyFilms: LegacyFilm[] = watched.map((film: LibraryFilm) => {
    const filmEntries = (entriesByFilm.get(film.id) ?? [])
      .slice()
      .sort(
        (a, b) =>
          a.watchedDate.localeCompare(b.watchedDate) ||
          a.loggedDate.localeCompare(b.loggedDate) ||
          a.sourceRow - b.sourceRow ||
          a.filmId.localeCompare(b.filmId),
      );
    const firstEntry = filmEntries[0];
    const lastEntry = filmEntries[filmEntries.length - 1];
    const meta = library.tmdbByFilm?.[film.id];
    return {
      id: film.id,
      title: film.title,
      year: film.year ?? 0,
      rating: film.ratingHalfSteps === null ? null : film.ratingHalfSteps / 2,
      director: meta?.directors[0] ?? '',
      directors: meta?.directors ?? [],
      genres: meta?.genres ?? [],
      country: meta?.countries[0] ?? '',
      language: meta?.languages[0] ?? '',
      countries: meta?.countries ?? [],
      languages: meta?.languages ?? [],
      cast: meta?.cast ?? [],
      castCharacters: meta?.castCharacters,
      writers: meta?.writers ?? [],
      composers: meta?.composers ?? [],
      cinematographers: meta?.cinematographers ?? [],
      studios: meta?.studios ?? [],
      runtime: meta?.runtime ?? null,
      poster: posterUrl(meta?.posterPath ?? null, false),
      posterLarge: posterUrl(meta?.posterPath ?? null, true),
      backdrop: backdropUrl(meta?.backdropPath ?? null),
      liked: film.liked,
      releaseDate: meta?.releaseDate ?? null,
      popularity: meta?.popularity ?? null,
      voteAverage: meta?.voteAverage ?? null,
      voteCount: meta?.voteCount ?? null,
      dated: filmEntries.length > 0,
      firstWatched: firstEntry?.watchedDate ?? null,
      firstWatchedLoggedDate: firstEntry?.loggedDate ?? null,
      firstWatchedRow: firstEntry?.sourceRow ?? 0,
      lastWatched: lastEntry?.watchedDate ?? null,
      lastWatchedLoggedDate: lastEntry?.loggedDate ?? null,
      lastWatchedRow: lastEntry?.sourceRow ?? 0,
      watchCount: filmEntries.length,
      filmUri: film.filmUri,
      watchlistDate: film.watchlistDate,
    };
  });

  const watchlistFilms: LegacyFilm[] = library.films
    .filter((film) => film.watchlist && !film.watched)
    .map((film: LibraryFilm) => {
      const meta = library.tmdbByFilm?.[film.id];
      return {
        id: film.id,
        title: film.title,
        year: film.year ?? 0,
        rating: null,
        director: meta?.directors[0] ?? '',
        directors: meta?.directors ?? [],
        genres: meta?.genres ?? [],
        country: meta?.countries[0] ?? '',
        language: meta?.languages[0] ?? '',
        countries: meta?.countries ?? [],
        languages: meta?.languages ?? [],
        cast: meta?.cast ?? [],
        castCharacters: meta?.castCharacters,
        writers: meta?.writers ?? [],
        composers: meta?.composers ?? [],
        cinematographers: meta?.cinematographers ?? [],
        studios: meta?.studios ?? [],
        runtime: meta?.runtime ?? null,
        poster: posterUrl(meta?.posterPath ?? null, false),
        posterLarge: posterUrl(meta?.posterPath ?? null, true),
        backdrop: backdropUrl(meta?.backdropPath ?? null),
        liked: false,
        releaseDate: meta?.releaseDate ?? null,
        popularity: meta?.popularity ?? null,
        voteAverage: meta?.voteAverage ?? null,
        voteCount: meta?.voteCount ?? null,
        dated: false,
        firstWatched: null,
        firstWatchedLoggedDate: null,
        firstWatchedRow: 0,
        lastWatched: null,
        lastWatchedLoggedDate: null,
        lastWatchedRow: 0,
        watchCount: 0,
        filmUri: film.filmUri,
        watchlistDate: film.watchlistDate,
      };
    });

  const filmById: Record<string, LegacyFilm> = Object.fromEntries(
    legacyFilms.map((film) => [film.id, film]),
  );
  const watchlistById: Record<string, LegacyFilm> = Object.fromEntries(
    watchlistFilms.map((film) => [film.id, film]),
  );

  const diary: LegacyDiaryEntry[] = datedLibraryEntries
    .filter((entry) => watchedIds.has(entry.filmId))
    .map((entry) => ({
      key: entry.id,
      filmId: entry.filmId,
      date: entry.watchedDate,
      loggedDate: entry.loggedDate,
      row: entry.sourceRow,
      rewatch: entry.rewatch,
      review: reviewEntryIds.has(entry.id),
    }))
    .sort(compareDiaryEntries);

  const years = [
    ...new Set(diary.map((entry) => Number(entry.date.slice(0, 4)))),
  ].sort((a, b) => a - b);

  const yearsOverview = years.map((year) => {
    const yearEntries = diary.filter((entry) => entry.date.startsWith(`${year}-`));
    const filmIds = new Set(yearEntries.map((entry) => entry.filmId));
    return {
      year,
      entries: yearEntries.length,
      films: filmIds.size,
      rewatches: yearEntries.filter((entry) => entry.rewatch).length,
    };
  });

  const buildScope = (scopeInput: 'all' | number): LegacyScope => {
    const isAll = scopeInput === 'all';
    const year = isAll ? null : Number(scopeInput);
    const entries = isAll
      ? diary
      : diary.filter((entry) => entry.date.startsWith(`${year}-`));
    const filmIds = new Set(entries.map((entry) => entry.filmId));
    const films = isAll
      ? legacyFilms
      : legacyFilms.filter((film) => filmIds.has(film.id));
    const rated = films.filter((film) => film.rating !== null);
    const days = new Map<string, number>();
    for (const entry of entries) {
      days.set(entry.date, (days.get(entry.date) ?? 0) + 1);
    }
    const monthly = emptyMonthly();
    if (!isAll) {
      for (const entry of entries) {
        const month = Number(entry.date.slice(5, 7));
        const slot = monthly[month - 1];
        if (slot) slot.count += 1;
      }
    } else {
      for (const entry of entries) {
        const month = Number(entry.date.slice(5, 7));
        const slot = monthly[month - 1];
        if (slot) slot.count += 1;
      }
    }
    return {
      isAll,
      year,
      films,
      entries,
      entryCount: entries.length,
      filmCount: films.length,
      ratedCount: rated.length,
      unratedCount: films.length - rated.length,
      avgRating: averageRating(films),
      rewatchCount: entries.filter((entry) => entry.rewatch).length,
      days,
      monthly,
      ratingDist: ratingDist(films),
      directors: valueGroups(films, (film) => (film.directors && film.directors.length ? film.directors : (film.director ? [film.director] : []))),
      actors: valueGroups(films, (film) => film.cast),
      genres: valueGroups(films, (film) => film.genres),
      countries: valueGroups(films, (film) => (film.country ? [film.country] : [])),
      languages: valueGroups(films, (film) => (film.language ? [film.language] : [])),
      writers: valueGroups(films, (film) => film.writers),
      composers: valueGroups(films, (film) => film.composers),
      cinematographers: valueGroups(films, (film) => film.cinematographers),
      studios: valueGroups(films, (film) => film.studios),
      decades: decadeGroups(films),
    };
  };

  const personImages: Record<string, string> = {};
  for (const film of watched) {
    const images = library.tmdbByFilm?.[film.id]?.personImages;
    if (!images) continue;
    for (const [name, path] of Object.entries(images)) {
      if (path && !personImages[name]) {
        const url = personImageUrl(path);
        if (url) personImages[name] = url;
      }
    }
  }

  const scopeCache = new Map<string, LegacyScope>();
  const allScope = buildScope('all');
  scopeCache.set('all', allScope);

  const yearsSet = new Set(years);
  const getScope = (scopeInput: 'all' | number | string): LegacyScope => {
    if (scopeInput === 'all' || scopeInput == null) return allScope;
    const numeric = Number(scopeInput);
    if (!Number.isFinite(numeric)) return allScope;
    const key = String(numeric);
    let scope = scopeCache.get(key);
    if (!scope) {
      scope = buildScope(numeric);
      scopeCache.set(key, scope);
    }
    return scope;
  };

  const firstYear = years[0] ?? new Date().getUTCFullYear();
  const totals = {
    films: legacyFilms.length,
    filmsTotal: legacyFilms.length,
    diaryEntries: diary.length,
    datedFilms: summary.filmsWithDatedViewing,
    undatedFilms: summary.undatedFilms,
    rewatches: diary.filter((entry) => entry.rewatch).length,
    rewatchFilms: summary.rewatchedFilms,
    ratedFilms: summary.ratedFilms,
    unratedFilms: summary.unratedFilms,
    ratingCount: summary.ratedFilms,
    avgRating: summary.averageRating,
    reviews: library.reviews.length,
    reviewedFilms: summary.reviewedFilms,
    likes: summary.likedFilms,
    watchlist: summary.watchlistFilms,
  };

  return {
    films: legacyFilms,
    watchlistFilms,
    diary,
    filmById,
    // Watchlist films stay out of watched-scope lookups.
    watchlistById,
    years,
    yearsOverview,
    months: MONTHS,
    monthsShort: MONTHS_SHORT,
    weekdays: WEEKDAYS,
    personImages,
    worldMap: { viewBox: WORLD_MAP_VIEWBOX, countries: WORLD_COUNTRIES },
    letterboxdCountries: LETTERBOXD_COUNTRIES,
    profile: {
      firstYear,
      watchlistCount: summary.watchlistFilms,
      likes: summary.likedFilms,
      reviews: library.reviews.length,
      ...(library.profile
        ? {
            username: library.profile.username,
            givenName: library.profile.givenName,
            familyName: library.profile.familyName,
            displayName: library.profile.displayName,
            location: library.profile.location,
            bio: library.profile.bio,
            pronouns: library.profile.pronouns,
            joinedDate: library.profile.joinedDate,
            favoriteFilms: library.profile.favoriteFilmIds
              .map((id) => filmById[id])
              .filter(Boolean),
          }
        : {}),
    },
    totals,
    allTime: {
      ...allScope,
      ...totals,
    },
    facts: {
      undatedFilms: legacyFilms.filter((film) => !film.dated),
    },
    getScope,
    helpers: {
      iso: (year: number, month: number, day: number) =>
        `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    },
    _yearsSet: yearsSet,
  };
}

export type LegacyData = ReturnType<typeof buildLegacyData>;
