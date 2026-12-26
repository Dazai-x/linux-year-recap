import assert from 'node:assert/strict';
import test from 'node:test';

// The spider only needs these few things from a browser to live its life.
globalThis.addEventListener = () => {};
globalThis.requestAnimationFrame = () => 0;
globalThis.document = { documentElement: { classList: { toggle() {}, remove() {}, add() {} } }, hidden: false };
const { Spider } = await import('../src/ui/spider.js');

const DESKTOP = [306, 300, { x: 95, y: 164, w: 670, h: 498, floor: 810 }, 3];
const SMALL = [260, 200, { x: 22, y: 86, w: 640, h: 400, floor: 560 }, 3];
const PHONE = [195, 178, { x: 12, y: 12, w: 366, h: 275, floor: 292 }, 2];

/** Lets a spider live for some minutes, and calls `each` sixty times a second. */
function live([w, h, card, pixel], minutes, seed, each = () => {}) {
  let n = seed;
  Math.random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const spider = new Spider({ width: w, height: h, clientWidth: w * pixel, classList: { toggle() {} } }, { matches: false, addEventListener() {} }, () => card);
  spider.pixel = pixel;
  spider.bored = Infinity;
  for (let i = 0; i < minutes * 3600; i++) {
    const was = { behind: spider.behind, gap: spider.gap(spider.at), x: spider.at.x, y: spider.at.y };
    spider.last = i * 16.7;
    spider.live(1 / 60);
    each(spider, was, i / 60);
  }
  return spider;
}
const random = Math.random;
test.afterEach(() => { Math.random = random; });

for (const [name, view] of Object.entries({ DESKTOP, SMALL, PHONE })) {
  test(`${name.toLowerCase()}: it goes behind the monitor, peeks, and climbs over`, () => {
    for (const seed of [1, 22, 333, 4444]) {
      let hidden = 0, front = 0, peeks = 0, climbs = 0, was = null, stuck = 0;
      live(view, 6, seed, (s, before) => {
        const gap = s.gap(s.at);
        assert.ok(Number.isFinite(s.at.x + s.at.y + s.heading));
        if (s.behind !== before.behind) assert.ok(before.gap >= 14, `changed sides ${before.gap} from the monitor`);
        if (s.hidden()) hidden++;
        if (!s.behind && gap < 0) front++;
        if (s.state === 'pause' && was !== 'pause' && s.behind && Math.abs(gap) < 5) peeks++;
        if (!s.behind && gap < 0 && before.gap >= 0) climbs++;
        was = s.state;
        stuck = Math.hypot(s.at.x - before.x, s.at.y - before.y) < 0.01 ? stuck + 1 : 0;
        assert.ok(stuck < 60 * 5, `stood still for five seconds in ${s.state}`);
      });
      assert.ok(hidden > 60 * 15 && hidden < 60 * 200, `hidden for ${Math.round(hidden / 60)}s of 360`);
      assert.ok(front > 60 * 60, `on the screen for ${Math.round(front / 60)}s of 360`);
      assert.ok(peeks >= 2 && climbs >= 3, `${peeks} peeks, ${climbs} climbs`);
    }
  });
}

test('a sudden move sends it behind the monitor, and it comes back', () => {
  let hid = 0, back = 0;
  for (let seed = 1; seed < 40; seed++) {
    let scared = 0, gone = false, returned = false;
    live(DESKTOP, 0.7, seed * 77, (s, _, t) => {
      if (!scared && t > 2 && !s.behind && s.gap(s.at) < -8 && ['walk', 'pause'].includes(s.state)) { scared = t; Object.assign(s.mouse, { x: s.at.x + 5, y: s.at.y + 5, inside: true, fast: 20 }); } else if (scared) s.mouse.inside = false;
      if (scared && t - scared < 3 && s.hidden()) gone = true; // at once, not on a later stroll
      if (gone && !s.behind && s.gap(s.at) < 0) returned = true;
    });
    if (scared) { hid += gone; back += returned; }
  }
  assert.ok(hid >= 20 && back >= 15, `hid ${hid} times, came back ${back} times`);
});

test('called from behind the monitor, it comes out first and then swings', () => {
  let calls = 0;
  for (let seed = 1; seed < 30; seed++) {
    let called = 0, swung = false;
    live(DESKTOP, 1.5, seed * 99, (s, _, t) => {
      Object.assign(s.mouse, { x: 150, y: 40, inside: true, fast: 0, still: 1 });
      if (!called && s.hidden()) { called = t; s.swing(); assert.notEqual(s.state, 'shoot'); }
      if (called && !swung && s.state === 'swing') { swung = true; assert.ok(!s.behind && t - called < 5, `took ${t - called}s`); }
    });
    if (called) { calls++; assert.ok(swung, `seed ${seed}`); }
  }
  assert.ok(calls > 10, `${calls} calls`);
});
