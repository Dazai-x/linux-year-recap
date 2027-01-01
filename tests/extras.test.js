import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bootLog, editorWar, judge, skillRadar, toolkit } from '../src/core/awards.js';
import { inkOn, makeBadge } from '../src/core/badge.js';
import { pack, summarize, unpack } from '../src/core/friend.js';
import { computeStats } from '../src/core/stats.js';
import { clockText, dayText } from '../src/core/time.js';
import { findTypos, oneSlip } from '../src/core/typos.js';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
const by = (id) => logos.find((l) => l.id === id);
const make = (counts, t = null) => Object.entries(counts).flatMap(([n, c]) => Array.from({ length: c }, () => ({ n, t, s: false })));
const at = (day, h, m = 0, n = 'git') => ({ n, t: new Date(2026, 2, day, h, m).getTime() / 1000, s: false });

// --- Typos

test('one slip: a letter added, dropped, changed or swapped', () => {
  for (const [a, b] of [['dokcer', 'docker'], ['pytho', 'python'], ['pythonn', 'python'], ['pithon', 'python']]) assert.ok(oneSlip(a, b), a);
  for (const [a, b] of [['git', 'git'], ['docekr1', 'docker'], ['nvim', 'vim2'], ['abcd', 'badc']]) assert.ok(!oneSlip(a, b), a);
});

test('typos are matched to commands the person really uses', () => {
  const found = findTypos(new Map(Object.entries({ git: 100, gti: 5, docker: 60, dokcer: 2, ls: 50, sl: 9, clear: 0, claer: 3, acmectl: 40, acmectk: 1, python3: 9, python2: 8 })));
  assert.deepEqual(found.map((t) => `${t.name}>${t.meant}`), ['sl>ls', 'gti>git', 'dokcer>docker']);
});

test('typos never win command of the year, and hiding a command hides its typos', () => {
  const list = make({ ls: 90, gti: 30, git: 40, vim: 10 });
  assert.equal(computeStats(list).ofTheYear.name, 'git');
  assert.equal(computeStats(list).typos[0].name, 'gti');
  assert.deepEqual(computeStats(list, { hidden: new Set(['git']) }).typos, []);
});

test('the rarest command is known, rare and not a typo', () => {
  const list = make({ ls: 90, git: 40, vim: 10, cat: 9, grep: 8, tar: 2, chattr: 1, secretthing: 1, gti: 1 });
  assert.deepEqual(computeStats(list).rarest, { name: 'chattr', count: 1 });
  assert.equal(computeStats(make({ ls: 3, git: 1 })).rarest, null);
});

// --- Time

test('streaks, the busiest hour and the latest night', () => {
  const list = [at(1, 10), at(2, 10), at(3, 10), at(5, 23, 59), at(6, 10), at(8, 4, 52, 'nmap'), at(8, 6, 30)];
  const { time } = computeStats(list);
  assert.deepEqual([time.streak, time.peak, time.activeDays], [3, 10, 6]);
  assert.deepEqual([clockText(time.latest.minute), dayText(time.latest.day), time.latest.name], ['04:52', '8 Mar', 'nmap']);
  assert.equal(computeStats(list, { hidden: new Set(['nmap']) }).time.latest.name, null);
});

test('a streak survives the clocks changing', () => {
  const list = Array.from({ length: 40 }, (_, i) => at(10 + i, 0, 30)); // crosses the changes in March and April
  assert.equal(computeStats(list).time.streak, 40);
});

// --- Awards

test('achievements follow the numbers', () => {
  const names = (counts, ids = ['fedora']) => judge(computeStats(make(counts)), ids.map(by)).earned.map((a) => a.name);
  assert.deepEqual(names({ foo: 5 }), []);
  assert.ok(names({ vim: 500 }).includes('Escape Artist'));
  assert.ok(names({ ls: 100 }, ['arch', 'windows_11']).includes('Dual Citizen'));
  assert.ok(names({ ls: 100 }, ['macos', 'arch']).includes('Dual Citizen'));
  assert.ok(!names({ ls: 100 }, ['macos', 'macos_9']).includes('Dual Citizen'));
  assert.ok(names({ ls: 100 }, ['macos', 'arch', 'windows_11']).includes('Full House'));
  for (const name of ['Think Differently', 'Regular at the Bar', 'Wide Awake']) {
    assert.ok(names({ brew: 200, caffeinate: 1 }, ['macos_26']).includes(name), name);
  }
  assert.ok(names({ nmap: 1, ffuf: 1, hashcat: 1 }).includes('In Scope'));
  const all = judge(computeStats(make({ ls: 10 })), [by('arch')]).list;
  assert.equal(new Set(all.map((a) => a.name)).size, all.length);
});

