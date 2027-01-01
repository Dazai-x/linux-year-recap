// Reads bash, zsh, fish, PowerShell and cmd history into a list of
// { n: name, t: time, s: sudo }. The raw text goes in, command names come out,
// and nothing else is kept.
import { extractWindowsCommands } from './powershell.js';
import { findSecrets } from './secrets.js';
import { extractCommands } from './shell.js';

const ZSH = /^: (\d+):(\d+);/;
const FISH = /^- cmd: ?/;
const BASH_TIME = /^#(\d+)\s*$/;
// Output of the `history` command, which people paste a lot:
//   "  501  git status"  or  "  501  2026-01-31 10:00:00 git status"
const LISTING = /^\s*\d+\*?\s{1,2}(?:(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?\s+)?(?=\S)/;

// Output of PowerShell's Get-History.
const GET_HISTORY = /^\s*Id\s+(?:Duration\s+)?CommandLine\s*$/m;
// Text copied out of a Windows window: "PS C:\\Users\\me> ls" or "C:\\>dir"
const WINDOWS_PROMPT = /^(PS )?[A-Z]:\\[^>\n]*>+ ?/;
const POWERSHELL = /^\s*(get|set|new|remove|start|stop|restart|import|export|install|invoke|test|out|select|where|foreach|write|add|clear|copy|move|enter|connect|update|resolve|convertto|convertfrom)-[a-z]+\b|\$env:|^\s*\.\\|^\s*\$\w+\s*=/i;
const CMD = /^\s*(dir|cls|ipconfig|copy|del|type|findstr|tracert|systeminfo|cd\.\.|cd \/d)(\s|$)/i;

const FIRST_PLAUSIBLE = 946684800; // 2000-01-01, before HISTTIMEFORMAT existed
const MAX_JOIN = 80; // lines to look ahead for a closing quote or heredoc
const JOIN_BUDGET = 20e6; // characters, so odd files can't stall the page

/** @returns {'zsh'|'fish'|'bash'|'powershell'|'cmd'|'listing'|'plain'} 'bash' here means bash with timestamps. */
export function detectFormat(text, filename = '') {
  if (/consolehost_history|powershell|pwsh/i.test(filename)) return 'powershell';
  const lines = text.split('\n', 4000).filter((l) => l.trim());
  const count = (re) => lines.reduce((n, l) => n + re.test(l), 0);
  if (count(ZSH)) return 'zsh';
  if (count(FISH) && count(/^ {2}when: \d+/)) return 'fish';
  if (count(/^#\d{9,}\s*$/)) return 'bash';
  if (GET_HISTORY.test(text)) return 'powershell';
  const prompts = lines.filter((l) => WINDOWS_PROMPT.test(l));
  if (prompts.length) return prompts.some((l) => l.startsWith('PS ')) ? 'powershell' : 'cmd';
  if (lines.length && count(LISTING) / lines.length > 0.8) return 'listing';
  if (count(POWERSHELL) > lines.length / 50) return 'powershell';
  if (count(CMD) > lines.length / 5) return 'cmd';
  return 'plain';
}

/**
 * zsh stores some bytes as 0x83 followed by the byte XOR 32. Undo that, so
 * names with accents or CJK text survive.
 */
export function unmetafy(bytes) {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) out[n++] = bytes[i] === 0x83 && i + 1 < bytes.length ? bytes[++i] ^ 32 : bytes[i];
  return out.subarray(0, n);
}

/** Decodes an uploaded file. Throws if it is clearly not text. */
export function decodeHistory(buffer) {
  const bytes = new Uint8Array(buffer);
  // Windows PowerShell saves redirected text as UTF-16.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes.subarray(0, 8192).includes(0)) throw new Error('not-text');
  const text = new TextDecoder().decode(bytes);
  if (bytes.includes(0x83) && detectFormat(text) === 'zsh') return new TextDecoder().decode(unmetafy(bytes));
  return text;
}

/**
 * Groups raw lines into complete commands. Most lines stand alone. A line that
 * ends inside a quote, heredoc or backslash is joined with the lines after it.
 */
function readLines(lines, add, budget) {
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i].text;
    const { time } = lines[i];
    if (!text.trim()) continue;
    let next = i + 1;
    // zsh writes a line break inside a command as backslash + newline. A lone
    // backslash after a space is a normal shell continuation instead.
    while (text.endsWith('\\') && next < lines.length && next - i < MAX_JOIN && lines[next].time === time) {
      text = (/\s\\$/.test(text) ? text : text.slice(0, -1)) + '\n' + lines[next++].text;
    }
    let result = extractCommands(text);
    if (result.incomplete) {
      let joined = text;
      for (let j = next; j < lines.length && j - i < MAX_JOIN && budget.left > 0; j++) {
        if (lines[j].time !== time) break;
        joined += '\n' + lines[j].text;
        budget.left -= joined.length;
        const attempt = extractCommands(joined);
        if (!attempt.incomplete) {
          result = attempt;
          next = j + 1;
          break;
        }
      }
    }
    add(result.commands, time);
    i = next - 1;
  }
}

