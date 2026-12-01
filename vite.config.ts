import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Fingerabdruck der Spiellogik: Online spielen nur Builds mit identischer chess.ts miteinander.
const engine = readFileSync(new URL('./src/core/chess.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rulesHash = createHash('sha256').update(engine).digest('hex').slice(0, 16);

// base './' damit der Build unter jedem GitHub-Pages-Unterpfad läuft
export default defineConfig({
  base: './',
  plugins: [svelte()],
  define: { __RULES_HASH__: JSON.stringify(rulesHash) },
});
