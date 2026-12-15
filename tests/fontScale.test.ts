// Schrift-Skala (DESIGN.md, Typografie): node --no-warnings tests/fontScale.test.ts
// Schriftgrößen in rem bzw. über die Tokens --fs-*, nichts unter 12 px (außer den Ausnahmen unten), damit die Browser-Schriftgröße überall wirkt.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');

// Ausnahmen: [Datei, genauer Wert, Grund]. Der Wert ist festgenagelt: wer ihn ändert, ändert die Ausnahme mit. Jede muss noch vorkommen.
const EXCEPTIONS: [string, string, string][] = [
  ['src/Board.svelte', 'max(11px, 1.75cqw)', 'Brettkoordinaten skalieren mit der Feldgröße (cqw), mindestens 11 px'],
  ['src/lib/PieceView.svelte', 'clamp(11px, 16cqw, 12.5px)', 'Fähigkeits-Badge auf der Figur skaliert mit der Feldgröße'],
  ['src/lib/BotPortrait.svelte', 'font-size="28"', 'Glyphe im SVG skaliert mit dem Porträt (viewBox), kein Fließtext'],
];

const css = read('src/app.css');
const tokens = new Map([...css.matchAll(/--fs-(\d+):\s*([\d.]+)rem/g)].map((m) => [m[1], Number(m[2])]));
assert.ok(tokens.size > 0, 'Tokens --fs-* in src/app.css gefunden');
for (const [n, rem] of tokens) {
  assert.ok(Math.abs(rem * 16 - Number(n)) < 0.01, `--fs-${n} ist ${rem}rem, der Name nennt ${n} px`);
  assert.ok(rem * 16 >= 12, `--fs-${n} liegt unter 12 px`);
}

const files = (readdirSync(new URL('src/', root), { recursive: true }) as string[])
  .map((f) => 'src/' + f.replaceAll('\\', '/'))
  .filter((f) => /\.(svelte|css|ts|html)$/.test(f));
const used = new Set<string>();
const errors: string[] = [];
let checked = 0;
for (const f of files) {
  read(f).split('\n').forEach((line, i) => {
    const decls = [...line.matchAll(/(?:font-size|font)\s*:\s*([^;}"']+)|font-size="([^"]+)"/g)];
    for (const m of decls) {
      const value = (m[1] ?? m[2] + 'px').trim();
      if (value === 'inherit') continue;
      checked++;
      const ex = EXCEPTIONS.find(([file, needle]) => file === f && line.includes(needle));
      if (ex) { used.add(ex[0] + ex[1]); continue; }
      const at = `${f}:${i + 1}: ${value}`;
      if (/\d(px|pt)\b/.test(value)) errors.push(`feste Schriftgröße (px/pt) ${at}`);
      if (/\d(vw|vh|vmin|vmax|cqw)\b/.test(value) && !/rem\b/.test(value)) errors.push(`Größe ohne rem-Anteil wächst nicht mit der Browser-Schrift ${at}`);
      for (const [, num] of value.matchAll(/(\d*\.?\d+)r?em\b/g)) if (Number(num) * 16 < 12) errors.push(`unter 12 px ${at}`);
      for (const [, n] of value.matchAll(/var\(--fs-(\d+)\)/g)) if (!tokens.has(n)) errors.push(`unbekanntes Token --fs-${n} ${at}`);
    }
  });
}
assert.ok(checked > 100, `zu wenige Schriftangaben gefunden (${checked}), Suche kaputt?`);
assert.deepEqual(errors, [], 'Schriftgrößen außerhalb der Skala (Token nehmen oder Ausnahme oben begründen)');
for (const [file, needle] of EXCEPTIONS) assert.ok(used.has(file + needle), `Ausnahme kommt nicht mehr vor: ${file} ${needle}`);
console.log('ok', checked, 'Schriftangaben auf der Skala');

// Mono nur für Zahlen und Notation: nicht auf jeder Seite vorladen (Fallback mit gleichen Maßen in app.css).
const html = read('index.html');
const preloads = (html.match(/<link\b[^>]*>/gi) ?? []).filter((l) => /rel="preload"/.test(l));
assert.ok(!preloads.some((l) => /mono/i.test(l)), 'index.html lädt die Mono-Schrift nicht vor');
assert.ok(preloads.some((l) => /schibsted/i.test(l)), 'Grundschrift wird weiter vorgeladen');
console.log('ok Mono nicht vorgeladen');
