// Design-Tokens (DESIGN.md, Colors/Motion/Elevation): node --no-warnings tests/tokens.test.ts
// Farben, Dauern und Radien stehen als Token in src/app.css; Bildschirme und Komponenten nutzen sie nur. Kontrast der Mechanik-Icons und zentrale reduzierte Bewegung.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { THEMES } from '../src/lib/looks.ts';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const css = read('src/app.css');

const files = (readdirSync(new URL('src/', root), { recursive: true }) as string[])
  .map((f) => 'src/' + f.replaceAll('\\', '/'))
  .filter((f) => /\.(svelte|css)$/.test(f));

const errors: string[] = [];
const lines = (f: string) => read(f).split('\n').map((l, i) => [i + 1, l] as const);
for (const f of files) {
  for (const [n, raw] of lines(f)) {
    // Token-Definitionen (--name: Wert) in app.css sind der Ort der Rohwerte
    const line = f === 'src/app.css' ? raw.replace(/--[\w-]+:\s*[^;]+;?/g, '') : raw;
    const at = `${f}:${n}: ${raw.trim().slice(0, 90)}`;
    if (/(?<![&\w(])#[0-9a-fA-F]{3,8}\b/.test(line) || /\b(?:rgba?|hsla?|oklch|oklab)\((?!var\()/.test(line)) errors.push('rohe Farbe ' + at);
    // Dauern in animation/transition über Token; 0s und 1ms (reduzierte Bewegung) sind keine Dauer. Verzögerungen stehen als animation-delay.
    for (const m of line.matchAll(/(?<![\w-])(?:animation|transition|animation-duration|transition-duration)\s*:\s*([^;}]*)/g)) {
      const v = m[1].replace(/var\([^)]*\)/g, '').replace(/calc\([^)]*\)/g, '');
      for (const [t] of v.matchAll(/(?<![\w.])\d*\.?\d+m?s\b/g)) if (!/^(0s|0ms|1ms)$/.test(t)) errors.push(`feste Dauer ${t} ${at}`);
    }
    // Radien: Token oder Prozent (Form folgt der Größe), keine festen Pixel
    for (const m of line.matchAll(/(?<![\w-])border-radius\s*:\s*([^;}]*)/g)) {
      if (/\d\s*px/.test(m[1].replace(/var\([^)]*\)/g, ''))) errors.push('fester Radius ' + at);
    }
  }
}
assert.deepEqual(errors, [], 'Werte außerhalb der Tokens (Token aus src/app.css nehmen oder Ausnahme oben begründen)');
console.log('ok Farben, Dauern, Radien über Tokens');

// Kontrast: jede Schriftfarbe mind. 4,5:1 auf jeder Papierfläche in allen Brett-Themes, Schrift auf vollfarbigen Karten, Auswahl und Hauptknopf ebenso
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const tok = (block: string, name: string) => block.match(new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6})'))?.[1];
const root0 = css.match(/:root\s*\{[^}]*\}/)![0];
const themes: [string, string][] = [['walnut', root0]];
const styled = [...css.matchAll(/^\[data-board='([\w-]+)'\]/gm)].map((m) => m[1]);
assert.deepEqual(styled.sort(), [...THEMES].sort(), 'Feldfarben in app.css und THEMES passen nicht zusammen');
for (const t of THEMES) {
  if (t === 'walnut') continue; // Tischfarben aus :root
  const block = css.match(new RegExp("html\\[data-board='" + t + "'\\]\\s*\\{[^}]*\\}"));
  assert.ok(block, 'Tischfarben fehlen: ' + t);
  themes.push([t, block[0]]);
}
for (const [theme, block] of themes) for (const surface of ['table', 'panel', 'panel-2']) for (const c of ['ink', 'ink-2', 'muted', 'evo-ink', 'hero-ink', 'champ-ink', 'danger-ink', 'ok']) {
  const bg = tok(block, surface) ?? tok(root0, surface)!, fg = tok(root0, c)!;
  assert.ok(ratio(fg, bg) >= 4.5, `${theme}: --${c} auf --${surface} nur ${ratio(fg, bg).toFixed(2)}:1`);
}
for (const [fg, bg] of [['on-ink', 'card-evo'], ['on-ink', 'card-hero'], ['on-ink', 'card-champ'], ['ink', 'pick'], ['muted', 'pick'], ['on-go', 'go'], ['on-ink', 'ink']])
  assert.ok(ratio(tok(root0, fg)!, tok(root0, bg)!) >= 4.5, `--${fg} auf --${bg} nur ${ratio(tok(root0, fg)!, tok(root0, bg)!).toFixed(2)}:1`);
