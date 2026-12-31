import data from './data/logos.json';
import { FRAMES, offSwitches, SHAPES } from './card/frames.js';
import { PAGES } from './card/pages.js';
import { accentOf, COLORS, inkFor, makePalette } from './card/palette.js';
import { CardRenderer, drawIcon, LIVE } from './card/render.js';
import { fitMenus, loadChoice, loadType, ownFont, pen } from './card/type.js';
import { BLINK, caretAt } from './card/gif.js';
import { buildScene, cleanUser, FONTS, SHELLS, systemNames } from './card/scene.js';
import { judge, toolkit } from './core/awards.js';
import { demoHistory } from './core/demo.js';
import { mergeLogos, moveBorder } from './core/merge.js';
import { decodeHistory, parseHistory } from './core/parse.js';
import { cleanTitle, earnedTitles, TITLES } from './core/persona.js';
import { roasts } from './core/roasts.js';
import { collect, LEAST, season, toHash } from './core/share.js';
import { computeStats, defaultYear, guessDistro, listYears } from './core/stats.js';
import { cleanWm, guessWm, WMS } from './core/wm.js';
import { Room } from './room.js';
import { SITE, SITE_URL } from './site.js';
import { drawDiagram } from './ui/diagram.js';
import { $, check, choices, fmt, make, options, radio, still } from './ui/dom.js';
import { initExport } from './ui/export.js';
import { initFriends } from './ui/friends.js';
import { icon, wmIcon } from './ui/icons.js';
import { initIntro } from './ui/intro.js';
import { drawSecrets } from './ui/secrets.js';
import { Spider } from './ui/spider.js';
import { dressWindow } from './ui/windows.js';

const LOGOS = new Map(data.logos.map((l) => [l.id, l]));
const MAX_FILE = 64 * 1024 * 1024;
const isWindowsShell = (s) => s === 'powershell' || s === 'cmd';

// Everything the page knows. It lives in this tab and is gone when it closes.
const state = {
  demo: true,
  sources: [], // one per file or paste: { shell, entries, commands, secrets, exact }
  commands: [], // all of them together
  year: null,
  undated: false, // with a year picked, also count commands that have no date
  hidden: new Set(),
  picked: new Set(), // up to five commands for the list. Empty means the most used
  best: null, // the command of the year. null means work it out
  user: 'tux',
  shells: ['zsh'],
  wm: 'auto', // a name, '' for none, auto to guess it, or custom for the one below
  ownWm: '', // typed by hand
  systems: ['arch', 'kali'],
  unsure: false, // the history doesn't say which distro it is, so plain Linux stands in
  wsl: false,
  shares: [50, 50],
  style: 'split',
  seed: 4,
  page: 'overview',
  edition: false, // the pentester edition, once it is unlocked
  title: null, // null means the best match
  ownTitle: '', // typed by hand. Wins over everything
  roast: 0,
  roastOn: true,
  friend: null, // from a friend's link
  frame: 'crt',
  shape: '4:3',
  glass: 'fisheye', // CRT only
  condition: 'none', // CRT only
  colors: 'distro',
  font: null, // null means whatever suits the window
  effects: null,
};
const touched = new Set(); // choices the user made, so a new file doesn't undo them
let usual; // the font every window starts with. undefined means each has its own

const renderer = new CardRenderer($('card'));
const PAPER = '#f6eeda';
/** Where the monitor stands on the page, without the clear margin around it. */
const room = new Room($('room'), still, () => {
  const box = $('monitor').getBoundingClientRect();
  const [x, y, w, h] = scene?.geo.outer ?? [0, 0, 1, 1];
  const k = box.width / (scene?.geo.w ?? 1);
  return { x: box.x + x * k, y: box.y + y * k, width: w * k, height: h * k, right: document.querySelector('.stage').getBoundingClientRect().right, front: $('replay').getBoundingClientRect().top - 9, open: !isClosed() };
});
let scene;
let stats;
let facts; // about the loaded history: { years, undated, sudo, auto }
let now; // what the card says at the moment: { titles, title, why, awards, tools, period, accent }
let started = null; // when the current power-on began, or null when finished
let off = null; // { frame, at } while the CRT is off or the window is closed

// --- Drawing ---------------------------------------------------------------

/** A CRT that is off is still there. A closed window is not. */
function isClosed() { return Boolean(off && !FRAMES[off.frame].crt); }

const systems = () => state.systems.map((id) => LOGOS.get(id));
const merge = (style = state.style) => mergeLogos(systems(), { style, shares: state.shares, seed: state.seed });

/** Works out what the card says, apart from how it looks. */
function think() {
  const logos = systems();
  const windows = logos.filter((l) => l.os === 'windows').length;
  const titles = earnedTitles(stats, { linux: logos.length - windows, windows, wsl: state.wsl });
  const own = cleanTitle(state.ownTitle).trim();
  const chosen = titles.find((t) => t.title === state.title);
  const wmGuess = guessWm(stats, state.systems) ?? (state.demo && windows < logos.length ? 'Hyprland' : null);
  now = {
    titles,
    title: own || state.title || titles[0].title,
    why: own ? 'Your own title. Nobody can argue with it.' : state.title && !chosen ? 'You picked this one yourself. No questions asked.' : (chosen ?? titles[0]).why,
    wmGuess,
    wm: state.wm === 'auto' ? wmGuess ?? '' : state.wm === 'custom' ? cleanWm(state.ownWm).trim() : state.wm,
    awards: judge(stats, logos),
    tools: toolkit(stats),
    period: state.year ?? (facts.years.length ? 'all' : 'recent'),
  };
}

