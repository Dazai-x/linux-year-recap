import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeHistory, detectFormat, parseHistory, unmetafy } from '../src/core/parse.js';

const NOW = 1798000000; // December 2026
const parse = (text, opts) => parseHistory(text, { now: NOW, ...opts });
const names = (text, opts) => parse(text, opts).commands.map((c) => (c.s ? '#' : '') + c.n);
const times = (text) => parse(text).commands.map((c) => c.t);
const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

test('detects each format', () => {
  assert.equal(detectFormat('ls\ncd /tmp'), 'plain');
  assert.equal(detectFormat('#1767225600\nls'), 'bash');
  assert.equal(detectFormat(': 1767225600:0;ls'), 'zsh');
  assert.equal(detectFormat('- cmd: ls\n  when: 1767225600'), 'fish');
  assert.equal(detectFormat('    1  ls\n    2  cd /tmp'), 'listing');
});

test('bash: plain file', () => {
  const h = parse(fixture('bash_plain'));
  assert.equal(h.shell, 'bash');
  assert.deepEqual(h.commands.map((c) => c.n), ['ls', 'cd', 'git', 'pacman', 'cat', 'grep', 'node', 'cat', 'echo', 'docker']);
  assert.ok(h.commands.every((c) => c.t === null));
});

test('bash: timestamps belong to the lines after them', () => {
  const h = parse(fixture('bash_timestamps'));
  assert.equal(h.shell, 'bash');
  assert.deepEqual(h.commands.map((c) => [c.n, c.t]), [
    ['ls', null], // before HISTTIMEFORMAT was set
    ['git', 1767225600],
    ['apt', 1767225700],
    ['apt', 1767225700],
    ['cat', 1767225800], // heredoc body is not a command
    ['date', 1767225900],
    ['uptime', 1767225900],
  ]);
  assert.deepEqual(h.commands.filter((c) => c.s).length, 2);
  assert.equal(h.entries, 6);
});

test('bash: a comment with digits is not a timestamp unless it is one', () => {
  assert.deepEqual(times('#1767225600\nls\n#42\npwd'), [1767225600, null]);
});

test('bash: an unclosed quote does not swallow the rest of the file', () => {
  const rest = Array.from({ length: 200 }, () => 'ls').join('\n');
  assert.equal(names(`echo don't\n${rest}`).length, 201);
});

test('zsh: extended history', () => {
  const h = parse(fixture('zsh_extended'));
  assert.equal(h.shell, 'zsh');
  assert.deepEqual(h.commands.map((c) => [c.n, c.t]), [
    ['ls', 1767225600],
    ['nmap', 1767225601],
    ['make', 1767225602],
    ['make', 1767225602],
    ['cat', 1767225603], // for loop over three lines
    ['docker', 1767225604], // typed with a trailing backslash
    ['echo', 1767225605], // a ; in the command itself
    ['date', 1767225605],
  ]);
  assert.equal(h.entries, 6);
  assert.equal(h.commands.find((c) => c.n === 'nmap').s, true);
});

test('zsh: plain file', () => {
  assert.equal(parse('ls\npwd', { filename: '.zsh_history' }).shell, 'zsh');
  assert.deepEqual(['.bash_history', 'notes.txt'].map((filename) => parse('ls\npwd', { filename }).guessed), [false, true]);
  assert.deepEqual(names('for i in 1 2; do\\\ncurl x\\\ndone\nls'), ['curl', 'ls']);
  assert.deepEqual(names('docker run \\\\\n --rm alpine\nls'), ['docker', 'ls']);
});

test('zsh: old plain lines mixed with extended ones', () => {
  const h = parse('pwd\n: 1767225600:0;ls\nwhoami');
  assert.deepEqual(h.commands.map((c) => [c.n, c.t]).sort(), [['ls', 1767225600], ['pwd', null], ['whoami', null]]);
});

test('zsh: metafied bytes are decoded', () => {
  // "é" is C3 A9. zsh writes bytes 83 to A2 as 83 plus the byte XOR 32, for example 0x9f.
  assert.deepEqual([...unmetafy(new Uint8Array([0x61, 0x83, 0x9f ^ 32, 0x62]))], [0x61, 0x9f, 0x62]);
  const raw = [...new TextEncoder().encode(': 1767225600:0;echo ')].concat([0xc3, 0x83, 0x9f ^ 32]); // ß is C3 9F
  assert.ok(decodeHistory(new Uint8Array(raw).buffer).endsWith('echo ß'));
});

test('fish: history file', () => {
  const h = parse(fixture('fish_history'));
  assert.equal(h.shell, 'fish');
  assert.deepEqual(h.commands.map((c) => [c.n, c.t]), [
    ['git', 1767225600],
    ['make', 1767225601],
    ['make', 1767225601],
    ['convert', 1767225602], // \n is a line break
    ['echo', 1767225603], // \\n is a backslash and an n
    ['ls', 1767225604], // paths: entries are ignored
    ['pwd', null], // no when
  ]);
  assert.equal(h.commands[2].s, true);
});

test('output of the history command', () => {
  assert.deepEqual(names('  501  git status\n  502* sudo ls\n  503  cd /tmp'), ['git', '#ls', 'cd']);
  const [t] = times('    1  2026-01-31 10:00:00 ls -la\n    2  2026-01-31 10:00:05 pwd');
  assert.equal(new Date(t * 1000).getHours(), 10);
});

test('clocks that were wrong are ignored', () => {
  assert.deepEqual(times(': 12:0;ls\n: 9999999999:0;pwd\n: 1767225600:0;id'), [null, null, 1767225600]);
});

test('Windows line endings and empty files', () => {
  assert.deepEqual(names('ls\r\npwd\r\n'), ['ls', 'pwd']);
  assert.deepEqual(parse('').commands, []);
  assert.deepEqual(parse('\n\n  \n').commands, []);
});

test('binary files are refused', () => {
  assert.throws(() => decodeHistory(new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0]).buffer), /not-text/);
});

test('no argument, path or IP survives parsing', () => {
  const secrets = ['hunter2', 'acme', '10.1.2.3', '/home/tux', 'example.com', 'ghp_'];
  const text = [
    'mysql -phunter2 -h 10.1.2.3', 'curl -H "Authorization: ghp_abc" https://acme.example.com', '/home/tux/acme.sh hunter2',
    'ssh root@10.1.2.3', 'PASS=hunter2 ./acme', 'acme.example.com', '10.1.2.3', 'cat <<X\nhunter2\nX', 'echo "$(cat /home/tux/acme)"',
  ].join('\n');
  const kept = JSON.stringify(parse(text));
  for (const s of secrets) assert.ok(!kept.includes(s), s);
});

test('200,000 lines parse quickly', () => {
  const lines = Array.from({ length: 200000 }, (_, i) => `: ${1767225600 + i}:0;sudo FOO=1 git log "$(date)" | grep ${i} && ls`);
  const start = performance.now();
  assert.equal(parse(lines.join('\n')).commands.length, 800000);
  assert.ok(performance.now() - start < 8000);
});

test('a file full of unclosed heredocs does not hang', () => {
  const start = performance.now();
  parse(Array.from({ length: 50000 }, (_, i) => `cat <<E${i} "`).join('\n'));
  assert.ok(performance.now() - start < 8000);
});