console.log('ok Schrift-Kontrast >= 4,5:1');

// Dunkle Darstellung (html[data-scheme='dark'] in app.css): derselbe Nachweis mit den dunklen Werten in allen Brett-Themes
const blockOf = (selector: string) => {
  const start = css.indexOf('\n' + selector + ' {');
  assert.ok(start >= 0, 'Block fehlt: ' + selector);
  return css.slice(start, css.indexOf('}', start));
};
const dark0 = blockOf("html[data-scheme='dark']");
const darkOf = (name: string, theme = dark0) => tok(theme, name) ?? tok(dark0, name) ?? tok(root0, name)!;
const need = (fg: string, bg: string, what: string) => assert.ok(ratio(fg, bg) >= 4.5, `dunkel: ${what} nur ${ratio(fg, bg).toFixed(2)}:1`);
for (const t of THEMES) {
  const theme = t === 'walnut' ? dark0 : blockOf("html[data-scheme='dark'][data-board='" + t + "']");
  for (const surface of ['table', 'panel', 'panel-2']) for (const c of ['ink', 'ink-2', 'muted', 'evo-ink', 'hero-ink', 'champ-ink', 'danger-ink', 'ok', 'go-ink'])
    need(darkOf(c, theme), darkOf(surface, theme), `${t}: --${c} auf --${surface}`);
}
for (const [fg, bg] of [['on-ink', 'card-evo'], ['on-ink', 'card-hero'], ['on-ink', 'card-champ'], ['on-go', 'go'], ['on-solid', 'ink'], ['on-ok', 'ok'], ['art-text', 'art-paper']])
  need(darkOf(fg) ?? darkOf('on-ink'), darkOf(bg), `--${fg} auf --${bg}`);
// Auf der gewählten Fläche (gelb) gilt wieder dunkle Tinte: eigener Satz für alle Elemente mit --pick-Grund
const picked = css.slice(css.indexOf('Dunkel: Schrift auf Gewähltem'));
assert.ok(css.includes('Dunkel: Schrift auf Gewähltem'), 'Satz für Gewähltes fehlt');
const onPick = picked.slice(0, picked.indexOf('}'));
for (const c of ['ink', 'ink-2', 'muted', 'evo-ink', 'hero-ink', 'champ-ink']) need(tok(onPick, c)!, darkOf('pick'), `--${c} auf --pick`);
// theme.js setzt die Browserleiste vor dem ersten Zeichnen: dieselben Werte wie --table
const themeJs = read('public/theme.js');
for (const hex of [tok(root0, 'table')!, darkOf('table')]) assert.ok(themeJs.includes("'" + hex + "'"), 'theme.js kennt --table nicht: ' + hex);
console.log('ok Schrift-Kontrast dunkel >= 4,5:1');

// Farbanteile (--x-rgb) stimmen mit den Hex-Tönen überein
for (const [rgbName, hexName] of [['evo-hi', 'evo-hi'], ['hero', 'hero'], ['hero-hi', 'hero-hi'], ['champ', 'champ'], ['danger', 'danger']]) {
  const hex = tok(root0, hexName)!, rgb = root0.match(new RegExp('--' + rgbName + '-rgb:\\s*(\\d+) (\\d+) (\\d+)'));
  assert.ok(rgb, '--' + rgbName + '-rgb fehlt');
  assert.equal('#' + [1, 2, 3].map((i) => Number(rgb[i]).toString(16).padStart(2, '0')).join(''), hex.toLowerCase(), `--${rgbName}-rgb weicht von --${hexName} ab`);
}
console.log('ok Farbanteile passen zu den Tönen');

// Reduzierte Bewegung zentral in src/app.css: System-Einstellung und Klasse no-motion (Einstellung „ohne Animationen“) setzen alle Dauern auf 1 ms
const rm = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*[^}]*\}/);
assert.ok(rm && /animation-duration:\s*1ms !important/.test(rm[0]) && /transition-duration:\s*1ms !important/.test(rm[0]), 'prefers-reduced-motion setzt Dauern zentral');
assert.ok(/html\.no-motion \*[^}]*animation-duration:\s*1ms !important[^}]*transition-duration:\s*1ms !important/.test(css.replace(/\n/g, ' ')), 'no-motion setzt Dauern zentral');
console.log('ok reduzierte Bewegung zentral');
