// What can be added to the public statistics.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { KNOWN } from '../src/core/known.js';
import { parseHistory } from '../src/core/parse.js';
import { collect, COMMANDS, DISTROS, EDITORS, fromHash, isShareable, LEAST, MAX_BYTES, MOST, round2, season, SHELLS, toHash } from '../src/core/share.js';
import { computeStats } from '../src/core/stats.js';
import { shareId } from '../src/core/systems.js';

const good = () => ({ distros: ['arch', 'kali'], shells: ['zsh'], total: 13000, commands: { git: 1000, sudo: 1400, nmap: 1400 } });

test('the list is short, fixed, and holds only well-known commands', () => {
  assert.equal(COMMANDS.length, 51);
  assert.equal(new Set(COMMANDS).size, 51);
  for (const name of [...COMMANDS, ...EDITORS]) assert.ok(KNOWN.has(name), name);
  assert.ok(EDITORS.every((name) => COMMANDS.includes(name)));
});

test('it knows every system the site has', () => {
  const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
  assert.deepEqual(DISTROS, Object.fromEntries(logos.filter((l) => shareId(l.id) === l.id).map((l) => [l.id, l.name])));
  for (const l of logos) assert.ok(Object.hasOwn(DISTROS, shareId(l.id)), l.id);
});

test('which macOS you run is not shared, only that it is one', () => {
  const data = collect({ ...card(), systems: ['macos_26', 'macos_9', 'arch'] });
  assert.deepEqual(data.distros, ['arch', 'macos']);
  assert.ok(isShareable(data));
  assert.ok(!isShareable({ ...data, distros: ['macos_26'] }));
});

test('numbers keep two digits', () => {
  assert.deepEqual([0, 7, 99, 100, 104, 995, 12714, 199999].map(round2), [0, 7, 99, 100, 100, 1000, 13000, 200000]);
  for (let n = 1; n < 300000; n = Math.ceil(n * 1.07)) assert.equal(round2(round2(n)), round2(n), `${n}`);
});

test('January and February still belong to the old year', () => {
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-02-28', '2027-03-01'].map((d) => season(new Date(`${d}T12:00Z`))), [2026, 2026, 2026, 2027]);
});

const LEAKY = [
  ...Array(150).fill('git push git@secret-host.example:acme/private.git'), ...Array(40).fill('ssh root@10.1.2.3 -i /home/alice/.ssh/id_rsa'),
  ...Array(30).fill('mysql -u admin -phunter2'), ...Array(20).fill('sudo pacman -Syu'), ...Array(9).fill('./deploy-acme.sh'), ...Array(8).fill('acme-internal-tool login'), 'hunter2',
].join('\n');
const card = (options) => ({ stats: computeStats(parseHistory(LEAKY).commands, options), systems: ['kali', 'arch'], shells: ['zsh', 'bash'] });

test('a history full of private things leaves as nothing but listed names and numbers', () => {
  const data = collect(card());
  assert.deepEqual(data, { distros: ['arch', 'kali'], shells: ['bash', 'zsh'], total: 260, commands: { git: 150, ssh: 40, sudo: 20, pacman: 20 } });
  assert.doesNotMatch(JSON.stringify(data), /acme|alice|hunter2|10\.1|secret|mysql|deploy/);
  assert.ok(isShareable(data));
});

test('a command you hide on the card is not shared either', () => {
  const { commands } = collect(card({ hidden: new Set(['ssh', 'sudo']) }));
  assert.deepEqual(commands, { git: 150, pacman: 20 });
});

test('the numbers survive the trip through a link', () => {
  assert.deepEqual(fromHash(toHash(good())), good());
  for (const odd of ['', '#', '#mine', '#%', '#%7B%7D', `#${encodeURIComponent('null')}`, toHash({ ...good(), total: 12714 })]) assert.equal(fromHash(odd), null, odd);
});

test('the largest possible recap fits in a request', () => {
  const all = { distros: Object.keys(DISTROS).slice(0, 3), shells: Object.keys(SHELLS).slice(0, 3), total: MOST, commands: Object.fromEntries(COMMANDS.map((c) => [c, 4400])) };
  assert.ok(isShareable(all));
  assert.ok(JSON.stringify(all, null, 2).length < MAX_BYTES);
});

test('anything out of place is refused', () => {
  const bad = {
    'no object': null, text: 'hi', list: [good()], empty: {},
    'extra field': { ...good(), user: 'alice' }, 'missing field': { distros: ['arch'], shells: ['zsh'], total: 100 },
    'unknown system': { ...good(), distros: ['templeos'] }, 'inherited name as system': { ...good(), distros: ['constructor'] },
    'system twice': { ...good(), distros: ['arch', 'arch'] }, 'no system': { ...good(), distros: [] }, 'four systems': { ...good(), distros: ['arch', 'kali', 'void', 'mx'] },
    'system as object': { ...good(), distros: [{ toString: () => 'arch' }] }, 'systems as text': { ...good(), distros: 'arch' },
    'unknown shell': { ...good(), shells: ['/bin/zsh'] },
    'exact total': { ...good(), total: 12714 }, 'too few': { ...good(), total: LEAST - 1, commands: {} }, 'too many': { ...good(), total: MOST + 10000 },
    'negative total': { ...good(), total: -13000 }, 'fraction': { ...good(), total: 130.5 }, 'text as number': { ...good(), total: '13000' }, infinite: { ...good(), total: Infinity }, 'not a number': { ...good(), total: NaN },
    'unlisted command': { ...good(), commands: { mysql: 10 } }, 'command with arguments': { ...good(), commands: { 'git push': 10 } },
    'exact count': { ...good(), commands: { git: 1001 } }, 'zero count': { ...good(), commands: { git: 0 } }, 'more than there are': { ...good(), commands: { git: 14000 } },
    'adds up to too much': { ...good(), commands: { git: 9000, ls: 9000 } }, 'commands as list': { ...good(), commands: ['git'] },
    'prototype trick': JSON.parse('{"distros":["arch"],"shells":["zsh"],"total":13000,"commands":{"__proto__":5}}'),
  };
  for (const [why, data] of Object.entries(bad)) assert.equal(isShareable(data), false, why);
  assert.ok(isShareable(good()));
});
