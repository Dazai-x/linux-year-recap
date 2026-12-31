// Writes on the card. Some browsers won't use a site's fonts: there is a setting
// for it, and blockers and privacy modes do it too. The card's letters sit on a
// grid, so any other font piles them up. Then the letters are drawn as shapes.
// Only the visitor's own font is written off the grid, by its real widths.
import { LETTERS, SIZES } from '../data/probe.js';

const FACES = {
  vt323: ['400', 'VT323, monospace'],
  regular: ['400', '"JetBrains Mono", monospace'],
  bold: ['700', '"JetBrains Mono", monospace'],
  light: ['italic 300', '"JetBrains Mono", monospace'],
  label: ['600', 'Archivo, sans-serif'],
  heavy: ['800', 'Archivo, sans-serif'],
  jersey: ['400', '"Jersey 10", monospace'],
  ibm3270: ['400', '"IBM 3270", monospace'],
  departure: ['400', '"Departure Mono", monospace'],
  courier: ['400', '"Courier Prime", monospace'],
  courierBold: ['700', '"Courier Prime", monospace'],
  own: ['400', 'system-ui, sans-serif'],
  ownBold: ['700', 'system-ui, sans-serif'],
};
const CARD = ['vt323', 'regular', 'bold', 'light', 'label', 'heavy'];
const CHOICE = ['ibm3270', 'departure', 'courier', 'courierBold']; // these come after the first card
const css = (face, size, weight = FACES[face][0]) => `${weight} ${size}px ${FACES[face][1]}`;

const drawn = {}; // the faces that are drawn as shapes: { space, shapes: { letter: [width, path] } }

/** The furthest any letter is from its real size, in 1/1000 of the font size. Browsers call a font loaded even when they don't use it. */
export function misfit(g, face) {
  g.font = css(face, 250); // Chromium measures larger letters roughly
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  return Math.max(...[...LETTERS].map((c, i) => {
    const m = g.measureText(c);
    const seen = [m.width, -m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent, m.actualBoundingBoxRight, m.actualBoundingBoxAscent];
    return Math.max(...seen.map((v, j) => Math.abs(v * 4 - SIZES[face][i][j])));
  }));
}

const canvas = () => document.createElement('canvas').getContext('2d');
const load = (faces) => Promise.race([
  Promise.allSettled(faces.map((f) => document.fonts.load(css(f, 20)))),
  new Promise((r) => setTimeout(r, 3000)),
]);

/** Gets faces ready to write with. Those this browser won't use are drawn as shapes. Returns whether there are any. */
async function prepare(faces, shapes) {
  await load(faces);
  const g = canvas();
  const lost = faces.filter((f) => !(misfit(g, f) < 25)); // also when a size is missing
  if (!lost.length) return false;
  try {
    const { default: letters } = await shapes();
    for (const f of lost) drawn[f] = letters[f];
  } catch {
    // Without the shapes, every letter is still squeezed into its place.
  }
  return true;
}

/**
 * Whether a browser that lost our fonts writes every page in the visitor's own font, from how wide it writes
 * a few lists of fonts. Then it skips even the fonts it has, and writes serif and sans-serif alike. A browser
 * that only blocks web fonts does neither: Chrome on Linux often has no cursive font, but its serif is not its
 * sans-serif.
 */
export const forcesOwn = (wide) => wide('cursive, monospace') === wide('monospace') && wide('serif') === wide('sans-serif');

/** Gets everything ready that the card is written with. Returns whether this browser writes every page in the visitor's own font. */
export async function loadType() {
  const lost = await prepare(CARD, () => import('../data/letters.json'));
  const g = canvas();
  return lost && forcesOwn((fonts) => { g.font = `100px ${fonts}`; return g.measureText(LETTERS).width; });
}

/** The same for the other fonts there are to choose from. */
export const loadChoice = () => prepare(CHOICE, () => import('../data/letters-more.json'));

