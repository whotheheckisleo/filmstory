import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const ALLOWED_PATH = /^\/3\/(configuration|search\/(movie|tv|multi)|movie\/\d+(\/alternative_titles)?|tv\/\d+)$/;

function tmdbDevProxy(apiKey: string): Plugin {
  return {
    name: 'filmstory-tmdb-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/tmdb', async (req, res) => {
        const sendJson = (status: number, message: string) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ status_message: message }));
        };

        if (req.method !== 'GET') {
          sendJson(405, 'Method not allowed.');
          return;
        }

        const key = apiKey.trim();
        if (!key) {
          sendJson(503, 'TMDb proxy is not configured. Add TMDB_API_KEY to .env.local.');
          return;
        }

        const raw = req.url ?? '';
        const path = raw.replace(/^\/api\/tmdb/, '').split('?')[0];
        if (!ALLOWED_PATH.test(path)) {
          sendJson(404, 'Not found.');
          return;
        }

        try {
          const incoming = new URL(raw, 'http://localhost');
          const target = new URL(`https://api.themoviedb.org${path}`);
          incoming.searchParams.forEach((value, name) => {
            if (name !== 'api_key') target.searchParams.set(name, value);
          });

          const headers: Record<string, string> = { Accept: 'application/json' };
          const bearer = key.startsWith('eyJ') || key.split('.').length === 3;
          if (bearer) headers.Authorization = `Bearer ${key}`;
          else target.searchParams.set('api_key', key);

          const upstream = await fetch(target, { headers });
          const body = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json');
          res.setHeader('Cache-Control', upstream.ok ? 'public, max-age=300' : 'no-store');
          res.end(body);
        } catch {
          sendJson(502, 'Could not reach TMDb.');
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tmdbDevProxy(env.TMDB_API_KEY ?? '')],
    base: './',
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
