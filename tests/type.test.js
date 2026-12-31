import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { drawAs, forcesOwn, misfit, ownFont, pen, writeLine } from '../src/card/type.js';
import { FONTS } from '../src/card/scene.js';
import { LETTERS, SIZES } from '../src/data/probe.js';

const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url)));
const letters = { ...read('letters'), ...read('letters-more') };
globalThis.Path2D = class { constructor(d) { this.d = d; } };

/** A canvas that notes where every letter lands. `seen` is what it says about a letter's size. */
function canvas(seen) {
  const log = [];
  let at = [0, 0, 1, 1];
  const stack = [];
  return {
    log,
    save() { stack.push([...at]); }, restore() { at = stack.pop(); },
    translate(x, y) { at[0] += x; at[1] += y; }, scale(x, y) { at[2] *= x; at[3] *= y; },
    fill(path) { log.push({ x: at[0], y: at[1], sx: at[2], sy: at[3], d: path.d }); },
    fillText(text, x, y, max) { log.push({ text, x, y, max, align: this.textAlign, base: this.textBaseline }); },
    measureText: seen ?? ((text) => ({ width: text.length * 10 })),
  };
}
/** Measures like a browser with the right font. `off` moves every edge, in 1/1000 of the size. */
const measured = (face, off = 0) => function (c) {
  const [w, l, b, r, t] = SIZES[face][[...LETTERS].indexOf(c)].map((v) => ((v + off) * 250) / 1000);
  return { width: w, actualBoundingBoxLeft: -l, actualBoundingBoxDescent: -b, actualBoundingBoxRight: r, actualBoundingBoxAscent: t };
};

test('a font counts as used only when its letters have the right size', () => {
  for (const face of Object.keys(SIZES)) {
    assert.ok(misfit(canvas(measured(face)), face) < 0.01, face);
    assert.ok(misfit(canvas(measured(face, 14)), face) < 25, `${face}: browsers round a little`);
    for (const other of Object.keys(SIZES).filter((o) => o !== face)) {
      const family = [['regular', 'bold', 'light'], ['courier', 'courierBold']].some((f) => f.includes(face) && f.includes(other));
      if (!family) assert.ok(misfit(canvas(measured(other)), face) > 25, `${other} passes for ${face}`);
    }
  }
  assert.ok(!(misfit(canvas(() => ({ width: 100 })), 'vt323') < 25), 'a browser that hides sizes gets the shapes');
});

test('with a font, the browser writes and squeezes only what is too wide', () => {
  const g = canvas();
  pen(g, 'bold', 20).put('W', 5, 6, 13);
  assert.match(g.font, /^700 20px "JetBrains Mono"/);
  assert.deepEqual(g.log, [{ text: 'W', x: 5, y: 6, max: 13, align: 'left', base: 'alphabetic' }]);
});

test('every letter the card can write has a shape', () => {
  const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
  const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(161 + i)).filter((c) => c !== '\u00ad'); // titles may use these
  const art = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url))).logos.flatMap((l) => [...l.art].flatMap((row) => [...row]));
  const typed = art.filter((c) => c !== ' ' && !/[\u2580-\u259f\u2800-\u28ff\n]/.test(c)); // blocks and braille are drawn anyway
  assert.ok(typed.length > 1000);
  const blank = 'ibm3270 ð'; // so in the font itself. It is left out of our file, and the browser writes it
  for (const face of ['vt323', 'regular', 'bold', 'ibm3270', 'departure', 'courier', 'courierBold']) {
    for (const c of [...ascii, ...latin]) assert.equal(Boolean(letters[face].shapes[c]?.[1]), `${face} ${c}` !== blank, `${face} ${c}`);
  }
  for (const face of ['light', 'label', 'heavy']) for (const c of ascii) assert.ok(letters[face].shapes[c]?.[1], `${face} ${c}`);
  for (const c of new Set(typed)) assert.ok(letters.bold.shapes[c], `logo ${c}`);
});

