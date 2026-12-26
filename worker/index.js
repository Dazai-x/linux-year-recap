// The whole server: two addresses for the public statistics. Every other file
// is served by Cloudflare directly and never comes past here.
import { read, share } from './stats.js';

export { Door } from './door.js';

const ROUTES = { '/api/share': { POST: share }, '/api/stats': { GET: read } };

export default {
  async fetch(request, env) {
    const route = ROUTES[new URL(request.url).pathname];
    const handle = route?.[request.method];
    let result = route ? [405, { error: 'method' }] : [404, { error: 'missing' }];
    if (handle) {
      try {
        result = await handle(request, env, new Date());
      } catch {
        result = [503, { error: 'down' }]; // no log on purpose, not even of the error
      }
    }
    const [status, body] = result;
    return Response.json(body, {
      status,
      headers: {
        'Cache-Control': status === 200 && request.method === 'GET' ? 'public, max-age=60' : 'no-store',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
