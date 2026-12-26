import assert from 'node:assert/strict';
import test from 'node:test';
import { drawRoom, lightRoom } from '../src/card/dusk.js';

const image = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const paint = (room, o) => { const i = image(room.w, room.h); drawRoom(i, room, [63, 220, 255], { date: new Date(2026, 0, 1, 10, 10), ...o }); return i.data; };
const sum = (data) => data.reduce((a, b) => a + b, 0);
const DESKTOP = [480, 300, { x: 31, y: 56, w: 219, h: 163 }, { right: 302, front: 270 }];
const PHONE = [130, 281, { x: 6, y: 5, w: 118, h: 88 }, { right: 130, front: 100 }];
const WALLPAPER = [640, 360, { x: 158, y: 40, w: 324, h: 250 }];

test('the room uses four flat tones and no others', () => {
  const data = paint(lightRoom(...DESKTOP), { t: 3 });
  const colors = new Set();
  for (let i = 0; i < data.length; i += 4) colors.add(`${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3]}`);
  assert.equal(colors.size, 4);
});

test('it is dark until the screen lights up', () => {
  const room = lightRoom(...DESKTOP);
  const [off, half, on] = [0, 0.5, 1].map((glow) => sum(paint(room, { glow })));
  assert.ok(off < half && half < on);
  assert.equal(new Set(paint(room, { glow: 0 })).size, 4); // one colour and its alpha
});

test('more space means more things, and a phone keeps a bare desk', () => {
  const [phone, desktop, wallpaper] = [PHONE, DESKTOP, WALLPAPER].map((v) => lightRoom(...v));
  const things = (r) => r.solid.reduce((a, b) => a + b, 0);
  assert.equal(things(phone), 0);
  assert.ok(things(desktop) > 4000 && things(wallpaper) > things(desktop));
  assert.ok(desktop.live.cat && desktop.live.snow && desktop.live.clock && desktop.live.steam);
  assert.deepEqual(Object.values(phone.live), [null, null, null, null]);
});

test('nothing on the wall or desk crosses into the manual', () => {
  const room = lightRoom(...DESKTOP);
  for (let y = 0; y < room.h; y++) for (let x = 303; x < room.w; x++) assert.equal(room.solid[y * room.w + x], 0, `${x},${y}`);
});

test('odd sizes are survivable', () => {
  for (const [w, h, card] of [[1, 1, { x: 0, y: 0, w: 1, h: 1 }], [40, 20, { x: -5, y: -5, w: 90, h: 60 }], [300, 200, { x: 299, y: 199, w: 5, h: 5 }], [900, 90, { x: 400, y: 30, w: 60, h: 40 }]]) {
    const room = lightRoom(w, h, card);
    for (const t of [0, 1e3, 1e6]) assert.doesNotThrow(() => paint(room, { t }), `${w}x${h}`);
  }
});
