// Balance-Werkzeug für Gambit Ascend: Bot gegen Bot, Karte gegen Karte, parallel in Worker-Threads.
//
//   npm run sim -- [Optionen]        (lädt .env, falls vorhanden; Schlüssel werden nie ausgegeben)
//
// Optionen (alle als --name=wert; Zahlen ganz, Listen mit Komma):
//   --games=32          Partien je Paarung und Bot-Stärke (gerade; je zwei Partien = ein Paar: gleiche Eröffnung, Farben getauscht)
//   --strengths=weak,strong   Bot-Stärken: weak (Tiefe 1), mid (Tiefe 2), strong (Tiefe 3); feste Tiefe, daher reproduzierbar
//   --slots=evo,hero,champ    getestete Slots (--slots= leer lässt sie aus, z. B. nur --mixed); je Slot spielt jede Karte
//                             (plus „ohne“) gegen jede andere, die übrigen Slots sind gleich und wechseln je Paar
//   --mixed[=random|draft|both]  zusätzlich gemischter Modus: zufällige vollständige Loadouts beider Seiten (random), bzw.
//                             Draft-Näherung mit den Regeln aus src/lib/modes.ts, aber zufälligen Bans und Picks (draft).
//                             Liefert Weiß-Punkte (Anzugsvorteil), Karten gegen zufällige Gegner und Wechselwirkungen
//   --mixed-games=400   Partien je Stärke und gemischtem Modus (gerade)
//   --seed=1            alles Zufällige (Eröffnungen, Loadouts, Botwahl) ist deterministisch aus dem Seed
//   --max-plies=240     Zuglimit in Halbzügen (mindestens 16, länger als jede Buchlinie); danach grobe Wertung (ab 2,5 Bauern Vorsprung). Der Bericht warnt, wenn viele Partien so enden.
//   --champ-ply=N       Champions erst ab Halbzug N bereit (Standard: CHAMP_FIRST_PLY aus chess.ts)
//   --hold              Bot spart Held und Champion wie im Spiel auf (Standard der Simulation: kein Haltewert, siehe NO_HOLD)
//   --workers=N         Worker-Threads (Standard: Kerne − 1)
//   --db                echte Gewinnraten aus public.card_winrates() (Supabase-REST) neben die Simulation stellen; braucht
//                       VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY in der Umgebung bzw. .env. Wird vor der Simulation
//                       geprüft, damit ein falscher Zugang keine Stunden kostet. Der Schlüssel wird nie ausgegeben.
//   --db-rows=datei.json  statt der Datenbank Zeilen {slot,kind,games,score} aus einer Datei (Vergleichszweig prüfen, solange die DB leer ist)
//   --db-test           nur die Verbindung prüfen und die Zeilenzahl nennen
//   --out=datei.md      Markdown-Bericht in die Datei statt auf stdout; Rohdaten (JSON) landen dann in datei.md.json
//   --raw=datei.json    Rohdaten der Partien dorthin schreiben (auch Teilstand bei Worker-Absturz); Standard siehe --out
// Unbekannte Optionen und ungültige Zahlen brechen sofort ab.
//   --bots [--games=20] Rundenturnier der Bots aus src/lib/bots.ts → Elo-Schätzung (eigener Modus, nutzt --seed, --workers, --max-plies)
//
// Methode: Eröffnungen aus dem lichess-Buch (src/lib/openings.ts), je Paar eine andere (Buch wird bei Bedarf mit zufälligen,
// ausgeglichenen Halbzügen verlängert, siehe scripts/sim-lib.ts). Statistik: Wilson-Intervall 95 %; ▲/▼ = Intervall liegt ganz
// über/unter 50 %. Mit-/ohne-Einsatz-Vergleiche sind selektionsverzerrt (Fähigkeiten werden oft eingesetzt, wenn man ohnehin
// vorne oder hinten liegt) und erklären nur das Muster, sie messen keine Wirkung.
// Kennzahlen je Karte („Warum“): Zeitpunkt des ersten Einsatzes, Änderung der Bot-Bewertung und des Materials in den
// WINDOW Halbzügen nach dem Einsatz, Ergebnis bei früh (≤ EARLY_PLY) / spät / nie, Partielänge, Endgründe.
// Draft-Modus: beide Partien eines Paars teilen Eröffnung und Draft, der erste Draft-Platz spielt einmal Weiß und einmal Schwarz;
// der Bericht trennt so Weiß-Punkte (Anzugsvorteil) und Punkte des ersten Draft-Platzes (Wahlreihenfolge).
// Grenze: Bans und Picks sind zufällig, die Wahlreihenfolge wirkt also nur über die Verfügbarkeit, nicht über kluge Wahl.
// Alle Optionen erreichen die Worker über workerData (process.argv sehen Worker nicht).

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  newGame, play, evolved, other, EVOS, HEROES, CHAMPS, CHAMP_FIRST_PLY,
  type State, type Loadout, type Color,
} from '../src/core/chess.ts';
import { evaluate, pickBotMove, NEUTRAL_WEIGHTS, type BotLevel } from '../src/lib/bot.ts';
import { BOTS, botById, botOptions } from '../src/lib/bots.ts';
import {
  type Card, type Slot, mulberry32, mixSeed, fmtW, mark, buildBook, baseLines,
  fillOthers, randomLoadout, randomDraft, material, splitDraft,
} from './sim-lib.ts';

type Mode = 'mixed' | 'draft';
type JobSlot = Slot | Mode;

const WINDOW = 4;      // Halbzüge nach dem ersten Einsatz, in denen Bewertung und Material verglichen werden
const EARLY_PLY = 30;  // erster Einsatz bis zu diesem Halbzug gilt als „früh“

const STRENGTHS: Record<string, { level: BotLevel; depth: number }> = {
  weak: { level: 1, depth: 1 },   // Einsteiger: 1 Halbzug, zufällige Wahl unter fast gleich guten Zügen
  mid: { level: 2, depth: 2 },
  strong: { level: 2, depth: 3 },
};

