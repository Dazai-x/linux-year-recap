// Finds the command names in a piece of shell code.
//
// This is a small tokenizer, not a full shell parser. It knows enough about
// quotes, pipes, heredocs, substitutions and keywords to answer one question:
// which programs did this line run? Arguments are read only to be skipped, and
// nothing except names ever leaves this file.

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'while', 'until', 'do', 'done', 'esac', '{', '}', '!', 'coproc']);
const RESERVED_FISH = new Set(['and', 'or', 'not', 'begin', 'end', 'if', 'else', 'while', '!', '{', '}']);
// Keywords whose whole line is syntax, not a program.
const HEADERS = new Set(['for', 'select', 'foreach', 'case', 'switch', 'function', 'let', '[', '[[', 'test']);

// Prefixes that run another program. `args` are short options that take a value.
const SUDO = {
  sudo: { args: 'ughpCTrtUDRa', long: ['user', 'group', 'host', 'prompt', 'chdir', 'chroot', 'role', 'type', 'other-user', 'close-from', 'command-timeout'], alone: /^-[A-Za-z]*[elvV]/ },
  doas: { args: 'uCa', long: [] },
  run0: { args: 'ugD', long: ['user', 'group', 'unit', 'property', 'description', 'nice', 'chdir', 'setenv'] },
  pkexec: { args: '', long: ['user'] },
};
const WRAPPERS = {
  env: { args: 'uCS', long: ['unset', 'chdir', 'split-string'] },
  time: { args: 'fo', long: ['format', 'output'] },
  nice: { args: 'n', long: ['adjustment'] },
  ionice: { args: 'cnp', long: ['class', 'classdata', 'pid'] },
  timeout: { args: 'ks', long: ['kill-after', 'signal'], positional: 1 },
  stdbuf: { args: 'ioe', long: ['input', 'output', 'error'] },
  exec: { args: 'a', long: [] },
  command: { args: '', long: [], alone: /^-[vV]/ },
  nohup: { args: '', long: [] },
  builtin: { args: '', long: [] },
  setsid: { args: '', long: [] },
  noglob: { args: '', long: [] },
  nocorrect: { args: '', long: [] },
};

const ASSIGNMENT = /^[A-Za-z_]\w*(\[[^\]]*\])?\+?=/;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,31}$/;
const BIN_DIR = /^(?:\/usr|\/usr\/local|\/opt\/homebrew|\/snap)?\/(?:s?bin|games)\/([^/]+)$/;
const SCRIPT = /\.(sh|bash|zsh|fish|py|pl|rb|js|ts|php|lua|run|out|bin|appimage)$/i;
const MAX_DEPTH = 40;

/** Shown in place of any script path, so file names never reach the card. */
export const SCRIPT_LABEL = './script';

/**
 * Turns the first word of a command into a name that is safe to show, or null
 * when it is not clearly a program name (an IP, a pasted secret, a variable).
 */
export function commandName(word) {
  if (/^\.{2,}$|^~$|^-$|\/$/.test(word)) return 'cd'; // auto_cd: `..`, `~`, `dir/`
  if (word === '.') return 'source';
  if (word.includes('/')) {
    const bin = BIN_DIR.exec(word);
    if (!bin) return SCRIPT_LABEL;
    word = bin[1];
  }
  if (SCRIPT.test(word)) return SCRIPT_LABEL;
  word = word.replace(/\.exe$/i, ''); // WSL can run Windows programs
  if (!NAME.test(word) || /^[\d.]+$/.test(word)) return null;
  if (word.includes('.') && !/^[a-z][a-z-]*\d+(\.\d+)*$|^(mkfs|fsck)\.\w+$/.test(word)) return null; // hostnames, file names
  return word;
}

function skipOptions(words, i, spec) {
  while (i < words.length) {
    const v = words[i].v;
    if (v === '--') { i++; break; }
    if (v.length < 2 || v[0] !== '-') break;
    i++;
    if (v.startsWith('--')) {
      if (!v.includes('=') && spec.long.includes(v.slice(2))) i++;
      continue;
    }
    for (let k = 1; k < v.length; k++) {
      if (!spec.args.includes(v[k])) continue;
      if (k === v.length - 1) i++; // the value is the next word
      break;
    }
  }
  return i + (spec.positional ?? 0);
}

/** Works out what a simple command runs, looking through sudo, env and friends. */
function resolve(words) {
  if (HEADERS.has(words[0].v)) return null;
  let sudo = false;
  let last = null;
  for (let i = 0; i < words.length;) {
    const { v, dynamic } = words[i];
    if (last && ASSIGNMENT.test(v)) { i++; continue; } // sudo FOO=1 cmd
    if (dynamic) return { name: null, sudo }; // $EDITOR file
    const name = commandName(v);
    const spec = Object.hasOwn(SUDO, name ?? '') ? SUDO[name] : Object.hasOwn(WRAPPERS, name ?? '') ? WRAPPERS[name] : null;
    if (!spec) return { name, sudo };
    if (Object.hasOwn(SUDO, name)) sudo = true;
    last = name;
    if (spec.alone?.test(words[i + 1]?.v ?? '')) return { name, sudo };
    i = skipOptions(words, i + 1, spec);
  }
  return { name: last, sudo };
}