/** Everything buildScene() needs. `more` overrides any of it, for thumbnails and exports. */
function sceneFor(more = {}) {
  const lines = roasts(stats, systems());
  const page = more.page ?? state.page;
  const both = page === 'versus' ? versusOptions() : {};
  const logos = both.logos ?? systems();
  return buildScene({
    page, stats, awards: now.awards, logos, merged: merge(), title: now.title,
    roast: state.roastOn ? lines[state.roast % lines.length] : null,
    who: { user: state.user, shells: state.shells, wm: now.wm, wsl: state.wsl, period: now.period },
    tools: state.edition ? now.tools : null, link: SITE,
    colors: state.colors, frame: state.frame, shape: state.shape, fisheye: state.glass === 'fisheye', wear: state.condition,
    font: state.font ?? usual, effects: state.effects ?? undefined,
    ...both, ...more,
  });
}

/** A versus card merges the first logo of each side. */
function versusOptions() {
  const theirs = state.friend.systems.map((id) => LOGOS.get(id));
  const logos = theirs[0].id === state.systems[0] ? [theirs[0]] : [systems()[0], theirs[0]];
  return {
    logos, merged: mergeLogos(logos, { style: 'split', seed: state.seed }), roast: null,
    duel: { mine: friends.mine(), friend: state.friend, mySystems: systemNames(systems(), state.wsl), friendSystems: systemNames(theirs, false) },
  };
}

/** A little larger than needed on ordinary screens. The text is crisper for it. */
const cardWidth = () => Math.min(1800, Math.round($('card').clientWidth * Math.max(1.5, Math.min(devicePixelRatio || 1, 2.5))));

/** The finished card with its cursor on and off. */
const blink = { on: document.createElement('canvas'), off: document.createElement('canvas'), lit: true };
function keep(to) {
  const from = $('card');
  to.width = from.width;
  to.height = from.height;
  to.getContext('2d').drawImage(from, 0, 0);
}
setInterval(() => {
  if (still.matches || started !== null || off || glitching || document.hidden || !blink.on.width || blink.on.width !== $('card').width) return;
  blink.lit = !blink.lit;
  const g = $('card').getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, $('card').width, $('card').height);
  g.drawImage(blink.lit ? blink.on : blink.off, 0, 0);
}, BLINK);

let frame = 0;
const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
const SHRINK = 260; // how long a CRT takes to go dark

function paint() {
  const width = cardWidth();
  if (!width || !scene) return;
  if (off && !isClosed()) {
    // Switching off is switching on, backwards: the picture falls together into a line.
    const left = still.matches ? 0 : 1 - (performance.now() - off.at) / SHRINK;
    renderer.draw(scene, { t: Math.max(0, left) * 400, width, caret: false, lit: left > 0 });
    if (left > 0) soon();
    return;
  }
  if (started === null) {
    // Both halves of the blink are kept, so the cursor costs nothing.
    renderer.draw(scene, { width, caret: false });
    keep(blink.off);
    renderer.draw(scene, { width });
    keep(blink.on);
    blink.lit = true;
    return;
  }
  const t = performance.now() - started;
  // Two soft dips while the tube warms up. Gentle on purpose: no hard flashing.
  const flicker = scene.effects && t < 1000 ? 1 - 0.14 * Math.max(0, Math.sin(t / 75)) * (1 - t / 1000) : 1;
  const over = t >= scene.duration;
  // The room is lit by what is on the screen.
  room.setGlow(over ? 1 : t < 380 ? 0.04 : 0.34 + 0.66 * Math.max(0, (t - scene.typing[1]) / (scene.duration - scene.typing[1])));
  if (over) { started = null; paint(); return; }
  renderer.draw(scene, { t, width, crt: LIVE, flicker, caret: caretAt(t, scene.typing[0]) });
  soon();
}

/** @param {number} skip milliseconds to jump over, such as the tube warming up */
function powerOn(skip = 0) {
  const running = started !== null;
  if (off) { const closed = isClosed(); off = null; showSwitch(); room.setGlow(1); if (closed) moveOver(); }
  started = still.matches ? null : performance.now() - skip;
  if (!running || started === null) paint();
}

/** The power button of a CRT, or the × of a window. */
function powerOff() {
  off = { frame: state.frame, at: performance.now() };
  started = null;
  room.setGlow(isClosed() ? 0.4 : 0.2);
  showSwitch();
  if (isClosed()) { moveOver(); $('reopen').focus({ preventScroll: true }); }
  paint();
}

/** Those who live on the window have to go somewhere else. */
function moveOver() { room.redraw(); spider.moved(); }

/** Lays the buttons over the ones in the picture. */
function showSwitch() {
  const { crt } = FRAMES[state.frame];
  $('monitor').classList.toggle('closed', isClosed());
  $('reopen').hidden = !isClosed();
  const text = crt ? `Switch the screen ${off ? 'on' : 'off'}` : 'Close the window';
  $('off').title = text;
  $('off').setAttribute('aria-label', text);
  const spots = offSwitches(state.frame, scene.geo);
  [$('off'), $('offTab')].forEach((button, i) => {
    const spot = spots[i];
    button.hidden = !spot;
    if (!spot) return;
    button.classList.toggle('power', Boolean(crt));
    button.style.left = `${(spot.x / scene.geo.w) * 100}%`;
    button.style.top = `${(spot.y / scene.geo.h) * 100}%`;
    button.style.setProperty('--size', spot.size / scene.geo.w);
    button.style.setProperty('--round', { crt: '50%', noir: '50%', gnome: '50%', plasma: '50%', win95: '0' }[state.frame] ?? '4px');
  });
}

