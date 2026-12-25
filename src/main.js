import data from './data/logos.json';
import { FRAMES, SHAPES } from './card/frames.js';
import { accentOf, makePalette } from './card/palette.js';
import { CardRenderer, drawIcon, exportGif, exportPng, LIVE } from './card/render.js';
import { buildScene, cleanUser, FONTS, SHELLS } from './card/scene.js';
import { demoHistory } from './core/demo.js';
import { mergeLogos, moveBorder } from './core/merge.js';
import { decodeHistory, parseHistory } from './core/parse.js';
import { earnedTitles, roasts } from './core/persona.js';
import { computeStats, defaultYear, guessDistro, listYears } from './core/stats.js';
import { BACKDROPS, Room } from './room.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const LOGOS = new Map(data.logos.map((l) => [l.id, l]));
const MAX_FILE = 64 * 1024 * 1024;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const isWindowsShell = (s) => s === 'powershell' || s === 'cmd';

// Everything the page knows. It lives in this tab and is gone when it closes.
const state = {
  demo: true,
  sources: [], // one per file or paste: { shell, entries, commands }
  commands: [], // all of them together
  year: null,
  undated: false, // with a year picked, also count commands that have no date
  hidden: new Set(),
  picked: new Set(), // up to five commands for the list. Empty means the most used
  best: null, // the command of the year. null means work it out
  user: 'tux',
  shells: ['zsh'],
  systems: ['arch', 'kali'],
  wsl: false,
  shares: [50, 50],
  style: 'split',
  seed: 4,
  title: null, // null means the best match
  roast: 0,
  roastOn: true,
  frame: 'crt',
  shape: '4:3',
  glass: 'fisheye', // CRT only
  condition: 'none', // CRT only
  phosphor: 'distro',
  font: null, // null means whatever suits the window
  effects: null,
};
const touched = new Set(); // choices the user made, so a new file doesn't undo them

const renderer = new CardRenderer($('card'));
const room = new Room($('room'), still, () => $('card').getBoundingClientRect());
let scene;
let stats;
let facts; // about the loaded history: { years, undated, sudo, auto }
let started = null; // when the current power-on began, or null when finished

// --- Drawing ---------------------------------------------------------------

const systems = () => state.systems.map((id) => LOGOS.get(id));
const merge = (style = state.style) => mergeLogos(systems(), { style, shares: state.shares, seed: state.seed });

function sceneOptions() {
  const logos = systems();
  const windows = logos.filter((l) => l.os === 'windows').length;
  const linux = logos.length - windows;
  const titles = earnedTitles(stats, { linux, windows, wsl: state.wsl });
  const title = titles.find((t) => t.title === state.title) ?? titles[0];
  const lines = roasts(stats);
  return {
    titles, title,
    options: {
      stats, logos, merged: merge(),
      title: title.title,
      roast: state.roastOn ? lines[state.roast % lines.length] : null,
      who: { user: state.user, shells: state.shells, wsl: state.wsl, period: state.year ?? (facts.years.length ? 'all' : 'recent') },
      phosphor: state.phosphor, frame: state.frame, shape: state.shape, fisheye: state.glass === 'fisheye', wear: state.condition,
      font: state.font ?? undefined, effects: state.effects ?? undefined,
    },
  };
}

/** A little larger than needed on ordinary screens. The text is crisper for it. */
const cardWidth = () => Math.min(1800, Math.round($('card').clientWidth * Math.max(1.5, Math.min(devicePixelRatio || 1, 2.5))));

function paint() {
  const width = cardWidth();
  if (!width || !scene) return;
  if (started === null) {
    renderer.draw(scene, { width });
    return;
  }
  const t = performance.now() - started;
  // Two soft dips while the tube warms up. Gentle on purpose: no hard flashing.
  const flicker = scene.effects && t < 1000 ? 1 - 0.14 * Math.max(0, Math.sin(t / 75)) * (1 - t / 1000) : 1;
  const over = t >= scene.duration;
  renderer.draw(scene, { t: over ? Infinity : t, width, crt: LIVE, flicker });
  if (over) started = null;
  else requestAnimationFrame(paint);
}

