// The server, against a real SQLite database.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../worker/index.js';
import { A_DAY, caller, GROUP, NEEDED, share } from '../worker/stats.js';

/** As much of Cloudflare's D1 as the server uses. */
function d1() {
  const sqlite = new DatabaseSync(':memory:');
  let writes = 0;
  const prepare = (sql) => {
    const make = (values) => ({
      bind: (...v) => make(v),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
      run: async () => { writes += Number(sqlite.prepare(sql).run(...values).changes); },
    });
    return make([]);
  };
  const batch = async (list) => { sqlite.exec('BEGIN'); try { for (const s of list) await s.run(); sqlite.exec('COMMIT'); } catch (e) { sqlite.exec('ROLLBACK'); throw e; } };
  return { prepare, batch, sqlite, writes: () => writes, rows: (sql) => sqlite.prepare(sql).all().map((r) => ({ ...r })) };
}
const server = ({ limit = Infinity } = {}) => {
  const seen = new Map();
  return { DB: d1(), LIMIT: { seen, limit: async ({ key }) => { seen.set(key, (seen.get(key) ?? 0) + 1); return { success: seen.get(key) <= limit }; } } };
};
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

test('the address of the sender is only used to slow down, never stored', async () => {
  const env = server({ limit: 5 });
  const answers = [];
  for (let i = 0; i < 7; i++) answers.push((await post(env)).status);
  assert.deepEqual(answers, [200, 200, 200, 200, 200, 429, 429]);
  assert.equal((await post(env, recap(), { 'cf-connecting-ip': '198.51.100.9' })).status, 200);
  const everything = JSON.stringify(env.DB.rows("SELECT name FROM sqlite_master WHERE type = 'table'").flatMap(({ name }) => env.DB.rows(`SELECT * FROM ${name}`)));
  assert.doesNotMatch(everything, /203\.0|198\.51/);
});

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
  for (const env of [{}, { LIMIT: server().LIMIT }, { LIMIT: server().LIMIT, DB: { batch: async () => { throw new Error('secret detail'); }, prepare: () => ({}) } }]) {
    for (const answer of [await post(env), await worker.fetch(new Request(`${SITE}/api/stats`), env)]) {
      assert.equal(answer.status, 503);
      assert.deepEqual(await answer.json(), { error: 'down' });
      assert.equal(answer.headers.get('cache-control'), 'no-store');
    }
  }
});

test('other addresses and methods lead nowhere', async () => {
  const status = async (path, method) => (await worker.fetch(new Request(SITE + path, { method }), server())).status;
  assert.equal(await status('/api/', 'GET'), 404);
  assert.equal(await status('/api/constructor', 'GET'), 404);
  assert.equal(await status('/api/share', 'GET'), 405);
  assert.equal(await status('/api/stats', 'DELETE'), 405);
});
