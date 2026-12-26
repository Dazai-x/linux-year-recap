import assert from 'node:assert/strict';
import test from 'node:test';

// The spider only needs these few things from a browser to live its life.
globalThis.addEventListener = () => {};
globalThis.requestAnimationFrame = () => 0;
globalThis.document = { documentElement: { classList: { toggle() {}, remove() {}, add() {} } }, hidden: false };
const { Spider } = await import('../src/ui/spider.js');

const DESKTOP = [306, 300, { x: 95, y: 164, w: 670, h: 498, brow: 40, floor: 810 }, 3];
const SMALL = [260, 200, { x: 22, y: 86, w: 640, h: 400, brow: 34, floor: 560 }, 3];
const WINDOW = [306, 300, { x: 95, y: 164, w: 670, h: 498, brow: 6, floor: 810 }, 3]; // a frame thinner than the spider
const PHONE = [195, 178, { x: 12, y: 12, w: 366, h: 275, brow: 22, floor: 292 }, 2];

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

for (const [name, view] of Object.entries({ DESKTOP, SMALL, WINDOW, PHONE })) {
  test(`${name.toLowerCase()}: it lives on the upper frame, goes behind, peeks, and climbs over`, () => {
    for (const seed of [1, 22, 333, 4444]) {
      let hidden = 0, front = 0, peeks = 0, climbs = 0, was = null, stuck = 0;
      live(view, 6, seed, (s, before, t) => {
        const gap = s.gap(s.at);
        assert.ok(Number.isFinite(s.at.x + s.at.y + s.heading));
        if (t && s.behind !== before.behind) assert.ok(before.gap >= 14, `changed sides ${before.gap} from the monitor`);
        if (s.hidden()) hidden++;
        if (!s.behind && gap < 9) front++;
        const b = s.bounds();
        // Five pixels of body and the feet that stand on something
        if (!s.behind && gap < 9 && s.at.x > b.x && s.at.x < b.x + b.cw) assert.ok(s.at.y + 5 <= b.y + b.brow + 1, `${s.state} in front of the card at ${s.at.y - b.y}`);
        if (s.state === 'pause' && was !== 'pause' && s.behind && Math.abs(gap) < 5) peeks++;
        if (!s.behind && gap < 9 && before.gap >= 9) climbs++;
        was = s.state;
        stuck = Math.hypot(s.at.x - before.x, s.at.y - before.y) < 0.01 ? stuck + 1 : 0;
        assert.ok(stuck < 60 * 5, `stood still for five seconds in ${s.state}`);
      });
      assert.ok(hidden > 60 * 15 && hidden < 60 * 200, `hidden for ${Math.round(hidden / 60)}s of 360`);
      assert.ok(front > 60 * 60, `on the frame for ${Math.round(front / 60)}s of 360`);
      assert.ok(peeks >= 2 && climbs >= 3, `${peeks} peeks, ${climbs} climbs`);
    }
  });
}

test('a sudden move sends it behind the monitor, and it comes back', () => {
  let hid = 0, back = 0;
  for (let seed = 1; seed < 40; seed++) {
    let scared = 0, gone = false, returned = false;
    live(DESKTOP, 0.7, seed * 77, (s, _, t) => {
      if (!scared && t > 2 && !s.behind && s.gap(s.at) < 9 && ['walk', 'pause'].includes(s.state)) { scared = t; Object.assign(s.mouse, { x: s.at.x + 5, y: s.at.y + 5, inside: true, fast: 20 }); } else if (scared) s.mouse.inside = false;
      if (scared && t - scared < 3 && s.hidden()) gone = true; // at once, not on a later stroll
      if (gone && !s.behind && s.gap(s.at) < 9) returned = true;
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
      if (called && !swung && s.state === 'swing') { swung = true; assert.ok(t - called < 5, `took ${t - called}s`); }
    });
    if (called) { calls++; assert.ok(swung, `seed ${seed}`); }
  }
  assert.ok(calls > 10, `${calls} calls`);
});

test('it never covers the card, whatever the mouse does', () => {
  for (const view of [DESKTOP, SMALL, WINDOW, PHONE]) {
    let seen = 0, swings = 0;
    const [w, h] = view;
    live(view, 8, 4321, (s, _, t) => {
      s.bored = Math.min(s.bored, 1);
      const spot = Math.floor(t / 7); // rests in a new place every few seconds, the screen included
      const x = (spot * 71) % w, y = (spot * 47) % h;
      if (s.mouse.x !== x) Object.assign(s.mouse, { x, y, inside: true, still: 0, fast: spot % 3 ? 0 : 30 });
      if (Math.floor(t * 60) % 600 === 0 && !s.onScreen(s.mouse)) s.swing(); // and clicks
      const b = s.bounds();
      if (s.state === 'swing') swings++;
      if (!s.behind && s.onScreen({ x: s.at.x, y: s.at.y + 5 }, { ...b, brow: b.brow + 1 }) && s.gap(s.at) < 0) assert.fail(`${s.state} at ${s.at.x},${s.at.y}`);
      seen++;
    });
    assert.ok(seen > 1000 && swings > 60 * 5, `${swings} frames on a thread`);
  }
});

test('dropped on the card by hand, it pulls itself up to the frame at once', () => {
  let since = 0, left = 0;
  live(DESKTOP, 0.5, 9, (s, _, t) => {
    const b = s.bounds();
    if (!since && t > 1) { since = t; Object.assign(s, { behind: false, plan: [], rope: null, state: 'fall', timer: 0.12, speed: { x: 0, y: 0 }, at: { x: b.x + b.cw / 2, y: b.y + b.ch * 0.8 } }); }
    if (since && !left && s.at.y < s.ledge(b) + 4) left = t;
  });
  assert.ok(left && left - since < 2.5, `took ${left - since}s`);
});

test('when the window closes, it moves to the reopen button, and back when it opens', () => {
  const view = [DESKTOP[0], DESKTOP[1], { ...DESKTOP[2] }, DESKTOP[3]];
  const monitor = { ...view[2] };
  const button = { x: 330, y: 380, w: 200, h: 54, brow: 0, floor: monitor.floor };
  let sat = false, back = false, on = 'monitor';
  live(view, 3, 77, (s, _, t) => {
    if (on === 'monitor' && t > 20 && t < 100) { on = 'button'; Object.assign(view[2], button); s.moved(); }
    if (on === 'button' && t > 100) { on = 'again'; Object.assign(view[2], monitor); s.moved(); assert.ok(s.behind, 'the window opens in front of it'); }
    const b = s.bounds();
    const there = !s.behind && Math.abs(s.at.y - s.ledge(b)) < 3 && s.at.x > b.x && s.at.x < b.x + b.cw;
    if (on === 'button' && there) sat = true;
    if (on === 'again' && there) back = true;
    if (on === 'again' && !s.behind && s.gap(s.at, b) < 0) assert.ok(s.at.y + 5 <= b.y + b.brow + 1, `${s.state} in front of the card`);
  });
  assert.ok(sat && back, `sat on the button: ${sat}, came back: ${back}`);
});
