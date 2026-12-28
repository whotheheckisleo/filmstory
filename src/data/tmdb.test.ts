import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TmdbMetadata } from './types';
import {
  alternativeTitleMatches,
  buildTmdbMetadata,
  buildTmdbMetadataFromTv,
  fetchCastCharactersForMetadata,
  matchTmdbFilm,
  matchTmdbTv,
  posterUrl,
  resolveTmdbMetadata,
  type TmdbMovieDetails,
  type TmdbSearchResult,
} from './tmdb';

const baseResult = (overrides: Partial<TmdbSearchResult> = {}): TmdbSearchResult => ({
  id: 1,
  title: 'Parasite',
  original_title: '기생충',
  release_date: '2019-05-30',
  poster_path: '/parasite.jpg',
  popularity: 50,
  original_language: 'ko',
  ...overrides,
});

describe('matchTmdbFilm', () => {
  it('accepts an exact title and year match over unrelated results', () => {
    const match = matchTmdbFilm(
      { title: 'Parasite', year: 2019 },
      [baseResult({ id: 9, title: 'Unrelated', release_date: '2019-01-01' }), baseResult()],
    );
    expect(match?.id).toBe(1);
  });

  it('accepts a one-year release difference but rejects a large gap', () => {
    expect(
      matchTmdbFilm({ title: 'Parasite', year: 2019 }, [baseResult({ release_date: '2020-02-01' })])
        ?.id,
    ).toBe(1);
    expect(
      matchTmdbFilm({ title: 'Parasite', year: 2019 }, [baseResult({ release_date: '1990-02-01' })]),
    ).toBeNull();
  });

  it('prefers the popular release with artwork over an obscure same-title same-year entry', () => {
    const match = matchTmdbFilm(
      { title: 'Obsession', year: 2025 },
      [
        baseResult({
          id: 1436161,
          title: 'Obsession',
          original_title: 'Obsession',
          release_date: '2025-03-28',
          poster_path: null,
          popularity: 1.1,
          vote_count: 1,
        }),
        baseResult({
          id: 1339713,
          title: 'Obsession',
          original_title: 'Obsession',
          release_date: '2026-05-13',
          poster_path: '/obsession.jpg',
          popularity: 54.8,
          vote_count: 7067,
        }),
      ],
    );
    expect(match?.id).toBe(1339713);
  });

  it('prefers the feature film over a same-title one-vote short from the same year', () => {
    const match = matchTmdbFilm(
      { title: 'Matchbox', year: 2002 },
      [
        baseResult({
          id: 946940,
          title: 'Matchbox',
          original_title: 'Matchbox',
          release_date: '2002-02-24',
          poster_path: '/short.jpg',
          popularity: 0.13,
          vote_count: 1,
        }),
        baseResult({
          id: 47106,
          title: 'Matchbox',
          original_title: 'Σπιρτόκουτο',
          release_date: '2003-03-14',
          poster_path: '/greek.jpg',
          popularity: 0.41,
          vote_count: 44,
        }),
      ],
    );
    expect(match?.id).toBe(47106);
  });

  it('matches common spelling variants', () => {
    expect(
      matchTmdbFilm(
        { title: 'Three Colours: Blue', year: 1993 },
        [baseResult({ title: 'Three Colors: Blue', release_date: '1993-09-08' })],
      )?.id,
    ).toBe(1);
  });

  it('uses original_title and rejects fuzzy-only matches', () => {
    expect(
      matchTmdbFilm(
        { title: 'Parasite', year: 2019 },
        [baseResult({ title: 'Parasite: The Remake', release_date: '2019-01-01' })],
      ),
    ).toBeNull();
    expect(
      matchTmdbFilm(
        { title: '기생충', year: 2019 },
        [baseResult({ title: 'Some English Title', release_date: '2019-05-30' })],
      )?.id,
    ).toBe(1);
  });
});