function powerOn() {
  const running = started !== null;
  started = still.matches ? null : performance.now();
  if (!running || started === null) paint();
}

/** Now and then a cracked tube loses its picture for a moment. */
function misbehave() {
  setTimeout(misbehave, 6000 + Math.random() * 7000);
  if (still.matches || document.hidden || started !== null || scene?.wear !== 'cracked' || $('dialog').open) return;
  const from = performance.now();
  const step = () => {
    const t = (performance.now() - from) / 420;
    if (started !== null) return;
    if (t >= 1) { paint(); return; }
    renderer.draw(scene, { width: cardWidth(), jitter: Math.max(0.01, t) });
    requestAnimationFrame(step);
  };
  step();
}

let lastLook = '';
let lastArt = '';

/** Rebuilds the card and the controls. `replay` runs the power-on again. */
function update({ replay = false } = {}) {
  const { titles, title, options } = sceneOptions();
  scene = buildScene(options);
  $('cardText').textContent = scene.text;
  $('why').textContent = title.why;
  document.querySelector('.stage').style.setProperty('--ratio', scene.geo.w / scene.geo.h);

  const look = scene.pal.glows.join();
  if (look !== lastLook) {
    lastLook = look;
    room.setColors(scene.pal.glows);
    document.body.style.setProperty('--accent', scene.pal.accent);
  }
  const art = JSON.stringify([state.systems, state.style, state.seed]);
  if (art !== lastArt) {
    lastArt = art;
    // The background wanders between the merge styles, or re-draws a single logo.
    room.setArt(state.systems.length > 1 ? [state.style, ...['diagonal', 'glitch', 'split', 'fill'].filter((s) => s !== state.style)].map(merge) : [options.merged]);
  }

  drawControls(titles);
  drawThumbs(options);
  if (replay) powerOn();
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

// The window pictures are real cards, drawn small once things settle.
const thumbs = new CardRenderer(document.createElement('canvas'));
let thumbTimer;
function drawThumbs(options) {
  clearTimeout(thumbTimer);
  const queue = Object.keys(FRAMES);
  const next = () => {
    const frame = queue.shift();
    if (!frame) return;
    const small = buildScene({ ...options, frame, font: undefined, effects: undefined, shape: '4:3', size: FRAMES[frame].crt ? [800, 600] : [520, 390] });
    small.brand = 'Recap'; // the full name would run into the window buttons
    thumbs.draw(small, { width: 130 * Math.min(2, Math.max(1.5, devicePixelRatio || 1)) });
    const to = $('frame').querySelector(`[value="${frame}"]`).parentElement.querySelector('canvas');
    to.width = thumbs.canvas.width;
    to.height = thumbs.canvas.height;
    to.getContext('2d').drawImage(thumbs.canvas, 0, 0);
    thumbTimer = setTimeout(next);
  };
  thumbTimer = setTimeout(next, 260);
}

// --- Controls --------------------------------------------------------------

/** Makes an element. Text always goes in as text, never as HTML. */
function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** Radio buttons in a fieldset. `content(value)` adds a picture above the label. */
function choices(id, list, pick, content = () => []) {
  for (const [value, label] of list) {
    const input = make('input', { type: 'radio', name: id, value });
    input.addEventListener('change', () => pick(value));
    $(id).append(make('label', {}, input, ...content(value), make('span', { textContent: label })));
  }
}
const check = (id, value) => { $(id).querySelector(`[value="${value}"]`).checked = true; };
const choose = (key, value) => { state[key] = value; touched.add(key); update(); };

function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => make('option', { value: v, textContent: label })));
  select.value = value;
}

