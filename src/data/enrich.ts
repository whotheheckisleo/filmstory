import { saveLibrary } from './storage';
import { TmdbError, resolveTmdbMetadata, verifyTmdbKey } from './tmdb';
import type { Library, TmdbMetadata } from './types';

const CONCURRENCY = 4;
const MATCH_VERSION = 6;
// Bump when matching changes so old misses are retried without re-enriching every matched film.
const MISS_VERSION = 7;

export function hasCompleteMetadata(meta: TmdbMetadata | undefined): boolean {
  return Boolean(
    meta &&
      meta.matchVersion === MATCH_VERSION &&
      Array.isArray(meta.studios) &&
      Array.isArray(meta.writers),
  );
}

function hasMissingMetadata(library: Library, filmId: string): boolean {
  return (
    !hasCompleteMetadata(library.tmdbByFilm?.[filmId]) &&
    library.tmdbMisses?.[filmId] !== MISS_VERSION
  );
}

export function missingTmdbFilms(library: Library) {
  return library.films.filter(
    (film) => film.watched && hasMissingMetadata(library, film.id),
  );
}

export function missingWatchlistTmdbFilms(library: Library) {
  return library.films.filter(
    (film) => film.watchlist && !film.watched && hasMissingMetadata(library, film.id),
  );
}

export interface EnrichProgress {
  total: number;
  done: number;
  matched: number;
  current: string;
}

export interface EnrichOutcome {
  status: 'complete' | 'unavailable' | 'failed';
  library: Library;
  message?: string;
}

async function enrichTargets(
  library: Library,
  targets: Library['films'],
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: EnrichProgress) => void;
  } = {},
): Promise<EnrichOutcome> {
  if (targets.length === 0) return { status: 'complete', library };

  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', abort, { once: true });

  const map: Record<string, TmdbMetadata> = { ...(library.tmdbByFilm ?? {}) };
  const misses: Record<string, number> = { ...(library.tmdbMisses ?? {}) };
  let cursor = 0;
  let done = 0;
  let matched = 0;
  let failed = 0;
  let fatal: string | null = null;

  options.onProgress?.({ total: targets.length, done: 0, matched: 0, current: targets[0]?.title ?? '' });

  try {
    await verifyTmdbKey(controller.signal);
  } catch (cause) {
    options.signal?.removeEventListener('abort', abort);
    if (controller.signal.aborted) return { status: 'unavailable', library };
    // No proxy configured, offline, or the service refused the request: the library still opens.
    return {
      status: 'unavailable',
      library,
      message: cause instanceof Error ? cause.message : undefined,
    };
  }

  async function worker() {
    while (!controller.signal.aborted) {
      const index = cursor;
      cursor += 1;
      const film = targets[index];
      if (!film) return;
      try {
        const metadata = await resolveTmdbMetadata(film, controller.signal);
        if (metadata) {
          map[film.id] = metadata;
          matched += 1;
        } else {
          // Remember definitive no-matches so the loading screen never retries them in a loop.
          misses[film.id] = MISS_VERSION;
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (cause instanceof TmdbError) {
          fatal = cause.message;
          controller.abort();
          return;
        }
        failed += 1;
      } finally {
        done += 1;
        options.onProgress?.({
          total: targets.length,
          done: Math.min(done, targets.length),
          matched,
          current: film.title,
        });
        if (matched > 0 && matched % 25 === 0) {
          void saveLibrary({ ...library, tmdbByFilm: { ...map }, tmdbMisses: { ...misses } });
        }
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, targets.length) }, () => worker()),
  );
  options.signal?.removeEventListener('abort', abort);

  const updated: Library = {
    ...library,
    tmdbByFilm: { ...map },
    tmdbMisses: { ...misses },
  };
  if (options.signal?.aborted) {
    await saveLibrary(updated);
    return { status: 'unavailable', library: updated };
  }

  await saveLibrary(updated);

  if (fatal) return { status: 'failed', library: updated, message: fatal };
  if (failed > 0) {
    return {
      status: 'failed',
      library: updated,
      message:
        failed === targets.length
          ? 'The artwork service could not be reached. Your library is safe and can be opened as it is.'
          : 'Some artwork could not be loaded. Your library is safe and can be opened as it is.',
    };
  }
  return { status: 'complete', library: updated };
}

export async function enrichLibrary(
  library: Library,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: EnrichProgress) => void;
  } = {},
): Promise<EnrichOutcome> {
  return enrichTargets(library, missingTmdbFilms(library), options);
}

export async function enrichWatchlist(
  library: Library,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: EnrichProgress) => void;
  } = {},
): Promise<EnrichOutcome> {
  return enrichTargets(library, missingWatchlistTmdbFilms(library), options);
}
