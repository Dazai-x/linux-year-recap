// The public statistics page. It is the only page that talks to a server, and
// it never sees a history: your numbers arrive in the part of the address after
// #, already reduced to what could be shared.
import data from './data/logos.json';
import { makePalette } from './card/palette.js';
import { drawIcon } from './card/render.js';
import { findLost } from './card/type.js';
import { mergeLogos } from './core/merge.js';
import { COMMANDS, DISTROS, EDITORS, fromHash, SHELLS } from './core/share.js';
import { $, check, choices, fmt, make } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { dressWindow } from './ui/windows.js';

const LOGOS = new Map(data.logos.map((l) => [l.id, l]));
const SHORT = 10; // rows before the rest goes behind a button

const mine = fromHash(location.hash);
history.replaceState(null, '', location.pathname); // so your numbers don't end up in a bookmark
let page = null; // what everyone shared: { recaps, commands, distros, shells, used }
let measure = 'people';

// --- Numbers ---------------------------------------------------------------

/** 0.0832 becomes "8.3%". */
function percent(share) {
  const p = share * 100;
  if (p > 0 && p < 0.1) return '<0.1%';
  return `${p >= 9.95 ? Math.round(p) : p.toFixed(1).replace(/\.0$/, '')}%`;
}

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
/** The server's answer is checked too: known names and whole numbers, or nothing. */
function understand(p) {
  if (!isCount(p?.recaps) || !isCount(p.commands) || !p.recaps || !p.commands) return null;
  const rows = (list, known) => (Array.isArray(list) ? list : []).filter((r) => Array.isArray(r) && known(r[0]) && r.slice(1).every(isCount) && r[1] <= p.recaps);
  return {
    recaps: p.recaps, commands: p.commands,
    distros: rows(p.distros, (id) => Object.hasOwn(DISTROS, id)),
    shells: rows(p.shells, (id) => Object.hasOwn(SHELLS, id)),
    used: rows(p.used, (name) => COMMANDS.includes(name)),
  };
}

// --- Charts ----------------------------------------------------------------

function logoPicture(id) {
  const logo = LOGOS.get(id);
  const canvas = document.createElement('canvas');
  const palette = makePalette('distro', [logo]);
  drawIcon(canvas, mergeLogos([logo]), (c) => palette.ink(0, c.k), 60);
  return make('span', { className: 'icon' }, canvas);
}

/**
 * A ranked list with bars. It is a real table, so it can be read without them.
 * @param {{name: string, share: number, yours?: boolean, mark?: number, picture?: Element}[]} rows
 *   mark: your own share, drawn as a line across the bar
 */
function chart(section, label, rows) {
  const top = Math.max(...rows.map((r) => Math.max(r.share, r.mark ?? 0)), 0.01);
  const table = (list) => make('table', {}, make('caption', { className: 'sr', textContent: label }), make('tbody', {}, ...list.map((r) => {
    const bar = make('i');
    bar.style.width = `${(r.share / top) * 100}%`;
    const track = make('div', { className: 'track' }, bar);
    if (r.mark !== undefined) {
      const mark = make('u', { title: `You: ${percent(r.mark)}` });
      mark.style.left = `${(r.mark / top) * 100}%`;
      track.append(mark, make('span', { className: 'sr', textContent: `You: ${percent(r.mark)}.` }));
    }
    const name = make('div', {}, ...(r.picture ? [r.picture] : []), make('span', { textContent: r.name }), ...(r.yours ? [make('em', { textContent: 'you' })] : []));
    return make('tr', {}, make('th', { scope: 'row' }, name), make('td', { className: 'bar' }, track), make('td', { textContent: percent(r.share) }));
  })));
  const rest = rows.slice(SHORT);
  const wasOpen = section.querySelector('.rows details')?.open ?? false;
  const box = make('div', { className: 'rows' }, table(rows.slice(0, SHORT)));
  if (rest.length) box.append(make('details', { open: wasOpen }, make('summary', { textContent: `${rest.length} more` }), table(rest)));
  section.querySelector('.rows')?.remove();
  section.append(box);
  section.hidden = !rows.length;
}