function drawControls(titles) {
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

  // You
  const { years } = facts;
  $('yearField').hidden = !years.length;
  const list = years.map(({ year, count }) => [String(year), `${year} (${fmt(count)} commands)`]);
  if (years.length > 1 || facts.undated) list.push(['', 'All of it']);
  options($('year'), list, String(state.year ?? ''));
  $('undatedBox').hidden = state.year === null || !facts.undated;
  $('undated').checked = state.undated;
  $('undatedLabel').textContent = `Also count ${fmt(facts.undated)} commands that have no date`;
  for (const box of $('shells').querySelectorAll('input')) box.checked = state.shells.includes(box.value);
  options($('title'), titles.map(({ title }) => [title, title]), titles.some((t) => t.title === state.title) ? state.title : titles[0].title);
  $('roastNext').disabled = !state.roastOn;

  // Systems
  const full = state.systems.length === 3;
  $('systemHint').textContent = full ? 'That is all three. Remove one to swap in another.' : 'Pick up to three and they merge into one logo.';
  for (const button of document.querySelectorAll('.tiles button')) {
    const at = state.systems.indexOf(button.dataset.id);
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
  check('font', state.font ?? frame.font);

  drawList();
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

  const auto = computeBest();
  options($('best'), [['', `Automatic (${auto})`], ...stats.visible.slice(0, 60).map((c) => [c.name, `${c.name} (${fmt(c.count)})`])], state.best && stats.ofTheYear?.name === state.best ? state.best : '');
}
const computeBest = () => (state.best ? facts.auto : stats.ofTheYear?.name) ?? 'none';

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
        const now = JSON.parse(box.dataset.percents);
        state.shares = [...(offset ? [state.shares[0]] : []), ...moveBorder(now, i, Number(input.value))];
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
    const guess = linux.length ? guessDistro(computeStats(linux)) : null;
    const found = [guess ?? (linux.length && windows ? 'ubuntu' : null), windows ? 'windows_11' : null].filter(Boolean);
    if (found.length) setSystems([...new Set(found)]);
    state.wsl = Boolean(linux.length && windows) || computeStats(linux).count(['explorer', 'wslpath', 'wslview', 'clip', 'wsl']) > 0;
  }
  if (!state.demo && !touched.has('user')) $('user').value = state.user = 'user';
  update({ replay: true });
}

/** @param {{text: string, name: string}[]} found */
function load(found) {
  const parts = found.map(({ text, name }) => parseHistory(text, { filename: name })).filter((p) => p.commands.length);
  if (!parts.length) {
    say('No commands found there. Check that it is a bash, zsh, fish or PowerShell history.', true);
    return;
  }
  state.sources = state.demo ? parts : [...state.sources, ...parts];
  if (state.demo) forgetChoices();
  state.demo = false;
  useSources();
  const entries = parts.reduce((n, p) => n + p.entries, 0);
  const dated = facts.years.length > 0;
  say(`Read ${fmt(entries)} ${entries === 1 ? 'entry' : 'entries'}. Only command names and times were kept, and the text itself is already gone.${dated ? '' : ' There are no dates in it, so the card says "recent history".'}`);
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
  if (!touched.has('systems')) { setSystems(['arch', 'kali']); state.wsl = false; }
  if (!touched.has('user')) $('user').value = state.user = 'tux';
  useSources();
}

$('file').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = ''; // don't hold on to the file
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
  loadFiles([...e.dataTransfer.files]);
});

$('forget').addEventListener('click', () => {
  startOver();
  say('Forgotten. This is the sample data again.');
});

// --- Other inputs ----------------------------------------------------------