function parsePlain(text, add, budget) {
  readLines(text.split('\n').map((line) => ({ text: line, time: null })), add, budget);
}

function parseBash(text, add, budget) {
  let time = null;
  const lines = [];
  for (const line of text.split('\n')) {
    const stamp = BASH_TIME.exec(line);
    if (stamp) time = { value: Number(stamp[1]) }; // an object, so equal stamps still separate entries
    else lines.push({ text: line, time });
  }
  readLines(lines, (commands, t) => add(commands, t?.value ?? null), budget);
}

function parseZsh(text, add, budget) {
  const lines = text.split('\n');
  const plain = [];
  for (let i = 0; i < lines.length; i++) {
    const head = ZSH.exec(lines[i]);
    if (!head) {
      plain.push({ text: lines[i], time: null }); // written before EXTENDED_HISTORY was on
      continue;
    }
    let cmd = lines[i].slice(head[0].length);
    while (cmd.endsWith('\\') && i + 1 < lines.length) cmd = cmd.slice(0, -1) + '\n' + lines[++i];
    if (cmd.trim()) add(extractCommands(cmd).commands, Number(head[1]));
  }
  readLines(plain, add, budget);
}

function parseFish(text, add) {
  let cmd = null;
  let time = null;
  const flush = () => {
    if (cmd?.trim()) add(extractCommands(cmd, { fish: true }).commands, time);
    cmd = time = null;
  };
  for (const line of text.split('\n')) {
    if (FISH.test(line)) {
      flush();
      cmd = line.replace(FISH, '').replace(/\\(\\|n)/g, (_, c) => (c === 'n' ? '\n' : '\\'));
    } else {
      const when = /^ {2}when: (\d+)/.exec(line);
      if (when) time = Number(when[1]);
    }
  }
  flush();
}

function parseWindows(text, add) {
  let lines = text.split('\n');
  const header = GET_HISTORY.exec(text);
  if (header) {
    const prefix = header[0].includes('Duration') ? /^\s*\d+\s+[\d.:]+\s/ : /^\s*\d+\s/;
    lines = lines.filter((l) => prefix.test(l)).map((l) => l.replace(prefix, ''));
  } else if (lines.some((l) => WINDOWS_PROMPT.test(l))) {
    lines = lines.filter((l) => WINDOWS_PROMPT.test(l)).map((l) => l.replace(WINDOWS_PROMPT, '')); // the rest is output
  }
  for (let i = 0; i < lines.length; i++) {
    let cmd = lines[i];
    // PSReadLine writes a line break inside a command as backtick + newline.
    while (cmd.endsWith('`') && i + 1 < lines.length) cmd = cmd.slice(0, -1) + '\n' + lines[++i];
    if (cmd.trim()) add(extractWindowsCommands(cmd).commands, null);
  }
}

function parseListing(text, add, budget) {
  const lines = text.split('\n').map((line) => {
    const m = LISTING.exec(line);
    if (!m) return { text: line, time: null };
    const [, y, mo, d, h, mi, s] = m;
    return { text: line.slice(m[0].length), time: y ? new Date(+y, mo - 1, +d, +h, +mi, +(s ?? 0)).getTime() / 1000 : null };
  });
  readLines(lines, add, budget);
}

/**
 * @param {string} text
 * @param {{filename?: string, now?: number}} [options] now is in epoch seconds
 * `guessed` means that nothing said which shell it was.
 * @returns {{shell: string, guessed: boolean, entries: number, commands: {n: string|null, t: number|null, s: boolean}[], secrets: object[]}}
 *   secrets: what findSecrets() found, already masked
 */
export function parseHistory(text, { filename = '', now = Date.now() / 1000 } = {}) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const format = detectFormat(text, filename);
  const commands = [];
  let entries = 0;
  const add = (found, time) => {
    entries++;
    // Drop times from a machine whose clock was wrong.
    const t = time !== null && time >= FIRST_PLAUSIBLE && time <= now + 172800 ? time : null;
    for (const { name, sudo } of found) commands.push({ n: name, t, s: sudo });
  };
  const parser = { zsh: parseZsh, fish: parseFish, bash: parseBash, listing: parseListing, plain: parsePlain, powershell: parseWindows, cmd: parseWindows }[format];
  parser(text, add, { left: JOIN_BUDGET });
  const shell = ['zsh', 'fish', 'bash', 'powershell', 'cmd'].includes(format) ? format : /fish|zsh|bash/.exec(filename)?.[0];
  return { shell: shell ?? 'bash', guessed: !shell, entries, commands, secrets: findSecrets(text, format) };
}
