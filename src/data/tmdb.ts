import type { TmdbMetadata } from './types';

export const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w1280';
export const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w342';
export const TMDB_POSTER_LARGE_BASE = 'https://image.tmdb.org/t/p/w780';

export class TmdbError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'TmdbError';
    this.status = status;
  }
}

export interface TmdbSearchResult {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  popularity?: number;
  genre_ids?: number[];
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
}

interface TmdbSearchResponse {
  results?: TmdbSearchResult[];
}

export interface TmdbTvSearchResult {
  id: number;
  name: string;
  original_name?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  popularity?: number;
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
}

export interface TmdbMovieDetails {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  runtime?: number | null;
  popularity?: number;
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
  genres?: Array<{ id: number; name: string }>;
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>;
  production_companies?: Array<{ id?: number; name?: string }>;
  spoken_languages?: Array<{ iso_639_1?: string; name?: string; english_name?: string }>;
  credits?: {
    cast?: Array<{ name?: string; order?: number; character?: string | null; profile_path?: string | null }>;
    crew?: Array<{ name?: string; job?: string; profile_path?: string | null }>;
  };
}

export interface TmdbTvDetails {
  id: number;
  name?: string;
  original_name?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  popularity?: number;
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
  episode_run_time?: number[];
  genres?: Array<{ id: number; name: string }>;
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>;
  production_companies?: Array<{ id?: number; name?: string }>;
  spoken_languages?: Array<{ iso_639_1?: string; name?: string; english_name?: string }>;
  created_by?: Array<{ name?: string }>;
  credits?: {
    cast?: Array<{ name?: string; order?: number; character?: string | null; profile_path?: string | null }>;
    crew?: Array<{ name?: string; job?: string; profile_path?: string | null }>;
  };
}

interface TmdbAlternativeTitlesResponse {
  titles?: Array<{ iso_3166_1?: string; title?: string }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function proxyBase(): string {
  const configured = (import.meta.env.VITE_TMDB_PROXY_URL as string | undefined)?.trim();
  return (configured || '/api/tmdb').replace(/\/+$/, '');
}

function proxyUrl(path: string, params: Record<string, string | null | undefined>): string {
  const base = proxyBase();
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const absoluteBase = /^https?:\/\//i.test(base)
    ? base
    : `${origin}${base.startsWith('/') ? '' : '/'}${base}`;
  const url = new URL(`${absoluteBase}${path}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) url.searchParams.set(name, value);
  }
  return url.toString();
}

async function tmdbRequest<T>(
  path: string,
  params: Record<string, string | null | undefined>,
  signal?: AbortSignal,
  attempt = 0,
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', abort, { once: true });
  }
  const timer = globalThis.setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(proxyUrl(path, params), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (controller.signal.aborted) throw new Error('TMDb request timed out.');
    throw cause;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }

  if (response.status === 429 && attempt < 4) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
    return tmdbRequest<T>(path, params, signal, attempt + 1);
  }

  if (!response.ok) {
    let message = `TMDb request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { status_message?: string; message?: string };
      if (body.status_message || body.message) message = body.status_message ?? body.message ?? message;
    } catch {
      // The proxy may return an empty or non-JSON error body.
    }
    if (response.status === 401) message = 'TMDb rejected the server key (401).';
    if (response.status === 503) message = 'TMDb is not configured for this build.';
    throw new TmdbError(response.status, message);
  }

  return (await response.json()) as T;
}

export async function verifyTmdbKey(signal?: AbortSignal): Promise<void> {
  await tmdbRequest<Record<string, unknown>>('/3/configuration', {}, signal);
}

export async function searchMovies(
  title: string,
  year: number | null,
  signal?: AbortSignal,
): Promise<TmdbSearchResult[]> {
  const data = await tmdbRequest<TmdbSearchResponse>(
    '/3/search/movie',
    {
      query: title,
      year: year !== null ? String(year) : null,
      include_adult: 'false',
      language: 'en-US',
      page: '1',
    },
    signal,
  );
  return data.results ?? [];
}