describe('fallback matching', () => {
  it('recognises an alternative title such as Nausicaä of the Valley of the Wind', () => {
    expect(
      alternativeTitleMatches('Nausicaä of the Valley of the Wind', [
        { title: 'Warriors of the Wind' },
        { title: 'Nausicaä of the Valley of the Wind' },
      ]),
    ).toBe(true);
    expect(alternativeTitleMatches('Nausicaä of the Valley of the Wind', [{ title: 'Kaze no Tani' }])).toBe(false);
  });

  it('matches a TV entry and maps its poster and credits', () => {
    const match = matchTmdbTv(
      { title: 'jeen-yuhs: A Kanye Trilogy', year: 2022 },
      [
        {
          id: 155094,
          name: 'jeen-yuhs: A Kanye Trilogy',
          first_air_date: '2022-02-16',
          poster_path: '/jeen.jpg',
          vote_count: 25,
        },
      ],
    );
    expect(match?.id).toBe(155094);
    const metadata = buildTmdbMetadataFromTv(match!, {
      id: 155094,
      name: 'jeen-yuhs: A Kanye Trilogy',
      first_air_date: '2022-02-16',
      poster_path: '/jeen.jpg',
      genres: [{ id: 99, name: 'Documentary' }],
      production_countries: [{ name: 'United States' }],
      spoken_languages: [{ english_name: 'English' }],
      created_by: [{ name: 'Coodie Simmons' }, { name: 'Chike Ozah' }],
      credits: {
        cast: [{ name: 'Kanye West', order: 0, character: 'Self (archive footage)' }],
        crew: [],
      },
    });
    expect(metadata).toMatchObject({
      title: 'jeen-yuhs: A Kanye Trilogy',
      posterPath: '/jeen.jpg',
      directors: ['Coodie Simmons', 'Chike Ozah'],
      genres: ['Documentary'],
      countries: ['United States'],
      languages: ['English'],
      castCharacters: { 'Kanye West': 'Self (archive footage)' },
      mediaType: 'tv',
      matchVersion: 6,
    });
  });
});

const requestUrl = (input: string | URL | Request): URL =>
  new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const baseMetadata = (overrides: Partial<TmdbMetadata> = {}): TmdbMetadata => ({
  tmdbId: 1,
  title: 'Parasite',
  releaseDate: '2019-05-30',
  posterPath: '/parasite.jpg',
  backdropPath: null,
  runtime: 133,
  genres: ['Thriller', 'Drama'],
  directors: ['Bong Joon-ho'],
  cast: ['Song Kang-ho', 'Choi Woo-shik'],
  countries: ['South Korea'],
  languages: ['Korean'],
  originalLanguage: 'ko',
  popularity: 50,
  voteAverage: 8.5,
  voteCount: 18000,
  matchedTitle: 'Parasite',
  matchedYear: 2019,
  matchVersion: 6,
  ...overrides,
});

describe('resolveTmdbMetadata', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('searches by release year first so a common title like House is found', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = requestUrl(input);
        calls.push(`${url.pathname}?${url.searchParams.toString()}`);
        if (url.pathname.endsWith('/3/search/movie')) {
          if (url.searchParams.get('year') === '1977') {
            return jsonResponse({
              results: [
                {
                  id: 25623,
                  title: 'House',
                  original_title: 'ハウス',
                  release_date: '1977-08-26',
                  poster_path: '/house.jpg',
                  vote_count: 888,
                  popularity: 4.05,
                },
              ],
            });
          }
          return jsonResponse({ results: [] });
        }
        if (url.pathname.endsWith('/3/movie/25623')) {
          return jsonResponse({
            id: 25623,
            title: 'House',
            release_date: '1977-08-26',
            runtime: 88,
            genres: [{ id: 1, name: 'Horror' }],
            credits: { cast: [], crew: [] },
          });
        }
        throw new Error(`Unexpected request ${url}`);
      }),
    );

    const metadata = await resolveTmdbMetadata({ title: 'House', year: 1977 });
    expect(metadata).toMatchObject({ tmdbId: 25623, title: 'House', runtime: 88 });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('/3/search/movie');
    expect(calls[0]).toContain('year=1977');
    expect(calls[1]).toContain('/3/movie/25623');
  });

  it('falls back to an unfiltered search when the year-filtered results do not match', async () => {
    const searchYears: Array<string | null> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = requestUrl(input);
        if (url.pathname.endsWith('/3/search/movie')) {
          const year = url.searchParams.get('year');
          searchYears.push(year);
          if (year === '2019') return jsonResponse({ results: [] });
          return jsonResponse({
            results: [
              {
                id: 1,
                title: 'Parasite',
                original_title: '기생충',
                release_date: '2019-05-30',
                poster_path: '/parasite.jpg',
                vote_count: 18000,
              },
            ],
          });
        }
        if (url.pathname.endsWith('/3/movie/1')) {
          return jsonResponse({
            id: 1,
            title: 'Parasite',
            release_date: '2019-05-30',
            credits: { cast: [], crew: [] },
          });
        }
        throw new Error(`Unexpected request ${url}`);
      }),
    );

    const metadata = await resolveTmdbMetadata({ title: 'Parasite', year: 2019 });
    expect(metadata?.tmdbId).toBe(1);
    expect(searchYears).toEqual(['2019', null]);
  });
});

