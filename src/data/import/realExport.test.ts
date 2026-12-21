import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { importLetterboxdZip } from './parseExport';
import { summarizeLibrary } from '../stats/summary';

const zipPath = process.env.LETTERBOXD_ZIP;

describe.skipIf(!zipPath)('real Letterboxd export (local verification)', () => {
  it('parses with no row issues and reconciles every count', async () => {
    const data = new Uint8Array(await readFile(zipPath as string));
    const library = importLetterboxdZip(data);
    const summary = summarizeLibrary(library);

    expect(library.receipt.issues).toEqual([]);
    expect(summary.ratedFilms + summary.unratedFilms).toBe(summary.filmsWatched);
    expect(summary.filmsWithDatedViewing + summary.undatedFilms).toBe(summary.filmsWatched);
    expect(summary.filmsWithDiary).toBeLessThanOrEqual(summary.filmsWatched);
    expect(summary.years).toEqual([...summary.years].sort((a, b) => a - b));
    expect(summary.watchlistFilms).toBe(
      library.films.filter((film) => film.watchlist && !film.watched).length,
    );
    expect(
      library.diaryEntries.every((entry) =>
        library.films.some((film) => film.id === entry.filmId && film.watched),
      ),
    ).toBe(true);
    expect(
      library.reviews.every((review) => {
        if (!review.diaryEntryId) return true;
        return library.diaryEntries.some((entry) => entry.id === review.diaryEntryId);
      }),
    ).toBe(true);

    if (process.env.LETTERBOXD_LOG === '1') {
      console.info('Real export summary', summary);
      console.info(
        'Recognised files',
        library.receipt.recognizedFiles,
        'Ignored',
        library.receipt.ignoredFiles.length,
      );
    }
  });
});
