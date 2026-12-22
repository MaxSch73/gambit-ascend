// Mechanische Regeln für supabase/schema.sql, per Textsuche (ohne Datenbank): node --no-warnings tests/schema.test.ts
// Abwägungen, die kein Test fängt, stehen in CODING_STANDARDS.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { needs, needsOf, satisfied, schemaVersion, VERSION_ENTRY } from '../scripts/schema-check.ts';

const sql = readFileSync('supabase/schema.sql', 'utf8').replace(/\r\n/g, '\n').replace(/--[^\n]*/g, '');
let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

// Funktionskopf bis zum Rumpfbeginn „as $$“
const fnHeads = [...sql.matchAll(/create (?:or replace )?function public\.(\w+)\(([\s\S]*?)\bas \$\$/g)];
const tables = [...sql.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)];
const columns = (t: string) => {
  const body = tables.find((m) => m[1] === t)?.[2] ?? '';
  return new Set([
    ...[...body.matchAll(/^\s+(\w+) /gm)].map((m) => m[1]).filter((c) => c !== 'primary'),
    ...[...sql.matchAll(new RegExp(`alter table public\\.${t} add column if not exists (\\w+)`, 'g'))].map((m) => m[1]),
  ]);
};

check('Funktionen und Tabellen gefunden', () => {
  assert.ok(fnHeads.length >= 15, `nur ${fnHeads.length} Funktionen erkannt`);
  assert.ok(tables.length >= 5, `nur ${tables.length} Tabellen erkannt`);
});

check('jede security-definer-Funktion setzt search_path', () => {
  for (const [, name, head] of fnHeads)
    if (/security definer/.test(head)) assert.match(head, /set search_path/, `${name}: security definer ohne set search_path`);
});

check('jede Tabelle hat Row Level Security', () => {
  for (const [, t] of tables) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `${t} ohne RLS`);
});

check('profiles: Lesen nur spaltenweise, is_admin nicht lesbar', () => {
  assert.match(sql, /revoke select on public\.profiles from anon, authenticated;/);
  assert.doesNotMatch(sql, /grant (select|all)[^;(]* on (table )?public\.profiles to/, 'profiles tabellenweit lesbar');
  const granted = sql.match(/grant select \(([^)]*)\) on public\.profiles to anon, authenticated;/)?.[1];
  assert.ok(granted, 'spaltenweises grant select auf profiles fehlt');
  assert.ok(!/\bis_admin\b/.test(granted), 'is_admin öffentlich lesbar');
});

check('jedes update und delete hat ein where', () => {
  // Supabase lädt für API-Aufrufe „safeupdate“: ohne where bricht die Funktion dort ab, im SQL Editor und in PGlite nicht
  const writes = sql.match(/\b(?:update\s+(?:public\.)?\w+(?:\s+\w+)?\s+set|delete\s+from)\b[^;]*;/gi) ?? [];
  assert.ok(writes.length >= 15, `nur ${writes.length} Anweisungen erkannt`);
  assert.deepEqual(writes.filter((w) => !/\bwhere\b/i.test(w)), []);
});

check('needsOf liest select, Konstanten und RPCs', () => {
  const src = `const C = 'a, b';\nx.from('t').select(C); y.from('u').select('z'); z.rpc('f', { p_b: 1, p_a: g(x) }); fetch(\`\${u}/rest/v1/rpc/g\`)`;
  assert.deepEqual(needsOf(src, 'r'), ['r col t.a', 'r col t.b', 'r col u.z', 'r rpc f(p_a,p_b)', 'r rpc g()']);
});

check('satisfied: RPC braucht alle Argumentnamen (alte Fassung zählt nicht)', () => {
  assert.ok(satisfied('r rpc f(p_a)', ['r rpc f(p_a,p_b)']));
  assert.ok(satisfied('r rpc f()', ['r rpc f(p_x)']));
  assert.ok(!satisfied('r rpc f(p_a,p_c)', ['r rpc f(p_a,p_b)', 'r rpc g(p_a,p_c)']));
  assert.ok(!satisfied('s rpc f(p_a)', ['r rpc f(p_a)']));
  assert.ok(satisfied('r col t.a', ['r col t.a']) && !satisfied('r col t.b', ['r col t.a']));
});

check('alles, was App und Edge Function lesen oder aufrufen, steht in schema.sql', () => {
  const profileGrant = new Set(sql.match(/grant select \(([^)]*)\) on public\.profiles/)![1].split(',').map((c) => c.trim()));
  for (const n of needs()) {
    const [role, kind, what] = n.split(' ');
    if (kind === 'rpc') {
      // Argumentnamen aus der Parameterliste: je Parameter das erste Wort
      const have = fnHeads.map(([, name, head]) => `${role} rpc ${name}(${head.split(/\)\s*returns/)[0].split(',').map((p) => p.trim().split(/\s+/)[0]).filter(Boolean).join(',')})`);
      assert.ok(satisfied(n, have), `RPC ${what} fehlt in schema.sql`);
      continue;
    }
    const [t, c] = what.split('.');
    assert.ok(columns(t).has(c), `Spalte ${what} fehlt in schema.sql`);
    if (t === 'profiles' && role === 'authenticated') assert.ok(profileGrant.has(c), `${what} nicht per grant select lesbar`);
  }
});

check('schema_version() nennt den Stand der Datei', () => {
  const file = readFileSync('supabase/schema.sql', 'utf8');
  assert.equal(file.match(VERSION_ENTRY)?.[1], schemaVersion(file), 'schema.sql geändert: npm run schema-version ausführen');
  assert.notEqual(schemaVersion(file + 'select 1;'), schemaVersion(file));
  assert.equal(schemaVersion(file + '-- Kommentar\n'), schemaVersion(file));
});

console.log(`\n${count} Schema-Prüfungen bestanden`);
