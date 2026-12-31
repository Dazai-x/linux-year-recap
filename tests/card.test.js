import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PAGES } from '../src/card/pages.js';
import { accentOf, COLORS, contrast, inkFor, makePalette } from '../src/card/palette.js';
import { judge, toolkit } from '../src/core/awards.js';
import { summarize } from '../src/core/friend.js';
import { caretAt } from '../src/card/gif.js';
import { FRAMES, geometry, offSwitches, SHAPES } from '../src/card/frames.js';
import { brandFor, buildScene, cleanUser, FONTS, systemNames } from '../src/card/scene.js';
import { mergeLogos } from '../src/core/merge.js';
import { parseHistory } from '../src/core/parse.js';
import { computeStats } from '../src/core/stats.js';

const { logos } = JSON.parse(readFileSync(new URL('../src/data/logos.json', import.meta.url)));
const by = (id) => logos.find((l) => l.id === id);

// Two more fonts, like the visitor's own can be: letters of many widths, in all wider or narrower than usual.
const uneven = (all) => (text, bold) => [...text].reduce((n, c) => n + ('MWmw@%'.includes(c) ? 1.8 : " iljtfr.,:;!'|()".includes(c) ? 0.55 : 1), 0) * all * (bold ? 1.1 : 1);
FONTS.wide = { ...FONTS.own, cols: uneven(1.3) };
FONTS.narrow = { ...FONTS.own, cols: uneven(0.8) };

function scene({ text = 'ls\nls\ngit status', hidden, ids = ['arch', 'kali'], ...rest } = {}) {
  const stats = computeStats(parseHistory(text, { now: 1798000000 }).commands, { hidden: new Set(hidden) });
  const set = ids.map(by);
  return buildScene({ stats, awards: judge(stats, set), merged: mergeLogos(set), logos: set, title: 'Vim Hostage', roast: 'A roast that is long enough to need wrapping on a narrow card, twice over in fact.', who: { user: 'tux', shells: ['zsh'], period: 'recent' }, ...rest });
}
const drawn = (s) => s.ops.map((o) => o.str ?? '').join('\n');

/** Every op's box, whatever kind it is. */
function boxes(op) {
  if (op.kind === 'cells') return op.cells.map((c) => [c.x, op.y, c.x + op.cw, op.y + op.ch]);
  if (op.kind === 'text') return [[op.x, op.y - op.size * op.stretch * 0.6, op.x + op.w, op.y]];
  if (op.kind === 'poly') return op.points.map(([x, y]) => [x, y, x, y]);
  return [[op.x, op.y, op.x + op.w, op.y + op.h]];
}

/** Two texts, or a text and a bar, that lie on top of each other. */
function clash(s) {
  const all = s.ops.filter((op) => (op.kind === 'text' && op.str.trim()) || op.kind === 'bar').map((op) => [op, ...boxes(op)[0]]);
  for (const [a, l, t, r, b] of all) for (const [z, l2, t2, r2, b2] of all) {
    if (a !== z && Math.min(r, r2) - Math.max(l, l2) > 0.5 && Math.min(b, b2) - Math.max(t, t2) > 0.5) return `"${a.str ?? 'a bar'}" on "${z.str ?? 'a bar'}"`;
  }
}