const OPTIONS: Record<Slot, Card[]> = {
  evo: [null, 'p', 'n', 'b', 'r'],
  hero: [null, 'p', 'n', 'b', 'r'],
  champ: [null, 'k', 'q'],
};
const SLOT_ID: Record<JobSlot, number> = { evo: 1, hero: 2, champ: 3, mixed: 4, draft: 5 };

/** Sim-Bot ohne Haltewerte für Held und Champion: Fähigkeiten werden eingesetzt, sobald die Suche Nutzen sieht, statt aufgespart (--hold stellt das Spielverhalten wieder her). */
const NO_HOLD = { ...NEUTRAL_WEIGHTS, hero: 0, champ: 0 };

interface Opts {
  hold: boolean;
  games: number; strengths: string[]; slots: Slot[]; modes: Mode[]; mixedGames: number; workers: number;
  maxPlies: number; seed: number; champPly: number | null; db: boolean; dbRows: string | null; dbTest: boolean; out: string | null; raw: string | null; bots: boolean;
}
interface Job { strength: string; slot: JobSlot; a: Card; b: Card; g: number }
interface Side { use: number; first: number; pre: number; dEval: number; dMat: number } // first = −1: nie eingesetzt; d* aus Sicht der Seite
interface Result {
  job: Job; plies: number; reason: string; scoreW: number; aWhite: boolean;
  side: Record<Color, Side>; lo: Record<Color, Loadout>;
  /** Verlauf aus Sicht von Weiß (nur Karten-Slots), Index = Halbzug − p0: Grundlage der Kontrollgruppe */
  tr?: { p0: number; ev: number[]; mat: number[] };
}
interface BotJob { a: string; b: string; g: number }
interface BotGame { a: string; b: string; scoreA: number; reason: string }
interface WorkerData { kind: 'sim' | 'bots'; opts: Opts; book: string[][]; jobs: Job[] | BotJob[] }

const clamp = (x: number) => Math.max(-1000, Math.min(1000, x));
const blank = (): Side => ({ use: 0, first: -1, pre: NaN, dEval: NaN, dMat: NaN });

/** Eröffnung (UCI-Zugliste, vorab mit leeren Loadouts geprüft) auf einen Startzustand spielen. */
function applyLineOn(s: State, line: string[]): State {
  const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
  for (const mv of line) s = play(s, { t: 'move', from: sq(mv.slice(0, 2)), to: sq(mv.slice(2, 4)), promo: mv[4] as never })!;
  return s;
}

function runJob(job: Job, o: Opts, book: string[][]): Result {
  const { level, depth } = STRENGTHS[job.strength];
  const pair = job.g >> 1; // beide Partien eines Paars teilen Eröffnung (und bei Karten- und Mixed-Läufen die Loadouts)
  const pairSeed = mixSeed(o.seed, SLOT_ID[job.slot], pair, (job.a ?? '-').charCodeAt(0), (job.b ?? '-').charCodeAt(0));
  const offset = mixSeed(o.seed, SLOT_ID[job.slot], (job.a ?? '-').charCodeAt(0), (job.b ?? '-').charCodeAt(0)) % book.length; // je Paarung andere Eröffnungsreihenfolge, sonst teilen alle Zellen dieselben
  const aWhite = (job.g & 1) === 0;
  let la: Loadout, lb: Loadout;
  if (job.slot === 'mixed') [la, lb] = [randomLoadout(mulberry32(pairSeed)), randomLoadout(mulberry32(pairSeed ^ 0x5bd1e995))];
  else if (job.slot === 'draft') { const d = randomDraft(mulberry32(pairSeed)); [la, lb] = [d.w, d.b]; } // a = erster Draft-Platz
  else [la, lb] = fillOthers(job.slot, job.a, job.b, mulberry32(pairSeed));
  // Farben wechseln je Partie, auch im Draft: dort spielt der erste Draft-Platz einmal Weiß und einmal Schwarz (Anzugsvorteil und Wahlreihenfolge getrennt).
  const white = aWhite ? la : lb;
  const black = aWhite ? lb : la;
  let s: State = newGame(white, black);
  if (o.champPly !== null) s.champReady = { w: o.champPly, b: o.champPly };
  s = applyLineOn(s, book[(pair + offset) % book.length]);

  const tracked = job.slot === 'evo' || job.slot === 'hero' || job.slot === 'champ';
  const side = { w: blank(), b: blank() };
  const pre = { w: { ev: 0, mat: 0 }, b: { ev: 0, mat: 0 } };
  const due = { w: -1, b: -1 };
  const posted = { w: false, b: false };
  const sg = (c: Color) => (c === 'w' ? 1 : -1);
  const note = (c: Color, ply: number, ev: number, mat: number) => {
    side[c].use++;
    if (side[c].first < 0) { side[c].first = ply; side[c].pre = sg(c) * ev; pre[c] = { ev: sg(c) * ev, mat: sg(c) * mat }; due[c] = ply + WINDOW; }
  };
  const post = (c: Color, ev: number, mat: number) => {
    side[c].dEval = sg(c) * ev - pre[c].ev; side[c].dMat = sg(c) * mat - pre[c].mat; posted[c] = true;
  };
  const W = o.hold ? NEUTRAL_WEIGHTS : NO_HOLD; // Verlauf, Δ, Zuglimit-Wertung und Suche mit demselben Maßstab
  const p0 = s.ply, tr = { p0, ev: [] as number[], mat: [] as number[] };
  const seen = new Set<number>();
  while (!s.result && s.ply < o.maxPlies) {
    const ev = clamp(evaluate(s, W)), mat = material(s);
    tr.ev[s.ply - p0] = ev; tr.mat[s.ply - p0] = mat;
    if (tracked) for (const c of ['w', 'b'] as const) if (side[c].first >= 0 && !posted[c] && s.ply >= due[c]) post(c, ev, mat);
    const res = pickBotMove(s, level, { timeBudgetMs: 1e9, maxDepth: depth, weights: W, seed: (pairSeed + job.g ^ Math.imul(s.ply + 17, 1597334677)) >>> 0 });
    if (!res) break;
    const mover = s.turn, ply = s.ply;
    if (tracked && ((job.slot === 'hero' && res.action.t === 'hero') || (job.slot === 'champ' && res.action.t === 'champ'))) note(mover, ply, ev, mat);
    s = play(s, res.action)!;
    if (tracked && job.slot === 'evo') {
      for (const p of s.board) if (p && !seen.has(p.id) && evolved(s, p)) { seen.add(p.id); note(p.c, ply, ev, mat); }
    }
  }
  if (tracked && !s.result) { // endet die Partie im Fenster, bleibt Δ leer (NaN): Mattwerte würden das Mittel dominieren
    const ev = clamp(evaluate(s, W)), mat = material(s);
    tr.ev[s.ply - p0] = ev; tr.mat[s.ply - p0] = mat;
    for (const c of ['w', 'b'] as const) if (side[c].first >= 0 && !posted[c]) post(c, ev, mat);
  }
  let winner: Color | null = s.result ? s.result.winner : null;
  let reason: string = s.result ? s.result.reason : 'Zuglimit Remis';
  if (!s.result) {
    // ponytail: Abbruch nach Zuglimit mit grober Bewertung (≥ 2,5 Bauern), echte Endspielsuche wäre genauer
    const ev = evaluate(s, W);
    if (Math.abs(ev) >= 250) { winner = ev > 0 ? 'w' : 'b'; reason = 'Zuglimit Wertung'; }
  }
  const scoreW = winner === null ? 0.5 : winner === 'w' ? 1 : 0;
  return { job, plies: s.ply, reason, scoreW, aWhite, side, lo: { w: white, b: black }, ...(tracked ? { tr } : {}) };
}

