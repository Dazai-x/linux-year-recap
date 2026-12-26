// The server, against a real SQLite database.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { AN_HOUR, Door } from '../worker/door.js';
import worker from '../worker/index.js';
import { A_DAY, caller, GROUP, NEEDED, share } from '../worker/stats.js';

/** As much of Cloudflare's D1 as the server uses. */
function d1() {
  const sqlite = new DatabaseSync(':memory:');
  let writes = 0;
  const prepare = (sql) => {
    const make = (values) => ({
      run: async () => make(values).now(),
      bind: (...v) => make(v),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
      now: () => { writes += Number(sqlite.prepare(sql).run(...values).changes); },
    });
    return make([]);
  };
  // Like D1, a batch finishes before the next one starts
  const batch = async (list) => { sqlite.exec('BEGIN'); try { for (const s of list) s.now(); sqlite.exec('COMMIT'); } catch (e) { sqlite.exec('ROLLBACK'); throw e; } };
  return { prepare, batch, sqlite, writes: () => writes, rows: (sql) => sqlite.prepare(sql).all().map((r) => ({ ...r })) };
}
const doorway = (door) => ({ getByName: (name) => ({ fetch: async (url, init) => { assert.equal(name, 'door'); return door.fetch(new Request(url, init)); } }) });
const openDoor = () => doorway({ fetch: async () => new Response(null, { status: 204 }) });
/** The site without its limit, or with the real one: server(new Door()). */
const server = (door) => ({ DB: d1(), DOOR: door ? doorway(door) : openDoor() });
const SITE = 'https://recap.example';
const recap = (more = {}) => ({ distros: ['arch'], shells: ['zsh'], total: 13000, commands: { git: 1000, vim: 420 }, ...more });
const post = (env, body = recap(), headers = {}) => worker.fetch(new Request(`${SITE}/api/share`, {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { origin: SITE, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers },
}), env);
const get = async (env) => (await worker.fetch(new Request(`${SITE}/api/stats`), env)).json();

test('it keeps totals and nothing about one recap', async () => {
  const env = server();
  assert.equal((await post(env)).status, 200);
  assert.equal((await post(env, recap({ distros: ['arch', 'kali'], total: 2000, commands: { git: 500 } }))).status, 200);
  const rows = env.DB.rows("SELECT kind, name, people, uses FROM totals WHERE kind <> 'day'");
  assert.deepEqual(rows, [
    { kind: 'all', name: 'recaps', people: 2, uses: 15000 },
    { kind: 'command', name: 'git', people: 2, uses: 1500 }, { kind: 'command', name: 'vim', people: 1, uses: 420 },
    { kind: 'distro', name: 'arch', people: 2, uses: 0 }, { kind: 'distro', name: 'kali', people: 1, uses: 0 },
    { kind: 'shell', name: 'zsh', people: 2, uses: 0 },
  ]);
});

test('one address gets ten an hour, and is never stored', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const env = server(new Door());
  // All at once, like a script would
  const answers = (await Promise.all(Array.from({ length: 40 }, () => post(env)))).map((a) => a.status).sort();
  assert.deepEqual(answers, [...Array(AN_HOUR).fill(200), ...Array(40 - AN_HOUR).fill(429)]);
  assert.equal((await post(env, recap(), { 'cf-connecting-ip': '198.51.100.9' })).status, 200);
  const everything = JSON.stringify(env.DB.rows("SELECT name FROM sqlite_master WHERE type = 'table'").flatMap(({ name }) => env.DB.rows(`SELECT * FROM ${name}`)));
  assert.doesNotMatch(everything, /203\.0|198\.51/);
});

