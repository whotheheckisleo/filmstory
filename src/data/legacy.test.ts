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
