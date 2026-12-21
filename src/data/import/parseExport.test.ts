import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LetterboxdImportError, importLetterboxdZip } from './parseExport';
import { summarizeLibrary } from '../stats/summary';

function buildZip(files: Record<string, string>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, content] of Object.entries(files)) {
    entries[name] = strToU8(content);
  }
  return zipSync(entries);
}

const watchedCsv =
  '\uFEFFDate,Name,Year,Letterboxd URI\r\n' +
  '2024-01-01,Alpha,2020,https://boxd.it/f1\r\n' +
  '2024-02-01,Beta,2021,https://boxd.it/f2\r\n' +
  '2024-02-02,Gamma,2022,https://boxd.it/f3\r\n' +
  '2024-02-03,Delta,2023,https://boxd.it/f4\r\n';

const ratingsCsv =
  'Date,Name,Year,Letterboxd URI,Rating\r\n' +
  '2024-01-02,Alpha,2020,https://boxd.it/f1,5\r\n' +
  '2024-02-01,Beta,2021,https://boxd.it/f2,3.5\r\n';

const diaryCsv =
  'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\r\n' +
  '2024-01-02,Alpha,2020,https://boxd.it/d1,4.5,,favorite,2024-01-01\r\n' +
  '2024-03-05,Alpha,2020,https://boxd.it/d2,4,Yes,"rewatch, comfort",2024-03-01\r\n' +
  '2024-03-06,"Film, The",2024,https://boxd.it/d3,3.5,,,2024-03-05\r\n' +
  '2024-04-01,Delta,2023,https://boxd.it/d4,2,,,\r\n';

const reviewsCsv =
  'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\r\n' +
  '2024-03-02,Alpha,2020,https://boxd.it/d2,4,Yes,"Loved it, again.\nSecond line",rewatch,2024-03-01\r\n' +
  '2024-05-01,Epsilon,2019,https://boxd.it/r1,3,,Solid,, \r\n';

const watchlistCsv =
  'Date,Name,Year,Letterboxd URI\r\n' + '2024-02-01,Watch Only,2024,https://boxd.it/w1\r\n';

const likesCsv =
  'Date,Name,Year,Letterboxd URI\r\n' + '2024-01-03,Alpha,2020,https://boxd.it/f1\r\n';

