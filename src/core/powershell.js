// Finds the command names in PowerShell and cmd.exe input. The same idea as
// shell.js: read just enough syntax to know which programs ran, keep only names.
import { canonical } from './known.js';
import { SCRIPT_LABEL } from './shell.js';

const KEYWORDS = new Set(['if', 'elseif', 'else', 'foreach', 'for', 'while', 'do', 'until', 'switch', 'try', 'catch', 'finally', 'begin', 'process', 'end', 'param', 'return', 'throw', 'trap', 'in']);
const SKIP_LINE = new Set(['function', 'filter', 'using', 'class', 'enum', 'workflow', 'rem']);
const ALIASES = { '%': 'ForEach-Object', '?': 'Where-Object' };
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,39}$/;
const SYSTEM_DIR = /^(?:[a-z]:)?\\(?:windows(?:\\system32|\\syswow64)?(?:\\windowspowershell\\v1\.0|\\openssh)?|program files(?: \(x86\))?\\[^\\]+(?:\\(?:bin|cmd))?)\\([^\\]+)$/i;
const MAX_DEPTH = 40;

/** A program name that is safe to show, or null when it is not clearly one. */
export function windowsCommandName(word) {
  word = word.replace(/^@/, ''); // @echo off
  if (Object.hasOwn(ALIASES, word)) return ALIASES[word];
  if (/^cd(\.\.|[\\/])/i.test(word) || /^([a-z]:|~|\.{2,})?[\\/]?$/i.test(word) || /[\\/]$/.test(word)) return 'cd'; // cd.., D:, ..\
  if (/[\\/]/.test(word)) {
    const system = SYSTEM_DIR.exec(word.replaceAll('/', '\\'));
    if (!system) return SCRIPT_LABEL;
    word = system[1];
  }
  if (/\.(ps1|psm1|bat|cmd|vbs|py|js|sh|msi)$/i.test(word)) return SCRIPT_LABEL;
  word = word.replace(/\.(exe|com)$/i, '');
  if (!NAME.test(word) || /^[\d.]+$/.test(word)) return null;
  if (word.includes('.') && !/^[a-z][a-z-]*\d+(\.\d+)*$/i.test(word)) return null;
  return canonical(word);
}

class Scanner {
  constructor(src, out) {
    this.s = src;
    this.i = 0;
    this.out = out;
    this.depth = 0;
    this.incomplete = false;
  }

  list(closer) {
    if (++this.depth > MAX_DEPTH) { this.i = this.s.length; this.incomplete = true; return; }
    const { s } = this;
    let words = []; // words[0] is the command
    let expression = false; // `$x.Length`, `"text"`, `5 + 3`: a value, not a command
    let keyword = false; // just read `if`, `foreach`, ...: the next (...) is its condition
    let called = false; // after & or a dot, even a quoted word is a command
    const flush = () => {
      if (words.length) this.push(words);
      words = [];
      expression = called = false;
    };
    while (this.i < s.length) {
      const c = s[this.i];
      const next = s[this.i + 1];
      const start = !words.length && !expression;
      if (c === '`' && next === '\n') { this.i += 2; continue; }
      if (c === '\n' || c === ';') { this.i++; flush(); continue; }
      if (/\s/.test(c)) { this.i++; continue; }
      if (c === '<' && next === '#') {
        const end = s.indexOf('#>', this.i);
        if (end < 0) this.incomplete = true;
        this.i = end < 0 ? s.length : end + 2;
        continue;
      }
      if (c === '#') {
        while (this.i < s.length && s[this.i] !== '\n') this.i++;
        continue;
      }
      if (c === closer) { this.i++; flush(); this.depth--; return; }
      if (c === ')' || c === '}') { this.i++; flush(); continue; }
      if (c === '|') { this.i += next === '|' ? 2 : 1; flush(); continue; }
      if (c === '&') {
        this.i += next === '&' ? 2 : 1;
        flush(); // && and cmd's & both start a new command
        called = true;
        continue;
      }
      if (c === '.' && start && /\s/.test(next ?? '')) { this.i++; called = true; continue; }
      if (c === '>' || (/\d|\*/.test(c) && next === '>')) {
        this.i += /^[\d*]?>{1,2}(&\d)?/.exec(s.slice(this.i, this.i + 5))[0].length;
        while (s[this.i] === ' ') this.i++;
        if (s[this.i - 1] !== '1') this.word();
        continue;
      }
      if (c === '(' || c === '{') {
        this.i++;
        this.list(c === '(' ? ')' : '}');
        if (start) expression = c === '(' && !keyword;
        keyword = false;
        continue;
      }
      if (c === '@' && (next === '(' || next === '{')) {
        this.i += 2;
        this.list(next === '(' ? ')' : '}');
        if (start) expression = true;
        continue;
      }
      if (c === '[' && start) {
        const end = s.indexOf(']', this.i);
        this.i = end < 0 ? s.length : end + 1; // [int]$x
        expression = true;
        continue;
      }
      if (c === '=' && expression) { this.i++; expression = false; continue; } // $x = command
      const at = this.i;
      const word = this.word();
      if (this.i === at) { this.i++; continue; }
      if (expression) {
        if (/^[-+*/]?=$/.test(word.v)) expression = false;
        continue;
      }
      if (words.length) { words.push(word); continue; }
      const lower = word.v.toLowerCase();
      if (!called && !word.quoted && KEYWORDS.has(lower)) { keyword = true; continue; }
      keyword = false;
      if (!called && /^\s*=(?!=)/.test(s.slice(this.i, this.i + 40))) { // name = value, as in a hashtable
        this.i = s.indexOf('=', this.i) + 1;
        continue;
      }
      if (!called && !word.quoted && SKIP_LINE.has(lower)) {
        while (this.i < s.length && s[this.i] !== '\n' && s[this.i] !== '{') this.i++;
        continue;
      }
      if (!called && (word.quoted || word.variable || /^[-\d]/.test(word.v))) {
        expression = !/^\$[\w:{}]+=/.test(word.raw) || !word.v.endsWith('=');
        continue;
      }
      words.push(word);
    }
    flush();
    if (closer) this.incomplete = true;
    this.depth--;
  }

