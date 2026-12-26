// Pixel art written as text: every letter is a colour, a dot is see-through.
// The room, the icons, the spider and the mouse pointers all use this palette.
export const PALETTE = {
  k: '#1a1c2c', p: '#6b3a8c', r: '#c8405a', o: '#ef7d57', y: '#ffcd75', l: '#a7f070', g: '#38b764', t: '#257179',
  n: '#29366f', b: '#3b5dc9', s: '#41a6f6', c: '#73eff7', w: '#f4f4f4', a: '#94b0c2', d: '#566c86', e: '#333c57',
  W: '#a8693f', D: '#6b4030', B: '#dccfae', T: '#c9643c', v: '#8f62f0', V: '#c3a5ff', m: '#ff8fb1',
};

/** Paints rows of letters on a canvas context, `size` pixels a letter. */
export function paintPixels(g, rows, x = 0, y = 0, size = 1) {
  rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    g.fillStyle = PALETTE[c];
    g.fillRect(x + i * size, y + j * size, size, size);
  }));
}
