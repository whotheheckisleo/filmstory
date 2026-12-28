export interface NocturneStartOptions {
  loadFilmCastCharacters?: (filmId: string) => Promise<Record<string, string> | null>;
}

export function startNocturneApp(D: unknown, options?: NocturneStartOptions): unknown;