test('the door forgets an address after an hour, and not before', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const door = new Door();
  const knock = async (who = '203.0.113.7') => (await door.fetch(new Request('https://door/', { method: 'POST', body: who }))).status;
  const wait = (minutes) => { for (let i = 0; i < minutes; i++) t.mock.timers.tick(6e4); };
  for (let i = 0; i < AN_HOUR / 2; i++) assert.equal(await knock(), 204);
  wait(30);
  for (let i = 0; i < AN_HOUR / 2; i++) assert.equal(await knock(), 204);
  assert.equal(await knock(), 429);
  wait(29);
  assert.equal(await knock(), 429, 'still within the hour');
  wait(1);
  for (let i = 0; i < AN_HOUR / 2; i++) assert.equal(await knock(), 204, 'the first half is an hour old');
  assert.equal(await knock(), 429, 'the second half is not');
});

test('the door is awake while it remembers someone, and rests when it does not', async (t) => {
  let waiting = 0;
  t.mock.method(globalThis, 'setTimeout', (run) => { waiting++; next = run; });
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  let next;
  const door = new Door();
  const knock = (who) => door.fetch(new Request('https://door/', { method: 'POST', body: who }));
  await knock('a');
  await knock('b');
  assert.equal(waiting, 1, 'one timer is enough for everyone');
  let minutes = 0;
  while (next) { const run = next; next = null; t.mock.timers.setTime(1e12 + ++minutes * 6e4); run(); }
  assert.equal(minutes, 60, 'the last timer runs when the hour is over');
  await knock('a');
  assert.ok(next, 'and it starts again with the next visitor');
});

test('one address can fill only a small part of the day', () => assert.ok(AN_HOUR * 24 < A_DAY * 0.15));

test('one IPv6 customer counts as one', () => {
  assert.equal(caller('2001:db8:1:2:aaaa::1'), caller('2001:db8:1:2:ffff:1:2:3'));
  assert.notEqual(caller('2001:db8:1:2::1'), caller('2001:db8:1:3::1'));
  assert.deepEqual([caller('2001:db8::1'), caller('::1'), caller('203.0.113.7'), caller(null)], ['2001:db8:0:0', ':0:0:0', '203.0.113.7', 'unknown']);
});

test('bad requests are refused and change nothing', async () => {
  const env = server();
  const cases = [
    [400, 'not json'], [400, ''], [400, recap({ user: 'alice' })], [400, recap({ total: 12714 })], [400, recap({ commands: { mysql: 10 } })],
    [413, JSON.stringify(recap()) + ' '.repeat(5000)],
    [403, recap(), { origin: 'https://evil.example' }], [403, recap(), { origin: 'null' }], [415, recap(), { 'content-type': 'text/plain' }],
  ];
  for (const [status, body, headers] of cases) {
    const answer = await post(env, body, headers);
    assert.equal(answer.status, status, JSON.stringify(body).slice(0, 80));
    assert.ok((await answer.json()).error);
  }
  assert.equal(env.DB.writes(), 0);
  // A body without a stated length can't get around the limit either
  let sent = 0;
  const endless = new ReadableStream({ pull(c) { sent++; c.enqueue(new TextEncoder().encode(' '.repeat(1024))); } });
  const answer = await worker.fetch(new Request(`${SITE}/api/share`, { method: 'POST', body: endless, duplex: 'half', headers: { origin: SITE, 'content-type': 'application/json' } }), env);
  assert.equal(answer.status, 413);
  assert.ok(sent < 9, `read ${sent} KB`);
});

test('there is no page before the tenth recap', async () => {
  const env = server();
  assert.deepEqual({ ...(await get(env)), year: 0 }, { year: 0, page: null, have: 0, need: NEEDED });
  for (let i = 1; i < NEEDED; i++) await post(env);
  assert.deepEqual({ ...(await get(env)), year: 0 }, { year: 0, page: null, have: NEEDED - 1, need: NEEDED });
  await post(env);
  const { page } = await get(env);
  assert.deepEqual(page, { recaps: 10, commands: 130000, distros: [['arch', 10]], shells: [['zsh', 10]], used: [['git', 10, 10000], ['vim', 10, 4200]] });
});

