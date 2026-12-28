export type IsoDate = string;

export type RatingSource = 'ratings.csv' | 'diary.csv' | 'reviews.csv';

export interface Film {
  id: string;
  title: string;
  year: number | null;
  filmUri: string | null;
  watched: boolean;
  markedWatchedDate: IsoDate | null;
  ratingHalfSteps: number | null;
  ratingDate: IsoDate | null;
  ratingSource: RatingSource | null;
  liked: boolean;
  likedDate: IsoDate | null;
  watchlist: boolean;
  watchlistDate: IsoDate | null;
}

export interface DiaryEntry {
  id: string;
  filmId: string;
  entryUri: string | null;
  loggedDate: IsoDate;
  watchedDate: IsoDate | null;
  ratingHalfSteps: number | null;
  rewatch: boolean;
  tags: string[];
  sourceRow: number;
}

export interface Review {
  id: string;
  filmId: string;
  entryUri: string | null;
  loggedDate: IsoDate;
  watchedDate: IsoDate | null;
  ratingHalfSteps: number | null;
  rewatch: boolean;
  tags: string[];
  text: string;
  diaryEntryId: string | null;
  sourceRow: number;
}

export interface ImportIssue {
  file: string;
  row: number;
  message: string;
}

export interface FileReceipt {
  name: string;
  rows: number;
}

export interface ImportReceipt {
  importedAt: string;
  recognizedFiles: FileReceipt[];
  ignoredFiles: string[];
  issues: ImportIssue[];
}

export interface TmdbMetadata {
  tmdbId: number;
  title: string;
  releaseDate: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  runtime: number | null;
  genres: string[];
  directors: string[];
  cast: string[];
  /** Actor name to character name, from TMDb cast credits. Missing on older cached metadata. */
  castCharacters?: Record<string, string>;
  mediaType?: 'movie' | 'tv';
  countries: string[];
  languages: string[];
  writers?: string[];
  composers?: string[];
  cinematographers?: string[];
  studios?: string[];
  personImages?: Record<string, string | null>;
  originalLanguage: string | null;
  popularity: number | null;
  voteAverage: number | null;
  voteCount: number | null;
  matchedTitle: string;
  matchedYear: number | null;
  matchVersion?: number;
}

export interface Profile {
  username: string;
  givenName: string;
  familyName: string;
  displayName: string;
  location: string;
  bio: string;
  pronouns: string;
  joinedDate: IsoDate | null;
  favoriteFilmIds: string[];
}

export interface Library {
  schemaVersion: 1;
  films: Film[];
  diaryEntries: DiaryEntry[];
  reviews: Review[];
  receipt: ImportReceipt;
  tmdbByFilm?: Record<string, TmdbMetadata>;
  /** Film ids definitively not found on TMDb, mapped to the match version that tried them. */
  tmdbMisses?: Record<string, number>;
  profile?: Profile;
}