let glitching = false;
/** Now and then a cracked tube loses its picture for a moment. */
function misbehave() {
  setTimeout(misbehave, 6000 + Math.random() * 7000);
  if (still.matches || document.hidden || started !== null || scene?.wear !== 'cracked' || off || $('dialog').open) return;
  const from = performance.now();
  glitching = true;
  const step = () => {
    const t = (performance.now() - from) / 420;
    if (started !== null || off) { glitching = false; return; }
    if (t >= 1) { glitching = false; paint(); return; }
    renderer.draw(scene, { width: cardWidth(), jitter: Math.max(0.01, t) });
    requestAnimationFrame(step);
  };
  step();
}

let lastLook = '';

/** Rebuilds the card and the controls. `replay` runs the animation again. */
function update({ replay = false } = {}) {
  if (state.page === 'versus' && !state.friend) state.page = 'overview';
  think();
  if (!now.tools) state.edition = false;
  scene = sceneFor();
  now.accent = scene.pal.accent;
  $('cardText').textContent = scene.text;
  document.querySelector('.stage').style.setProperty('--ratio', scene.geo.w / scene.geo.h);

  if (scene.pal.accent !== lastLook) {
    lastLook = scene.pal.accent;
    room.setColor(lastLook);
    document.body.style.setProperty('--light', lastLook);
    document.body.style.setProperty('--spot', inkFor(lastLook, PAPER));
    drawSamples();
  }
  showSwitch();
  room.redraw();

  drawControls();
  friends.draw();
  drawEveryone();
  drawThumbs();
  // A new window opens, and so does a new history.
  if (replay || (off && off.frame !== state.frame)) powerOn(replay === 'print' ? 640 : 0);
  else if (started === null) paint();
}

/** Counts again. Only needed when the history, the year or the choice of commands changes. */
function recount() {
  const { commands, year, undated, hidden, picked, best } = state;
  stats = computeStats(commands, { year, undated, hidden, picked, best });
  facts = {
    years: listYears(commands),
    undated: commands.reduce((n, c) => n + (c.t === null), 0),
    sudo: computeStats(commands, { year, undated }).sudo, // even when hidden, to list it
    auto: best ? computeStats(commands, { year, undated, hidden }).ofTheYear?.name : null,
  };
}

/** The door to the public statistics. Your numbers go along in the link, where only that page can read them. */
function drawEveryone() {
  const year = season(new Date());
  const dated = facts.years.length > 0;
  const why = state.demo ? 'Load your own history first, and you can compare it with everyone. Looking around works right now.'
    : dated && state.year !== year ? `Pick ${year} under History to compare your year.`
    : stats.total < LEAST ? `Your card needs at least ${LEAST} commands to compare.` : null;
  $('everyone').textContent = why ? 'See everyone' : 'Compare my year';
  $('everyone').href = why ? '/stats/' : `/stats/${toHash(collect({ stats, systems: state.systems, shells: state.shells }))}`;
  $('everyoneHint').textContent = why ?? 'Opens the statistics page with rounded numbers from your card. Nothing is sent. If you want to add them to the totals, you decide there.';
}

// The pictures in the menus are real cards, drawn small once things settle.
const thumbs = new CardRenderer(document.createElement('canvas'));
let thumbTimer;
function drawThumbs() {
  clearTimeout(thumbTimer);
  const dpr = Math.min(2, Math.max(1.5, devicePixelRatio || 1));
  const jobs = [
    ...Object.keys(FRAMES).map((frame) => () => {
      const small = sceneFor({ frame, font: usual, effects: undefined, shape: '4:3', size: FRAMES[frame].crt ? [800, 600] : [520, 390] });
      small.brand = 'Recap'; // the full name would run into the window buttons
      thumbs.draw(small, { width: 130 * dpr });
      return [radio('frame', frame), 0, 0, thumbs.canvas.width, thumbs.canvas.height];
    }),
    ...Object.keys(PAGES).filter((page) => page !== 'versus' || state.friend).map((page) => () => {
      const small = sceneFor({ page, frame: 'plasma', font: usual ?? 'jetbrains', effects: false, shape: '4:3', size: [860, 720], roast: null });
      const k = (170 * dpr) / small.geo.w;
      thumbs.draw(small, { width: 170 * dpr });
      return [radio('page', page), ...small.geo.screen.map((v) => Math.round(v * k))]; // only what is on the screen
    }),
  ];
  if (!state.friend) { // nothing to preview yet, so a picture of two people
    const to = radio('page', 'versus').parentElement.querySelector('canvas');
    const people = icon('friends');
    to.width = 28;
    to.height = 21;
    to.getContext('2d').drawImage(people, 6, 6);
  }
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    const [input, x, y, w, h] = job();
    const to = input.parentElement.querySelector('canvas');
    to.width = w;
    to.height = h;
    to.getContext('2d').drawImage(thumbs.canvas, -x, -y);
    thumbTimer = setTimeout(next);
  };
  thumbTimer = setTimeout(next, 260);
}

/** A few letters in each font, as large as on the card. */
function drawSamples() {
  const [w, h, row, text] = [120, 34, 27, '~$ recap'];
  const dpr = Math.min(2, Math.max(1.5, devicePixelRatio || 1));
  for (const [id, font] of Object.entries(FONTS)) {
    const to = radio('font', id).parentElement.querySelector('canvas');
    to.width = w * dpr;
    to.height = h * dpr;
    const g = to.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = scene.pal.accent;
    const { put, width } = pen(g, font.faces[0], row * font.size);
    const wide = Math.min(w - 8, width(text));
    put(text, (w - wide) / 2, (h - row) / 2 + row * font.drop, wide);
  }
}