test('small groups stay hidden', async () => {
  const env = server();
  for (let i = 0; i < 15; i++) await post(env, recap(i < GROUP - 1 ? { distros: ['gentoo'], commands: { emacs: 90 } } : i < 9 ? { distros: ['void'] } : {}));
  const text = JSON.stringify((await get(env)).page);
  assert.match(text, /"void",5/);
  assert.doesNotMatch(text, /gentoo|emacs/);
});

test('nobody can subtract two pages to find one recap', async () => {
  const env = server();
  let last = null;
  const steps = [];
  for (let i = 1; i <= 40; i++) {
    await post(env, recap({ distros: [i % 2 ? 'arch' : 'debian'] }));
    const { page } = await get(env);
    if (page && page.recaps !== last?.recaps) { steps.push(page.recaps); if (last) assert.ok(page.recaps - last.recaps >= GROUP); }
    last = page;
  }
  assert.deepEqual(steps, [10, 15, 20, 25, 30, 35, 40]);
});

test('the day has a maximum, and the next day starts again', async () => {
  const env = server();
  const at = (now) => share(new Request(`${SITE}/api/share`, { method: 'POST', body: JSON.stringify(recap()), headers: { origin: SITE, 'content-type': 'application/json' } }), env, new Date(now));
  await at('2026-12-26T10:00Z');
  env.DB.sqlite.exec(`UPDATE totals SET people = ${A_DAY - 1} WHERE kind = 'day'`);
  assert.equal((await at('2026-12-26T11:00Z'))[0], 200);
  const before = env.DB.writes();
  assert.deepEqual(await at('2026-12-26T23:59Z'), [503, { error: 'full' }]);
  assert.equal(env.DB.writes(), before, 'a full day costs no writes');
  assert.equal((await at('2026-12-27T00:01Z'))[0], 200);
  assert.deepEqual(env.DB.rows("SELECT people FROM totals WHERE kind = 'day'"), [{ people: 1 }]);
});

test('each season has its own totals', async () => {
  const env = server();
  const at = (now) => share(new Request(`${SITE}/api/share`, { method: 'POST', body: JSON.stringify(recap()), headers: { origin: SITE, 'content-type': 'application/json' } }), env, new Date(now));
  for (const now of ['2026-12-31T23:00Z', '2027-01-10T10:00Z', '2027-03-01T10:00Z']) await at(now);
  assert.deepEqual(env.DB.rows("SELECT year, people FROM totals WHERE kind = 'all' ORDER BY year"), [{ year: 2026, people: 2 }, { year: 2027, people: 1 }]);
});

test('a full day fits in the free plan', () => assert.ok(A_DAY * (1 + 1 + 3 + 3 + 50) <= 100000));

test('without a database it says so, and does not say why', async () => {
  const broken = { getByName: () => ({ fetch: async () => new Response(null, { status: 500 }) }) };
  for (const env of [{}, { DOOR: openDoor() }, { DOOR: openDoor(), DB: { batch: async () => { throw new Error('secret detail'); }, prepare: () => ({}) } }]) {
    for (const answer of [await post(env), await worker.fetch(new Request(`${SITE}/api/stats`), env)]) {
      assert.equal(answer.status, 503);
      assert.deepEqual(await answer.json(), { error: 'down' });
      assert.equal(answer.headers.get('cache-control'), 'no-store');
    }
  }
  const env = { DB: d1(), DOOR: broken };
  assert.equal((await post(env)).status, 503, 'without the limit nobody gets in');
  assert.equal(env.DB.writes(), 0);
});

test('other addresses and methods lead nowhere', async () => {
  const status = async (path, method) => (await worker.fetch(new Request(SITE + path, { method }), server())).status;
  assert.equal(await status('/api/', 'GET'), 404);
  assert.equal(await status('/api/constructor', 'GET'), 404);
  assert.equal(await status('/api/share', 'GET'), 405);
  assert.equal(await status('/api/stats', 'DELETE'), 405);
});
