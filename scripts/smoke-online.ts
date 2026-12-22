// Smoke-Test der Online-Oberfläche: eigener Build mit erfundenem Supabase, Antworten kommen aus dem Test (ctx.route auf SUPABASE).
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BrowserContext } from 'playwright';
import { build, preview, type PluginOption } from 'vite';

export const SUPABASE = 'https://smoke.supabase.co';
export const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'smoke@example.com', aud: 'authenticated', role: 'authenticated' };

/** Captcha und Google bleiben aus, auch wenn die CI sie gesetzt hat. */
export async function withOnlineBuild(run: (base: string) => Promise<void>, plugins: PluginOption[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'ga-online-'));
  const env = { VITE_SUPABASE_URL: SUPABASE, VITE_SUPABASE_ANON_KEY: 'smoke', VITE_TURNSTILE_SITEKEY: '', VITE_GOOGLE_LOGIN: '' };
  const before = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  try {
    await build({ logLevel: 'error', build: { outDir: dir, emptyOutDir: true }, plugins });
    const server = await preview({ build: { outDir: dir }, preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false }, logLevel: 'warn' });
    try {
      await run(`http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/`);
    } finally {
      await server.close();
    }
  } finally {
    for (const [k, v] of before) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Wiederkehrender Spieler, auf Wunsch mit laufender Anmeldung als USER. */
export const returning = (ctx: BrowserContext, signedIn: boolean) => ctx.addInitScript(`localStorage.setItem('s27:onboarding', '{"v":1,"skipped":true}');
  if (${signedIn}) localStorage.setItem('sb-smoke-auth-token', JSON.stringify({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, user: ${JSON.stringify(USER)} }));`);
