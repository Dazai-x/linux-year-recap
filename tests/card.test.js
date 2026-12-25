import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { accentOf, makePalette } from '../src/card/palette.js';
import { FRAMES, geometry, SHAPES } from '../src/card/frames.js';
import { brandFor, buildScene, cleanUser, FONTS, systemNames } from '../src/card/scene.js';
import { mergeLogos } from '../src/core/merge.js';
import { parseHistory } from '../src/core/parse.js';
import { computeStats } from '../src/core/stats.js';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
const by = (id) => logos.find((l) => l.id === id);

function scene({ text = 'ls\nls\ngit status', hidden, ids = ['arch', 'kali'], ...rest } = {}) {
  const stats = computeStats(parseHistory(text, { now: 1798000000 }).commands, { hidden: new Set(hidden) });
  const set = ids.map(by);
  return buildScene({ stats, merged: mergeLogos(set), logos: set, title: 'Vim Hostage', roast: 'A roast that is long enough to need wrapping on a narrow card, twice over in fact.', who: { user: 'tux', shells: ['zsh'], period: 'recent' }, ...rest });
}
const drawn = (s) => s.ops.map((o) => o.str ?? '').join('\n');

test('everything stays inside the screen, in every window, shape and font', () => {
  const long = Array.from({ length: 5 }, (_, i) => `${'x'.repeat(23)}${'abcde'[i]}\n`.repeat(4 + i)).join('') + ': 1767225600:0;sudo ls\n'.repeat(9);
  const who = { user: 'a'.repeat(20), shells: ['powershell', 'bash', 'fish'], wsl: true, period: 'all' };
  for (const frame of Object.keys(FRAMES)) for (const shape of Object.keys(SHAPES)) for (const font of Object.keys(FONTS)) {
    for (const ids of [['windows_11', 'endeavouros', 'cachyos'], ['manjaro']]) {
      const s = scene({ text: long, ids, frame, shape, font, who, title: 'Professional Distro Hopper' });
      const [x, y, w, h] = geometry(frame, shape).screen;
      for (const op of s.ops) {
        const boxes = op.kind === 'cells' ? op.cells.map((c) => [c.x, op.y, c.x + op.cw, op.y + op.ch])
          : op.kind === 'text' ? [[op.x, op.y - op.size * op.stretch * 0.6, op.x + op.str.length * op.adv, op.y]] : [[op.x, op.y, op.x + op.w, op.y + op.h]];
        for (const [l, t, r, b] of boxes) assert.ok(l >= x && t >= y && r <= x + w && b <= y + h, `${frame} ${shape} ${font} ${op.kind} "${op.str ?? ''}" ${[l, t, r, b].map(Math.round)}`);
      }
    }
  }
});

test('the default card is 4:3 and its text is big enough to read on a phone', () => {
  const s = scene();
  assert.deepEqual([s.geo.w, s.geo.h, s.wear, s.fisheye], [1600, 1200, 'none', true]);
  const body = s.ops.find((o) => o.str === 'Shell: ');
  assert.ok(body.size * (370 / s.geo.w) > 12, `${body.size}px at 1600 wide`);
});

test('Windows systems change the prompt, the labels and the name plate', () => {
  const win = scene({ ids: ['windows_11'], who: { user: 'tux', shells: ['powershell'], period: 'recent' } });
  assert.match(drawn(win), /PS C:\\Users\\tux> /);
  assert.match(drawn(win), /System: /);
  assert.match(drawn(win), /As admin: /);
  assert.equal(win.brand, 'Windows Year Recap');
  assert.match(drawn(scene({ ids: ['windows_11'], who: { user: 'tux', shells: ['cmd'], period: 'recent' } })), /^C:\\Users/m);
  assert.equal(brandFor([by('arch'), by('windows_11')]), 'Linux + Windows Year Recap');
});

test('WSL belongs to the Linux side', () => {
  assert.equal(systemNames([by('ubuntu'), by('windows_11')], true), 'Ubuntu on WSL + Windows 11');
  assert.equal(systemNames([by('windows_11'), by('arch'), by('kali')], true), 'Windows 11 + Arch + Kali on WSL');
  assert.equal(systemNames([by('windows_11')], true), 'Windows 11');
  assert.equal(systemNames([by('arch'), by('kali')], false), 'Arch + Kali');
});

test('without timestamps the card says recent history and has no time stats', () => {
  const s = scene();
  assert.match(drawn(s), /recent-history/);
  assert.doesNotMatch(drawn(s), /Uptime/);
  assert.equal(s.sticker, 'RECENT');
});

test('with timestamps the card shows the year', () => {
  const s = scene({ text: ': 1767225600:0;ls\n: 1767312000:0;ls', who: { user: 'tux', shells: ['zsh'], period: 2026 } });
  assert.match(drawn(s), /--year 2026/);
  assert.match(drawn(s), /2 active days/);
  assert.equal(s.sticker, '2026');
});

test('hidden commands are not drawn', () => {
  const s = scene({ text: 'nmap x\n'.repeat(9) + 'sudo ls\n'.repeat(5), hidden: ['nmap', 'sudo'] });
  for (const out of [drawn(s), s.text]) assert.doesNotMatch(out, /nmap|sudo/i);
});

test('usernames keep only the characters Linux allows', () => {
  assert.equal(cleanUser('<img src=x onerror=1>'), 'imgsrcxonerror1');
  assert.equal(cleanUser('ab\u202Ecd \u0000/../x'), 'abcd..x');
  assert.equal(cleanUser('a'.repeat(50)).length, 20);
  assert.match(drawn(scene({ who: { user: '', shells: ['zsh'], period: 'recent' } })), /user/);
});

test('an empty history still makes a card', () => assert.doesNotThrow(() => scene({ text: '' })));

test('every logo has colours in every mode', () => {
  for (const logo of logos) {
    assert.match(accentOf(logo), /^#[0-9a-f]{6}$/);
    for (const mode of ['distro', 'green', 'amber']) {
      const p = makePalette(mode, [logo, by('fedora'), by('kali')]);
      logo.colors.forEach((_, k) => assert.match(p.ink(0, k, false), /^#[0-9a-f]{6}$/));
      assert.equal(p.glows.length, 3);
    }
  }
});

test('merged logos of the same colour can be told apart', () => {
  const p = makePalette('distro', [by('fedora'), by('kali')]);
  assert.notEqual(p.ink(0, 0), p.ink(1, 0));
});