/** Tells the style sheet when the menus are in another font than the site's, and which size fits their labels. An add-on can do this too, and then the canvas knows nothing of it. */
export async function fitMenus() {
  const menus = ['vt323', 'jersey'];
  await load(menus);
  const measure = (fonts) => {
    const name = document.createElement('span');
    name.textContent = 'Enlightenment'; // the longest one in the menus
    name.style.cssText = `position: absolute; visibility: hidden; height: 1ex; font: 100px ${fonts}`;
    document.body.append(name);
    const { width, height } = name.getBoundingClientRect();
    name.remove();
    return { width, height };
  };
  const { classList, style } = document.documentElement;
  classList.toggle('own-font', menus.some((f) => measure(FACES[f][1]).width === measure('monospace').width));
  // Jersey 10 is narrow: that name is only 4.93 times as wide as the font is large. Other fonts shrink until they
  // need no more room, but stay readable. font-size-adjust wants all this as the height of an x.
  const { width, height } = measure(FACES.jersey[1]);
  style.setProperty('--label', Math.min(0.44, Math.max(0.27, (4.93 * height) / width)));
}

/**
 * Measures the visitor's own font, for FONTS in scene.js. Letters get as large as
 * the other fonts have them, and a wide or a tall font a little smaller.
 */
export function ownFont() {
  const [plain, bold] = ['own', 'ownBold'].map((face) => {
    const { width } = pen(canvas(), face, 100);
    const known = new Map(); // the layout asks for the same words again and again
    return (text) => known.get(text) ?? known.set(text, width(text) / 100).get(text);
  });
  const g = canvas();
  pen(g, 'own', 100);
  const [cap, up, down] = [['H', 'Ascent'], ['bdfhkl', 'Ascent'], ['gjpqy', 'Descent']].map(([text, edge]) => g.measureText(text)[`actualBoundingBox${edge}`] / 100);
  const usual = 'You typed clear 214 times. The mess is still there.';
  const adv = plain(usual) / usual.length;
  const size = Math.min(0.6 / cap, 0.48 / adv, 1 / (up + down));
  if (!(adv > 0.1 && cap > 0.1 && size > 0.1 && size < 4)) return {}; // no sizes, or odd ones
  return { adv, size, drop: 0.465 + (cap * size) / 2, cols: (text, thick) => (thick ? bold : plain)(text) / adv };
}

// From the middle of a line down to where its letters stand, for a size of 1.
const MIDDLE = { label: 0.307, heavy: 0.307, vt323: 0.3 };

/** Writes one line around the height y. `align` says which part of it is at x, `max` how wide it may get. */
export function writeLine(g, face, size, text, x, y, { weight, align = 'left', max } = {}) {
  const { put, width } = pen(g, face, size, weight);
  if (drawn[face]) {
    const w = Math.min(width(text), max ?? Infinity);
    put(text, x - (align === 'center' ? w / 2 : align === 'right' ? w : 0), y + size * MIDDLE[face], max);
  } else {
    g.textAlign = align;
    g.textBaseline = 'middle';
    put(text, x, y, max);
  }
}

/** For tests: draws these faces as shapes. */
export const drawAs = (letters) => Object.assign(drawn, letters);

/**
 * Picks up a pen. Returns `put(text, x, y, max)`, which writes from the left on
 * the baseline and never wider than `max`, and `width(text)`.
 */
export function pen(g, face, size, weight) {
  const own = drawn[face];
  const font = css(face, size, weight);
  g.font = font;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  if (!own) return { put: (text, x, y, max) => g.fillText(text, x, y, max), width: (text) => g.measureText(text).width };
  const em = size / 1000;
  const wide = (c) => own.shapes[c]?.[0] ?? own.space;
  const width = (text) => [...text].reduce((sum, c) => sum + wide(c), 0) * em;
  const put = (text, x, y, max = Infinity) => {
    const squeeze = Math.min(1, max / width(text));
    let at = x;
    for (const c of text) {
      const shape = own.shapes[c];
      const w = wide(c) * em * squeeze;
      if (shape) {
        shape[2] ??= new Path2D(shape[1]);
        g.save();
        g.translate(at, y);
        g.scale(em * squeeze, em);
        g.fill(shape[2]);
        g.restore();
      } else if (c !== ' ') g.fillText(c, at, y, w); // not in our fonts either
      at += w;
    }
  };
  return { put, width };
}
