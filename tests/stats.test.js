import assert from 'node:assert/strict';
import test from 'node:test';
import { demoHistory } from '../src/core/demo.js';
import { parseHistory } from '../src/core/parse.js';
import { earnedTitles, roasts } from '../src/core/persona.js';
import { computeStats, defaultYear, guessDistro, isShowable, listYears } from '../src/core/stats.js';

const at = (y, m = 5, d = 1) => new Date(y, m, d, 12).getTime() / 1000;
const make = (counts, t = null) => Object.entries(counts).flatMap(([n, c]) => Array.from({ length: c }, () => ({ n, t, s: false })));

test('counts totals, top five, sudo and command of the year', () => {
  const list = [...make({ ls: 50, cd: 40, git: 30, vim: 20, cat: 10, grep: 5 }), { n: null, t: null, s: true }];
  const s = computeStats(list);
  assert.equal(s.total, 156);
  assert.equal(s.sudo, 1);
  assert.deepEqual(s.top.map((c) => c.name), ['ls', 'cd', 'git', 'vim', 'cat']);
  assert.equal(s.ofTheYear.name, 'git'); // ls and cd are too ordinary to win
  assert.equal(s.activeDays, null); // no timestamps, no time stats
});

test('a year keeps only its own commands', () => {
  const list = [...make({ ls: 3 }, at(2025)), ...make({ git: 4 }, at(2026)), ...make({ vim: 9 })];
  assert.deepEqual(listYears(list), [{ year: 2026, count: 4 }, { year: 2025, count: 3 }]);
  const s = computeStats(list, { year: 2026 });
  assert.equal(s.total, 4);
  assert.equal(s.activeDays, 1);
});

test('undated commands can join a year, but never the time stats', () => {
  const list = [...make({ ls: 3 }, at(2026)), ...make({ winget: 4 })];
  assert.equal(computeStats(list, { year: 2026 }).total, 3);
  const s = computeStats(list, { year: 2026, undated: true });
  assert.deepEqual([s.total, s.activeDays, s.perDay], [7, 1, 3]);
});

test('the default year is last year in January', () => {
  const years = [{ year: 2027, count: 5 }, { year: 2026, count: 900 }];
  assert.equal(defaultYear(years, new Date(2027, 0, 3)), 2026);
  assert.equal(defaultYear(years, new Date(2027, 11, 3)), 2027);
  assert.equal(defaultYear([{ year: 2024, count: 1 }], new Date(2027, 11, 3)), 2024);
  assert.equal(defaultYear([]), null);
});

test('hidden commands leave no trace except in the total', () => {
  const list = make({ nmap: 500, hashcat: 200, ls: 100, git: 60 }).map((c, i) => ({ ...c, s: i < 300 }));
  const s = computeStats(list, { hidden: new Set(['nmap', 'hashcat', 'sudo']) });
  assert.equal(s.total, 860);
  assert.equal(s.sudo, null);
  const shown = JSON.stringify([s.top, s.ofTheYear, s.visible, earnedTitles(s), roasts(s)]);
  for (const word of ['nmap', 'hashcat', 'sudo', 'Sudo', 'Packet', 'Authorised', 'root']) assert.ok(!shown.includes(word), word);
});

test('commands can be picked by hand', () => {
  const list = make({ ls: 90, git: 50, vim: 40, cat: 30, grep: 20, ssh: 10, man: 5 });
  const names = (o) => { const s = computeStats(list, o); return [s.top.map((c) => c.name).join(), s.ofTheYear.name]; };
  assert.deepEqual(names({}), ['ls,git,vim,cat,grep', 'git']);
  assert.deepEqual(names({ picked: new Set(['man', 'ssh']), best: 'ssh' }), ['ssh,man', 'ssh']);
  assert.deepEqual(names({ picked: new Set(['man', 'ssh']), hidden: new Set(['ssh']), best: 'ssh' }), ['man', 'git']); // hiding wins
  assert.deepEqual(names({ picked: new Set(['nothing']), best: 'nothing' }), ['ls,git,vim,cat,grep', 'git']);
});

test('things that look like typed passwords are never shown', () => {
  assert.equal(isShowable('git', 1), true);
  assert.equal(isShowable('acmectl', 2), false);
  assert.equal(isShowable('acmectl', 3), true);
  for (const s of ['Tr0ub4dor', 'correcthorse42B', 'deadbeef01', 'a1b2c3d4e5f6a7b8', 'mysecretpassword2026x', 'abcdefghijklmnopqrstuvwxyz']) assert.equal(isShowable(s, s.startsWith('my') ? 1 : 99), false, s);
});

test('titles match the habits', () => {
  const title = (counts, systems) => earnedTitles(computeStats(make(counts)), systems)[0].title;
  assert.equal(title({ nmap: 40, ls: 60 }), 'Packet Whisperer');
  assert.equal(title({ vim: 40, ls: 60 }), 'Vim Hostage');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 3 }), 'Professional Distro Hopper');
  assert.equal(title({ foo: 60, bar: 40 }), 'Certified Terminal Dweller');
  assert.equal(title({ ls: 4 }), 'Suspiciously Clean History');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, windows: 1 }), 'Dual Boot Diplomat');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, windows: 1, wsl: true }), 'WSL Double Agent');
  assert.equal(title({ 'Get-ChildItem': 60, 'Select-String': 40 }, { linux: 0, windows: 1 }), 'Verb-Noun Enthusiast');
  const root = make({ foo: 100 }).map((c, i) => ({ ...c, s: i < 60 }));
  assert.equal(earnedTitles(computeStats(root))[0].title, 'Sudo Addict');
});

test('roasts use real numbers and there is always one', () => {
  assert.equal(roasts(computeStats(make({ ls: 2140 })))[0], "You ran ls 2,140 times. The files didn't move.");
  assert.equal(roasts(computeStats(make({ foo: 1 }))).length > 0, true);
  assert.equal(roasts(computeStats([])).length, 1);
});

test('the distro guess follows the package manager', () => {
  assert.equal(guessDistro(computeStats(make({ pacman: 10, apt: 4 }))), 'arch');
  assert.equal(guessDistro(computeStats(make({ ls: 10 }))), null);
});

test('the demo goes through the real parser', () => {
  for (const now of [new Date(2026, 11, 25), new Date(2027, 1, 2)]) {
    const h = parseHistory(demoHistory(now), { now: now.getTime() / 1000 });
    const years = listYears(h.commands);
    assert.deepEqual([h.shell, years.length, years[0].year], ['zsh', 1, 2026]);
    const s = computeStats(h.commands, { year: 2026 });
    assert.ok(s.total > 10000 && s.activeDays > 200);
    assert.equal(s.ofTheYear.name, 'nmap');
    assert.equal(earnedTitles(s, { linux: 2 })[0].title, 'Packet Whisperer');
  }
});
