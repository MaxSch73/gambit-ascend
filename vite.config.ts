import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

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
    {
      name: 'csp',
      apply: 'build',
      transformIndexHtml: (html) =>
        html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
    },
  ],
  define: { __RULES_HASH__: JSON.stringify(rulesHash) },
});