describe('importLetterboxdZip', () => {
  const library = importLetterboxdZip(
    buildZip({
      'watched.csv': watchedCsv,
      'ratings.csv': ratingsCsv,
      'diary.csv': diaryCsv,
      'reviews.csv': reviewsCsv,
      'watchlist.csv': watchlistCsv,
      'likes/films.csv': likesCsv,
      'lists/sample.csv': 'Letterboxd list export v7\n',
    }),
  );

  it('merges films across files and keeps entry URIs separate from film URIs', () => {
    const alpha = library.films.find((film) => film.title === 'Alpha');
    expect(alpha).toBeDefined();
    expect(alpha?.filmUri).toBe('https://boxd.it/f1');
    expect(alpha?.watched).toBe(true);
    expect(alpha?.liked).toBe(true);
    expect(alpha?.ratingHalfSteps).toBe(10);
    expect(alpha?.ratingSource).toBe('ratings.csv');

    const alphaEntries = library.diaryEntries.filter((entry) => entry.filmId === alpha?.id);
    expect(alphaEntries).toHaveLength(2);
    expect(alphaEntries.map((entry) => entry.entryUri)).toEqual([
      'https://boxd.it/d1',
      'https://boxd.it/d2',
    ]);

    const filmWithComma = library.films.find((film) => film.title === 'Film, The');
    expect(filmWithComma?.year).toBe(2024);
    expect(filmWithComma?.ratingSource).toBe('diary.csv');
  });

  it('handles CSV quoting, multi-line reviews, rewatches and tags', () => {
    const rewatchEntry = library.diaryEntries.find((entry) => entry.entryUri === 'https://boxd.it/d2');
    expect(rewatchEntry?.rewatch).toBe(true);
    expect(rewatchEntry?.tags).toEqual(['rewatch', 'comfort']);
    expect(rewatchEntry?.watchedDate).toBe('2024-03-01');
    expect(rewatchEntry?.loggedDate).toBe('2024-03-05');

    const alphaReview = library.reviews.find((review) => review.entryUri === 'https://boxd.it/d2');
    expect(alphaReview?.text).toBe('Loved it, again.\nSecond line');
    expect(alphaReview?.diaryEntryId).toBe(rewatchEntry?.id);

    const unmatchedReview = library.reviews.find((review) => review.entryUri === 'https://boxd.it/r1');
    expect(unmatchedReview?.diaryEntryId).toBeNull();
  });

  it('keeps undated films visible and never treats watchlist-only films as watched', () => {
    const deltaEntry = library.diaryEntries.find((entry) => entry.entryUri === 'https://boxd.it/d4');
    expect(deltaEntry?.watchedDate).toBeNull();
    expect(library.films.find((film) => film.title === 'Delta')?.ratingSource).toBe('diary.csv');

    const watchOnly = library.films.find((film) => film.title === 'Watch Only');
    expect(watchOnly?.watched).toBe(false);
    expect(watchOnly?.watchlist).toBe(true);
  });

  it('summarises the library honestly', () => {
    const summary = summarizeLibrary(library);
    expect(summary).toMatchObject({
      filmsWatched: 6,
      filmsWithDiary: 3,
      filmsWithDatedViewing: 2,
      undatedFilms: 4,
      diaryEntries: 4,
      rewatchEntries: 1,
      rewatchedFilms: 1,
      ratedFilms: 5,
      unratedFilms: 1,
      reviews: 2,
      reviewedFilms: 2,
      reviewsWithoutDiaryEntry: 1,
      likedFilms: 1,
      watchlistFilms: 1,
      years: [2024],
    });
    expect(summary.averageRating).toBeCloseTo(3.4, 5);
  });

  it('reports unrecognised files and recognised row counts', () => {
    expect(library.receipt.ignoredFiles).toEqual(['lists/sample.csv']);
    expect(library.receipt.recognizedFiles).toEqual([
      { name: 'watched.csv', rows: 4 },
      { name: 'ratings.csv', rows: 2 },
      { name: 'watchlist.csv', rows: 1 },
      { name: 'likes/films.csv', rows: 1 },
      { name: 'diary.csv', rows: 4 },
      { name: 'reviews.csv', rows: 2 },
    ]);
    expect(library.receipt.issues).toEqual([]);
  });
});

describe('import errors and row issues', () => {
  it('throws a readable error when a required file is missing', () => {
    expect(() => importLetterboxdZip(buildZip({ 'watched.csv': watchedCsv }))).toThrow(
      LetterboxdImportError,
    );
  });

  it('throws when the file is not a ZIP', () => {
    expect(() => importLetterboxdZip(strToU8('not a zip'))).toThrow(LetterboxdImportError);
  });

  it('skips invalid dates and ignores invalid ratings while reporting them', () => {
    const library = importLetterboxdZip(
      buildZip({
        'watched.csv':
          'Date,Name,Year,Letterboxd URI\n2024-01-01,Alpha,2020,https://boxd.it/f1\n',
        'ratings.csv':
          'Date,Name,Year,Letterboxd URI,Rating\n2024-01-02,Alpha,2020,https://boxd.it/f1,7\n',
        'diary.csv':
          'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n' +
          '2024-02-30,Alpha,2020,https://boxd.it/d1,4,,,2024-02-28\n' +
          '2024-03-01,Alpha,2020,https://boxd.it/d2,4,,,2023-02-29\n' +
          '2024-03-02,Alpha,2020,https://boxd.it/d3,4,,,not-a-date\n',
      }),
    );

    expect(library.diaryEntries).toHaveLength(2);
    expect(library.diaryEntries[0].watchedDate).toBeNull();
    expect(library.films.find((film) => film.title === 'Alpha')?.ratingHalfSteps).toBe(8);
    expect(library.receipt.issues.length).toBeGreaterThanOrEqual(3);
  });
});
