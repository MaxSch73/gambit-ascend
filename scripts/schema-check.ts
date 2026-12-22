// Sperre gegen „App live vor dem Schema“: liest aus dem Code, welche Spalten und RPCs App und Edge Function brauchen,
// und fragt die Live-Datenbank über die RPC schema_info() (supabase/schema.sql), ob es sie mit den nötigen Rechten gibt.
// Dazu vergleicht es schema_version() mit der Prüfsumme der Datei: So fällt auch auf, wenn nur Funktionsrümpfe oder Rechte fehlen.
// Läuft in .github/workflows/deploy.yml vor dem Build und in `npm run fn:deploy`. Fehlt etwas: schema.sql ausführen,
// dann den Workflow neu starten. Offline-Gegenstück gegen schema.sql: tests/schema.test.ts.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

// App (src/) liest als angemeldeter Nutzer, die Edge Function als service_role.
const SOURCES: [dir: string, role: string][] = [['src', 'authenticated'], ['supabase/functions/ranked', 'service_role'], ['supabase/functions/turn', 'service_role']];

/** Bedarf als Einträge „rolle col tabelle.spalte“ bzw. „rolle rpc name(arg,…)“, aus .from().select() und .rpc()/rest/v1/rpc/.
 *  Argumentnamen nur aus Objektliteralen direkt im .rpc()-Aufruf, sonst leer (dann zählt nur der Name). */
export function needsOf(src: string, role: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\.from\('(\w+)'\)\s*\.select\(\s*(?:'([^']*)'|(\w+))/g)) {
    const cols = m[2] ?? src.match(new RegExp(`const ${m[3]}\\s*=\\s*'([^']*)'`))?.[1];
    if (cols === undefined) throw new Error(`Spaltenliste ${m[3]} nicht gefunden`);
    for (const c of cols.split(',')) out.push(`${role} col ${m[1]}.${c.trim()}`);
  }
  for (const m of src.matchAll(/\.rpc\('(\w+)'(?:,\s*\{([^}]*)\})?|\/rest\/v1\/rpc\/(\w+)/g)) {
    const args = [...(m[2] ?? '').matchAll(/(\w+)\s*:/g)].map((a) => a[1]).sort();
    out.push(`${role} rpc ${m[1] ?? m[3]}(${args.join(',')})`);
  }
  return out;
}

/** Erfüllt? Spalten exakt; RPCs, wenn es die Funktion mit allen benötigten Argumentnamen gibt (PostgREST wählt nach Namen). */
export function satisfied(need: string, have: Iterable<string>): boolean {
  const m = need.match(/^(\w+ rpc \w+)\((.*)\)$/);
  if (!m) return new Set(have).has(need);
  const args = m[2] ? m[2].split(',') : [];
  for (const h of have) {
    const hm = h.match(/^(\w+ rpc \w+)\((.*)\)$/);
    if (hm?.[1] === m[1] && args.every((a) => hm[2].split(',').includes(a))) return true;
  }
  return false;
}

export function needs(): string[] {
  const all = new Set<string>();
  for (const [dir, role] of SOURCES)
    for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' }))
      if (/\.(ts|svelte)$/.test(f)) for (const n of needsOf(readFileSync(`${dir}/${f}`, 'utf8'), role)) all.add(n);
  return [...all].sort();
}

/** Prüfsumme von schema.sql ohne Kommentare, Leerraum am Zeilenende und den eigenen Eintrag in schema_version(). */
export function schemaVersion(sql: string): string {
  const bare = sql.replace(/\r\n/g, '\n').replace(/--[^\n]*/g, '').replace(/[ \t]+$/gm, '').replace(/\n+/g, '\n').replace(VERSION_ENTRY, "select ''::text");
  return createHash('sha256').update(bare).digest('hex').slice(0, 12);
}
export const VERSION_ENTRY = /select '(\w*)'::text/;

async function main(): Promise<number> {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.log('schema-check übersprungen: VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY fehlen (Build ohne Online-Funktionen)');
    return 0;
  }
  const rpc = (name: string) => fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}',
  });
  const res = await rpc('schema_info');
  if (!res.ok) {
    console.error(`schema_info() nicht erreichbar (${res.status}): ${await res.text()}\nsupabase/schema.sql ganz ausführen.`);
    return 1;
  }
  const have: string[] = await res.json();
  const missing = needs().filter((n) => !satisfied(n, have));
  if (missing.length) {
    console.error('Live-Schema fehlt (oder ohne Recht):\n  ' + missing.join('\n  ') + '\nsupabase/schema.sql ganz ausführen, dann neu starten.');
    return 1;
  }
  const live = await rpc('schema_version');
  const version = live.ok ? await live.json() : `keine (${live.status})`;
  const wanted = schemaVersion(readFileSync('supabase/schema.sql', 'utf8'));
  if (version !== wanted) {
    const text = `Live-Schema hat einen anderen Stand als supabase/schema.sql: live ${version}, Datei ${wanted}.`;
    // Im PR nur ein Hinweis: Eingespielt wird nach dem Merge, bis dahin steht das Deploy (CLAUDE.md, „Git und Ablauf“)
    if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
      console.log(`schema-check ok, nach dem Merge einspielen: ${text}`);
      return 0;
    }
    console.error(text + '\nsupabase/schema.sql vom Stand origin/main ganz ausführen, dann neu starten.');
    return 1;
  }
  console.log(`schema-check ok (Stand ${version}, ${have.length} Rechte live, alle benötigten vorhanden)`);
  return 0;
}

/** `npm run schema-version`: trägt die Prüfsumme nach einer Änderung in schema_version() ein. */
function writeVersion(): void {
  const path = 'supabase/schema.sql', sql = readFileSync(path, 'utf8'), version = schemaVersion(sql);
  writeFileSync(path, sql.replace(VERSION_ENTRY, `select '${version}'::text`));
  console.log(`schema_version() = ${version}`);
}

// exitCode statt exit(): exit() mit offener fetch-Verbindung bricht unter Windows mit einem libuv-Assert ab
if (import.meta.main) {
  if (process.argv.includes('--write')) writeVersion();
  else process.exitCode = await main();
}
