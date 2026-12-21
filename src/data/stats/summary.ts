import type { Library } from '../types';

export interface LibrarySummary {
  filmsWatched: number;
  filmsWithDiary: number;
  filmsWithDatedViewing: number;
  undatedFilms: number;
  diaryEntries: number;
  rewatchEntries: number;
  rewatchedFilms: number;
  ratedFilms: number;
  unratedFilms: number;
  averageRating: number | null;
  reviews: number;
  reviewedFilms: number;
  reviewsWithoutDiaryEntry: number;
  likedFilms: number;
  watchlistFilms: number;
  years: number[];
}

export function summarizeLibrary(library: Library): LibrarySummary {
  const watched = library.films.filter((film) => film.watched);
  const rated = watched.filter((film) => film.ratingHalfSteps !== null);

  const filmsWithDiaryIds = new Set(library.diaryEntries.map((entry) => entry.filmId));
  const datedViewingIds = new Set(
    library.diaryEntries
      .filter((entry) => entry.watchedDate !== null)
      .map((entry) => entry.filmId),
  );
  const rewatchFilmIds = new Set(
    library.diaryEntries.filter((entry) => entry.rewatch).map((entry) => entry.filmId),
  );
  const reviewedFilmIds = new Set(library.reviews.map((review) => review.filmId));
  const years = [
    ...new Set(
      library.diaryEntries
        .map((entry) => entry.watchedDate)
        .filter((date): date is string => date !== null)
        .map((date) => Number(date.slice(0, 4))),
    ),
  ].sort((a, b) => a - b);

  let ratingSum = 0;
  for (const film of rated) ratingSum += film.ratingHalfSteps ?? 0;

  return {
    filmsWatched: watched.length,
    filmsWithDiary: [...filmsWithDiaryIds].filter((id) =>
      watched.some((film) => film.id === id),
    ).length,
    filmsWithDatedViewing: [...datedViewingIds].filter((id) =>
      watched.some((film) => film.id === id),
    ).length,
    undatedFilms: watched.filter((film) => !datedViewingIds.has(film.id)).length,
    diaryEntries: library.diaryEntries.length,
    rewatchEntries: library.diaryEntries.filter((entry) => entry.rewatch).length,
    rewatchedFilms: rewatchFilmIds.size,
    ratedFilms: rated.length,
    unratedFilms: watched.length - rated.length,
    averageRating: rated.length > 0 ? ratingSum / rated.length / 2 : null,
    reviews: library.reviews.length,
    reviewedFilms: reviewedFilmIds.size,
    reviewsWithoutDiaryEntry: library.reviews.filter((review) => review.diaryEntryId === null).length,
    likedFilms: watched.filter((film) => film.liked).length,
    watchlistFilms: library.films.filter((film) => film.watchlist && !film.watched).length,
    years,
  };
}
