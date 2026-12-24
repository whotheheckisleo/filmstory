import { describe, expect, it, vi } from 'vitest';
import type { Film, Library, TmdbMetadata } from './types';

vi.mock('./storage', () => ({ saveLibrary: vi.fn() }));

import { hasCompleteMetadata, missingTmdbFilms, missingWatchlistTmdbFilms } from './enrich';

const film = (id: string, overrides: Partial<Film> = {}): Film => ({
  id,
  title: id,
  year: 2020,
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
  ...overrides,
});

const complete = (tmdbId: number): TmdbMetadata => ({
  tmdbId,
  title: `Film ${tmdbId}`,
  releaseDate: '2020-01-01',
  posterPath: null,
  backdropPath: null,
  runtime: 100,
  genres: [],
  directors: [],
  cast: [],
  countries: [],
  languages: [],
  writers: [],
  studios: [],
  originalLanguage: null,
  popularity: 1,
  voteAverage: 7,
  voteCount: 10,
  matchedTitle: `Film ${tmdbId}`,
  matchedYear: 2020,
  matchVersion: 6,
});

function library(overrides: Partial<Library> = {}): Library {
  return {
    schemaVersion: 1,
    films: [],
    diaryEntries: [],
    reviews: [],
    receipt: { importedAt: '', recognizedFiles: [], ignoredFiles: [], issues: [] },
    ...overrides,
  };
}

describe('TMDb enrichment targets', () => {
  it('only blocks on watched films and skips already matched or known misses', () => {
    const lib = library({
      films: [
        film('watched-done', { watched: true }),
        film('watched-missing', { watched: true }),
        film('watched-miss', { watched: true }),
        film('watch-missing', { watchlist: true }),
      ],
      tmdbByFilm: { 'watched-done': complete(1) },
      tmdbMisses: { 'watched-miss': 7 },
    });

    expect(hasCompleteMetadata(complete(1))).toBe(true);
    expect(hasCompleteMetadata({ ...complete(1), matchVersion: 5 })).toBe(false);
    expect(missingTmdbFilms(lib).map((item) => item.id)).toEqual(['watched-missing']);
    expect(missingWatchlistTmdbFilms(lib).map((item) => item.id)).toEqual(['watch-missing']);
  });

  it('does not include watched films in the watchlist enrichment queue', () => {
    const lib = library({
      films: [
        film('watched-both', { watched: true, watchlist: true }),
        film('watch-done', { watchlist: true }),
        film('watch-new', { watchlist: true }),
      ],
      tmdbByFilm: { 'watch-done': complete(2) },
    });

    expect(missingTmdbFilms(lib).map((item) => item.id)).toEqual(['watched-both']);
    expect(missingWatchlistTmdbFilms(lib).map((item) => item.id)).toEqual(['watch-new']);
  });

  it('retries films missed by an older matcher version', () => {
    const lib = library({
      films: [film('watch-miss', { watchlist: true })],
      tmdbMisses: { 'watch-miss': 6 },
    });
    expect(missingWatchlistTmdbFilms(lib).map((item) => item.id)).toEqual(['watch-miss']);
  });
});
