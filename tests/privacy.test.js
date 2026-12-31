// The promises in docs/PRIVACY.md, checked against the source.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const sources = readdirSync(new URL('src', root), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`);

test('text is never inserted as HTML', () => {
  for (const f of sources) assert.doesNotMatch(read(f), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|DOMParser|createContextualFragment/, f);
});

test('nothing is sent, stored or logged', () => {
  for (const f of sources.filter((s) => s !== 'src/sw.js')) {
    assert.doesNotMatch(read(f), /XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeerConnection|localStorage|sessionStorage|indexedDB|document\.cookie|console\./, f);
    if (f !== 'src/stats.js') assert.doesNotMatch(read(f), /\bfetch\b/, f);
  }
});

/** Every file a page loads, found by following the imports. */
function loads(file, seen = new Set()) {
  if (seen.has(file) || !file.endsWith('.js')) return seen;
  seen.add(file);
  for (const [, to] of read(file).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) loads(new URL(to, `file:///${file}`).pathname.slice(1), seen);
  return seen;
}

test('the page that reads histories never loads code that can send', () => {
  const main = loads('src/main.js');
  assert.ok(main.has('src/core/parse.js'));
  assert.ok(!main.has('src/stats.js'));
  assert.doesNotMatch(read('index.html'), /src\/stats\.js/);
});

test('the page that can send never loads code that reads histories', () => {
  const stats = loads('src/stats.js');
  assert.ok(stats.has('src/core/share.js'));
  for (const f of ['src/core/parse.js', 'src/core/shell.js', 'src/core/powershell.js', 'src/core/secrets.js', 'src/main.js']) assert.ok(!stats.has(f), f);
  assert.doesNotMatch(read('stats/index.html'), /type="file"|<textarea|src\/main\.js/);
});

test('it talks to its own server only, and sends only what is on the screen after a tick', () => {
  const code = read('src/stats.js');
  assert.deepEqual([...code.matchAll(/\bfetch\b(.{0,14})/g)].map((m) => m[1]), ["('/api/stats',", "('/api/share',"]);
  assert.match(code, /body: \$\('payload'\)\.textContent/);
  assert.match(code, /async function send\(\) \{\n  if \(!\$\('agree'\)\.checked\) return;/);
  const box = /<input id="agree"[^>]*>/.exec(read('stats/index.html'))[0];
  assert.doesNotMatch(box, /checked/);
  assert.match(read('stats/index.html'), /<button id="send"[^>]* disabled>/);
});

test('the server logs nothing and keeps no address', () => {
  for (const f of readdirSync(new URL('worker', root))) assert.doesNotMatch(read(`worker/${f}`), /console\.|(?<!\.)\bfetch\((?!request)/, f);
  // The door counts addresses, so it must not be able to write anything down
  assert.doesNotMatch(read('worker/door.js').replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''), /storage|constructor|ctx|env|sql|import/i);
  assert.doesNotMatch(read('worker/stats.js'), /INSERT[^`]*\bip\b/i);
  assert.match(read('wrangler.jsonc'), /"observability": \{ "enabled": false/);
});

test('the security policy blocks every connection, in the page and in the headers', () => {
  const page = /const CSP = \[([\s\S]*?)\]/.exec(read('vite.config.js'))[1];
  const header = read('public/_headers').split('\n').find((l) => l.includes('Content-Security-Policy: default-src'));
  for (const rule of page.match(/"[^"]+"|'[^']+'(?=,|\n)/g).map((s) => s.slice(1, -1))) assert.ok(header.includes(rule), `${rule} is missing from _headers`);
  assert.ok(page.includes("connect-src 'none'"));
});

test('only the statistics page may connect, and only to this site', () => {
  const blocks = read('public/_headers').replace(/^#.*$/gm, '').split(/\n(?=\/)/).filter((b) => b.includes("connect-src 'self'"));
  assert.deepEqual(blocks.map((b) => b.split('\n')[0]).filter((path) => path !== '/sw.js'), ['/stats/*']);
  assert.match(read('vite.config.js'), /path === '\/stats\/index\.html' \? CSP\.replace\("connect-src 'none'", "connect-src 'self'"\) : CSP/);
});

test('nothing is loaded from another site', () => {
  assert.doesNotMatch(read('src/style.css'), /url\(["']?(https?:)?\/\//);
  assert.doesNotMatch(read('src/stats.css'), /url\(/);
  for (const f of ['index.html', 'stats/index.html']) assert.match(read(f), /<a href="https:\/\/github\.com\/Dazai-x\/linux-year-recap" target="_blank" rel="noopener">/, `${f} lets people check`);
  for (const f of ['index.html', 'stats/index.html']) assert.doesNotMatch(read(f), /(src|srcset)="(https?:)?\/\/|<link[^>]+href="(https?:)?\/\//, f);
  assert.deepEqual(Object.keys(JSON.parse(read('package.json')).dependencies ?? {}), []);
});

test('licences of bundled work are published', () => {
  const text = read('public/licenses.txt');
  for (const part of ['Linus Dierheimer', 'Carter Li', 'JetBrains Mono Project Authors', 'VT323 Project Authors', 'Archivo Project Authors', 'not affiliated with any distro']) assert.ok(text.includes(part), part);
  const words = (s) => s.trim().split(/\s+/).join(' ');
  const fonts = readdirSync(new URL('src/fonts', root));
  for (const f of fonts.filter((f) => f.endsWith('.txt'))) assert.ok(words(text).includes(words(read(`src/fonts/${f}`))), f);
  for (const f of fonts.filter((f) => f.endsWith('.woff2'))) {
    const name = f.split(/[-.]/)[0];
    assert.ok(fonts.some((l) => l.endsWith('.txt') && l.toLowerCase().includes(name)), `${f} has a licence`);
  }
});
