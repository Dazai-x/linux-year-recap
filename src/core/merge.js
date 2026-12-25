// Merges one to three ASCII logos into one grid.
//
// A grid is an array of rows, and every row holds the same number of cells.
// A cell is null when blank, else { c: character, k: colour number in its own
// logo, s: which logo it came from }. Seam characters also have g: true.
import { rng } from './rng.js';

export const STYLES = ['split', 'diagonal', 'glitch', 'fill'];

/** Reads a logos.json entry into a grid of exactly w by h, centred. */
export function padLogo(logo, w = logo.w, h = logo.h, s = 0) {
  const left = Math.floor((w - logo.w) / 2);
  const top = Math.floor((h - logo.h) / 2);
  return Array.from({ length: h }, (_, y) => {
    const chars = logo.art[y - top] ?? '';
    const inks = logo.ink[y - top] ?? '';
    return Array.from({ length: w }, (_, x) => {
      const c = chars[x - left];
      return c && c !== ' ' ? { c, k: Number(inks[x - left]), s } : null;
    });
  });
}

/** Makes shares positive and sum to 1. Missing shares are split evenly. */
export function normalizeShares(shares, n) {
  const list = Array.from({ length: n }, (_, i) => Math.max(0, shares?.[i] ?? 1));
  const sum = list.reduce((a, b) => a + b, 0);
  return sum > 0 ? list.map((v) => v / sum) : list.map(() => 1 / n);
}

/** Which logo owns position p (0 to 1) when they sit side by side by share. */
function ownerAt(p, shares) {
  let edge = 0;
  for (let i = 0; i < shares.length - 1; i++) {
    edge += shares[i];
    if (p < edge) return i;
  }
  return shares.length - 1;
}

function split(grids, shares, w, h, random) {
  const seams = [];
  let edge = 0;
  for (let i = 0; i < shares.length - 1; i++) seams.push((edge += shares[i]) * w);
  const drift = seams.map(() => 0);
  return Array.from({ length: h }, (_, y) => {
    const torn = random() < 0.22;
    const cuts = seams.map((seam, i) => {
      drift[i] = Math.max(-2, Math.min(2, drift[i] + Math.floor(random() * 3) - 1));
      const jump = torn ? (random() < 0.5 ? -1 : 1) * (2 + Math.floor(random() * 3)) : 0;
      return Math.max(0, Math.min(w, Math.round(seam) + drift[i] + jump));
    });
    const row = Array.from({ length: w }, (_, x) => {
      let owner = 0;
      while (owner < cuts.length && x >= cuts[owner]) owner++;
      return grids[owner][y][x];
    });
    cuts.forEach((x, i) => {
      // Static along the seam, only where there is a drawing to disturb.
      if ((row[x] || row[x - 1]) && x < w && random() < 0.5) {
        row[x] = { c: '░▒▓▌▐'[Math.floor(random() * 5)], k: 0, s: random() < 0.5 ? i : i + 1, g: true };
      }
    });
    return row;
  });
}

function diagonal(grids, shares, w, h) {
  // A character is about twice as tall as it is wide, so 2 columns per row is 45 degrees.
  const length = w + 2 * h;
  const period = length / (grids.length === 2 ? 2 : 1.5);
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const at = (px) => ownerAt(((px + 2 * (h - 1 - y)) % period) / period, shares);
      const owner = at(x);
      return x > 0 && at(x - 1) !== owner ? null : grids[owner][y][x]; // a one-column cut between slices
    }));
}

function glitch(grids, shares, w, h, random) {
  const credit = shares.map(() => 0);
  return Array.from({ length: h }, (_, y) => {
    shares.forEach((s, i) => { credit[i] += s; });
    let owner = credit.indexOf(Math.max(...credit));
    credit[owner] -= 1;
    // A shorter logo has blank rows above and below it. Show another one there.
    if (!grids[owner][y].some(Boolean)) owner = Math.max(0, grids.findIndex((g) => g[y].some(Boolean)));
    const shift = random() < 0.25 ? (random() < 0.5 ? -1 : 1) * (1 + Math.floor(random() * 2)) : 0;
    return Array.from({ length: w }, (_, x) => grids[owner][y][x - shift] ?? null);
  });
}

function fill(grids, shares, w, h) {
  const [shape, ...donors] = grids;
  if (!donors.length) return shape;
  const split = normalizeShares(shares.slice(1), donors.length);
  // Each donor row as a loop of its drawn characters. Blank rows borrow the nearest drawn one.
  const loops = donors.map((grid) => {
    const rows = grid.map((row) => row.filter(Boolean));
    return rows.map((row, y) => {
      for (let d = 0; !row.length && d < h; d++) row = rows[y - d]?.length ? rows[y - d] : rows[y + d] ?? [];
      return row;
    });
  });
  return shape.map((row, y) =>
    row.map((cell, x) => {
      if (!cell) return null;
      const d = ownerAt((x + 0.5) / w, split);
      const loop = loops[d][y];
      return donors[d][y][x] ?? loop[x % loop.length];
    }));
}

/**
 * @param logos one to three entries from logos.json
 * @param {{style?: string, shares?: number[], seed?: number}} options
 *   For "fill", the first logo gives the shape and the shares divide the others.
 * @returns {{w: number, h: number, rows: (object|null)[][]}}
 */
export function mergeLogos(logos, { style = 'split', shares, seed = 1 } = {}) {
  const w = Math.max(...logos.map((l) => l.w));
  const h = Math.max(...logos.map((l) => l.h));
  const grids = logos.map((logo, s) => padLogo(logo, w, h, s));
  if (grids.length === 1) return { w, h, rows: grids[0] };
  if (!STYLES.includes(style)) throw new Error(`Unknown style: ${style}`);
  const merge = { split, diagonal, glitch, fill }[style];
  return { w, h, rows: merge(grids, normalizeShares(shares, grids.length), w, h, rng(seed)) };
}

/**
 * Moves the border between two neighbours in a list of whole percentages.
 * Everything else stays put, the sum stays 100 and nobody drops below 5.
 * @param {number} at the new position of border `index`, counted from the left
 */
export function moveBorder(percents, index, at) {
  const min = 5;
  const left = percents.slice(0, index).reduce((a, b) => a + b, 0);
  const pair = percents[index] + percents[index + 1];
  const first = Math.max(min, Math.min(pair - min, Math.round(at) - left));
  return percents.map((v, i) => (i === index ? first : i === index + 1 ? pair - first : v));
}