describe('fetchCastCharactersForMetadata', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns cached cast characters without a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const cached = { 'Song Kang-ho': 'Kim Ki-taek' };
    const result = await fetchCastCharactersForMetadata(
      baseMetadata({ castCharacters: cached }),
    );
    expect(result).toBe(cached);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes legacy movie metadata from the movie endpoint', async () => {
    const paths: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = requestUrl(input);
        paths.push(url.pathname);
        if (url.pathname.endsWith('/3/movie/1')) {
          return jsonResponse({
            id: 1,
            title: 'Parasite',
            original_title: '기생충',
            release_date: '2019-05-30',
            credits: {
              cast: [
                { name: 'Song Kang-ho', order: 0, character: 'Kim Ki-taek' },
                { name: 'Choi Woo-shik', order: 1, character: 'Kim Ki-woo' },
              ],
              crew: [],
            },
          });
        }
        throw new Error(`Unexpected request ${url}`);
      }),
    );

    const result = await fetchCastCharactersForMetadata(baseMetadata());
    expect(result).toEqual({
      'Song Kang-ho': 'Kim Ki-taek',
      'Choi Woo-shik': 'Kim Ki-woo',
    });
    expect(paths).toEqual(['/api/tmdb/3/movie/1']);
  });

  it('falls back to the TV endpoint for legacy TV metadata', async () => {
    const paths: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = requestUrl(input);
        paths.push(url.pathname);
        if (url.pathname.endsWith('/3/movie/155094')) {
          return new Response('', { status: 404 });
        }
        if (url.pathname.endsWith('/3/tv/155094')) {
          return jsonResponse({
            id: 155094,
            name: 'jeen-yuhs: A Kanye Trilogy',
            first_air_date: '2022-02-16',
            credits: {
              cast: [
                { name: 'Ye', order: 0, character: 'Self (archive footage)' },
                { name: 'Coodie Simmons', order: 1, character: 'Self - Narrator (voice)' },
              ],
              crew: [],
            },
          });
        }
        throw new Error(`Unexpected request ${url}`);
      }),
    );

    const result = await fetchCastCharactersForMetadata(
      baseMetadata({
        tmdbId: 155094,
        title: 'jeen-yuhs: A Kanye Trilogy',
        matchedTitle: 'jeen-yuhs: A Kanye Trilogy',
        cast: ['Ye', 'Coodie Simmons'],
      }),
    );
    expect(result).toEqual({
      Ye: 'Self (archive footage)',
      'Coodie Simmons': 'Self - Narrator (voice)',
    });
    expect(paths).toEqual(['/api/tmdb/3/movie/155094', '/api/tmdb/3/tv/155094']);
  });
});

describe('buildTmdbMetadata', () => {
  it('maps credits, places and artwork into the stored shape', () => {
    const details: TmdbMovieDetails = {
      id: 1,
      title: 'Parasite',
      release_date: '2019-05-30',
      poster_path: '/parasite.jpg',
      runtime: 133,
      genres: [
        { id: 1, name: 'Thriller' },
        { id: 2, name: 'Drama' },
      ],
      production_countries: [{ name: 'South Korea' }, { name: 'South Korea' }],
      production_companies: [{ name: 'Barunson E&A' }],
      spoken_languages: [{ english_name: 'Korean', name: '한국어' }],
      original_language: 'ko',
      popularity: 55,
      vote_average: 8.5,
      vote_count: 18000,
      credits: {
        crew: [
          { name: 'Bong Joon-ho', job: 'Director' },
          { name: 'Someone Else', job: 'Writer' },
          { name: 'Composer Name', job: 'Original Music Composer' },
          { name: 'DP Name', job: 'Director of Photography' },
        ],
        cast: [
          { name: 'Song Kang-ho', order: 0, character: 'Kim Ki-taek' },
          { name: 'Choi Woo-shik', order: 1, character: 'Kim Ki-woo' },
        ],
      },
    };

    const metadata = buildTmdbMetadata(baseResult(), details);
    expect(metadata).toMatchObject({
      tmdbId: 1,
      title: 'Parasite',
      runtime: 133,
      genres: ['Thriller', 'Drama'],
      directors: ['Bong Joon-ho'],
      writers: ['Someone Else'],
      composers: ['Composer Name'],
      cinematographers: ['DP Name'],
      studios: ['Barunson E&A'],
      cast: ['Song Kang-ho', 'Choi Woo-shik'],
      castCharacters: { 'Song Kang-ho': 'Kim Ki-taek', 'Choi Woo-shik': 'Kim Ki-woo' },
      mediaType: 'movie',
      countries: ['South Korea'],
      languages: ['Korean'],
      posterPath: '/parasite.jpg',
    });
    expect(posterUrl(metadata.posterPath)).toBe('https://image.tmdb.org/t/p/w342/parasite.jpg');
    expect(posterUrl(null)).toBeNull();
  });

  it('keeps the full billed cast instead of cutting off after ten names', () => {
    const cast = Array.from({ length: 14 }, (_, index) => ({ name: `Actor ${index + 1}`, order: index }));
    const details: TmdbMovieDetails = {
      id: 2,
      title: 'Ensemble',
      release_date: '2023-06-23',
      credits: { cast, crew: [] },
    };
    const metadata = buildTmdbMetadata(baseResult(), details);
    expect(metadata.cast).toHaveLength(14);
    expect(metadata.cast[13]).toBe('Actor 14');
  });
});