$('user').value = state.user;
$('user').addEventListener('input', (e) => {
  const clean = cleanUser(e.target.value);
  if (clean !== e.target.value) e.target.value = clean;
  choose('user', clean);
});
$('year').addEventListener('change', (e) => {
  state.year = e.target.value ? Number(e.target.value) : null;
  state.roast = 0;
  recount();
  update({ replay: true });
});
$('undated').addEventListener('change', (e) => { state.undated = e.target.checked; recount(); update(); });
$('title').addEventListener('change', (e) => { state.title = e.target.value; update(); });
$('roastOn').addEventListener('change', (e) => { state.roastOn = e.target.checked; update(); });
$('roastNext').addEventListener('click', () => { state.roast++; update(); });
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
$('replay').addEventListener('click', powerOn);

for (const logo of data.logos) {
  const icon = document.createElement('canvas');
  const pal = makePalette('distro', [logo]);
  drawIcon(icon, mergeLogos([logo]), (c) => pal.ink(0, c.k), 92);
  const button = make('button', { type: 'button' }, icon, make('span', { textContent: logo.name }));
  button.dataset.id = logo.id;
  button.addEventListener('click', () => {
    const on = state.systems.includes(logo.id);
    if (on && state.systems.length === 1) return; // a card needs a logo
    touched.add('systems');
    setSystems(on ? state.systems.filter((id) => id !== logo.id) : [...state.systems, logo.id]);
    update();
  });
  $(logo.os).append(button);
}

const canvasPicture = () => [document.createElement('canvas')];
choices('style', [['split', 'Split'], ['diagonal', 'Slices'], ['glitch', 'Glitch'], ['fill', 'Fill']], (v) => choose('style', v), canvasPicture);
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
choices('phosphor', [['distro', 'System'], ['green', 'Green'], ['amber', 'Amber']], (v) => choose('phosphor', v));
choices('font', Object.entries(FONTS).map(([id, f]) => [id, f.family]), (v) => choose('font', v));
choices('backdrop', Object.entries(BACKDROPS), (v) => room.setMode(v));
check('backdrop', 'silk');
for (const id of ['style', 'frame', 'shape', 'glass', 'condition', 'phosphor']) check(id, state[id]);

for (const [value, label] of Object.entries(SHELLS)) {
  const input = make('input', { type: 'checkbox', value });
  input.addEventListener('change', () => {
    const next = input.checked ? [...state.shells, value] : state.shells.filter((s) => s !== value);
    if (next.length) choose('shells', next.slice(-3)); // a card needs at least one
    else input.checked = true;
  });
  $('shells').append(make('label', {}, input, make('span', { textContent: label })));
}

// Help for the visitor's own system first. Read from the browser, sent nowhere.
const showHelp = (os) => document.querySelectorAll('.help').forEach((el) => { el.hidden = !el.dataset.os.split(' ').includes(os); });
choices('platform', [['linux', 'Linux'], ['wsl', 'WSL'], ['windows', 'Windows'], ['mac', 'macOS']], showHelp);
const platform = /Windows/.test(navigator.userAgent) ? 'windows' : /Mac OS/.test(navigator.userAgent) ? 'mac' : 'linux';
check('platform', platform);
showHelp(platform);

// The tabs jump between groups and follow the scrolling.
const tabs = [...$('tabs').children];
const groups = tabs.map((a) => $(a.hash.slice(1)));
$('tabs').addEventListener('click', (e) => {
  const at = tabs.indexOf(e.target);
  if (at < 0) return;
  e.preventDefault();
  $('scroll').scrollTo({ top: groups[at].offsetTop - $('scroll').offsetTop, behavior: still.matches ? 'auto' : 'smooth' });
});
function followScroll() {
  const box = $('scroll');
  const line = box.scrollTop + 90;
  const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
  let at = groups.findLastIndex((g) => g.offsetTop - box.offsetTop <= line);
  if (end) at = groups.length - 1;
  tabs.forEach((a, i) => { a.ariaCurrent = i === Math.max(0, at) ? 'true' : null; });
}
$('scroll').addEventListener('scroll', followScroll, { passive: true });

// --- Export and sharing ----------------------------------------------------