// --- Controls --------------------------------------------------------------

const choose = (key, value) => { state[key] = value; touched.add(key); update(); };

const PAGE_HINTS = {
  overview: 'The numbers, your command of the year and the commands you used most.',
  clock: 'Your day hour by hour, your longest streak and your latest night.',
  skills: 'Six skills, scored by how much of your year went into each, and the editor war.',
  trophies: 'Your best achievements, typos and rarest command. Rarity adds up your achievements. It is not a comparison with other people.',
  neofetch: 'The classic layout. CPU and GPU are your two busiest commands, and memory is sudo out of everything.',
  boot: 'Your year as a boot log.',
  versus: 'You against a friend.',
};

function drawControls() {
  // History
  $('sources').replaceChildren(...(state.demo ? [] : state.sources.map((source, i) => {
    const remove = make('button', { type: 'button', textContent: 'Remove', ariaLabel: `Remove ${SHELLS[source.shell]} history` });
    remove.addEventListener('click', () => {
      state.sources.splice(i, 1);
      if (state.sources.length) useSources();
      else startOver();
    });
    const years = (source.years ??= listYears(source.commands).map((y) => y.year)); // once per file
    const span = !years.length ? 'no dates' : years.length === 1 ? years[0] : `${years.at(-1)} to ${years[0]}`;
    return make('li', {}, make('b', { textContent: SHELLS[source.shell] }), make('span', { textContent: `${fmt(source.entries)} entries, ${span}` }), remove);
  })));
  $('fileLabel').textContent = state.demo ? 'Choose a history file' : 'Add another file';
  $('forget').hidden = state.demo;

  // Card
  check('page', state.page);
  radio('page', 'versus').disabled = !state.friend;
  radio('page', 'versus').parentElement.lastElementChild.textContent = state.friend ? 'Versus' : 'Versus needs a friend';
  $('pageHint').textContent = PAGE_HINTS[state.page];
  $('editionBox').hidden = !now.tools;
  $('edition').checked = state.edition;
  if (now.tools) $('editionLabel').textContent = `Pentester edition, unlocked by ${now.tools.slice(0, 2).map((c) => c.name).join(' and ')}`;
  drawTitles();
  $('why').textContent = now.why;
  $('roastNext').disabled = !state.roastOn;
  const { years } = facts;
  $('yearField').hidden = !years.length;
  const list = years.map(({ year, count }) => [String(year), `${year} (${fmt(count)} commands)`]);
  if (years.length > 1 || facts.undated) list.push(['', 'All of it']);
  options($('year'), list, String(state.year ?? ''));
  $('undatedBox').hidden = state.year === null || !facts.undated;
  $('undated').checked = state.undated;
  $('undatedLabel').textContent = `Also count ${fmt(facts.undated)} commands that have no date`;
  for (const box of $('shells').querySelectorAll('input')) box.checked = state.shells.includes(box.value);
  check('wm', state.wm);
  $('ownWmBox').hidden = state.wm !== 'custom';
  $('wmNow').replaceChildren(wmIcon(state.wm === 'auto' ? now.wmGuess ?? 'auto' : state.wm, 1.5),
    { auto: now.wmGuess ? `${now.wm} (guess)` : 'No idea', custom: now.wm || 'Your own', '': 'Not on the card' }[state.wm] ?? now.wm);
  const { awards } = now;
  $('awardCount').textContent = `Achievements: ${awards.earned.length} of ${awards.list.length}, ${awards.rank.toLowerCase()} card`;
  $('awards').replaceChildren(...[...awards.earned, ...awards.list.filter((a) => !a.earned)].map((a) => make('li', { className: a.earned ? 'got' : '' }, make('b', { textContent: a.name }), make('small', { textContent: a.earned ? a.tier : `${a.tier}, locked` }), make('span', { textContent: a.how }))));

  // Systems
  const full = state.systems.length === 3;
  $('systemHint').textContent = state.unsure ? "Your history doesn't say which distro you use. Pick yours."
    : full ? 'That is all three. Remove one to swap in another.' : 'Pick up to three and they merge into one logo.';
  $('pickDistro').hidden = !state.unsure;
  for (const button of document.querySelectorAll('.tiles button')) {
    const at = state.unsure && button.dataset.id === 'linux' ? -1 : state.systems.indexOf(button.dataset.id);
    button.ariaPressed = String(at >= 0);
    button.dataset.n = at >= 0 && state.systems.length > 1 ? at + 1 : '';
    button.disabled = at < 0 && full;
  }
  $('wslBox').hidden = systems().every((l) => l.os === 'windows');
  $('wsl').checked = state.wsl;
  $('mergeBox').hidden = state.systems.length < 2;
  $('reseed').hidden = !['split', 'glitch'].includes(state.style);
  if (state.systems.length > 1) drawMerge();

  // Window
  const frame = FRAMES[state.frame];
  $('glass').hidden = $('condition').hidden = !frame.crt;
  $('effects').checked = state.effects ?? frame.effects;
  check('font', state.font ?? usual ?? frame.font);
  drawDiagram($('figure'), { ratio: scene.geo.w / scene.geo.h, shape: state.shape, crt: Boolean(frame.crt), fisheye: state.glass === 'fisheye', condition: state.condition, effects: state.effects ?? frame.effects });
  for (const id of Object.keys(COLORS)) {
    const c = makePalette(id, systems()).blocks;
    radio('colors', id).parentElement.querySelector('i').style.setProperty('--swatch', `linear-gradient(90deg, ${[1, 2, 3, 4].map((n, i) => `${c[id === 'green' || id === 'amber' ? n * 2 - 1 : n]} ${i * 25}% ${i * 25 + 25}%`).join(', ')})`);
  }

  drawList();
}

