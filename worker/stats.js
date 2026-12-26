// Adds a recap to the totals, and reads the totals.
//
// Nothing about one person is stored. A recap is added to counters that belong
// to everyone and is then gone. The public page is a copy of those counters that
// is only renewed after five more recaps, so nobody can watch the numbers move
// and work out what the last person sent.
import { isShareable, MAX_BYTES, season } from '../src/core/share.js';

export const NEEDED = 10; // recaps before there is a page at all
export const GROUP = 5; // people before a group is shown, and recaps between two pages
export const A_DAY = 1700; // recaps for everyone together. Keeps the free plan's 100,000 writes safe

const TABLES = [
  `CREATE TABLE IF NOT EXISTS totals (
    year INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, people INTEGER NOT NULL, uses INTEGER NOT NULL,
    PRIMARY KEY (year, kind, name)) WITHOUT ROWID`,
  'CREATE TABLE IF NOT EXISTS pages (year INTEGER PRIMARY KEY, recaps INTEGER NOT NULL, page TEXT NOT NULL)',
];
const ADD = `INSERT INTO totals (year, kind, name, people, uses) VALUES (?1, ?2, ?3, 1, ?4)
  ON CONFLICT DO UPDATE SET people = people + 1, uses = uses + excluded.uses`;
// One row that starts again every day: people is today's recaps, uses is the day.
const TODAY = `INSERT INTO totals (year, kind, name, people, uses) VALUES (0, 'day', 'today', 1, ?1)
  ON CONFLICT DO UPDATE SET people = CASE WHEN uses = excluded.uses THEN people + 1 ELSE 1 END, uses = excluded.uses`;

const ready = new WeakSet();
/** Makes the tables the first time, so there is nothing to set up by hand. */
async function open(env) {
  if (!env.DB) throw new Error('no database');
  if (!ready.has(env.DB)) {
    await env.DB.batch(TABLES.map((sql) => env.DB.prepare(sql)));
    ready.add(env.DB);
  }
  return env.DB;
}

/** Who to slow down. An IPv6 customer has a whole network of addresses, so its first half counts. */
export function caller(ip) {
  if (!ip?.includes(':')) return ip ?? 'unknown';
  const [start, end] = ip.split('::');
  const parts = start.split(':');
  if (end !== undefined) while (parts.length < 4) parts.push('0');
  return parts.slice(0, 4).join(':');
}

/** The text of a request, or null when it is longer than allowed. Stops reading at the limit. */
async function shortText(request) {
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return new Blob(chunks).text();
}

/** POST /api/share */
export async function share(request, env, now) {
  // Only this site's own page may send. Browsers set this header themselves.
  if (request.headers.get('origin') !== new URL(request.url).origin) return [403, { error: 'origin' }];
  // The door counts in memory and forgets after an hour. The address goes nowhere else.
  const door = await env.DOOR.getByName('door').fetch('https://door/', { method: 'POST', body: caller(request.headers.get('cf-connecting-ip')) });
  if (door.status === 429) return [429, { error: 'slow' }];
  if (!door.ok) throw new Error('no door');
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return [415, { error: 'type' }];
  const text = await shortText(request);
  if (text === null) return [413, { error: 'size' }];
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON, so not shareable */ }
  if (!isShareable(data)) return [400, { error: 'invalid' }];

  const db = await open(env);
  const day = Math.floor(now / 864e5);
  const today = await db.prepare("SELECT people FROM totals WHERE year = 0 AND kind = 'day' AND name = 'today' AND uses = ?1").bind(day).first();
  if (today?.people >= A_DAY) return [503, { error: 'full' }];

  const year = season(now);
  const add = db.prepare(ADD);
  await db.batch([
    db.prepare(TODAY).bind(day),
    add.bind(year, 'all', 'recaps', data.total),
    ...data.distros.map((id) => add.bind(year, 'distro', id, 0)),
    ...data.shells.map((id) => add.bind(year, 'shell', id, 0)),
    ...Object.entries(data.commands).map(([name, n]) => add.bind(year, 'command', name, n)),
  ]);
  await renew(db, year);
  return [200, { ok: true }];
}

const recapsOf = (db, year) => db.prepare("SELECT people FROM totals WHERE year = ?1 AND kind = 'all'").bind(year).first();

/** Makes a new public page when enough people have joined since the last one. */
async function renew(db, year) {
  const recaps = (await recapsOf(db, year)).people;
  const last = (await db.prepare('SELECT recaps FROM pages WHERE year = ?1').bind(year).first())?.recaps ?? 0;
  if (recaps < NEEDED || recaps - last < GROUP) return;
  const { results } = await db.prepare('SELECT kind, name, people, uses FROM totals WHERE year = ?1').bind(year).all();
  await db.prepare('INSERT INTO pages (year, recaps, page) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET recaps = excluded.recaps, page = excluded.page')
    .bind(year, recaps, JSON.stringify(summary(results))).run();
}

/** What everyone may see. Groups of fewer than five people are left out. */
export function summary(rows) {
  const group = (kind) => rows.filter((r) => r.kind === kind && r.people >= GROUP).sort((a, b) => b.people - a.people || b.uses - a.uses || (a.name < b.name ? -1 : 1));
  const all = rows.find((r) => r.kind === 'all');
  return {
    recaps: all.people,
    commands: all.uses,
    distros: group('distro').map((r) => [r.name, r.people]),
    shells: group('shell').map((r) => [r.name, r.people]),
    used: group('command').map((r) => [r.name, r.people, r.uses]),
  };
}

/** GET /api/stats */
export async function read(request, env, now) {
  const db = await open(env);
  const year = season(now);
  const saved = await db.prepare('SELECT page FROM pages WHERE year = ?1').bind(year).first();
  if (saved) return [200, { year, page: JSON.parse(saved.page) }];
  return [200, { year, page: null, have: (await recapsOf(db, year))?.people ?? 0, need: NEEDED }];
}
