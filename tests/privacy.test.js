// The promises in the README, checked against the source.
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
    assert.doesNotMatch(read(f), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeerConnection|localStorage|sessionStorage|indexedDB|document\.cookie|console\./, f);
  }
});

test('the security policy blocks every connection, in the page and in the headers', () => {
  const page = /const CSP = \[([\s\S]*?)\]/.exec(read('vite.config.js'))[1];
  const header = read('public/_headers').split('\n').find((l) => l.includes('Content-Security-Policy: default-src'));
  for (const rule of page.match(/"[^"]+"|'[^']+'(?=,|\n)/g).map((s) => s.slice(1, -1))) assert.ok(header.includes(rule), `${rule} is missing from _headers`);
  assert.ok(page.includes("connect-src 'none'"));
});

test('nothing is loaded from another site', () => {
  assert.doesNotMatch(read('src/style.css'), /url\(["']?(https?:)?\/\//);
  assert.doesNotMatch(read('index.html'), /(src|srcset)="(https?:)?\/\/|<link[^>]+href="(https?:)?\/\//);
  assert.deepEqual(Object.keys(JSON.parse(read('package.json')).dependencies ?? {}), []);
});

test('licences of bundled work are published', () => {
  const text = read('public/licenses.txt');
  for (const part of ['Linus Dierheimer', 'Carter Li', 'JetBrains Mono Project Authors', 'VT323 Project Authors', 'Archivo Project Authors', 'not affiliated with any distro']) assert.ok(text.includes(part), part);
});
