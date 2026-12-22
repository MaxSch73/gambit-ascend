import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { licenses } from './scripts/licenses.ts';

// Fingerabdruck der Spiellogik: Online spielen nur Builds mit identischer chess.ts miteinander.
const engine = readFileSync(new URL('./src/core/chess.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rulesHash = createHash('sha256').update(engine).digest('hex').slice(0, 16);

// Content-Security-Policy als Meta-Tag (GitHub Pages kann keine Header setzen), nur im Build: der Dev-Server braucht
// eigene Websockets. connect-src: Supabase und die Nostr-Relays, über die trystero die P2P-Verbindung vermittelt.
// style-src braucht 'unsafe-inline' für Sveltes style-Attribute. Turnstile (Captcha) lädt Skript und Frame von Cloudflare.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co wss:",
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

// base './' damit der Build unter jedem GitHub-Pages-Unterpfad läuft
export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    licenses(),
    {
      name: 'csp',
      apply: 'build',
      transformIndexHtml: (html) =>
        html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
    },
    {
      // Service Worker: src/sw.js mit Dateiliste und Versionshash des Builds als dist/sw.js
      name: 'sw',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        const pub = readdirSync(new URL('./public', import.meta.url));
        const files = [...Object.keys(bundle).filter((f) => f !== 'index.html'), ...pub];
        const hash = createHash('sha256');
        for (const item of Object.values(bundle)) hash.update(item.type === 'chunk' ? item.code : item.source);
        for (const f of pub) hash.update(readFileSync(new URL('./public/' + f, import.meta.url)));
        const src = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
        const head = `const VERSION = ${JSON.stringify(hash.digest('hex').slice(0, 12))};\nconst FILES = ${JSON.stringify(files)};\n`;
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: head + src });
      },
    },
  ],
  // Impressum und Datenschutz als eigene Seiten, damit sie Schriften und Tokens der App nutzen
  build: { rollupOptions: { input: { main: 'index.html', impressum: 'impressum.html', datenschutz: 'datenschutz.html', imprint: 'imprint.html', privacy: 'privacy.html' } } },
  define: { __RULES_HASH__: JSON.stringify(rulesHash) },
});