test('everything stays inside the screen and off the rest, on every page, in every window, shape and font', () => {
  const day = (i, h) => 1767225600 + i * 86400 + h * 3600;
  const long = Array.from({ length: 5 }, (_, i) => `: ${day(i, i)}:0;${'x'.repeat(23)}${'abcde'[i]}\n`.repeat(4 + i)).join('')
    + ['nmap', 'vim', 'nano', 'emacs', 'git', 'gti', 'dokcer', 'docker', 'chattr', 'pacman', 'man'].map((c, i) => `: ${day(i, i * 2)}:0;sudo ${c}\n`.repeat(c === 'gti' || c === 'dokcer' ? 1 : 9)).join('');
  const who = { user: 'a'.repeat(20), shells: ['powershell', 'bash', 'fish'], wm: 'W'.repeat(20), wsl: true, period: 'all' };
  let checked = 0;
  for (const page of Object.keys(PAGES)) for (const frame of Object.keys(FRAMES)) for (const shape of Object.keys(SHAPES)) for (const font of Object.keys(FONTS)) {
    for (const [ids, text] of [[['windows_11', 'endeavouros', 'cachyos'], long], [['manjaro'], 'ls\ngit x']]) {
      const stats = computeStats(parseHistory(text, { now: 1798000000 }).commands);
      const mine = summarize({ stats, user: who.user, period: 'all', title: 'W'.repeat(28), systems: ids });
      const s = scene({ page, text, ids, frame, shape, font, who, link: 'a-rather-long-name.example.com', title: 'W'.repeat(28), tools: toolkit(stats), duel: page === 'versus' ? { mine, friend: { ...mine, total: 1e8, user: 'b'.repeat(20) }, mySystems: systemNames(ids.map(by), true), friendSystems: 'Pop!_OS + EndeavourOS + openSUSE' } : undefined });
      const [x, y, w, h] = geometry(frame, shape).screen;
      for (const op of s.ops) for (const [l, t, r, b] of boxes(op)) {
        checked++;
        assert.ok(l >= x - 0.01 && t >= y && r <= x + w && b <= y + h, `${page} ${frame} ${shape} ${font} ${op.kind} "${op.str ?? ''}" ${[l, t, r, b].map(Math.round)} in ${[x, y, x + w, y + h].map(Math.round)}`);
      }
      assert.equal(clash(s), undefined, `${page} ${frame} ${shape} ${font}`);
    }
  }
  assert.ok(checked > 100000);
});

test('columns line up in every font', () => {
  const text = `${'ls\n'.repeat(99)}vim\nnano\nemacs`;
  const stats = computeStats(parseHistory(text, { now: 1798000000 }).commands);
  const how = judge(stats, ['arch', 'kali'].map(by)).earned.slice(0, 4).map((a) => a.how);
  assert.ok(how.length > 2);
  for (const font of Object.keys(FONTS)) for (const [page, strs] of [['trophies', how], ['boot', ['] ']]]) {
    const found = scene({ page, text, font }).ops.filter((op) => strs.includes(op.str));
    assert.ok(found.length > 2, page);
    assert.equal(new Set(found.map((op) => Math.round(op.x))).size, 1, `${page} ${font}`);
  }
});

test('every page works with an empty history and has a text version', () => {
  for (const page of Object.keys(PAGES).filter((p) => p !== 'versus')) {
    assert.doesNotThrow(() => scene({ page, text: '' }), page);
    const { text } = scene({ page, text: ': 1767225600:0;ls\n: 1767229200:0;vim x' });
    assert.ok(text.length > 60 && !/undefined|NaN|null/.test(text), `${page}: ${text}`);
  }
});

test('hidden commands stay off every page', () => {
  const text = 'nmap x\n'.repeat(9) + 'sudo vim a\n'.repeat(5) + 'ls\n'.repeat(3) + 'git x\n';
  for (const page of Object.keys(PAGES).filter((p) => p !== 'versus')) {
    const s = scene({ page, text, hidden: ['nmap', 'sudo'], roast: null });
    assert.doesNotMatch(drawn(s) + s.text, /nmap|sudo/i, page);
  }
});