function drawTitles() {
  const earned = now.titles.map((t) => t.title);
  const group = (label, list) => make('optgroup', { label }, ...list.map((title) => make('option', { value: title, textContent: title })));
  $('title').replaceChildren(group('You earned these', earned), group('Every other title', TITLES.filter((t) => !earned.includes(t))));
  $('title').value = state.title ?? earned[0];
  $('title').disabled = Boolean(cleanTitle(state.ownTitle).trim());
}

/** The commands menu: show, hide, or leave each one to the numbers. */
function drawList() {
  const { picked, hidden } = state;
  const words = $('find').value.trim().toLowerCase();
  const all = [...stats.showable];
  if (facts.sudo && !all.some((c) => c.name === 'sudo')) all.unshift({ name: 'sudo', count: facts.sudo, special: true });
  // Rows keep their place, so nothing jumps under the pointer. Your own choices are always listed.
  const rows = words
    ? all.filter((c) => c.name.toLowerCase().includes(words)).slice(0, 24)
    : all.filter((c, i) => i < 24 || picked.has(c.name) || hidden.has(c.name));
  const full = picked.size >= 5;
  $('pickHint').textContent = picked.size
    ? `Showing ${picked.size === 1 ? 'the one' : `the ${picked.size}`} you picked. ${full ? 'That is the most a card can hold.' : 'You can pick up to five.'}`
    : 'The card lists your five most used. Press Show to pick your own, up to five.';
  $('unpick').hidden = !picked.size;

  const active = document.activeElement?.closest('#list button');
  const focus = active && [active.dataset.name, active.dataset.act];
  const toggle = (set, other, name) => {
    if (!set.delete(name)) { set.add(name); other.delete(name); }
    state.roast = 0;
    recount();
    update();
  };
  const button = (act, label, name, set, other, disabled) => {
    const el = make('button', { type: 'button', textContent: label, ariaPressed: String(set.has(name)), ariaLabel: `${label} ${name}`, disabled });
    Object.assign(el.dataset, { act, name });
    el.addEventListener('click', () => toggle(set, other, name));
    return el;
  };
  $('list').replaceChildren(...rows.map(({ name, count, special }) => make('li', {},
    make('span', { textContent: name }), make('small', { textContent: fmt(count) }),
    special ? make('i') : button('show', 'Show', name, picked, hidden, full && !picked.has(name)), // sudo has its own line
    button('hide', 'Hide', name, hidden, picked, false))));
  if (!rows.length) $('list').append(make('li', { textContent: 'No command by that name.' }));
  if (focus) $('list').querySelector(`[data-act="${focus[1]}"][data-name="${CSS.escape(focus[0])}"]`)?.focus();

  const auto = (state.best ? facts.auto : stats.ofTheYear?.name) ?? 'none';
  options($('best'), [['', `Automatic (${auto})`], ...stats.visible.slice(0, 60).map((c) => [c.name, `${c.name} (${fmt(c.count)})`])], state.best && stats.ofTheYear?.name === state.best ? state.best : '');
}

