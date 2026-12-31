import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FRAMES } from '../src/card/frames.js';
import { CardRenderer, EXPORT, LIVE } from '../src/card/render.js';
import { buildScene } from '../src/card/scene.js';
import { judge } from '../src/core/awards.js';
import { mergeLogos, STYLES } from '../src/core/merge.js';
import { parseHistory } from '../src/core/parse.js';
import { computeStats } from '../src/core/stats.js';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
const by = (id) => logos.find((l) => l.id === id);
const log = [];

/**
 * A canvas that notes the letters and pictures drawn on it. It keeps its alpha
 * the way Firefox does: rounded to 32 bits, and a value above 1 is ignored.
 */
function canvas() {
  const c = { width: 300, height: 150 };
  const kept = [];
  let alpha = 1;
  const own = {
    canvas: c,
    save: () => kept.push(alpha),
    restore: () => { alpha = kept.pop() ?? alpha; },
    fillText: (text) => log.push({ text, alpha }),
    drawImage: (pic, ...at) => log.push({ from: at.length > 4 ? at.slice(2, 4) : [pic.width, pic.height], to: at.length > 4 ? at.slice(6) : at.slice(2) }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  };
  const g = new Proxy(own, {
    get: (o, name) => (name === 'globalAlpha' ? alpha : name in o ? o[name] : () => ({ width: 10, addColorStop() {} })),
    set(o, name, value) {
      if (name !== 'globalAlpha') o[name] = value;
      else if (value >= 0 && value <= 1) alpha = Math.fround(value);
      return true;
    },
  });
  c.getContext = () => g;
  return c;
}
globalThis.document = { createElement: canvas };
globalThis.Path2D = class {};

function scene({ ids = ['arch', 'kali'], style = 'split', ...rest } = {}) {
  const stats = computeStats(parseHistory('ls\nls\ngit status', { now: 1798000000 }).commands);
  const set = ids.map(by);
  return buildScene({ stats, awards: judge(stats, set), merged: mergeLogos(set, { style, seed: 4 }), logos: set, title: 'Vim Hostage', roast: 'A roast.', who: { user: 'tux', shells: ['zsh'], wm: 'Hyprland', period: 2026 }, ...rest });
}

test('the seam of a merged logo leaves the text at full strength', () => {
  let shades = 0;
  for (const style of STYLES) for (const ids of [['arch', 'kali'], ['arch', 'fedora'], ['arch', 'fedora', 'debian']]) {
    log.length = 0;
    const s = scene({ ids, style });
    shades += s.ops.filter((op) => op.cells?.some((c) => '░▒▓'.includes(c.c))).length;
    const card = new CardRenderer(canvas());
    for (let frame = 0; frame < 2; frame++) card.draw(s, { width: 900 });
    const letters = log.filter((l) => l.text);
    assert.ok(letters.length > 100);
    assert.deepEqual(letters.filter((l) => l.alpha !== 1), [], `${style} ${ids}`);
  }
  assert.ok(shades > 0);
});

test('no picture shrinks by more than half in one step', () => {
  for (const frame of Object.keys(FRAMES)) for (const [width, crt] of [[390, LIVE], [1500, LIVE], [2700, EXPORT]]) {
    log.length = 0;
    new CardRenderer(canvas()).draw(scene({ frame }), { width, crt });
    const steps = log.filter((l) => l.to?.length);
    assert.ok(steps.length > 6);
    for (const { from, to } of steps) for (const i of [0, 1]) assert.ok(from[i] <= to[i] * 2 + 2, `${frame} at ${width}: ${from} to ${to}`);
  }
});