test('the pentester edition changes the plate, the prompt and the list', () => {
  const s = scene({ tools: [{ name: 'nmap', count: 9 }, { name: 'ffuf', count: 3 }] });
  assert.equal(s.brand, 'Pentester Edition');
  assert.match(drawn(s), /Weapon of choice/);
  assert.match(drawn(s), /~# /);
  assert.doesNotMatch(drawn(s), /git/);
});

test('the default card is 4:3 and its text is big enough to read on a phone', () => {
  const s = scene();
  assert.deepEqual([s.geo.w, s.geo.h, s.wear, s.fisheye], [1600, 1200, 'none', true]);
  const body = s.ops.find((o) => o.str === 'Shell: ');
  assert.ok(body.size * (370 / s.geo.w) > 12, `${body.size}px at 1600 wide`);
});

test('the address stands small, light and slanted at the end', () => {
  const s = scene({ link: 'recap.example' });
  const op = s.ops.find((o) => o.str === 'recap.example');
  assert.ok(op.light && op.size < s.ops.find((o) => o.str === 'Shell: ').size * 0.6);
  assert.ok(s.text.endsWith('recap.example'));
  assert.ok(!scene().ops.some((o) => o.light));
});

test('Windows systems change the prompt, the labels and the name plate', () => {
  const win = scene({ ids: ['windows_11'], who: { user: 'tux', shells: ['powershell'], period: 'recent' } });
  assert.match(drawn(win), /PS C:\\Users\\tux> /);
  assert.match(drawn(win), /System: /);
  assert.match(drawn(win), /As admin: /);
  assert.equal(win.brand, 'Windows Year Recap');
  assert.match(drawn(scene({ ids: ['windows_11'], who: { user: 'tux', shells: ['cmd'], period: 'recent' } })), /^C:\\Users/m);
  assert.equal(brandFor([by('arch'), by('windows_11')]), 'Linux + Windows Year Recap');
});

test('WSL belongs to the Linux side', () => {
  assert.equal(systemNames([by('ubuntu'), by('windows_11')], true), 'Ubuntu on WSL + Windows 11');
  assert.equal(systemNames([by('windows_11'), by('arch'), by('kali')], true), 'Windows 11 + Arch + Kali on WSL');
  assert.equal(systemNames([by('windows_11')], true), 'Windows 11');
  assert.equal(systemNames([by('arch'), by('kali')], false), 'Arch + Kali');
});

test('without timestamps the card says recent history and has no time stats', () => {
  const s = scene();
  assert.match(drawn(s), /recent-history/);
  assert.doesNotMatch(drawn(s), /Uptime/);
  assert.equal(s.sticker, 'RECENT');
});

test('with timestamps the card shows the year', () => {
  const s = scene({ text: ': 1767225600:0;ls\n: 1767312000:0;ls', who: { user: 'tux', shells: ['zsh'], period: 2026 } });
  assert.match(drawn(s), /--year 2026/);
  assert.match(drawn(s), /2 active days/);
  assert.equal(s.sticker, '2026');
});

test('hidden commands are not drawn', () => {
  const s = scene({ text: 'nmap x\n'.repeat(9) + 'sudo ls\n'.repeat(5), hidden: ['nmap', 'sudo'] });
  for (const out of [drawn(s), s.text]) assert.doesNotMatch(out, /nmap|sudo/i);
});

test('usernames keep only the characters Linux allows', () => {
  assert.equal(cleanUser('<img src=x onerror=1>'), 'imgsrcxonerror1');
  assert.equal(cleanUser('ab\u202Ecd \u0000/../x'), 'abcd..x');
  assert.equal(cleanUser('a'.repeat(50)).length, 20);
  assert.match(drawn(scene({ who: { user: '', shells: ['zsh'], period: 'recent' } })), /user/);
});

test('an empty history still makes a card', () => assert.doesNotThrow(() => scene({ text: '' })));

test('every logo has colours in every mode', () => {
  for (const logo of logos) {
    assert.match(accentOf(logo), /^#[0-9a-f]{6}$/);
    for (const mode of Object.keys(COLORS)) {
      const p = makePalette(mode, [logo, by('fedora'), by('kali')]);
      logo.colors.forEach((_, k) => assert.match(p.ink(0, k, false), /^#[0-9a-f]{6}$/));
      assert.equal(p.glows.length, 3);
    }
  }
});

test('the window manager has its own line, and only when there is one', () => {
  const who = { user: 'tux', shells: ['zsh'], period: 'recent' };
  for (const page of ['overview', 'neofetch', 'clock']) {
    assert.match(drawn(scene({ page, who: { ...who, wm: 'Hyprland' } })), /Shell: \nzsh\nWM: \nHyprland\n/, page);
    for (const wm of ['KDE', 'xfce']) assert.match(drawn(scene({ page, who: { ...who, wm } })), new RegExp(`Shell: \nzsh\nDE: \n${wm}\n`), `${page}: desktops have their own line`);
    for (const wm of [undefined, '', '   ']) assert.doesNotMatch(drawn(scene({ page, who: { ...who, wm } })), /WM|DE:/, page);
  }
  const odd = drawn(scene({ who: { ...who, wm: '<b>x</b>\u202e\n漢字 my own very long window manager' } }));
  assert.match(odd, /WM: \n<b>x<\/b>  ?my own very?.*\n/, 'odd characters go, and it stays short');
});

test('text can be read in every colour scheme', () => {
  for (const mode of Object.keys(COLORS)) for (const logo of logos) for (const pentest of [false, true]) {
    const p = makePalette(mode, [logo], { pentest });
    for (const [part, least] of [['text', 7], ['bright', 7], ['accent', 3], ['dim', 2.2]]) {
      for (const back of [p.screen, p.bg ?? p.screen]) assert.ok(contrast(p[part], back) >= least, `${mode} ${logo.id} ${part} ${contrast(p[part], back).toFixed(1)}`);
    }
  }
});

test('every accent can be printed on the manual', () => {
  assert.equal(Math.round(contrast('#ffffff', '#000000')), 21);
  for (const logo of logos) for (const mode of Object.keys(COLORS)) assert.ok(contrast(inkFor(makePalette(mode, [logo]).accent, '#f6eeda'), '#f6eeda') >= 4.5, logo.id);
});

test('merged logos of the same colour can be told apart', () => {
  const p = makePalette('distro', [by('fedora'), by('kali')]);
  assert.notEqual(p.ink(0, 0), p.ink(1, 0));
});

test('the cursor blinks once before typing, and stays on while typing', () => {
  const seen = Array.from({ length: 200 }, (_, i) => caretAt(i * 10, 1500));
  assert.deepEqual(seen.map((on, i) => (on ? -1 : i * 10)).filter((t) => t >= 0), Array.from({ length: 32 }, (_, i) => 860 + i * 10));
});

test('the cursor always has room of its own after the roast', () => {
  for (const shape of ['4:3', '16:9', '1:1', '4:5']) {
    for (let n = 1; n < 90; n++) {
      const s = scene({ shape, roast: `${'ab '.repeat(n)}end.` });
      const caret = s.ops.find((o) => o.kind === 'rect' && o.caret);
      const last = s.ops.filter((o) => o.kind === 'text' && o.str?.endsWith('end.')).at(-1);
      assert.ok(caret.x >= last.x + last.w, `${shape}, ${n} words`);
    }
  }
});

test('every window can be closed: its button lies on the frame, never on the card', () => {
  for (const frame of Object.keys(FRAMES)) for (const shape of Object.keys(SHAPES)) {
    const geo = geometry(frame, shape);
    const [x, y, w, h] = geo.outer;
    const [, sy, , sh] = geo.screen;
    const spots = offSwitches(frame, geo);
    assert.equal(spots.length, frame === 'win11' ? 2 : 1);
    for (const s of spots) {
      const r = s.size / 2;
      assert.ok(s.x - r >= x && s.x + r <= x + w && s.y - r >= y && s.y + r <= y + h, `${frame} ${shape}: on the frame`);
      assert.ok(FRAMES[frame].crt ? s.y - r > sy + sh : s.y + r <= sy, `${frame} ${shape}: off the card`);
    }
  }
});
