import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseArt, parseColor, parseColors } from '../scripts/build-logos.mjs';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));

test('colour codes are removed before widths are measured', () => {
  assert.deepEqual(parseArt('ab$2cd$1e'), { art: ['abcde'], ink: ['00110'] });
});

test('a colour carries over to the next line', () => {
  assert.deepEqual(parseArt('a$2b\ncd'), { art: ['ab', 'cd'], ink: ['01', '11'] });
});

test('dollars: $$ is one, and $x is a dollar then x', () => {
  assert.deepEqual(parseArt('$$$$P $P $2$$'), { art: ['$$P $P $'], ink: ['00000001'] });
});

test('shared margin and outer blank rows are trimmed', () => {
  assert.deepEqual(parseArt('\n  a\n    b\n\n').art, ['a', '  b']);
});

test('colours are read from the C source', () => {
  assert.equal(parseColor('FF_COLOR_FG_LIGHT_BLACK'), 'lightBlack');
  assert.equal(parseColor('FF_COLOR_FG_256 "36"'), '#00af87');
  assert.equal(parseColor('FF_COLOR_FG_RGB "255;0;16"'), '#ff0010');
  assert.throws(() => parseColor('FF_COLOR_FG_NOPE'));
  const inc = '.lines = FASTFETCH_DATATEXT_LOGO_ARCH2,\n.colors = { FF_COLOR_FG_RED, },\n#endif\n.lines = FASTFETCH_DATATEXT_LOGO_ARCH,\n.colors = {\nFF_COLOR_FG_CYAN,\nFF_COLOR_FG_WHITE,\n},\n.colorKeys = FF_COLOR_FG_BLUE,\n#endif';
  assert.deepEqual(parseColors(inc, 'arch'), { colors: ['cyan', 'white'], accent: 'blue' });
});

test('logos.json is consistent', () => {
  assert.ok(logos.length >= 15);
  for (const id of ['arch', 'ubuntu', 'debian', 'fedora', 'kali', 'linuxmint', 'windows_11', 'macos', 'macos_27', 'macos_9']) assert.ok(logos.some((l) => l.id === id), id);
  for (const l of logos) {
    assert.equal(l.w, Math.max(...l.art.map((r) => r.length)), l.id);
    assert.equal(l.h, l.art.length);
    assert.ok(['linux', 'windows', 'mac'].includes(l.os), l.id);
    l.art.forEach((row, y) => assert.equal(row.length, l.ink[y].length));
    assert.ok(Math.max(...l.ink.join('')) < l.colors.length);
    assert.ok(!/\$[1-9]/.test(l.art.join('\n')), `${l.id} has a leftover colour code`);
  }
});