  push(words) {
    let sudo = false;
    let i = 0;
    let name = words[0].variable ? null : windowsCommandName(words[0].v);
    if (name === 'sudo' || name === 'gsudo') {
      sudo = true;
      i = 1;
      while (i < words.length && words[i].v.startsWith('-')) i += /^-(u|D|-user|-chdir)$/.test(words[i].v) ? 2 : 1;
      if (i < words.length) name = words[i].variable ? null : windowsCommandName(words[i].v);
    } else if (name === 'Start-Process' || name === 'start') {
      sudo = words.some((w, n) => /^-verb$/i.test(w.v) && /^runas/i.test(words[n + 1]?.v ?? ''));
    }
    this.out.push({ name, sudo });
  }

  word() {
    const { s } = this;
    const from = this.i;
    let v = '';
    let quoted = false;
    const variable = s[this.i] === '$';
    while (this.i < s.length) {
      const c = s[this.i];
      if (/[\s;|&(){}>]/.test(c) && !(c === '{' && s[this.i - 1] === '$')) break;
      if (c === '=' && variable && v.length > 1) { if (s[this.i + 1] !== '=') { if (this.i === from) this.i++; break; } }
      if ((c === "'" || c === '"') && s[this.i - 1] === '@' && s[this.i + 1] === '\n') { // @" here-string "@
        const end = s.indexOf(`\n${c}@`, this.i);
        if (end < 0) this.incomplete = true;
        this.i = end < 0 ? s.length : end + 3;
        quoted = true;
      } else if (c === "'") {
        const end = s.indexOf("'", this.i + 1);
        if (end < 0) this.incomplete = true;
        v += s.slice(this.i + 1, end < 0 ? s.length : end);
        this.i = end < 0 ? s.length : end + 1;
        quoted = true;
      } else if (c === '"') {
        v += this.doubleQuoted();
        quoted = true;
      } else if (c === '`') {
        if (s[this.i + 1] !== '\n') v += s[this.i + 1] ?? '';
        this.i += 2;
      } else if (c === '$' && s[this.i + 1] === '(') {
        this.i += 2;
        this.list(')');
      } else if (c === '$' && s[this.i + 1] === '{') {
        const end = s.indexOf('}', this.i);
        this.i = end < 0 ? s.length : end + 1;
        v += '$v';
      } else {
        v += c;
        this.i++;
      }
    }
    return { v, quoted, variable, raw: s.slice(from, this.i) };
  }

  doubleQuoted() {
    const { s } = this;
    let v = '';
    this.i++;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '"') { this.i++; return v; }
      if (c === '`') { v += s[this.i + 1] ?? ''; this.i += 2; }
      else if (c === '$' && s[this.i + 1] === '(') { this.i += 2; this.list(')'); }
      else { v += c; this.i++; }
    }
    this.incomplete = true;
    return v;
  }
}

/** Same result as extractCommands() in shell.js. */
export function extractWindowsCommands(src) {
  const commands = [];
  const scanner = new Scanner(src, commands);
  scanner.list(null);
  return { commands, incomplete: scanner.incomplete };
}
