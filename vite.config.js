import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The page may load its own files and nothing else. `connect-src 'none'` is the
// important part: the browser refuses every fetch, beacon and socket, so a bug
// or a bad dependency can't leak a history either.
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' blob:",
  "connect-src 'none'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'",
  "require-trusted-types-for 'script'", 'trusted-types sw',
].join('; ');

/** Adds the security policy to the page, so it holds on any host. */
const securityPolicy = {
  name: 'security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
};

/** Writes dist/sw.js with the list of files to keep for offline use. */
const offline = {
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const open = readdirSync('public').filter((f) => !f.startsWith('_'));
    const files = ['/', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...open].map((f) => (f === '/' ? f : `/${f}`));
    const hash = createHash('sha256');
    for (const f of Object.values(bundle)) hash.update(f.code ?? f.source ?? '');
    for (const f of open) hash.update(readFileSync(`public/${f}`));
    const source = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

export default defineConfig({
  plugins: [securityPolicy, offline],
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
