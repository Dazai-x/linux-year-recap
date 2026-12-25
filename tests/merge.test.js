import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mergeLogos, moveBorder, normalizeShares, padLogo, STYLES } from '../src/core/merge.js';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
const by = (id) => logos.find((l) => l.id === id);

/** A solid block, so shares can be counted exactly. */
const block = (c, w = 40, h = 20) => ({ id: c, name: c, w, h, art: Array(h).fill(c.repeat(w)), ink: Array(h).fill('0'.repeat(w)) });
const text = (rows) => rows.map((r) => r.map((c) => c?.c ?? ' ').join('').trimEnd());
const cells = (m) => m.rows.flat().filter(Boolean);
const share = (m, s) => cells(m).filter((c) => c.s === s).length / cells(m).length;

test('padding centres a logo and changes nothing else', () => {
  const small = { w: 2, h: 1, art: ['ab'], ink: ['01'] };
  const grid = padLogo(small, 6, 3, 1);
  assert.deepEqual(text(grid), ['', '  ab', '']);
  assert.deepEqual(grid[1][3], { c: 'b', k: 1, s: 1 });
  assert.ok(grid.every((row) => row.length === 6));
});

test('one logo passes through untouched', () => {
  for (const logo of logos) assert.deepEqual(text(mergeLogos([logo]).rows), logo.art, logo.id);
});

for (const style of STYLES) {
  test(`${style}: every pair and a trio share one full grid`, () => {
    const sets = [...logos.flatMap((a) => logos.filter((b) => b !== a).map((b) => [a, b])), ['arch', 'kali', 'manjaro'].map(by)];
    for (const set of sets) {
      const m = mergeLogos(set, { style, seed: 7 });
      assert.equal(m.w, Math.max(...set.map((l) => l.w)));
      assert.equal(m.h, Math.max(...set.map((l) => l.h)));
      assert.equal(m.rows.length, m.h);
      assert.ok(m.rows.every((r) => r.length === m.w));
      for (const c of cells(m)) {
        assert.ok(c.c.length === 1 && c.c !== ' ');
        assert.ok(c.s >= 0 && c.s < set.length);
        assert.ok(c.k < set[c.s].colors.length, 'colour exists in its own logo');
      }
      const seen = new Set(cells(m).map((c) => c.s));
      assert.ok(style === 'fill' ? !seen.has(0) : seen.size === set.length, `${set.map((l) => l.id)} are all visible`);
    }
  });

  test(`${style}: same seed, same result`, () => {
    const set = [by('arch'), by('kali')];
    assert.deepEqual(mergeLogos(set, { style, seed: 3 }), mergeLogos(set, { style, seed: 3 }));
  });
}

for (const style of ['split', 'diagonal', 'glitch']) {
  test(`${style}: shares are respected`, () => {
    for (const shares of [[50, 50], [70, 30], [20, 80]]) {
      const m = mergeLogos([block('a'), block('b')], { style, shares, seed: 5 });
      assert.ok(Math.abs(share(m, 0) - shares[0] / 100) < 0.07, `${shares} gave ${share(m, 0)}`);
    }
    const three = mergeLogos([block('a'), block('b'), block('c')], { style, shares: [50, 30, 20], seed: 5 });
    [0.5, 0.3, 0.2].forEach((want, i) => assert.ok(Math.abs(share(three, i) - want) < 0.08, `logo ${i} got ${share(three, i)}`));
  });
}

test('split: characters stay where they were, apart from the seam', () => {
  const set = [by('arch'), by('kali')];
  const m = mergeLogos(set, { style: 'split', seed: 1 });
  const grids = set.map((l, s) => padLogo(l, m.w, m.h, s));
  m.rows.forEach((row, y) => row.forEach((c, x) => c && !c.g && assert.deepEqual(c, grids[c.s][y][x])));
  assert.ok(cells(m).some((c) => c.g), 'the seam has static');
  assert.ok(cells(m).filter((c) => c.g).length <= m.h);
});

test('split: a new seed moves the seam', () => {
  const set = [by('arch'), by('kali')];
  assert.notDeepEqual(mergeLogos(set, { seed: 1 }).rows, mergeLogos(set, { seed: 2 }).rows);
});

test('glitch: rows alternate', () => {
  const m = mergeLogos([block('a'), block('b')], { style: 'glitch' });
  const owners = m.rows.map((r) => r.find(Boolean).s);
  assert.deepEqual(owners, owners.map((_, y) => y % 2));
});

test('glitch: a short logo never leaves an empty row', () => {
  const m = mergeLogos([by('parrot'), by('manjaro')], { style: 'glitch' });
  assert.ok(m.rows.every((r) => r.some(Boolean)));
});

test("fill: first logo's shape, the other's characters", () => {
  const set = [by('arch'), by('debian')];
  const m = mergeLogos(set, { style: 'fill' });
  const shape = padLogo(set[0], m.w, m.h);
  m.rows.forEach((row, y) => row.forEach((c, x) => assert.equal(Boolean(c), Boolean(shape[y][x]))));
  const allowed = new Set(set[1].art.join(''));
  assert.ok(cells(m).every((c) => c.s === 1 && allowed.has(c.c)));
});

test('unknown style is an error', () => assert.throws(() => mergeLogos([block('a'), block('b')], { style: 'toString' })));

test('shares are normalized', () => {
  assert.deepEqual(normalizeShares(undefined, 2), [0.5, 0.5]);
  assert.deepEqual(normalizeShares([3, 1], 2), [0.75, 0.25]);
  assert.deepEqual(normalizeShares([0, 0], 2), [0.5, 0.5]);
});

test('dragging a border keeps the sum at 100 and never hides a logo', () => {
  assert.deepEqual(moveBorder([50, 50], 0, 70), [70, 30]);
  assert.deepEqual(moveBorder([50, 50], 0, 0), [5, 95]);
  assert.deepEqual(moveBorder([34, 33, 33], 1, 80), [34, 46, 20]);
  let p = [34, 33, 33];
  for (let i = 0; i < 300; i++) {
    p = moveBorder(p, i % 2, (i * 37) % 120);
    assert.equal(p.reduce((a, b) => a + b), 100);
    assert.ok(p.every((v) => v >= 5 && Number.isInteger(v)), String(p));
  }
});
