import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPalette, filmstrip, GifEncoder } from '../src/card/gif.js';

/** A plain GIF reader, written from the spec, to check the encoder against. */
function decode(bytes) {
  let i = 0;
  const word = () => bytes[i++] | (bytes[i++] << 8);
  assert.equal(String.fromCharCode(...bytes.slice(0, 6)), 'GIF89a');
  i = 6;
  const [w, h] = [word(), word()];
  assert.equal(bytes[i], 0xf7);
  i += 3;
  const palette = bytes.slice(i, (i += 768));
  const screen = new Uint8Array(w * h).fill(255);
  const frames = [];
  let delay = 0;
  let loops = false;
  while (bytes[i] !== 0x3b) {
    const kind = bytes[i++];
    if (kind === 0x21) {
      const label = bytes[i++];
      if (label === 0xf9) { delay = (bytes[i + 2] | (bytes[i + 3] << 8)) * 10; assert.equal(bytes[i + 4], 255); }
      if (label === 0xff) loops = true;
      while (bytes[i]) i += bytes[i] + 1;
      i++;
      continue;
    }
    assert.equal(kind, 0x2c);
    const [x, y, fw, fh] = [word(), word(), word(), word()];
    i += 2;
    const data = [];
    while (bytes[i]) { data.push(...bytes.slice(i + 1, i + 1 + bytes[i])); i += bytes[i] + 1; }
    i++;
    let [bit, width, table, previous] = [0, 9, [], null];
    const reset = () => { table = Array.from({ length: 258 }, (_, n) => (n < 256 ? [n] : [])); width = 9; previous = null; };
    const pixels = [];
    for (;;) {
      let code = 0;
      for (let n = 0; n < width; n++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << n;
      if (code === 256) { reset(); continue; }
      if (code === 257) break;
      const entry = table[code] ?? [...previous, previous[0]];
      assert.ok(table[code] || code === table.length, 'code is valid');
      for (const p of entry) pixels.push(p);
      if (previous && table.length < 4096) table.push([...previous, entry[0]]);
      if (table.length === 1 << width && width < 12) width++;
      previous = entry;
    }
    assert.equal(pixels.length, fw * fh);
    pixels.forEach((p, n) => { if (p !== 255) screen[(y + Math.floor(n / fw)) * w + x + (n % fw)] = p; });
    frames.push({ delay, x, y, fw, fh, screen: screen.slice() });
  }
  return { w, h, palette, frames, loops };
}

const picture = (w, h, at) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4);
  return data;
};

test('a film survives being encoded and decoded', () => {
  const [w, h] = [97, 61];
  const noisy = picture(w, h, (x, y) => [(x * 37 + y * 91) & 255, (x * y * 7) & 255, (x ^ y) * 4 & 255]); // forces many LZW resets
  const boxed = picture(w, h, (x, y) => (x > 20 && x < 40 && y > 10 && y < 20 ? [255, 90, 84] : [...noisy.slice((y * w + x) * 4, (y * w + x) * 4 + 3)]));
  const palette = buildPalette([noisy, boxed]);
  const gif = new GifEncoder(w, h, palette);
  gif.add(noisy, 100);
  gif.add(noisy, 300); // nothing changed, so it joins the frame before
  gif.add(boxed, 500);
  const out = decode(gif.finish());
  assert.deepEqual([out.w, out.h, out.loops], [w, h, true]);
  assert.deepEqual(out.frames.map((f) => f.delay), [400, 500]);
  assert.ok(!out.frames[0].screen.includes(255), 'the first frame covers everything');
  assert.deepEqual([out.frames[1].x, out.frames[1].y, out.frames[1].fw, out.frames[1].fh], [21, 11, 19, 9], 'the second holds only the change');
  out.frames.forEach((f, n) => {
    const want = n ? boxed : noisy;
    let error = 0;
    f.screen.forEach((p, i) => { for (let k = 0; k < 3; k++) error += Math.abs(out.palette[p * 3 + k] - want[i * 4 + k]); });
    assert.ok(error / (w * h * 3) < 16, `average error ${error / (w * h * 3)}`);
  });
});

test('flat colours stay exact enough to read text', () => {
  const data = picture(64, 64, (x, y) => (x % 16 < 3 && y % 16 < 12 ? [63, 220, 255] : [7, 11, 16]));
  const palette = buildPalette([data]);
  const gif = new GifEncoder(64, 64, palette);
  gif.add(data, 100);
  const { frames, palette: p } = decode(gif.finish());
  const at = (x, y) => [...p.slice(frames[0].screen[y * 64 + x] * 3, frames[0].screen[y * 64 + x] * 3 + 3)];
  assert.deepEqual(at(1, 1), [63, 220, 255]);
  assert.deepEqual(at(10, 14), [7, 11, 16]);
});

test('the film types the command, prints the card, then holds it', () => {
  const frames = filmstrip({ typing: [800, 1500], duration: 4000 });
  assert.ok(frames[0].t < 800, 'starts on the empty prompt');
  assert.ok(frames.filter((f) => f.t >= 800 && f.t < 1500).length > 10, 'typing is slow enough to read');
  assert.equal(frames.at(-1).t, Infinity);
  const ms = (list) => list.reduce((n, f) => n + f.delay, 0);
  assert.ok(ms(frames.filter((f) => f.t === Infinity)) >= 4000, 'the finished card stays on screen');
  assert.ok(ms(frames) < 12000);
});