test('the badge rises with the points', () => {
  assert.equal(judge(computeStats(make({ foo: 5 })), [by('fedora')]).rank, 'Common');
  const busy = Array.from({ length: 12000 }, (_, i) => ({ n: ['vim', 'nano', 'emacs', 'cargo', 'node', 'go', 'man', 'nmap', 'ffuf', 'john'][i % 10], t: new Date(2026, 0, 1 + (i % 120), i % 5, 3).getTime() / 1000, s: i % 6 === 0 }));
  const { rank, points } = judge(computeStats(busy), [by('arch'), by('kali'), by('void')]);
  assert.ok(points > 40 && rank === 'Legendary', `${rank} ${points}`);
});

test('skills run from 0 to 100, and the editor war adds up', () => {
  const s = computeStats(make({ nmap: 30, hashcat: 20, vim: 40, nano: 10 }));
  const radar = Object.fromEntries(skillRadar(s).map((x) => [x.name, x.score]));
  assert.ok(radar.Security > 90 && radar.Cloud === 0);
  assert.ok(Object.values(radar).every((v) => v >= 0 && v <= 100));
  const war = editorWar(s);
  assert.deepEqual(war.sides.map((x) => [x.name, x.share]), [['vim', 0.8], ['nano', 0.2], ['emacs', 0]]);
  assert.equal(war.verdict, 'vim wins.');
  assert.equal(editorWar(computeStats([])).verdict, 'No shots fired.');
});

test('the pentester edition unlocks with the right tools only', () => {
  assert.equal(toolkit(computeStats(make({ ls: 50, dig: 5, gdb: 5 }))), null);
  assert.deepEqual(toolkit(computeStats(make({ ls: 50, nmap: 5, ffuf: 9 }))).map((c) => c.name), ['ffuf', 'nmap']);
  assert.equal(toolkit(computeStats(make({ nmap: 5 }), { hidden: new Set(['nmap']) })), null);
});

test('hidden commands leave no trace in any extra', () => {
  const s = computeStats([...make({ nmap: 500, ls: 90, git: 40, vim: 10, cat: 9, tar: 1 }), at(3, 4, 0, 'nmap')], { hidden: new Set(['nmap', 'vim', 'sudo']) });
  const out = JSON.stringify([s.time, s.typos, s.rarest, judge(s, [by('kali')]).earned, bootLog(s, { title: 'X', systems: 'Kali' }), editorWar(s).verdict]);
  for (const word of ['nmap', 'vim', 'sudo']) assert.ok(!out.includes(word), word);
});

// --- Friend codes

const card = () => summarize({ stats: computeStats([...make({ ls: 90, git: 40, 'Get-ChildItem': 12, './script': 7 }), at(1, 2), at(2, 2)]), user: 'tux', period: 2026, title: 'Vim Hostage', systems: ['arch', 'windows_11'] });
const isSystem = (id) => logos.some((l) => l.id === id);

test('a friend code comes back as it went in, from a code or a link', () => {
  const code = pack(card());
  assert.match(code, /^[\w-]+$/);
  assert.ok(code.length < 500);
  for (const text of [code, ` https://example.com/#vs=${code} `, `https://example.com/#vs-${code}`]) assert.deepEqual(unpack(text, isSystem), card());
});

test('a hostile friend code is refused or cleaned', () => {
  const forge = (change) => { const list = JSON.parse(Buffer.from(pack(card()), 'base64url').toString()); change(list); return unpack(Buffer.from(JSON.stringify(list)).toString('base64url'), isSystem); };
  const bad = forge((l) => { l[1] = '<img src=x>'; l[2] = 9e9; l[3] = `\u202e\u0000<b>${'x'.repeat(99)}`; l[5] = 100; l[8] = 1e12; l[9] = 'x'; l[11] = '10.0.0.1'; l[12] = ['<script>', 5, 'ls', -4, 'a b', 2, '/etc/passwd', 3]; });
  assert.deepEqual([bad.user, bad.period, bad.title.length <= 28 && !/\u202e|\u0000/.test(bad.title), bad.sudo, bad.distinct, bad.best, bad.top], ['imgsrcx', 2100, true, 100, 0, null, [['ls', 0]]]);
  assert.equal(forge((l) => { l[3] = { a: 1 }; }).title, 'Certified Terminal Dweller');
  assert.equal(forge((l) => { l[4] = 'nope'; }), null);
  assert.equal(forge((l) => { l[0] = 99; }), null);
  assert.equal(forge((l) => { l.push(1); }), null);
  for (const s of ['', 'hello', 'a'.repeat(5000), '####', 'bm90IGpzb24gYXQgYWxsISEh', '__proto__constructor__']) assert.equal(unpack(s, isSystem), null, s.slice(0, 20));
});

// --- Badge

test('the README badge is plain, safe SVG', () => {
  const svg = makeBadge({ label: 'linux recap <2026>', value: '"Vim" & \'co\'', color: '#3fdcff' });
  assert.doesNotMatch(svg, /<2026>|"Vim"|script|href|url\(/);
  assert.match(svg, /&#60;2026&#62;/);
  assert.match(makeBadge({ label: 'a', value: 'b', color: 'red" onload="x' }), /#3fdcff/);
  assert.equal(inkOn('#ffffff'), '#101218');
  assert.equal(inkOn('#101010'), '#ffffff');
});