const FORMATS = { png: ['Image', 'PNG'], gif: ['Animation', 'GIF'] };
let format = 'png';
let made = {}; // finished files for the card as it is now: { png: { file, url }, gif: ... }
let take = 0; // goes up when a film is no longer wanted

function exportSay(message) { $('exportStatus').textContent = message; }

function postText() {
  const best = stats.ofTheYear ? ` My top command was ${stats.ofTheYear.name}.` : '';
  const span = state.year ?? 'my shell history';
  const site = /^https:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? `\n${location.origin}` : '';
  return `${$('title').value}: ${fmt(stats.total)} commands in ${span}.${best}\n\n#LinuxYearRecap${site}`;
}

function ready(on) {
  $('filming').hidden = on;
  for (const id of ['download', 'post']) $(id).ariaDisabled = String(!on);
  for (const id of ['share', 'copy']) $(id).disabled = !on;
}

/** Makes the chosen format, unless it is there already, and shows it. */
async function prepare() {
  const wanted = format;
  const mine = ++take;
  $('download').textContent = `Download ${FORMATS[wanted][1]}`;
  $('copy').hidden = wanted === 'gif' || !(navigator.clipboard?.write && window.ClipboardItem); // no clipboard takes GIFs
  if (!made[wanted]) {
    $('progress').value = 0;
    ready(false);
    const blob = wanted === 'png' ? await exportPng(scene) : await exportGif(scene, (share) => {
      if (mine === take) $('progress').value = share;
      return mine === take;
    });
    if (!blob || mine !== take) return;
    const file = new File([blob], `year-recap-${state.year ?? 'recent'}.${wanted}`, { type: blob.type });
    made[wanted] = { file, url: URL.createObjectURL(blob) };
  }
  const { file, url } = made[wanted];
  $('shot').src = url;
  $('download').href = url;
  $('download').download = file.name;
  const canShare = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] });
  $('share').hidden = !canShare;
  $('download').classList.toggle('main', !canShare);
  ready(true);
}

const failed = () => {
  $('dialog').close();
  say("The card couldn't be exported. Your browser may be blocking canvas access; try a private window.", true);
};

choices('format', Object.entries(FORMATS).map(([id, [label]]) => [id, label]), (v) => {
  format = v;
  exportSay('');
  prepare().catch(failed);
});

$('export').addEventListener('click', () => {
  Object.values(made).forEach(({ url }) => URL.revokeObjectURL(url));
  made = {};
  $('post').href = `https://x.com/intent/post?text=${encodeURIComponent(postText())}`;
  exportSay('');
  check('format', format);
  $('shot').removeAttribute('src');
  $('dialog').showModal();
  prepare().catch(failed);
});
$('dialog').addEventListener('close', () => { take++; });

$('download').addEventListener('click', () => exportSay('Saved to your downloads. If nothing happened, press and hold the picture (or right-click it) to save it.'));
$('post').addEventListener('click', () => {
  $('download').click(); // the link itself opens X in a new tab
  exportSay(`X can't receive files from a website, so attach ${made[format].file.name} from your downloads to the post.`);
});
$('share').addEventListener('click', async () => {
  try {
    await navigator.share({ files: [made[format].file], text: postText() });
  } catch (error) {
    if (error.name !== 'AbortError') exportSay("Your phone didn't accept the file. Download it and share it from your gallery.");
  }
});
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.png.file })]);
    exportSay('Copied. Paste it into your post.');
  } catch {
    exportSay("Your browser didn't allow copying. Download the image instead.");
  }
});
$('close').addEventListener('click', () => $('dialog').close());
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) $('dialog').close(); });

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

// The card is a canvas, so its fonts must be ready before the first frame.
const fonts = ['400 20px VT323', '400 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '800 20px Archivo'];
await Promise.race([Promise.allSettled(fonts.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
startOver();
followScroll();
setTimeout(misbehave, 9000);
new ResizeObserver(() => { if (started === null) paint(); }).observe($('card'));
goOffline();