export async function fetchMovieDetails(id: number, signal?: AbortSignal): Promise<TmdbMovieDetails> {
  return tmdbRequest<TmdbMovieDetails>(
    `/3/movie/${id}`,
    { append_to_response: 'credits', language: 'en-US' },
    signal,
  );
}

export async function fetchAlternativeTitles(
  id: number,
  signal?: AbortSignal,
): Promise<Array<{ iso_3166_1?: string; title?: string }>> {
  const data = await tmdbRequest<TmdbAlternativeTitlesResponse>(
    `/3/movie/${id}/alternative_titles`,
    {},
    signal,
  );
  return data.titles ?? [];
}

export async function searchTv(
  title: string,
  signal?: AbortSignal,
): Promise<TmdbTvSearchResult[]> {
  const data = await tmdbRequest<{ results?: TmdbTvSearchResult[] }>(
    '/3/search/tv',
    { query: title, include_adult: 'false', language: 'en-US', page: '1' },
    signal,
  );
  return data.results ?? [];
}

export async function fetchTvDetails(id: number, signal?: AbortSignal): Promise<TmdbTvDetails> {
  return tmdbRequest<TmdbTvDetails>(
    `/3/tv/${id}`,
    { append_to_response: 'credits', language: 'en-US' },
    signal,
  );
}

function normalizeTitle(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bcolours?\b/g, (word) => (word.endsWith('s') ? 'colors' : 'color'))
    .replace(/\btheatres?\b/g, (word) => (word.endsWith('s') ? 'theaters' : 'theater'))
    .replace(/\bcentres?\b/g, (word) => (word.endsWith('s') ? 'centers' : 'center'))
    .replace(/\bgrey\b/g, 'gray')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function resultYear(result: TmdbSearchResult): number | null {
  const year = result.release_date ? Number(result.release_date.slice(0, 4)) : NaN;
  return Number.isFinite(year) && year > 1800 ? year : null;
}

