/**
 * A stand-in for the catalogue's internal API, for the accounts' own end-to-end tests, which the built server is told
 * of by `CATALOGUE_URL`: it deletes a user's catalogue data as the accounts ask, as a profile is deleted, with the key
 * it is given, and keeps what it was asked.
 *
 * - `POST /internal/v1/delete-user`, with the key in `X-Internal-Key`, records the user, and says it deleted nothing;
 * - `GET /deleted` gives the users it was asked to delete, in order;
 * - `GET /unreachable` has it refuse the next request, as a catalogue that could not be reached, so that the profile is
 *   kept.
 *
 * Run by Playwright beside the server (playwright.config.ts). Plain Node, its types stripped as it runs.
 */
import { createServer } from 'node:http';

const port = Number(process.env.FAKE_CATALOGUE_PORT ?? 4278);
/** The key the accounts call it with (their `CATALOGUE_KEY`). */
const key = process.env.CATALOGUE_KEY ?? '';

const deleted: string[] = [];
let refuseNext = false;

createServer((request, response) => {
  const send = (status: number, body: unknown) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body));
  };
  const path = request.url ?? '/';
  if (request.method === 'GET' && path === '/healthz') send(200, { ok: true });
  else if (request.method === 'GET' && path === '/deleted') send(200, deleted);
  else if (request.method === 'GET' && path === '/unreachable') {
    refuseNext = true;
    send(200, { refusing: 'next' });
  } else if (request.method !== 'POST' || path !== '/internal/v1/delete-user') send(404, { error: 'not-found' });
  else if (request.headers['x-internal-key'] !== key) send(401, { error: 'unauthorised' });
  else if (refuseNext) {
    refuseNext = false;
    send(503, { error: 'unavailable' });
  } else {
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on('end', () => {
      const { userId } = JSON.parse(body) as { userId: string };
      deleted.push(userId);
      send(200, { savedFilters: 0, projects: 0, stars: 0, favourites: 0 });
    });
  }
}).listen(port, '127.0.0.1');