test('the shapes were made from the fonts that are measured, and stay in their cell', () => {
  for (const [face, { shapes }] of Object.entries(letters)) {
    [...LETTERS].forEach((c, i) => assert.equal(shapes[c][0], SIZES[face][i][0], `${face} ${c}`));
    const grid = face === 'light' ? FONTS.jetbrains : Object.values(FONTS).find((f) => f.faces.includes(face));
    if (grid) for (const [c, [w]] of Object.entries(shapes)) assert.equal(w, Math.round(grid.adv * 1000), `${face} ${c}`);
    for (const [, d] of Object.values(shapes)) assert.match(d, /^[MLHVQCZ0-9 ,.-]+$/);
  }
});

test('without the fonts, letters are drawn as shapes in the same places', () => {
  drawAs(letters);
  const g = canvas();
  const { put, width } = pen(g, 'heavy', 100);
  assert.equal(width('iW'), (SIZES.heavy[2][0] + SIZES.heavy[6][0]) / 10);
  put('i W', 10, 50);
  assert.deepEqual(g.log.map((l) => [Math.round(l.x * 10) / 10, l.y, l.sx, l.sy]), [[10, 50, 0.1, 0.1], [Math.round((10 + (SIZES.heavy[2][0] + letters.heavy.space) / 10) * 10) / 10, 50, 0.1, 0.1]]);
  assert.equal(g.log[0].d, letters.heavy.shapes.i[1]);

  g.log.length = 0;
  put('WW', 0, 0, width('W')); // twice as wide as there is room for
  assert.ok(Math.abs(g.log[1].x - width('W') / 2) < 1e-9 && g.log[0].sx === 0.05 && g.log[0].sy === 0.1);

  g.log.length = 0;
  pen(g, 'vt323', 100).put('漢', 0, 0); // in none of our fonts: the browser writes it, no wider than its cell
  assert.deepEqual([g.log[0].text, g.log[0].max], ['漢', 40]);

  g.log.length = 0;
  for (const align of ['left', 'center', 'right']) writeLine(g, 'label', 100, 'W', 500, 0, { align });
  const w = SIZES.label[6][0] / 10;
  assert.deepEqual(g.log.map((l) => Math.round(l.x * 10) / 10), [500, 500 - w / 2, 500 - w].map((v) => Math.round(v * 10) / 10));
});

test('only a browser that writes everything in its own font starts the card in it', () => {
  const browser = (fonts) => (list) => fonts[list.split(', ')[0]] ?? fonts[list.split(', ')[1]];
  const theirs = { cursive: 52, monospace: 52, serif: 52, 'sans-serif': 52 }; // Zen with "let pages choose" off
  assert.equal(forcesOwn(browser(theirs)), true);
  const noCursive = { monospace: 60, serif: 59, 'sans-serif': 63 }; // Chrome on Linux that blocks web fonts
  assert.equal(forcesOwn(browser(noCursive)), false);
  assert.equal(forcesOwn(browser({ ...noCursive, cursive: 55 })), false);
  assert.equal(forcesOwn(browser({ ...theirs, serif: 50 })), false, 'serif and sans-serif apart: their own choice');
});

test("the visitor's own font gets sizes like ours, or none when the browser gives odd ones", () => {
  const real = globalThis.document;
  const use = (measureText) => { globalThis.document = { createElement: () => ({ getContext: () => ({ measureText }) }) }; };
  try {
    // A plain sans-serif: letters about half as wide as the font is large, capitals 0.7 high
    use((text) => ({ width: text.length * 50, actualBoundingBoxAscent: /[bdfhkl]/.test(text) ? 72 : 70, actualBoundingBoxDescent: 21 }));
    const own = ownFont();
    assert.ok(own.adv > 0.4 && own.adv < 0.6, `adv ${own.adv}`);
    assert.ok(own.size * 0.7 <= 0.6 + 1e-9 && own.size * own.adv <= 0.48 + 1e-9, 'no larger than the other fonts');
    assert.ok(own.drop > 0.5 && own.drop < 1);
    assert.equal(own.cols('abcd'), 4);
    for (const odd of [{ width: 0 }, { width: NaN }, {}, { width: 500 }, { actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }]) {
      use((text) => ({ width: text.length * 50, ...odd }));
      assert.deepEqual(ownFont(), {}, JSON.stringify(odd));
    }
  } finally {
    globalThis.document = real;
  }
});