class Scanner {
  constructor(src, fish, out, depth = 0) {
    this.s = src;
    this.i = 0;
    this.fish = fish;
    this.out = out;
    this.depth = depth;
    this.incomplete = false;
    this.heredocs = [];
  }

  /** Reads commands until `closer` (a `)`) or the end of the text. */
  list(closer) {
    if (++this.depth > MAX_DEPTH) { this.i = this.s.length; this.incomplete = true; return; }
    const { s, fish } = this;
    const reserved = fish ? RESERVED_FISH : RESERVED;
    let words = [];
    let caseDepth = 0;
    const flush = () => {
      if (words.length) {
        const cmd = resolve(words);
        if (cmd) this.out.push(cmd);
      }
      words = [];
    };

    while (this.i < s.length) {
      const c = s[this.i];
      if (c === ' ' || c === '\t' || c === '\r') { this.i++; continue; }
      if (c === '\\' && s[this.i + 1] === '\n') { this.i += 2; continue; }
      if (c === '\n') { this.i++; flush(); this.skipHeredocs(); continue; }
      if (c === '#') {
        while (this.i < s.length && s[this.i] !== '\n') this.i++;
        continue;
      }
      if (c === ';') {
        const op = /^;[;&]*/.exec(s.slice(this.i, this.i + 3))[0];
        this.i += op.length;
        flush();
        if (op.length > 1 && caseDepth) this.casePattern();
        continue;
      }
      if (c === '&' && s[this.i + 1] !== '>') {
        this.i += s[this.i + 1] === '&' ? 2 : 1;
        flush();
        continue;
      }
      if (c === '|') {
        this.i += s[this.i + 1] === '|' || s[this.i + 1] === '&' ? 2 : 1;
        flush();
        continue;
      }
      if (c === ')') {
        this.i++;
        flush();
        if (closer === ')') { this.depth--; return; }
        continue;
      }
      if (c === '(' && !(fish && words.length)) {
        if (s[this.i + 1] === '(' && (!words.length || words[0].v === 'for')) {
          this.skipBalanced('(', ')'); // (( arithmetic ))
        } else if (!words.length) {
          this.i++;
          this.list(')'); // subshell
        } else if (/^\(\s*\)/.test(s.slice(this.i, this.i + 8))) {
          this.i = s.indexOf(')', this.i) + 1; // name() { ... }
          words = [];
        } else {
          this.skipBalanced('(', ')');
        }
        continue;
      }
      if (c === '<' || c === '>' || c === '&') { this.redirect(); continue; }

      const at = this.i;
      const word = this.word();
      if (this.i === at) { this.i++; continue; }
      if (/^\d+$/.test(word.v) && /[<>]/.test(s[this.i] ?? '')) continue; // 2>
      if (!words.length && ASSIGNMENT.test(word.bare)) continue;
      if (!words.length && !word.quoted) {
        if (word.v === 'esac') caseDepth = Math.max(0, caseDepth - 1);
        if (reserved.has(word.v)) continue;
        if (word.v === '[[') { this.skipTest(); continue; }
      }
      words.push(word);
      if (words.length === 3 && words[0].v === 'case' && word.v === 'in') {
        caseDepth++;
        words = [];
        this.casePattern();
      }
      if (words.length === 2 && words[0].v === 'function' && !fish) words = [];
    }
    flush();
    if (closer) this.incomplete = true;
    this.depth--;
  }