// ---------- Rundenturnier der Bots (Elo) ----------
// Jeder Bot spielt mit seinen echten Einstellungen (Zeitbudget, Tiefe, Gewichte) wie im Browser. Die Ergebnisse
// hängen daher von der Rechnerlast ab: lieber wenige Worker (etwa ein Worker je physischem Kern).

function runBotGame(job: BotJob, o: Opts, book: string[][]): BotGame {
  const h = (t: string) => [...t].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rnd = mulberry32(mixSeed(o.seed, job.g >> 1, h(job.a), h(job.b))); // beide Partien eines Paars: gleiche Loadouts
  const lo = randomLoadout(rnd);
  const aWhite = (job.g & 1) === 0;
  let s: State = applyLineOn(newGame(lo, lo), book[(job.g >> 1) % book.length]);
  while (!s.result && s.ply < o.maxPlies) {
    const bot = botById((s.turn === 'w') === aWhite ? job.a : job.b);
    const res = pickBotMove(s, bot.level, { ...botOptions(bot), seed: (o.seed + job.g * 977 + s.ply * 131) >>> 0 });
    if (!res) break;
    s = play(s, res.action)!;
  }
  let winner: Color | null = s.result ? s.result.winner : null;
  let reason: string = s.result ? s.result.reason : 'limit';
  if (!s.result) {
    const ev = evaluate(s);
    if (Math.abs(ev) >= 250) { winner = ev > 0 ? 'w' : 'b'; reason = 'limit-eval'; }
  }
  const aColor: Color = aWhite ? 'w' : 'b';
  return { a: job.a, b: job.b, scoreA: winner === null ? 0.5 : winner === aColor ? 1 : 0, reason };
}

/** Elo aus Rundenturnier (Bradley-Terry, iterativ), verankert: ANCHOR hat ANCHOR_ELO. */
const ANCHOR = 'kasimir';
const ANCHOR_ELO = 1300; // entspricht der früheren Vereinsstufe (gleiche Suchtiefe), siehe BOT_RATING in src/lib/botRating.ts
function fitElo(games: BotGame[], ids: string[]): Record<string, number> {
  const r: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  // Je Paarung ein gedachtes Remis, damit 100 % nicht unendlich viel Elo ergeben
  games = [...games, ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => ({ a, b, scoreA: 0.5, reason: 'prior' })))];
  for (let it = 0; it < 4000; it++) {
    const grad: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const g of games) {
      const e = 1 / (1 + 10 ** ((r[g.b] - r[g.a]) / 400));
      grad[g.a] += g.scoreA - e;
      grad[g.b] -= g.scoreA - e;
    }
    for (const id of ids) r[id] += 2 * grad[id];
  }
  const shift = ANCHOR_ELO - r[ANCHOR];
  return Object.fromEntries(ids.map((id) => [id, Math.round(r[id] + shift)]));
}

function reportBots(games: BotGame[], elapsed: number, P: (s?: string) => void): void {
  const ids = BOTS.map((b) => b.id as string);
  const elo = fitElo(games, ids);
  P('# Gambit Ascend: Rundenturnier der Bots\n');
  P(`Partien: ${games.length}, Dauer ${elapsed.toFixed(0)} s. Elo verankert: ${ANCHOR} = ${ANCHOR_ELO}.\n`);
  P(`| Bot | ${ids.join(' | ')} | Punkte | Elo (Sim) | Elo (bots.ts) |`);
  P(`| --- |${ids.map(() => ' ---: |').join('')} ---: | ---: | ---: |`);
  for (const x of ids) {
    const cell = (y: string) => games.flatMap((g) => (g.a === x && g.b === y ? [g.scoreA] : g.a === y && g.b === x ? [1 - g.scoreA] : []));
    const f = (xs: number[]) => fmtW(sum(xs), xs.length);
    const row = ids.map((y) => (x === y ? '—' : f(cell(y))));
    const all = ids.flatMap((y) => (x === y ? [] : cell(y)));
    P(`| ${botById(x).name} | ${row.join(' | ')} | ${f(all)} | ${elo[x]} | ${botById(x).elo} |`);
  }
}

// ---------- Auswertung ----------