/** Small previews of each merge style, and the bar that divides the logos. */
function drawMerge() {
  const logos = systems();
  const pal = makePalette('distro', logos);
  for (const label of $('style').querySelectorAll('label')) {
    drawIcon(label.querySelector('canvas'), merge(label.querySelector('input').value), (c) => pal.ink(c.s, c.k, c.g), 92);
  }
  // With "fill" the first logo is the shape, so the bar only divides the others.
  const offset = state.style === 'fill' ? 1 : 0;
  const names = logos.slice(offset);
  const box = $('shares');
  if (names.length < 2) {
    box.replaceChildren(make('p', { className: 'hint', textContent: `The shape of ${logos[0].name}, written in ${logos[1].name}.` }));
    delete box.dataset.key;
    return;
  }
  const raw = state.shares.slice(offset);
  const sum = raw.reduce((a, b) => a + b, 0);
  const percents = raw.map((v) => Math.round((v / sum) * 100));
  percents[percents.length - 1] += 100 - percents.reduce((a, b) => a + b, 0);
  const key = `${offset}:${state.systems}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    const bar = make('div', { className: 'split' }, ...names.map((logo) => {
      const part = make('span');
      part.style.setProperty('--dot', accentOf(logo));
      return part;
    }));
    names.slice(1).forEach((logo, i) => {
      const input = make('input', { type: 'range', min: 0, max: 100, ariaLabel: `Border between ${names[i].name} and ${logo.name}` });
      input.addEventListener('input', () => {
        const was = JSON.parse(box.dataset.percents);
        state.shares = [...(offset ? [state.shares[0]] : []), ...moveBorder(was, i, Number(input.value))];
        update();
      });
      bar.append(input);
    });
    box.replaceChildren(bar);
  }
  box.dataset.percents = JSON.stringify(percents);
  const bar = box.firstElementChild;
  let edge = 0;
  bar.querySelectorAll('span').forEach((part, i) => {
    part.style.width = `${percents[i]}%`;
    part.textContent = percents[i] < 22 ? `${percents[i]}%` : `${names[i].name} ${percents[i]}%`;
  });
  bar.querySelectorAll('input').forEach((input, i) => {
    input.value = edge += percents[i];
    input.ariaValueText = `${names[i].name} ${percents[i]}%, ${names[i + 1].name} ${percents[i + 1]}%`;
  });
}

function setSystems(ids) {
  state.systems = ids;
  state.shares = ids.map((_, i) => Math.floor(100 / ids.length) + (i < 100 % ids.length ? 1 : 0));
}

// --- Loading history -------------------------------------------------------

function say(message, bad = false) {
  $('status').textContent = message;
  $('status').classList.toggle('bad', bad);
}

/** Combines the loaded files and picks sensible defaults for whatever the user hasn't chosen. */
function useSources() {
  const { sources } = state;
  state.commands = sources.flatMap((s) => s.commands);
  state.year = defaultYear(listYears(state.commands));
  // PowerShell saves no dates. Next to a dated history, its commands should still count.
  state.undated = sources.some((s) => s.commands.every((c) => c.t === null));
  state.title = null;
  state.roast = 0;
  recount();
  if (!touched.has('shells')) state.shells = [...new Set(sources.map((s) => s.shell))].slice(0, 3);
  if (!state.demo && !touched.has('systems')) {
    const linux = sources.filter((s) => !isWindowsShell(s.shell)).flatMap((s) => s.commands);
    const windows = sources.some((s) => isWindowsShell(s.shell));
    const distro = linux.length ? guessDistro(computeStats(linux)) : null;
    state.unsure = Boolean(linux.length) && !distro;
    setSystems([...new Set([state.unsure ? 'linux' : distro, windows ? 'windows_11' : null].filter(Boolean))]);
    state.wsl = Boolean(linux.length && windows) || computeStats(linux).count(['explorer', 'wslpath', 'wslview', 'clip', 'wsl']) > 0;
  }
  if (!state.demo && !touched.has('user')) $('user').value = state.user = 'user';
  drawSecrets(state.demo ? [] : sources);
  update({ replay: true });
}

/** @param {{text: string, name: string}[]} found a name means it came from a file */
function load(found) {
  const parts = found.map(({ text, name }) => ({ ...parseHistory(text, { filename: name }), exact: Boolean(name) })).filter((p) => p.commands.length);
  if (!parts.length) {
    say('No commands found there. Check that it is a bash, zsh, fish or PowerShell history.', true);
    return;
  }
  state.sources = state.demo ? parts : [...state.sources, ...parts];
  if (state.demo) forgetChoices();
  state.demo = false;
  useSources();
  const entries = parts.reduce((n, p) => n + p.entries, 0);
  const clean = parts.every((p) => !p.secrets.length);
  say(`Read ${fmt(entries)} ${entries === 1 ? 'entry' : 'entries'}. Only command names and times were kept, and the text itself is already gone.${facts.years.length ? '' : ' There are no dates in it, so the card says "recent history".'}${clean ? ' No passwords or tokens spotted.' : ''}`);
}

async function loadFiles(files) {
  try {
    const found = [];
    for (const file of files) {
      if (file.size > MAX_FILE) throw new Error('too-big');
      found.push({ text: decodeHistory(await file.arrayBuffer()), name: file.name });
    }
    if (found.length) load(found);
  } catch (error) {
    const reasons = {
      'not-text': "That file isn't text, so it can't be a shell history. Open \"Where do I find it?\" below.",
      'too-big': 'That file is over 64 MB. A shell history is usually far smaller.',
    };
    say(reasons[error.message] ?? "That file couldn't be read. Try copying it to your Downloads folder first.", true);
  }
}

/** A new history starts with every command on equal terms. */
function forgetChoices() {
  state.hidden.clear();
  state.picked.clear();
  state.best = null;
  $('find').value = '';
}

function startOver() {
  state.demo = true;
  forgetChoices();
  state.sources = [parseHistory(demoHistory())];
  if (!touched.has('systems') || state.unsure) { setSystems(['arch', 'kali']); state.wsl = state.unsure = false; }
  if (!touched.has('user')) $('user').value = state.user = 'tux';
  useSources();
}

$('file').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = ''; // don't hold on to the file
  if (files.length) $('intro').close();
  await loadFiles(files);
});

// Pasted text goes straight to the parser. It is never put in the page, where
// a spell checker or browser extension could read it.
$('paste').addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files ?? [])];
  const text = e.clipboardData?.getData('text/plain') ?? '';
  e.preventDefault();
  if (files.length) loadFiles(files);
  else if (text.trim()) load([{ text, name: '' }]);
});
$('paste').addEventListener('input', () => { $('read').hidden = !$('paste').value.trim(); });
$('read').addEventListener('click', () => {
  const text = $('paste').value;
  $('paste').value = '';
  $('read').hidden = true;
  load([{ text, name: '' }]);
});

let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; $('dropOver').hidden = false; } });
addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('dropOver').hidden = true; } });
addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  $('dropOver').hidden = true;
  $('intro').close();
  loadFiles([...e.dataTransfer.files]);
});

$('forget').addEventListener('click', () => {
  startOver();
  say('Forgotten. This is the sample data again.');
});

// --- Other inputs ----------------------------------------------------------

/** Keeps a text field to what the card can show, without moving the cursor more than needed. */
function typed(id, clean, key) {
  $(id).addEventListener('input', (e) => {
    const value = clean(e.target.value);
    if (value !== e.target.value) e.target.value = value;
    choose(key, value);
  });
}
$('user').value = state.user;
typed('user', cleanUser, 'user');
typed('ownTitle', cleanTitle, 'ownTitle');
typed('ownWm', cleanWm, 'ownWm');

const wmTile = (name) => [make('span', { className: 'icon' }, wmIcon(name))];
choices('wm', [['auto', 'Guess'], ['custom', 'Custom'], ['', 'None']], (v) => choose('wm', v), wmTile);
$('wm').append($('ownWmBox')); // right under the tile that opens it
for (const [group, names] of Object.entries(WMS)) {
  $('wm').append(make('h3', { textContent: group }));
  choices('wm', names.map((name) => [name, name]), (v) => choose('wm', v), wmTile);
}
radio('wm', 'custom').parentElement.addEventListener('click', (e) => {
  if (!e.detail) return; // arrow keys walk past this tile, and shouldn't end up in the text field
  e.preventDefault();
  choose('wm', 'custom');
  $('ownWm').focus();
});
$('year').addEventListener('change', (e) => {
  state.year = e.target.value ? Number(e.target.value) : null;
  state.roast = 0;
  recount();
  update({ replay: true });
});
$('undated').addEventListener('change', (e) => { state.undated = e.target.checked; recount(); update(); });
$('title').addEventListener('change', (e) => { state.title = e.target.value; update(); });
$('titleNext').addEventListener('click', () => {
  const list = now.titles.map((t) => t.title);
  state.title = list[(list.indexOf(now.title) + 1) % list.length];
  $('ownTitle').value = state.ownTitle = '';
  update();
});
$('roastOn').addEventListener('change', (e) => { state.roastOn = e.target.checked; update(); });
$('roastNext').addEventListener('click', () => { state.roast++; update(); });
$('edition').addEventListener('change', (e) => { state.edition = e.target.checked; update({ replay: 'print' }); });
$('wsl').addEventListener('change', (e) => { touched.add('systems'); state.wsl = e.target.checked; update(); });
$('effects').addEventListener('change', (e) => { state.effects = e.target.checked; update(); });
$('find').addEventListener('input', drawList);
$('best').addEventListener('change', (e) => { state.best = e.target.value || null; recount(); update(); });
$('unpick').addEventListener('click', () => { state.picked.clear(); recount(); update(); });
$('swap').addEventListener('click', () => {
  state.systems = [...state.systems.slice(1), state.systems[0]];
  state.shares = [...state.shares.slice(1), state.shares[0]];
  touched.add('systems');
  update();
});
$('reseed').addEventListener('click', () => { state.seed++; update(); });
$('replay').addEventListener('click', () => powerOn());
$('off').addEventListener('click', () => (off ? powerOn() : powerOff()));
$('offTab').addEventListener('click', powerOff);
$('reopen').addEventListener('click', () => { powerOn(); $('off').focus({ preventScroll: true }); });

for (const logo of data.logos) {
  const icon = document.createElement('canvas');
  const pal = makePalette('distro', [logo]);
  drawIcon(icon, mergeLogos([logo]), (c) => pal.ink(0, c.k), 92);
  const button = make('button', { type: 'button' }, make('span', { className: 'icon' }, icon), make('span', { textContent: logo.id === 'linux' ? 'Not listed' : logo.name }));
  button.dataset.id = logo.id;
  button.addEventListener('click', () => {
    if (state.unsure && logo.os === 'linux') { // the answer takes the place of the stand-in
      state.unsure = false;
      touched.add('systems');
      setSystems(state.systems.map((id) => (id === 'linux' ? logo.id : id)));
      update();
      return;
    }
    const on = state.systems.includes(logo.id);
    if (on && state.systems.length === 1) return; // a card needs a logo
    touched.add('systems');
    setSystems(on ? state.systems.filter((id) => id !== logo.id) : [...state.systems, logo.id]);
    update();
  });
  $(logo.os).append(button);
}
$('pickDistro').prepend(icon('unsure'));
$('pickDistro').addEventListener('click', () => {
  goTo($('systems'));
  $('linux').querySelector('button').focus({ preventScroll: true });
});

const canvasPicture = () => [make('span', { className: 'icon' }, document.createElement('canvas'))];
choices('style', [['split', 'Split'], ['diagonal', 'Slices'], ['glitch', 'Glitch'], ['fill', 'Fill']], (v) => choose('style', v), canvasPicture);
choices('page', Object.entries(PAGES).map(([id, [name]]) => [id, name]), (v) => { state.page = v; update({ replay: 'print' }); }, canvasPicture);
choices('frame', Object.entries(FRAMES).map(([id, f]) => [id, f.name]), (v) => {
  // A new window brings its own font and effects. Change them after, if you like.
  state.font = state.effects = null;
  choose('frame', v);
}, canvasPicture);
choices('shape', Object.keys(SHAPES).map((s) => [s, s]), (v) => choose('shape', v), (s) => {
  const [w, h] = SHAPES[s];
  const outline = document.createElement('i');
  outline.style.width = `${(w / Math.max(w, h)) * 30}px`;
  outline.style.height = `${(h / Math.max(w, h)) * 30}px`;
  return [outline];
});
choices('condition', [['none', 'Normal'], ['aged', 'Old'], ['cracked', 'Cracked']], (v) => choose('condition', v));
choices('glass', [['fisheye', 'Fish-eye'], ['flat', 'Flat']], (v) => choose('glass', v));
choices('colors', Object.entries(COLORS), (v) => choose('colors', v), () => [document.createElement('i')]);
choices('font', Object.entries(FONTS).map(([id, f]) => [id, f.family]), (v) => choose('font', v), canvasPicture);
const spider = new Spider($('spider'), still, () => {
  const stage = $('spider').getBoundingClientRect();
  const floor = $('replay').getBoundingClientRect().top - stage.y - 8;
  if (isClosed()) { // all there is to sit on now
    const button = $('reopen').getBoundingClientRect();
    return { x: button.x - stage.x, y: button.y - stage.y, w: button.width, h: button.height, brow: 0, floor };
  }
  const box = $('monitor').getBoundingClientRect();
  const [x, y, w, h] = scene?.geo.outer ?? [0, 0, 1, 1];
  const brow = scene ? scene.geo.screen[1] - y : 0;
  const k = box.width / (scene?.geo.w ?? 1);
  return { x: box.x - stage.x + x * k, y: box.y - stage.y + y * k, w: w * k, h: h * k, brow: brow * k, floor };
});
$('spiderOn').addEventListener('change', (e) => spider.setOn(e.target.checked));
$('lamp').addEventListener('change', (e) => room.setLight(e.target.checked));
for (const id of ['style', 'page', 'frame', 'shape', 'glass', 'condition', 'colors']) check(id, state[id]);

for (const [value, label] of Object.entries(SHELLS)) {
  const input = make('input', { type: 'checkbox', value });
  input.addEventListener('change', () => {
    const next = input.checked ? [...state.shells, value] : state.shells.filter((s) => s !== value);
    if (next.length) choose('shells', next.slice(-3)); // a card needs at least one
    else input.checked = true;
  });
  $('shells').append(make('label', {}, input, make('span', { textContent: label })));
}

// Each window in the menu gets its icon, and a button that rolls it up.
for (const a of $('tabs').children) {
  const id = a.hash.slice(1);
  a.ariaLabel = a.textContent;
  a.replaceChildren(make('span', { textContent: a.textContent }), icon(id));
  dressWindow($(id), id, followScroll);
}

const intro = initIntro({
  // Read from the browser, sent nowhere.
  platform: /Windows/.test(navigator.userAgent) ? 'windows' : /Mac OS/.test(navigator.userAgent) ? 'mac' : 'linux',
  choose: () => $('file').click(),
});
$('where').addEventListener('click', () => intro.open(0));

// The tabs jump between groups and follow the scrolling.
const tabs = [...$('tabs').children];
const groups = tabs.map((a) => $(a.hash.slice(1)));
$('tabs').addEventListener('click', (e) => {
  const at = tabs.indexOf(e.target);
  if (at < 0) return;
  e.preventDefault();
  goTo(groups[at]);
});
function goTo(group) {
  $('scroll').scrollTo({ top: group.offsetTop, behavior: still.matches ? 'auto' : 'smooth' });
}
function followScroll() {
  const box = $('scroll');
  const line = box.scrollTop + 90;
  const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
  let at = groups.findLastIndex((g) => g.offsetTop <= line);
  if (end) at = groups.length - 1;
  tabs.forEach((a, i) => { a.ariaCurrent = i === Math.max(0, at) ? 'true' : null; });
}
$('scroll').addEventListener('scroll', followScroll, { passive: true });

// --- Sharing ---------------------------------------------------------------

function postText() {
  const best = stats.ofTheYear ? ` My top command was ${stats.ofTheYear.name}.` : '';
  return `${now.title}: ${fmt(stats.total)} commands in ${state.year ?? 'my shell history'}.${best}\n\n#LinuxYearRecap${SITE_URL && `\n${SITE_URL}`}`;
}

