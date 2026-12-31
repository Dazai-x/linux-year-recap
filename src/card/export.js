// Finished files: PNGs in several sizes, and animated GIFs.
import { buildPalette, filmstrip, GifEncoder } from './gif.js';
import { CardRenderer, drawBackdrop, EXPORT } from './render.js';

const MAX_BYTES = 4.8e6; // X refuses images over 5 MB

/** shape: laid out again to suit. canvas: the whole picture. fit: how much of it the card may fill. */
export const SIZES = {
  card: { name: 'Card' },
  post: { name: 'X post', shape: '16:9' },
  story: { name: 'Story', shape: '4:5', canvas: [1080, 1920], fit: 0.97 },
  wallpaper: { name: 'Wallpaper', canvas: [2560, 1440], fit: 0.76 },
};

/** Some privacy modes hand out stripes instead of the picture. A colour or two off is fine, and common. */
export function scrambled() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 8, 16);
  const { data } = g.getImageData(0, 0, 16, 16);
  let off = 0;
  for (let i = 0; i < data.length; i += 4) off += Math.abs(data[i] - ((i / 4) % 16 < 8 ? 0 : 255));
  return off / 256 > 16;
}

const toBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no-image'))), 'image/png'));

/** @param {string} size a key of SIZES. Build the scene with that size's shape first. */
export async function exportPng(scene, size = 'card') {
  const { w, h } = scene.geo;
  const { canvas: whole, fit } = SIZES[size];
  const canvas = document.createElement('canvas');
  if (whole) {
    [canvas.width, canvas.height] = whole;
    const card = document.createElement('canvas');
    const k = Math.min((whole[0] * fit) / w, (whole[1] * fit) / h);
    new CardRenderer(card).draw(scene, { width: Math.round(w * k), crt: EXPORT });
    const g = canvas.getContext('2d');
    const [x, y] = [Math.round((whole[0] - card.width) / 2), Math.round((whole[1] - card.height) * 0.45)];
    const [ox, oy, ow, oh] = scene.geo.outer.map((v) => v * k);
    drawBackdrop(g, whole[0], whole[1], [x + ox, y + oy, ow, oh], scene.pal.accent, 4);
    g.drawImage(card, x, y);
    return toBlob(canvas);
  }
  for (const side of [2400, 2000, 1700, 1400]) {
    new CardRenderer(canvas).draw(scene, { width: Math.round((w * side) / Math.max(w, h)), crt: EXPORT, backdrop: true });
    const blob = await toBlob(canvas);
    if (blob.size < MAX_BYTES || side === 1400) return blob;
  }
}

/**
 * Films one or more pages: the command is typed, the output prints, the cursor
 * blinks, and the next page begins on a clear screen.
 * @param scenes from buildScene(), all of the same shape
 * @param {(share: number) => boolean} progress called with 0 to 1; return false to stop
 * @returns {Promise<Blob|null>} null when stopped
 */
export async function exportGif(scenes, progress) {
  const { w, h } = scenes[0].geo;
  const width = Math.round((w * 1080) / Math.max(w, h));
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const film = new CardRenderer(canvas);
  const stills = new Map(); // a held card is only ever two pictures, cursor on and cursor off
  const shoot = ({ scene, t, caret }) => {
    const key = t === Infinity ? `${scenes.indexOf(scene)}${caret}` : null;
    if (key && stills.has(key)) return stills.get(key);
    film.draw(scene, { t, caret, width, crt: EXPORT, backdrop: true });
    const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
    if (key) stills.set(key, data);
    return data;
  };
  const frames = scenes.flatMap((scene, i) => filmstrip(scene, i === scenes.length - 1 ? 9 : 5).map((f) => ({ ...f, scene })));
  const palette = buildPalette([shoot(frames[0]), ...scenes.map((scene) => shoot({ scene, t: Infinity, caret: true }))]);
  const gif = new GifEncoder(canvas.width, canvas.height, palette);
  for (const [i, frame] of frames.entries()) {
    gif.add(shoot(frame), frame.delay);
    if (!progress((i + 1) / frames.length)) return null;
    await new Promise((resolve) => setTimeout(resolve)); // let the page breathe
  }
  return new Blob([gif.finish()], { type: 'image/gif' });
}
