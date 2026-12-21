interface Env {
  TMDB_API_KEY: string;
  ALLOWED_ORIGINS?: string;
}

const DEFAULT_ORIGINS = [
  'https://whotheheckisleo.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
].join(',');

const ALLOWED_PATH = /^\/3\/(configuration|search\/(movie|tv|multi)|movie\/\d+(\/alternative_titles)?|tv\/\d+)$/;

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin ?? '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    Vary: 'Origin',
  };
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS)
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);

    if (request.method === 'OPTIONS') {
      if (origin && !allowed.includes(origin)) return jsonResponse({ message: 'Origin not allowed.' }, 403, origin);
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'GET') {
      return jsonResponse({ message: 'Method not allowed.' }, 405, origin);
    }

    if (!origin || !allowed.includes(origin)) {
      return jsonResponse({ message: 'Origin not allowed.' }, 403, origin);
    }

    const key = env.TMDB_API_KEY?.trim();
    if (!key) {
      return jsonResponse({ message: 'TMDb is not configured on the server.' }, 503, origin);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/tmdb/, '');
    if (!ALLOWED_PATH.test(path)) {
      return jsonResponse({ message: 'Not found.' }, 404, origin);
    }

    const target = new URL(`https://api.themoviedb.org${path}`);
    url.searchParams.forEach((value, name) => {
      if (name !== 'api_key') target.searchParams.set(name, value);
    });

    const headers = new Headers({ Accept: 'application/json' });
    const bearer = key.startsWith('eyJ') || key.split('.').length === 3;
    if (bearer) headers.set('Authorization', `Bearer ${key}`);
    else target.searchParams.set('api_key', key);

    let upstream: Response;
    try {
      upstream = await fetch(target.toString(), { headers });
    } catch {
      return jsonResponse({ message: 'Could not reach TMDb.' }, 502, origin);
    }

    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        ...corsHeaders(origin),
        'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
        'Cache-Control': upstream.ok ? 'public, max-age=300' : 'no-store',
      },
    });
  },
};