  /** Reads one word, unquoting it, and runs list() on anything substituted in. */
  word() {
    const { s, fish } = this;
    let v = '';
    let quoted = false;
    let dynamic = false;
    let bare = null; // the part before the first quote, to tell FOO="x" from "FOO=x"
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === "'" || c === '"') bare ??= v;
      if (' \t\r\n;&|<>)'.includes(c)) break;
      if (c === "'") {
        quoted = true;
        v += this.singleQuoted(fish);
      } else if (c === '"') {
        quoted = true;
        const q = this.doubleQuoted();
        v += q.v;
        dynamic ||= q.dynamic;
      } else if (c === '\\') {
        if (this.i + 1 >= s.length) { this.incomplete = true; this.i++; break; }
        if (s[this.i + 1] !== '\n') v += s[this.i + 1];
        this.i += 2;
      } else if (c === '$' || c === '`') {
        if (c === '$' && s[this.i + 1] === "'") {
          this.i++;
          quoted = true;
          v += this.singleQuoted(true);
        } else {
          dynamic = true;
          this.expansion();
        }
      } else if (c === '(') {
        if (fish) {
          this.i++;
          dynamic = true;
          this.list(')');
        } else if (/^\(\s*\)/.test(s.slice(this.i, this.i + 8)) && !v.endsWith('=')) {
          break; // name()
        } else {
          this.skipBalanced('(', ')'); // a=(list) or a zsh glob
          v += '()';
        }
      } else {
        v += c;
        this.i++;
      }
    }
    return { v, bare: bare ?? v, quoted, dynamic };
  }

  singleQuoted(escapes) {
    const { s } = this;
    const from = ++this.i;
    while (this.i < s.length && s[this.i] !== "'") this.i += escapes && s[this.i] === '\\' ? 2 : 1;
    if (this.i >= s.length) this.incomplete = true;
    return s.slice(from, this.i++);
  }

  doubleQuoted() {
    const { s } = this;
    let v = '';
    let dynamic = false;
    this.i++;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '"') { this.i++; return { v, dynamic }; }
      if (c === '\\') { v += s[this.i + 1] ?? ''; this.i += 2; }
      else if ((c === '$' && /[\w{(]/.test(s[this.i + 1] ?? '')) || (c === '`' && !this.fish)) { dynamic = true; this.expansion(); }
      else { v += c; this.i++; }
    }
    this.incomplete = true;
    return { v, dynamic };
  }

  /** $var, ${var}, $(command), $((sum)) and `command`. */
  expansion() {
    const { s } = this;
    if (s[this.i] === '`') {
      let end = this.i + 1;
      while (end < s.length && s[end] !== '`') end += s[end] === '\\' ? 2 : 1;
      const inner = new Scanner(s.slice(this.i + 1, end).replace(/\\([`\\$])/g, '$1'), this.fish, this.out, this.depth);
      inner.list(null);
      if (end >= s.length) this.incomplete = true;
      this.i = end + 1;
      return;
    }
    this.i++;
    if (s[this.i] === '{') this.skipBalanced('{', '}');
    else if (s.startsWith('((', this.i)) this.skipBalanced('(', ')');
    else if (s[this.i] === '(') { this.i++; this.list(')'); }
  }

  redirect() {
    const { s } = this;
    if (/^[<>]\(/.test(s.slice(this.i, this.i + 2))) { // <(command)
      this.i += 2;
      this.list(')');
      return;
    }
    const op = /^(<<<|<<-|<<|&>>|&>|>>|>&|>\||<>|<&|<|>)/.exec(s.slice(this.i, this.i + 3))[0];
    this.i += op.length;
    while (s[this.i] === ' ' || s[this.i] === '\t') this.i++;
    const target = this.word();
    if ((op === '<<' || op === '<<-') && !this.fish && target.v) {
      this.heredocs.push({ end: target.v, tabs: op === '<<-' });
      if (!s.includes('\n', this.i)) this.incomplete = true;
    }
  }

  skipHeredocs() {
    for (const { end, tabs } of this.heredocs.splice(0)) {
      for (;;) {
        if (this.i >= this.s.length) { this.incomplete = true; break; }
        let stop = this.s.indexOf('\n', this.i);
        if (stop < 0) stop = this.s.length;
        let line = this.s.slice(this.i, stop);
        if (tabs) line = line.replace(/^\t+/, '');
        this.i = stop + 1;
        if (line === end) break;
      }
    }
  }

  /** Skips `pattern)` in a case block. Stops in front of `esac`. */
  casePattern() {
    const { s } = this;
    while (/\s/.test(s[this.i] ?? '')) this.i++;
    if (/^esac\b/.test(s.slice(this.i, this.i + 5))) return;
    if (s[this.i] === '(') this.i++;
    this.skipUntil((c) => c === ')');
    this.i++;
  }

  /** Skips a `[[ ... ]]` test, which may hold && and || of its own. */
  skipTest() {
    this.skipUntil((c, i) => c === ']' && this.s[i + 1] === ']' && /\s/.test(this.s[i - 1]));
    this.i += 2;
  }

  skipBalanced(open, close) {
    let depth = 0;
    this.skipUntil((c) => {
      if (c === open) depth++;
      return c === close && --depth === 0;
    });
    this.i++;
  }

  skipUntil(found) {
    const { s } = this;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '\\') { this.i += 2; continue; }
      if (c === "'" || c === '"') {
        const end = s.indexOf(c, this.i + 1);
        if (end < 0) { this.i = s.length; break; }
        this.i = end + 1;
        continue;
      }
      if (found(c, this.i)) return;
      this.i++;
    }
    this.incomplete = true;
  }
}

/**
 * @param {string} src one or more lines of shell code
 * @returns {{commands: {name: string|null, sudo: boolean}[], incomplete: boolean}}
 *   `incomplete` means a quote, bracket or heredoc was still open at the end.
 */
export function extractCommands(src, { fish = false } = {}) {
  const commands = [];
  const scanner = new Scanner(src, fish, commands);
  scanner.list(null);
  return { commands, incomplete: scanner.incomplete };
}