function drawCommands() {
  const uses = measure === 'uses';
  const rows = page.used.map(([name, people, n]) => {
    const own = mine?.commands[name];
    return { name, share: uses ? n / page.commands : people / page.recaps, yours: !uses && Boolean(own), mark: uses && mine ? (own ?? 0) / mine.total : undefined };
  });
  $('measureHint').textContent = !uses ? 'Share of people who used it at least once.' : `Share of all commands typed.${mine ? ' The black line is you.' : ''}`;
  chart($('used'), uses ? 'Commands by share of all use' : 'Commands by share of people', rows.sort((a, b) => b.share - a.share));
}

function drawEditors() {
  const rows = EDITORS.map((name) => page.used.find((r) => r[0] === name)).filter(Boolean)
    .map(([name, people]) => ({ name, share: people / page.recaps, yours: Boolean(mine?.commands[name]) })).sort((a, b) => b.share - a.share);
  if (rows.length < 2) { $('editors').hidden = true; return; }
  const lead = Math.round(rows[0].share * 100) - Math.round(rows[1].share * 100);
  $('war').textContent = lead ? `${rows[0].name} leads ${rows[1].name} by ${lead} ${lead === 1 ? 'point' : 'points'}.` : `${rows[0].name} and ${rows[1].name} are neck and neck.`;
  chart($('editors'), 'Editors by share of people', rows);
}

/** A few sentences about your numbers next to everyone's. */
function facts() {
  if (!mine || !page) return [];
  const list = [];
  const average = page.commands / page.recaps;
  const times = mine.total / average;
  list.push(`You typed about ${fmt(mine.total)} commands. ${times > 1.15 ? `That is ${times.toFixed(1)} times the average.` : times < 0.87 ? `The average is ${fmt(Math.round(average / 100) * 100)}.` : 'That is right at the average.'}`);

  const system = mine.distros.map((id) => [DISTROS[id], page.distros.find((r) => r[0] === id)?.[1] ?? 0]).sort((a, b) => a[1] - b[1])[0];
  list.push(system[1] ? `${percent(system[1] / page.recaps)} of people here use ${system[0]}, like you.` : `Hardly anyone here uses ${system[0]}. You might be the first.`);

  const rate = (n, all) => n / all;
  const known = page.used.filter(([name]) => mine.commands[name]).map(([name, , n]) => ({ name, own: rate(mine.commands[name], mine.total), all: rate(n, page.commands) }));
  const special = known.filter((c) => c.own >= 0.01).sort((a, b) => b.own / b.all - a.own / a.all)[0];
  if (special && special.own > special.all * 1.3) list.push(`${special.name} is ${percent(special.own)} of your commands, and ${percent(special.all)} of everyone's.`);

  const missing = page.used.find(([name, people]) => !mine.commands[name] && people / page.recaps >= 0.2);
  if (missing) list.push(`${percent(missing[1] / page.recaps)} of people use ${missing[0]}. It is not in your numbers.`);
  return list;
}

// --- The screen at the top -------------------------------------------------

function showPage() {
  const line = (n, text) => make('p', {}, make('strong', { textContent: fmt(n) }), ` ${text}`);
  $('screen').replaceChildren(line(page.recaps, 'recaps'), line(page.commands, 'commands'), line(Math.round(page.commands / page.recaps / 100) * 100, 'each, on average'));
  chart($('distros'), 'Systems by share of people', page.distros.map(([id, people]) => ({ name: DISTROS[id], share: people / page.recaps, yours: mine?.distros.includes(id), picture: logoPicture(id) })));
  chart($('shells'), 'Shells by share of people', page.shells.map(([id, people]) => ({ name: SHELLS[id], share: people / page.recaps, yours: mine?.shells.includes(id) })));
  drawCommands();
  drawEditors();
}