export function matchTmdbFilm(
  film: { title: string; year: number | null },
  results: TmdbSearchResult[],
): TmdbSearchResult | null {
  const target = normalizeTitle(film.title);
  if (!target || results.length === 0) return null;

  const scored = results.map((result) => {
    const title = normalizeTitle(result.title);
    const original = normalizeTitle(result.original_title);
    let titleScore = 0;
    if (title === target || original === target) titleScore = 100;
    else if (
      (title && (title.startsWith(target) || target.startsWith(title))) ||
      (original && (original.startsWith(target) || target.startsWith(original)))
    ) {
      titleScore = 60;
    } else if (
      (title && (title.includes(target) || target.includes(title))) ||
      (original && (original.includes(target) || target.includes(original)))
    ) {
      titleScore = 25;
    }

    let yearScore = 0;
    if (film.year !== null) {
      const year = resultYear(result);
      if (year !== null) {
        const difference = Math.abs(year - film.year);
        if (difference === 0) yearScore = 32;
        else if (difference === 1) yearScore = 22;
        else if (difference === 2) yearScore = 5;
        else yearScore = -30;
      }
    }

    const votes = Math.max(0, result.vote_count ?? 0);
    const popularityScore = Math.min(60, Math.round(Math.log10(votes + 1) * 15));
    const posterScore = result.poster_path ? 6 : 0;
    return { result, score: titleScore + yearScore + popularityScore + posterScore };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (b.result.vote_count ?? 0) - (a.result.vote_count ?? 0) ||
      (b.result.popularity ?? 0) - (a.result.popularity ?? 0) ||
      b.result.id - a.result.id,
  );
  const best = scored[0];

  if (film.year !== null) {
    return best.score >= 125 ? best.result : null;
  }

  const exactTitle =
    normalizeTitle(best.result.title) === target ||
    normalizeTitle(best.result.original_title) === target;
  return exactTitle && best.score >= 100 ? best.result : null;
}

function cleanCharacter(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function castFromCredits(
  cast: Array<{ name?: string; order?: number; character?: string | null }> | undefined,
): { cast: string[]; castCharacters: Record<string, string> } {
  const seen = new Set<string>();
  const names: string[] = [];
  const characters: Record<string, string> = {};
  for (const member of (cast ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999))) {
    const name = (member.name ?? '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    const character = cleanCharacter(member.character);
    if (character) characters[name] = character;
  }
  return { cast: names, castCharacters: characters };
}

function uniqueNames(names: Array<string | undefined>, limit?: number): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const raw of names) {
    const name = (raw ?? '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    output.push(name);
    if (limit && output.length >= limit) break;
  }
  return output;
}

export function buildTmdbMetadata(
  result: TmdbSearchResult,
  details: TmdbMovieDetails,
): TmdbMetadata {
  const releaseDate = details.release_date ?? result.release_date ?? null;
  const matchedYear = releaseDate ? Number(releaseDate.slice(0, 4)) : null;
  const runtime = details.runtime ?? null;
  const { cast, castCharacters } = castFromCredits(details.credits?.cast);
  const crew = details.credits?.crew ?? [];
  const directors = uniqueNames(
    crew.filter((member) => member.job === 'Director').map((member) => member.name),
  );
  const personImages: Record<string, string | null> = {};
  for (const member of [...crew, ...(details.credits?.cast ?? [])]) {
    const memberName = (member.name ?? '').trim();
    if (memberName && member.profile_path) personImages[memberName] = member.profile_path;
  }
  const writers = uniqueNames(
    crew
      .filter((member) => ['Writer', 'Screenplay', 'Story', 'Novel'].includes(member.job ?? ''))
      .map((member) => member.name),
  );
  const composers = uniqueNames(
    crew.filter((member) => member.job === 'Original Music Composer').map((member) => member.name),
  );
  const cinematographers = uniqueNames(
    crew.filter((member) => member.job === 'Director of Photography').map((member) => member.name),
  );

  return {
    tmdbId: details.id ?? result.id,
    title: details.title ?? result.title,
    releaseDate,
    posterPath: details.poster_path ?? result.poster_path ?? null,
    backdropPath: details.backdrop_path ?? result.backdrop_path ?? null,
    runtime: typeof runtime === 'number' && runtime > 0 ? runtime : null,
    genres: uniqueNames((details.genres ?? []).map((genre) => genre.name)),
    directors,
    writers,
    composers,
    cinematographers,
    studios: uniqueNames((details.production_companies ?? []).map((company) => company.name)),
    personImages,
    cast,
    castCharacters,
    mediaType: 'movie',
    countries: uniqueNames((details.production_countries ?? []).map((country) => country.name)),
    languages: uniqueNames(
      (details.spoken_languages ?? []).map((language) => language.english_name ?? language.name),
    ),
    originalLanguage: details.original_language ?? result.original_language ?? null,
    popularity: details.popularity ?? result.popularity ?? null,
    voteAverage: details.vote_average ?? result.vote_average ?? null,
    voteCount: details.vote_count ?? result.vote_count ?? null,
    matchedTitle: details.title ?? result.title,
    matchedYear: Number.isFinite(matchedYear) ? matchedYear : null,
    matchVersion: 6,
  };
}

export function alternativeTitleMatches(
  targetTitle: string,
  titles: Array<{ title?: string }>,
): boolean {
  const target = normalizeTitle(targetTitle);
  if (!target) return false;
  return titles.some((entry) => normalizeTitle(entry.title) === target);
}

export function matchTmdbTv(
  film: { title: string; year: number | null },
  results: TmdbTvSearchResult[],
): TmdbTvSearchResult | null {
  const target = normalizeTitle(film.title);
  if (!target) return null;
  const scored = results
    .map((result) => {
      const name = normalizeTitle(result.name);
      const original = normalizeTitle(result.original_name);
      const exact = name === target || original === target;
      if (!exact) return null;
      let yearScore = 0;
      if (film.year !== null && result.first_air_date) {
        const year = Number(result.first_air_date.slice(0, 4));
        if (Number.isFinite(year)) {
          const difference = Math.abs(year - film.year);
          if (difference === 0) yearScore = 40;
          else if (difference === 1) yearScore = 20;
          else if (difference > 2) return null;
        }
      }
      return { result, score: 100 + yearScore + Math.min(40, Math.round(Math.log10((result.vote_count ?? 0) + 1) * 12)) };
    })
    .filter((entry): entry is { result: TmdbTvSearchResult; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score || b.result.id - a.result.id);
  const best = scored[0];
  if (!best) return null;
  if (film.year !== null && best.result.first_air_date) {
    const year = Number(best.result.first_air_date.slice(0, 4));
    if (Number.isFinite(year) && Math.abs(year - film.year) > 2) return null;
  }
  return best.result;
}

export function buildTmdbMetadataFromTv(
  result: TmdbTvSearchResult,
  details: TmdbTvDetails,
): TmdbMetadata {
  const releaseDate = details.first_air_date ?? result.first_air_date ?? null;
  const matchedYear = releaseDate ? Number(releaseDate.slice(0, 4)) : null;
  const crew = details.credits?.crew ?? [];
  const directors = uniqueNames([
    ...(details.created_by ?? []).map((creator) => creator.name),
    ...crew.filter((member) => member.job === 'Director').map((member) => member.name),
  ]);
  const { cast, castCharacters } = castFromCredits(details.credits?.cast);

  return {
    tmdbId: details.id ?? result.id,
    title: details.name ?? result.name,
    releaseDate,
    posterPath: details.poster_path ?? result.poster_path ?? null,
    backdropPath: details.backdrop_path ?? result.backdrop_path ?? null,
    runtime: null,
    genres: uniqueNames((details.genres ?? []).map((genre) => genre.name)),
    directors,
    writers: uniqueNames(
      crew
        .filter((member) => ['Writer', 'Screenplay', 'Story', 'Novel'].includes(member.job ?? ''))
        .map((member) => member.name),
    ),
    composers: uniqueNames(
      crew.filter((member) => member.job === 'Original Music Composer').map((member) => member.name),
    ),
    cinematographers: uniqueNames(
      crew.filter((member) => member.job === 'Director of Photography').map((member) => member.name),
    ),
    studios: uniqueNames((details.production_companies ?? []).map((company) => company.name)),
    cast,
    castCharacters,
    mediaType: 'tv',
    countries: uniqueNames((details.production_countries ?? []).map((country) => country.name)),
    languages: uniqueNames(
      (details.spoken_languages ?? []).map((language) => language.english_name ?? language.name),
    ),
    originalLanguage: details.original_language ?? result.original_language ?? null,
    popularity: details.popularity ?? result.popularity ?? null,
    voteAverage: details.vote_average ?? result.vote_average ?? null,
    voteCount: details.vote_count ?? result.vote_count ?? null,
    matchedTitle: details.name ?? result.name,
    matchedYear: Number.isFinite(matchedYear) ? matchedYear : null,
    matchVersion: 6,
  };
}

function titleMatchesAny(titles: Array<string | undefined>, expected: string[]): boolean {
  return titles
    .map((title) => normalizeTitle(title))
    .some((title) => Boolean(title) && expected.includes(title));
}

export async function fetchCastCharactersForMetadata(
  metadata: TmdbMetadata,
  signal?: AbortSignal,
): Promise<Record<string, string> | null> {
  if (metadata.castCharacters) return metadata.castCharacters;
  const expectedTitles = [metadata.title, metadata.matchedTitle]
    .map((title) => normalizeTitle(title))
    .filter(Boolean);
  if (expectedTitles.length === 0) return null;

  if (metadata.mediaType === 'tv') {
    const details = await fetchTvDetails(metadata.tmdbId, signal);
    if (!titleMatchesAny([details.name, details.original_name], expectedTitles)) return null;
    return castFromCredits(details.credits?.cast).castCharacters;
  }
  if (metadata.mediaType === 'movie') {
    const details = await fetchMovieDetails(metadata.tmdbId, signal);
    if (!titleMatchesAny([details.title, details.original_title], expectedTitles)) return null;
    return castFromCredits(details.credits?.cast).castCharacters;
  }

  // Older metadata did not record whether the match came from a movie or a TV entry.
  try {
    const details = await fetchMovieDetails(metadata.tmdbId, signal);
    if (titleMatchesAny([details.title, details.original_title], expectedTitles)) {
      return castFromCredits(details.credits?.cast).castCharacters;
    }
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (!(cause instanceof TmdbError && cause.status === 404)) throw cause;
  }
  try {
    const details = await fetchTvDetails(metadata.tmdbId, signal);
    if (titleMatchesAny([details.name, details.original_name], expectedTitles)) {
      return castFromCredits(details.credits?.cast).castCharacters;
    }
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (!(cause instanceof TmdbError && cause.status === 404)) throw cause;
  }
  return null;
}

export async function resolveTmdbMetadata(
  film: { title: string; year: number | null },
  signal?: AbortSignal,
): Promise<TmdbMetadata | null> {
  const queries = [film.title];
  if (film.title.includes(':')) {
    const shortened = film.title.split(':')[0].trim();
    if (shortened && shortened !== film.title) queries.push(shortened);
  }

  const matchWithAlternatives = async (
    filmQuery: { title: string; year: number | null },
    results: TmdbSearchResult[],
  ): Promise<TmdbSearchResult | null> => {
    const direct = matchTmdbFilm(filmQuery, results);
    if (direct) return direct;
    const candidates = results
      .slice()
      .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))
      .slice(0, 4);
    for (const candidate of candidates) {
      const releaseYear = candidate.release_date ? Number(candidate.release_date.slice(0, 4)) : null;
      if (filmQuery.year !== null && releaseYear !== null && Math.abs(releaseYear - filmQuery.year) > 1) continue;
      try {
        const alternativeTitles = await fetchAlternativeTitles(candidate.id, signal);
        if (alternativeTitleMatches(filmQuery.title, alternativeTitles)) return candidate;
      } catch (cause) {
        if (cause instanceof TmdbError && cause.status === 404) continue;
        if (signal?.aborted) throw cause;
      }
    }
    return null;
  };

  for (const query of queries) {
    const filmQuery = query === film.title ? film : { title: query, year: film.year };
    // Search with the release year first so common titles (e.g. "House") are not buried
    // beyond page 1. Fall back to an unfiltered search when TMDb's release year differs.
    const yearFilters: Array<number | null> = film.year !== null ? [film.year, null] : [null];
    for (const yearFilter of yearFilters) {
      const results = await searchMovies(query, yearFilter, signal);
      const match = await matchWithAlternatives(filmQuery, results);
      if (match) {
        const details = await fetchMovieDetails(match.id, signal);
        return buildTmdbMetadata(match, details);
      }
    }
  }

  const tvResults = await searchTv(film.title, signal);
  let tvMatch = matchTmdbTv(film, tvResults);
  if (!tvMatch && queries.length > 1) {
    tvMatch = matchTmdbTv({ title: queries[1], year: film.year }, tvResults);
  }
  if (tvMatch) {
    const details = await fetchTvDetails(tvMatch.id, signal);
    return buildTmdbMetadataFromTv(tvMatch, details);
  }

  return null;
}

export function backdropUrl(backdropPath: string | null): string | null {
  if (!backdropPath) return null;
  return `${TMDB_BACKDROP_BASE}${backdropPath}`;
}

export function personImageUrl(profilePath: string | null | undefined): string | null {
  if (!profilePath) return null;
  return `https://image.tmdb.org/t/p/w342${profilePath}`;
}

export function posterUrl(posterPath: string | null, large = false): string | null {
  if (!posterPath) return null;
  return `${large ? TMDB_POSTER_LARGE_BASE : TMDB_POSTER_BASE}${posterPath}`;
}