const label = (slot: Slot, c: Card) => {
  if (c === null) return 'ohne';
  if (slot === 'evo') return EVOS[c]!.name;
  if (slot === 'hero') return HEROES[c]!.name;
  return CHAMPS[c as 'k' | 'q'].name;
};
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const mean = (xs: number[]) => { const ys = xs.filter((x) => !Number.isNaN(x)); return ys.length ? sum(ys) / ys.length : NaN; };
const num = (x: number, d = 1) => (Number.isNaN(x) ? '—' : x.toFixed(d));
const pawns = (cp: number) => (Number.isNaN(cp) ? '—' : (cp >= 0 ? '+' : '') + (cp / 100).toFixed(2));
/** Punkte in % mit Intervall und Signifikanzhinweis gegenüber 50 %. */
const wm = (xs: number[]) => (xs.length ? fmtW(sum(xs), xs.length) + mark(sum(xs), xs.length) : '—');
const sw = (r: Result) => r.scoreW;

/**
 * Kontrollgruppe für Δ: Seiten ohne Karte im Slot (Option „ohne“), gleiche Phase (10 Halbzüge) und gleicher Bewertungsbereich
 * (unter −1, −1 bis +1, über +1 Bauer aus Sicht der Seite), gemessen im selben Fenster, wenn die Seite am Zug ist.
 * Entfernt Phasen- und Rückkehr-zur-Mitte-Effekte; die Auswahl „Karte wird gerade jetzt eingesetzt“ bleibt, das Δ gegenüber der Kontrolle ist also kein reiner Kartenbeitrag.
 */
const MIN_CONTROL = 20;
/** Ab dieser Zahl Einsätze gelten Δ-Mittelwerte nicht mehr als „kaum belastbar“ (Klammern im Bericht). */
const MIN_USED = 10;
const stratum = (ply: number, pre: number) => `${Math.floor(ply / 10)}|${pre < -100 ? 0 : pre > 100 ? 2 : 1}`;
function controlOf(rs: Result[], slot: Slot): Map<string, { n: number; e: number; m: number }> {
  const out = new Map<string, { n: number; e: number; m: number }>();
  for (const r of rs) {
    if (!r.tr) continue;
    const { p0, ev, mat } = r.tr;
    for (const c of ['w', 'b'] as const) {
      if (r.lo[c][slot] !== null) continue;
      const g = c === 'w' ? 1 : -1;
      for (let i = 0; i + WINDOW < ev.length; i++) {
        if ((p0 + i) % 2 !== (c === 'w' ? 0 : 1)) continue;
        const a = ev[i], b = ev[i + WINDOW], ma = mat[i], mb = mat[i + WINDOW];
        if (a == null || b == null || ma == null || mb == null) continue;
        const k = stratum(p0 + i, g * a), x = out.get(k) ?? { n: 0, e: 0, m: 0 };
        x.n++; x.e += g * (b - a); x.m += g * (mb - ma);
        out.set(k, x);
      }
    }
  }
  return out;
}
/** Mittleres Δ der Einsätze minus Kontrolle desselben Stratums; NaN, wenn keine Einsätze mit ausreichender Kontrolle. */
function excess(used: { side: Side }[], ctl: ReturnType<typeof controlOf>, key: 'e' | 'm'): number {
  const d = used.flatMap((v) => {
    const c = ctl.get(stratum(v.side.first, v.side.pre)), own = key === 'e' ? v.side.dEval : v.side.dMat;
    return c && c.n >= MIN_CONTROL && !Number.isNaN(own) ? [own - c[key] / c.n] : [];
  });
  return mean(d);
}