/** Before there are enough recaps for a page: ten places, and who is there. */
function showWaiting(have, need) {
  const places = make('div', { className: 'places' }, ...Array.from({ length: need }, (_, i) => {
    const penguin = icon('systems');
    if (i >= have) penguin.className += ' empty';
    return penguin;
  }));
  places.setAttribute('aria-hidden', 'true');
  $('screen').replaceChildren(
    make('p', {}, make('strong', { textContent: `${have} of ${need}` }), ' recaps so far'), places,
    make('p', { textContent: `The numbers appear with number ${need}. Until then there are too few to hide in.` }),
  );
}

function showProblem() {
  $('screen').replaceChildren(make('p', { textContent: navigator.onLine === false ? 'No connection. These numbers live on the server, so this page needs one.' : 'The statistics are not available right now.' }));
  $('retry').hidden = false;
}

/** @param {RequestCache} cache  'reload' skips the copy the browser keeps for a minute */
async function load(cache = 'default') {
  $('retry').hidden = true;
  $('screen').textContent = 'Counting...';
  try {
    const answer = await fetch('/api/stats', { credentials: 'omit', cache });
    const body = await answer.json();
    if (!answer.ok || !isCount(body.year)) throw new Error();
    $('year').textContent = `--year ${body.year}`;
    page = understand(body.page);
    if (page) showPage();
    else if (isCount(body.have) && isCount(body.need) && body.need < 100) showWaiting(Math.min(body.have, body.need), body.need);
    else throw new Error();
  } catch {
    page = null;
    showProblem();
  }
  document.querySelector('main').classList.toggle('early', !page);
  $('facts').replaceChildren(...facts().map((text) => make('li', { textContent: text })));
}

// --- Sending, only when asked ----------------------------------------------

const PROBLEMS = {
  slow: 'Too many from your network. Try again in an hour.',
  full: 'Today is full. It starts again at midnight UTC.',
  invalid: 'The server did not accept these numbers. Open this page from your card again.',
};

async function send() {
  if (!$('agree').checked) return;
  $('send').disabled = $('agree').disabled = true;
  $('sent').className = 'status';
  $('sent').textContent = 'Sending...';
  try {
    // Exactly the text on the screen, not a copy made from something else.
    const answer = await fetch('/api/share', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: $('payload').textContent });
    const body = await answer.json();
    if (!answer.ok || !body.ok) throw new Error(body.error);
    $('join').hidden = true;
    $('sent').textContent = 'Added. Thank you! The page changes after every fifth recap, so it may take a moment to show.';
    if (!page) load('reload'); // one more place is taken
  } catch (error) {
    $('sent').textContent = `${PROBLEMS[error.message] ?? "The server couldn't be reached. Try again later."} Nothing was added.`;
    $('sent').className = 'status bad';
    $('agree').disabled = $('send').disabled = false;
  }
}

$('stranger').hidden = Boolean(mine);
$('join').hidden = !mine;
if (mine) {
  // Still plain JSON, with line breaks where they help.
  const wide = (value) => JSON.stringify(value).replaceAll(',', ', ').replaceAll(':', ': ');
  $('payload').textContent = `{\n${Object.entries(mine).map(([key, value]) => `  "${key}": ${wide(value)}`).join(',\n')}\n}`;
  document.body.style.setProperty('--light', makePalette('distro', [LOGOS.get(mine.distros[0])]).accent);
}
$('agree').checked = false; // some browsers remember a tick after a reload
$('agree').addEventListener('change', () => { $('send').disabled = !$('agree').checked; });
$('send').addEventListener('click', send);
$('retry').addEventListener('click', () => load('reload'));
choices('measure', [['people', 'By people'], ['uses', 'By use']], (v) => { measure = v; drawCommands(); });
check('measure', measure);
for (const [id, picture] of Object.entries({ mine: 'friends', about: 'file', distros: 'systems', shells: 'commands', used: 'content', editors: 'trophy' })) dressWindow($(id), picture);
load();
findLost(['vt323', 'jersey']);
