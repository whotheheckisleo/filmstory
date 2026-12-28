import { describe, expect, it } from 'vitest';
import { buildLegacyData } from './legacy';
import type { Library, TmdbMetadata } from './types';

const metadata: TmdbMetadata = {
  tmdbId: 1,
  title: 'Alpha',
  releaseDate: '2020-01-01',
  posterPath: '/alpha.jpg',
  backdropPath: null,
  runtime: 100,
  genres: ['Drama'],
  directors: ['Director One'],
  cast: ['Actor One', 'Actor Two'],
  castCharacters: { 'Actor One': 'Role One', 'Actor Two': 'Role Two' },
  countries: ['Japan'],
  languages: ['Japanese'],
  originalLanguage: 'ja',
  popularity: 10,
  voteAverage: 7.5,
  voteCount: 100,
  matchedTitle: 'Alpha',
  matchedYear: 2020,
};

const library: Library = {
  schemaVersion: 1,
  films: [
    {
      id: 'alpha::2020',
      title: 'Alpha',
      year: 2020,
      filmUri: null,
      watched: true,
      markedWatchedDate: null,
      ratingHalfSteps: 9,
      ratingDate: null,
      ratingSource: 'ratings.csv',
      liked: false,
      likedDate: null,
      watchlist: false,
      watchlistDate: null,
    },
    {
      id: 'beta::2021',
      title: 'Beta',
      year: 2021,
      filmUri: null,
      watched: true,
      markedWatchedDate: null,
      ratingHalfSteps: 7,
      ratingDate: null,
      ratingSource: 'ratings.csv',
      liked: false,
      likedDate: null,
      watchlist: false,
      watchlistDate: null,
    },
    {
      id: 'gamma::2022',
      title: 'Gamma',
      year: 2022,
      filmUri: 'https://letterboxd.com/film/gamma/',
      watched: false,
      markedWatchedDate: null,
      ratingHalfSteps: null,
      ratingDate: null,
      ratingSource: null,
      liked: false,
      likedDate: null,
      watchlist: true,
      watchlistDate: '2025-01-15',
    },
  ],
  diaryEntries: [],
  reviews: [],
  receipt: { importedAt: '', recognizedFiles: [], ignoredFiles: [], issues: [] },
  tmdbByFilm: {
    'alpha::2020': metadata,
    'beta::2021': { ...metadata, tmdbId: 2, posterPath: null, directors: ['Director One'] },
    'gamma::2022': {
      ...metadata,
      tmdbId: 3,
      title: 'Gamma',
      runtime: 125,
      genres: ['Comedy'],
      countries: ['France', 'Belgium'],
      languages: ['French'],
      voteAverage: 8.2,
    },
  },
};

describe('buildLegacyData with TMDb metadata', () => {
  const data = buildLegacyData(library);

  it('fills film credits, places, runtime and posters from metadata', () => {
    const alpha = data.films.find((film) => film.id === 'alpha::2020');
    expect(alpha).toMatchObject({
      director: 'Director One',
      genres: ['Drama'],
      country: 'Japan',
      language: 'Japanese',
      cast: ['Actor One', 'Actor Two'],
      castCharacters: { 'Actor One': 'Role One', 'Actor Two': 'Role Two' },
      runtime: 100,
      poster: 'https://image.tmdb.org/t/p/w342/alpha.jpg',
      posterLarge: 'https://image.tmdb.org/t/p/w780/alpha.jpg',
    });
    const beta = data.films.find((film) => film.id === 'beta::2021');
    expect(beta?.poster).toBeNull();
  });

  it('builds overlap-safe people and place groups', () => {
    expect(data.allTime.directors).toEqual([
      { label: 'Director One', count: 2, avg: 4 },
    ]);
    expect(data.allTime.actors).toEqual([
      { label: 'Actor One', count: 2, avg: 4 },
      { label: 'Actor Two', count: 2, avg: 4 },
    ]);
    expect(data.allTime.countries).toEqual([{ label: 'Japan', count: 2, avg: 4 }]);
    expect(data.allTime.genres).toEqual([{ label: 'Drama', count: 2, avg: 4 }]);
  });

  it('breaks same-day diary ties by logged date, then CSV row order', () => {
    const tieLibrary: Library = {
      ...library,
      films: [
        { ...library.films[0], id: 'alpha::2020', title: 'Alpha' },
        { ...library.films[1], id: 'zeta::2021', title: 'Zeta' },
      ],
      diaryEntries: [
        {
          id: 'diary:2:zeta',
          filmId: 'zeta::2021',
          entryUri: null,
          loggedDate: '2026-12-27',
          watchedDate: '2026-12-27',
          ratingHalfSteps: 8,
          rewatch: false,
          tags: [],
          sourceRow: 10,
        },
        {
          id: 'diary:1:alpha',
          filmId: 'alpha::2020',
          entryUri: null,
          loggedDate: '2026-12-28',
          watchedDate: '2026-12-27',
          ratingHalfSteps: 8,
          rewatch: false,
          tags: [],
          sourceRow: 11,
        },
      ],
      tmdbByFilm: {},
    };
    const data = buildLegacyData(tieLibrary);
    expect(data.diary.map((entry) => entry.key)).toEqual(['diary:2:zeta', 'diary:1:alpha']);
    expect(data.diary[1]).toMatchObject({ loggedDate: '2026-12-28', row: 11 });
    expect(data.filmById['alpha::2020']).toMatchObject({
      lastWatched: '2026-12-27',
      lastWatchedLoggedDate: '2026-12-28',
      lastWatchedRow: 11,
    });
    expect(data.filmById['zeta::2021']).toMatchObject({
      lastWatched: '2026-12-27',
      lastWatchedLoggedDate: '2026-12-27',
      lastWatchedRow: 10,
    });

    const sameLogged: Library = {
      ...tieLibrary,
      diaryEntries: tieLibrary.diaryEntries.map((entry) => ({
        ...entry,
        loggedDate: '2026-12-27',
      })),
    };
    const sameData = buildLegacyData(sameLogged);
    expect(sameData.diary.map((entry) => entry.key)).toEqual(['diary:2:zeta', 'diary:1:alpha']);
  });

  it('keeps watchlist films out of watched stats and exposes their own metadata', () => {
    expect(data.films.map((film) => film.id)).toEqual(['alpha::2020', 'beta::2021']);
    expect(data.totals.films).toBe(2);
    expect(data.watchlistFilms).toHaveLength(1);
    expect(data.watchlistById['gamma::2022']).toMatchObject({
      title: 'Gamma',
      year: 2022,
      runtime: 125,
      genres: ['Comedy'],
      countries: ['France', 'Belgium'],
      languages: ['French'],
      voteAverage: 8.2,
      filmUri: 'https://letterboxd.com/film/gamma/',
      watchlistDate: '2025-01-15',
      poster: 'https://image.tmdb.org/t/p/w342/alpha.jpg',
    });
    expect(data.filmById['gamma::2022']).toBeUndefined();
  });
});