interface View { score: number; side: Side; r: Result }
/** Alle Partien, in denen Karte x (im getesteten Slot) gespielt hat, aus Sicht von x. */
function views(rs: Result[], x: Card): View[] {
  return rs.flatMap((r) => {
    const aC: Color = r.aWhite ? 'w' : 'b';
    const sA = r.aWhite ? r.scoreW : 1 - r.scoreW;
    const out: View[] = [];
    if (r.job.a === x) out.push({ score: sA, side: r.side[aC], r });
    if (r.job.b === x) out.push({ score: 1 - sA, side: r.side[other(aC)], r });
    return out;
  });
}
const direct = (rs: Result[], x: Card, y: Card) => rs.flatMap((r) => {
  const sA = r.aWhite ? r.scoreW : 1 - r.scoreW;
  return r.job.a === x && r.job.b === y ? [sA] : r.job.a === y && r.job.b === x ? [1 - sA] : [];
});
/** Paare (gleiche Eröffnung, beide Farben) von x gegen y: gewonnen/geteilt/verloren. */
function pairTally(rs: Result[], x: Card, y: Card): string {
  const m = new Map<number, number>();
  for (const r of rs) {
    const sA = r.aWhite ? r.scoreW : 1 - r.scoreW;
    const v = r.job.a === x && r.job.b === y ? sA : r.job.a === y && r.job.b === x ? 1 - sA : null;
    if (v !== null) m.set(r.job.g >> 1, (m.get(r.job.g >> 1) ?? 0) + v);
  }
  const vs = [...m.values()];
  return `${vs.filter((v) => v > 1.001).length}/${vs.filter((v) => Math.abs(v - 1) < 0.001).length}/${vs.filter((v) => v < 0.999).length}`;
}
const reasonsOf = (rs: Result[]) => {
  const m = new Map<string, number>();
  for (const r of rs) m.set(r.reason, (m.get(r.reason) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const reasonText = (rs: Result[], top = 3) => reasonsOf(rs).slice(0, top).map(([k, v]) => `${k} ${Math.round((100 * v) / rs.length)} %`).join(', ') || '—';

/** Punkte einer Karte gegen alle anderen Optionen ihres Slots. */
const cardScore = (rs: Result[], x: Card, slot: Slot): number[] => OPTIONS[slot].flatMap((y) => (x === y ? [] : direct(rs, x, y)));

/** Belastbarkeit: Karten, die der Bot kaum einsetzt, und Läufe mit vielen Partien am Zuglimit. */
const LOW_USE = 0.3, LIMIT_SHARE = 0.1;
function reportWarnings(results: Result[], o: Opts, P: (s?: string) => void): void {
  const out: string[] = [];
  for (const st of o.strengths) {
    const all = results.filter((r) => r.job.strength === st);
    const lim = all.filter((r) => r.reason.startsWith('Zuglimit')).length;
    if (all.length && lim / all.length > LIMIT_SHARE) out.push(`Bot ${st}: ${Math.round((100 * lim) / all.length)} % der Partien enden am Zuglimit (--max-plies=${o.maxPlies}), das Ergebnis hängt dort an der groben Wertung; höheres --max-plies prüfen.`);
    for (const slot of o.slots) {
      const rs = all.filter((r) => r.job.slot === slot);
      for (const x of OPTIONS[slot].filter((c) => c !== null)) {
        const vs = views(rs, x);
        if (!vs.length) continue;
        const share = vs.filter((v) => v.side.first >= 0).length / vs.length;
        if (share < LOW_USE) out.push(`Bot ${st}, ${slot} ${label(slot, x)}: ${slot === 'evo' ? 'Evolution nur in' : 'Fähigkeit nur in'} ${Math.round(100 * share)} % der Partien ${slot === 'evo' ? 'erreicht (gezählt wird das Erreichen der Aufladung durch die Bot-Züge, nicht der gespielte Zusatzzug)' : 'eingesetzt (situative Fähigkeit oder Bot-Eigenheit; ' + (o.hold ? 'Bot spart Held und Champion wie im Spiel auf' : 'die Simulation spart Held und Champion nicht auf, siehe --hold') + ')'}: die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.`);
      }
    }
  }
  if (!out.length) return;
  P('## Hinweise zur Belastbarkeit\n');
  for (const l of out) P('- ' + l);
  P('');
}

function reportSlots(results: Result[], o: Opts, P: (s?: string) => void): void {
  const sel = (st: string, slot: JobSlot) => results.filter((r) => r.job.strength === st && r.job.slot === slot);
  const slots = o.slots.filter((sl) => results.some((r) => r.job.slot === sl));
  if (!slots.length) return;
  P('## Zusammenfassung je Karte\n');
  P('„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.\n');
  P(`| Slot | Karte | ${o.strengths.map((st) => `${st} gesamt | ${st} vs ohne`).join(' | ')} |`);
  P(`| --- | --- |${o.strengths.map(() => ' ---: | ---: |').join('')}`);
  for (const slot of slots) for (const x of OPTIONS[slot].filter((c) => c !== null)) {
    const cols = o.strengths.map((st) => { const rs = sel(st, slot); return `${wm(cardScore(rs, x, slot))} | ${wm(direct(rs, x, null))}`; });
    P(`| ${slot} | ${label(slot, x)} | ${cols.join(' | ')} |`);
  }
  P('');
  for (const st of o.strengths) for (const slot of slots) {
    const rs = sel(st, slot);
    if (!rs.length) continue;
    const opts = OPTIONS[slot];
    const ctl = controlOf(rs, slot);
    P(`## ${slot} · Bot ${st} (Tiefe ${STRENGTHS[st].depth}) · ${rs.length} Partien · Ø ${num(mean(rs.map((r) => r.plies)), 0)} Halbzüge\n`);
    P('Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).\n');
    P(`| Karte | ${opts.map((y) => label(slot, y)).join(' | ')} | **gesamt** | Paare vs ohne |`);
    P(`| --- |${opts.map(() => ' ---: |').join('')} ---: | ---: |`);
    for (const x of opts) {
      const row = opts.map((y) => (x === y ? '—' : fmtW(sum(direct(rs, x, y)), direct(rs, x, y).length)));
      P(`| ${label(slot, x)} | ${row.join(' | ')} | **${wm(cardScore(rs, x, slot))}** | ${x === null ? '—' : pairTally(rs, x, null)} |`);
    }
    P('');
    P(`Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, ${WINDOW} Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug ${EARLY_PLY}, spät = danach, nie; Zahl in Klammern = Partien).\n`);
    P('Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als ' + MIN_CONTROL + ' Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als ' + MIN_USED + ' Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).' + (o.hold ? ' Mit --hold enthält Δ Bewertung den Sprung des Haltewerts beim Einsatz (Held bis 45 cp, Champion bis 35 cp).' : '') + '\n');
    P('| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |');
    P('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
    for (const x of opts) {
      const vs = views(rs, x);
      const used = vs.filter((v) => v.side.first >= 0);
      const bucket = (xs: View[]) => (xs.length ? `${num(mean(xs.map((v) => v.score)) * 100, 0)} (${xs.length})` : '—');
      const na = x === null;
      const cells = na ? Array(11).fill('—') : [
        num(mean(vs.map((v) => v.side.use)), 2), num((100 * used.length) / vs.length, 0) + ' %', num(mean(used.map((v) => v.side.first)), 0),
        String(used.length), ...[pawns(mean(used.map((v) => v.side.dEval))), pawns(excess(used, ctl, 'e')), pawns(mean(used.map((v) => v.side.dMat))), pawns(excess(used, ctl, 'm'))].map((t) => (used.length < MIN_USED ? `(${t})` : t)),
        bucket(used.filter((v) => v.side.first <= EARLY_PLY)), bucket(used.filter((v) => v.side.first > EARLY_PLY)), bucket(vs.filter((v) => v.side.first < 0)),
      ];
      P(`| ${label(slot, x)} | ${cells.join(' | ')} | ${num(mean(vs.map((v) => v.r.plies)), 0)} | ${reasonText(vs.map((v) => v.r))} |`);
    }
    P('');
  }
}

/** Draft: Weiß-Punkte und Punkte des ersten Draft-Platzes getrennt, dazu die vier Zellen Platz × Farbe. */
function reportDraftSplit(rs: Result[], P: (s?: string) => void): void {
  const d = splitDraft(rs.map((r) => ({ scoreW: r.scoreW, firstWhite: r.aWhite })));
  const f = (x: { pts: number; n: number }) => fmtW(x.pts, x.n) + mark(x.pts, x.n);
  P(`Getrennt: Weiß ${f(d.white)}, erster Draft-Platz ${f(d.first)} Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß ${f(d.firstAsWhite)}, als Schwarz ${f(d.firstAsBlack)}.\n`);
}

/** Gemischter Modus: Anzugsvorteil, Karten gegen zufällige Gegner, Wechselwirkungen. */
function reportMixed(results: Result[], o: Opts, mode: Mode, P: (s?: string) => void): void {
  const title = mode === 'mixed' ? 'Gemischter Modus (zufällige Loadouts)' : 'Draft-Näherung (Draft-Regeln, zufällige Bans und Picks)';
  for (const st of o.strengths) {
    const rs = results.filter((r) => r.job.strength === st && r.job.slot === mode);
    if (!rs.length) continue;
    const wPts = sum(rs.map(sw)), wins = rs.filter((r) => r.scoreW === 1).length, losses = rs.filter((r) => r.scoreW === 0).length;
    P(`## ${title} · Bot ${st} · ${rs.length} Partien · Ø ${num(mean(rs.map((r) => r.plies)), 0)} Halbzüge\n`);
    P(`Anzugsvorteil: Weiß ${fmtW(wPts, rs.length)}${mark(wPts, rs.length)} Punkte (Siege ${wins}, Niederlagen ${losses}, Remis ${rs.length - wins - losses}). Enden: ${reasonText(rs, 5)}.\n`);
    if (mode === 'draft') reportDraftSplit(rs, P);
    // Je Partie zwei Sichten (Weiß, Schwarz): eigenes Loadout, gegnerisches Loadout, Punkte
    P('Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. ' + 'Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. ' + 'Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.\n');
    const sides = rs.flatMap((r) => (['w', 'b'] as const).map((c) => ({ me: r.lo[c], opp: r.lo[other(c)], score: c === 'w' ? r.scoreW : 1 - r.scoreW })));
    for (const slot of ['evo', 'hero', 'champ'] as const) {
      const cards = OPTIONS[slot].filter((c) => c !== null);
      P(`### ${slot}: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)\n`);
      P(`| Karte | gesamt (Partien) | ${cards.map((c) => label(slot, c)).join(' | ')} |`);
      P(`| --- | ---: |${cards.map(() => ' ---: |').join('')}`);
      for (const x of cards) {
        const mine = sides.filter((v) => v.me[slot] === x && v.opp[slot] !== x);
        const row = cards.map((y) => (x === y ? '—' : wm(mine.filter((v) => v.opp[slot] === y).map((v) => v.score))));
        P(`| ${label(slot, x)} | ${wm(mine.map((v) => v.score))} (${mine.length}) | ${row.join(' | ')} |`);
      }
      P('');
    }
    P('### Eigene Kombination Evolution (Zeile) × Held (Spalte)\n');
    const kinds = OPTIONS.evo.filter((c) => c !== null);
    P(`| Evolution | ${kinds.map((c) => label('hero', c)).join(' | ')} |`);
    P(`| --- |${kinds.map(() => ' ---: |').join('')}`);
    for (const e of kinds) {
      const row = kinds.map((h) => {
        const xs = sides.filter((v) => v.me.evo === e && v.me.hero === h).map((v) => v.score);
        return h === e || !xs.length ? '—' : `${wm(xs)} (${xs.length})`;
      });
      P(`| ${label('evo', e)} | ${row.join(' | ')} |`);
    }
    P('');
  }
}

// ---------- Datenbank ----------

interface DbRow { slot: string; kind: string; games: number; score: number }

/** Ruft public.card_winrates() per REST. Wirft mit verständlicher Meldung; der Schlüssel erscheint nie in Meldungen. */
async function fetchDb(): Promise<DbRow[]> {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY;
  const missing = [['VITE_SUPABASE_URL', url], ['VITE_SUPABASE_ANON_KEY', key]].filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`Datenbank: Umgebungsvariable fehlt: ${missing.join(', ')} (in .env oder Umgebung setzen, siehe .env.example)`);
  const scrub = (t: string) => t.split(key!).join('***');
  let res: Response;
  try {
    res = await fetch(`${url!.replace(/\/+$/, '')}/rest/v1/rpc/card_winrates`, {
      method: 'POST',
      headers: { apikey: key!, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    throw new Error(`Datenbank nicht erreichbar: ${scrub(String((e as Error).message ?? e))}`);
  }
  if (!res.ok) throw new Error(`Datenbank antwortet mit HTTP ${res.status}: ${scrub((await res.text()).slice(0, 200))}`);
  const rows = (await res.json()) as { slot: string; kind: string; games: number | string; score: number | string }[];
  if (!Array.isArray(rows)) throw new Error('Datenbank: unerwartete Antwort (kein Array)');
  return rows.map((r) => ({ slot: r.slot, kind: r.kind, games: Number(r.games), score: Number(r.score) }));
}

function reportDb(rows: DbRow[], results: Result[], o: Opts, P: (s?: string) => void): void {
  P('## Echte Gewinnraten (Datenbank, gewertete Partien) neben der Simulation\n');
  if (!rows.length) { P('Die Datenbankfunktion card_winrates() lieferte 0 Zeilen: noch keine gewerteten Partien (Funktion erreichbar, kein Fehler); ohne Zeilen gibt es keinen Vergleich.\n'); return; }
  P('Echte Partien: Menschen mit frei gewählten Karten, Punkte je Partie mit der Karte. Simulation: Bot gegen Bot; „Slot“ = Mittel gegen alle anderen Optionen des Slots, „mixed“/„draft“ = zufällige Loadouts bzw. Draft-Näherung. Abweichungen zeigen, wo Bot und Menschen eine Karte verschieden nutzen. Menschen wählen Karten nach Stärke und Können (Selbstselektion), der Vergleich ist daher nicht gleichwertig; ▲/▼ steht nur bei „echt“ zur Orientierung.\n');
  const slotSt = o.strengths.filter((st) => results.some((r) => r.job.strength === st && (o.slots as string[]).includes(r.job.slot)));
  const mixCols = o.modes.flatMap((m) => o.strengths.map((st) => ({ m, st })));
  P(`| Slot | Karte | echte Partien | echt Punkte |${[...slotSt.map((st) => `Sim ${st} Slot`), ...mixCols.map((c) => `Sim ${c.st} ${c.m}`)].map((h) => ' ' + h + ' |').join('')}`);
  P(`| --- | --- | ---: | ---: |${' ---: |'.repeat(slotSt.length + mixCols.length)}`);
  for (const r of rows) {
    const slot = r.slot as Slot;
    if (!(slot in OPTIONS)) continue;
    const kind = r.kind as Card;
    if (!(OPTIONS[slot] as Card[]).includes(kind)) { P(`| ${slot} | unbekannte Karte „${r.kind}“ | ${r.games} | übersprungen |`); continue; }
    const sim = slotSt.map((st) => wm(cardScore(results.filter((q) => q.job.strength === st && q.job.slot === slot), kind, slot)));
    const mixed = mixCols.map(({ m, st }) => wm(results.filter((q) => q.job.strength === st && q.job.slot === m)
      .flatMap((q) => (['w', 'b'] as const).filter((c) => q.lo[c][slot] === kind).map((c) => (c === 'w' ? q.scoreW : 1 - q.scoreW)))));
    P(`| ${slot} | ${label(slot, kind)} | ${r.games} | ${fmtW(r.score * r.games, r.games)}${mark(r.score * r.games, r.games)} |${[...sim, ...mixed].map((c) => ' ' + c + ' |').join('')}`);
  }
  P('');
}

// ---------- Ablauf ----------

async function runWorkers<T>(kind: WorkerData['kind'], o: Opts, book: string[][], jobs: Job[] | BotJob[]): Promise<T[]> {
  const n = Math.min(o.workers, jobs.length);
  const chunks: (Job | BotJob)[][] = Array.from({ length: n }, () => []);
  (jobs as (Job | BotJob)[]).forEach((j, i) => chunks[i % n].push(j)); // reihum, damit alle Worker ähnlich lange rechnen
  console.error(`${jobs.length} Partien auf ${n} Worker …`);
  let done = 0, lastShown = -10;
  const got: T[] = [];
  const t0 = performance.now();
  const show = () => {
    const pct = Math.floor((100 * done) / jobs.length), s = (performance.now() - t0) / 1000;
    const msg = `${done}/${jobs.length} (${pct} %), ${s.toFixed(0)} s, Rest etwa ${done ? ((s * (jobs.length - done)) / done).toFixed(0) : '?'} s`;
    if (process.stderr.isTTY) process.stderr.write('\r' + msg + '   ');
    else if (pct >= lastShown + 10 || done === jobs.length) { console.error(msg); lastShown = pct - (pct % 10); }
  };
  const timer = setInterval(show, 1000);
  try {
    await Promise.all(chunks.map((c) => new Promise<void>((res, rej) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { kind, opts: o, book, jobs: c as Job[] | BotJob[] /* ein Lauf hat nur eine Job-Art */ } satisfies WorkerData });
      w.on('message', (m: { p: number; rs: T[] } | { end: true }) => { if ('p' in m) { done += m.p; got.push(...m.rs); } else res(); });
      w.once('error', rej);
    })));
    show();
    if (process.stderr.isTTY) process.stderr.write('\n');
    return got;
  } catch (e) {
    // Zwischenstand sichern: ein Worker-Absturz nach Minuten soll die fertigen Partien nicht mitreißen
    if (o.raw && got.length) { writeFileSync(o.raw, JSON.stringify(got)); console.error(`Abbruch; ${got.length} fertige Partien gesichert: ${o.raw}`); }
    throw e;
  } finally { clearInterval(timer); }
}

if (!isMainThread) {
  const d = workerData as WorkerData;
  const out: unknown[] = [];
  let pending = 0;
  for (const j of d.jobs) {
    out.push(d.kind === 'bots' ? runBotGame(j as BotJob, d.opts, d.book) : runJob(j as Job, d.opts, d.book));
    if (++pending >= 4) { parentPort!.postMessage({ p: pending, rs: out.splice(0) }); pending = 0; }
  }
  if (pending) parentPort!.postMessage({ p: pending, rs: out.splice(0) });
  parentPort!.postMessage({ end: true });
} else {
  const argv = process.argv.slice(2);
  const arg = (k: string, d: string) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const bots = argv.includes('--bots');
  const mixedFlag = argv.find((a) => a === '--mixed' || a.startsWith('--mixed='));
  const mixedArg = mixedFlag ? mixedFlag.slice(8) || 'random' : '';
  const fail = (msg: string): never => { console.error(msg); process.exit(2); };
  const list = (k: string, d: string, ok: (s: string) => boolean) => {
    const xs = arg(k, d).split(',').filter((s) => s !== '');
    const bad = xs.filter((s) => !ok(s));
    if (bad.length) fail(`--${k}: unbekannt: ${bad.join(', ')}`);
    return xs;
  };
  const numArg = (k: string, d: string) => { const v = Number(arg(k, d)); if (!Number.isFinite(v)) fail(`--${k} braucht eine Zahl`); return v; };
  const minArg = (k: string, d: string, min: number) => { const v = numArg(k, d); if (v < min) fail(`--${k} braucht mindestens ${min} (Eröffnungsbuch bis 14 Halbzüge)`); return v; };
  const evenInt = (k: string, d: string) => { const v = numArg(k, d); if (v < 2 || v % 2) fail(`--${k} braucht eine gerade Zahl ab 2`); return v; };
  const KNOWN = new Set(['hold', 'games', 'strengths', 'slots', 'mixed', 'mixed-games', 'seed', 'max-plies', 'champ-ply', 'workers', 'db', 'db-test', 'out', 'raw', 'bots', 'db-rows']);
  const seenKeys = new Set<string>();
  for (const a of argv) {
    const m = /^--([^=]+)(=|$)/.exec(a);
    if (!m || !KNOWN.has(m[1])) fail(`Unbekannte Option: ${a}`);
    if (seenKeys.has(m![1])) fail(`Option doppelt angegeben: --${m![1]}`);
    seenKeys.add(m![1]);
    if (m![2] === '=' && a.length === m![1].length + 3 && m![1] !== 'mixed' && m![1] !== 'slots') fail(`--${m![1]} braucht einen Wert`);
  }
  if (mixedArg && !['random', 'draft', 'both'].includes(mixedArg)) fail(`--mixed: random, draft oder both erwartet, nicht "${mixedArg}"`);
  const o: Opts = {
    hold: argv.includes('--hold'),
    games: evenInt('games', bots ? '20' : '32'),
    strengths: list('strengths', 'weak,strong', (s) => s in STRENGTHS),
    slots: list('slots', 'evo,hero,champ', (s) => s in OPTIONS) as Slot[],
    modes: mixedArg === 'both' ? ['mixed', 'draft'] : mixedArg === 'draft' ? ['draft'] : mixedArg ? ['mixed'] : [],
    mixedGames: evenInt('mixed-games', '400'),
    workers: Math.max(1, Math.floor(numArg('workers', String(bots ? Math.max(1, Math.floor(availableParallelism() / 2) - 1) : Math.max(1, availableParallelism() - 1))))),
    maxPlies: minArg('max-plies', '240', 16),
    seed: numArg('seed', '1'),
    champPly: arg('champ-ply', '') === '' ? null : Number(arg('champ-ply', '')),
    db: argv.includes('--db') || arg('db-rows', '') !== '',
    dbRows: arg('db-rows', '') || null,
    dbTest: argv.includes('--db-test'),
    out: arg('out', '') || null,
    raw: arg('raw', '') || (arg('out', '') ? arg('out', '') + '.json' : null),
    bots,
  };
  const lines: string[] = [];
  const P = (s = '') => { lines.push(s); };
  // Kurze Pause vor dem Beenden: process.exit mit gerade schließender HTTP-Verbindung bricht unter Windows mit einer libuv-Assertion ab.
  const bye = (code: number) => new Promise<never>(() => setTimeout(() => process.exit(code), 200));
  const finish = (): Promise<never> => {
    const text = lines.join('\n') + '\n';
    if (o.out) { writeFileSync(o.out, text); console.error('Bericht geschrieben: ' + o.out); } else process.stdout.write(text);
    return bye(0);
  };
  const die = (msg: string): Promise<never> => { console.error(msg); return bye(2); };

  if (o.champPly !== null && !Number.isFinite(o.champPly)) await die('--champ-ply braucht eine Zahl');
  let db: DbRow[] | null = null;
  if (o.db || o.dbTest) {
    try { db = o.dbRows ? (JSON.parse(readFileSync(o.dbRows, 'utf8')) as DbRow[]) : await fetchDb(); } catch (e) { await die(String((e as Error).message)); }
    console.error(`Datenbank erreichbar: card_winrates() lieferte ${db!.length} Zeilen.`);
    if (o.dbTest) await bye(0);
  }

  const t0 = performance.now();
  if (bots) {
    const book = buildBook(o.seed, o.games / 2);
    const jobs: BotJob[] = [];
    for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) for (let g = 0; g < o.games; g++) jobs.push({ a: BOTS[i].id, b: BOTS[j].id, g });
    const games = await runWorkers<BotGame>('bots', o, book, jobs);
    reportBots(games, (performance.now() - t0) / 1000, P);
    await finish();
  }

  const jobs: Job[] = [];
  for (const strength of o.strengths) {
    for (const slot of o.slots) {
      const opt = OPTIONS[slot];
      for (let i = 0; i < opt.length; i++) for (let j = i + 1; j < opt.length; j++) for (let g = 0; g < o.games; g++) jobs.push({ strength, slot, a: opt[i], b: opt[j], g });
    }
    for (const slot of o.modes) for (let g = 0; g < o.mixedGames; g++) jobs.push({ strength, slot, a: null, b: null, g });
  }
  if (!jobs.length) await die('Nichts zu tun: --strengths, --slots oder --mixed prüfen.');
  const book = buildBook(o.seed, Math.max(o.slots.length ? o.games : 0, o.modes.length ? o.mixedGames : 0) / 2);
  const results = await runWorkers<Result>('sim', o, book, jobs);
  if (o.raw) writeFileSync(o.raw, JSON.stringify(results));
  const elapsed = (performance.now() - t0) / 1000;

  const total = results.length;
  const wPts = sum(results.map(sw));
  const whiteWins = results.filter((r) => r.scoreW === 1).length, blackWins = results.filter((r) => r.scoreW === 0).length;
  P('# Gambit Ascend: Balance-Simulation\n');
  P(`Partien: ${total}, Dauer ${elapsed.toFixed(0)} s. Weiß gewinnt ${whiteWins}, Schwarz ${blackWins}, Remis ${total - whiteWins - blackWins}; Weiß-Punkte ${fmtW(wPts, total)}.`);
  P(`Enden: ${reasonsOf(results).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  P(`Optionen: seed=${o.seed}, games=${o.games}, strengths=${o.strengths.join(',')}, slots=${o.slots.join(',') || '—'}, mixed=${o.modes.join(',') || '—'}${o.modes.length ? ` (${o.mixedGames} Partien)` : ''}, max-plies=${o.maxPlies}, hold=${o.hold ? 'ja' : 'nein'}, workers=${o.workers}, champ-ply=${o.champPly ?? `Standard (${CHAMP_FIRST_PLY})`}. Eröffnungsbuch: ${baseLines().length} Grundlinien aus src/lib/openings.ts, ${book.length} Eröffnungen je Lauf, je Paar eine andere.\n`);
  reportWarnings(results, o, P);
  reportSlots(results, o, P);
  for (const m of o.modes) reportMixed(results, o, m, P);
  if (db) reportDb(db, results, o, P);
  await finish();
}