const friends = initFriends({
  state, update,
  isSystem: (id) => LOGOS.has(id),
  nameOf: (id) => LOGOS.get(id).name,
  current: () => ({ stats, ...now }),
});
initExport({
  scene: sceneFor, postText, say,
  period: () => state.year ?? 'recent',
  tour: () => ['overview', ...(stats.time ? ['clock'] : []), 'skills', 'trophies', ...(state.friend ? ['versus'] : [])],
});

/** Opens a friend's card from the link. The part after # never reaches a server. */
function openLink() {
  if (!location.hash.startsWith('#vs')) return;
  const ok = friends.accept(location.hash);
  if (ok && state.demo) intro.open(0, `${state.friend.user} sent you a card! Load your own history to compare for real. Until then you are up against sample data.`);
  else if (ok) say(`${state.friend.user} sent you a card.`);
  else say('That link holds no card we can read. Ask your friend to copy it again.', true);
}
addEventListener('hashchange', openLink);

// --- Start -----------------------------------------------------------------

/** Keeps the site working without a connection. See vite.config.js for the file list. */
async function goOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const policy = window.trustedTypes?.createPolicy('sw', { createScriptURL: (s) => (s === '/sw.js' ? s : '') });
    await navigator.serviceWorker.register(policy ? policy.createScriptURL('/sw.js') : '/sw.js');
    await navigator.serviceWorker.ready;
    $('offline').hidden = false;
  } catch {
    // Private windows may refuse. The site still works, it just needs a connection to open.
  }
}

fitMenus();
// The card is a canvas, so its fonts must be ready before the first frame.
const wantsOwn = await loadType();
Object.assign(FONTS.own, ownFont());
if (wantsOwn && FONTS.own.cols) usual = 'own';
startOver();
if (location.hash.startsWith('#vs')) openLink();
else intro.open();
followScroll();
setTimeout(misbehave, 9000);
new ResizeObserver(() => { if (started === null) paint(); room.redraw(); }).observe($('card'));
goOffline();
// The first card is never in one of these, so they can come after it.
await loadChoice();
drawSamples();
if (state.font) update();
