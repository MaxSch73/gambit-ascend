// Spielformate für Gambit Ascend: Spiegel-Match (deterministisch), Offener Draft (Bans + Snake-Picks) und Freie Wahl.
// Rein, unveränderlich und deterministisch (kein DOM, kein Zufall).
import { other, sanitizeLoadout, type Color, type Kind, type Loadout } from '../core/chess.ts';
import { sha256Sync } from './protocol.ts';

export const FORMATS = ['mirror', 'draft', 'free'] as const;
export type GameFormat = (typeof FORMATS)[number];
/** Prüft fremde Werte (Netz, Speicher). */
export const isGameFormat = (x: unknown): x is GameFormat => (FORMATS as readonly unknown[]).includes(x);

/** Farbe des eigenen Sitzes, wenn der Gastgeber `hostColor` spielt (Online-Partie, Abwechselnd wählen online). */
export const seatColor = (hostColor: Color, isHost: boolean): Color => (isHost ? hostColor : other(hostColor));

/** Namen beider Farben, wenn `a` die Farbe `aColor` spielt und `b` die andere. */
export const pairNames = (aColor: Color, a: string, b: string): Record<Color, string> =>
  aColor === 'w' ? { w: a, b } : { w: b, b: a };

/** Sitznamen beim Abwechselnd-Wählen: Tragen beide nur den Standardnamen (oder denselben), heißen sie nach ihrer Farbe. */
export const seatNames = (aColor: Color, a: string, b: string, unnamed: readonly string[], colors: Record<Color, string>): Record<Color, string> =>
  a === b || (unnamed.includes(a) && unnamed.includes(b)) ? colors : pairNames(aColor, a, b);

/** Was Abwechselnd-Wählen über die Sitze wissen muss (DraftSession in session.svelte.ts). */
type DraftSeats =
  | { mode: 'local' }
  | { mode: 'bot'; myColor: Color }
  | { mode: 'online'; hostColor: Color; hostName: string; guestName: string };

/** Eigene Farbe beim Abwechselnd-Wählen; lokal sitzen beide an einem Gerät (null). */
export function draftSeat(ds: DraftSeats, isHost: boolean): Color | null {
  return ds.mode === 'local' ? null : ds.mode === 'bot' ? ds.myColor : seatColor(ds.hostColor, isHost);
}
export type DraftSlot = 'evo' | 'hero' | 'champ';

const PIECE_SLOTS: readonly ('p' | 'n' | 'b' | 'r')[] = ['p', 'n', 'b', 'r'];
const CHAMP_SLOTS: readonly ('k' | 'q')[] = ['k', 'q'];

function isValidSlotKind(slot: DraftSlot, kind: unknown): kind is Kind {
  if (typeof kind !== 'string') return false;
  if (slot === 'champ') return kind === 'k' || kind === 'q';
  if (slot !== 'evo' && slot !== 'hero') return false;
  return kind === 'p' || kind === 'n' || kind === 'b' || kind === 'r';
}

// ---------- Spiegel-Match ----------

/**
 * Kommutative Kombination zweier Seeds (z. B. Nonces beider P2P-Spieler),
 * damit Gastgeber und Gast unabhängig von der Reihenfolge denselben Seed erhalten.
 */
export function combineMirrorSeed(seedA: string, seedB: string): string {
  const [first, second] = seedA <= seedB ? [seedA, seedB] : [seedB, seedA];
  return sha256Sync(`s27-mirror-seed|${first.length}:${first}|${second.length}:${second}`);
}

/** Chess960-Startstellung (0–959) aus den Nonces beider Spieler; beide rechnen dieselbe Nummer. */
export function seed960(seedA: string, seedB: string): number {
  return parseInt(sha256Sync('s27-960|' + combineMirrorSeed(seedA, seedB)).slice(0, 8), 16) % 960;
}

/**
 * Deterministischer Loadout-Würfel für Spiegel-Matches aus beliebigem Seed.
 * Garantiert eine gültige Evolution, einen anderen Helden (`evo !== hero`) und einen Champion.
 */
export function rollMirrorLoadout(seed: string): Loadout {
  const hex = sha256Sync(`s27-mirror-loadout|${seed}`);
  const r0 = parseInt(hex.slice(0, 8), 16) >>> 0;
  const r1 = parseInt(hex.slice(8, 16), 16) >>> 0;
  const r2 = parseInt(hex.slice(16, 24), 16) >>> 0;

  const evo = PIECE_SLOTS[r0 % PIECE_SLOTS.length];
  const heroPool = PIECE_SLOTS.filter((k) => k !== evo);
  const hero = heroPool[r1 % heroPool.length];
  const champ = CHAMP_SLOTS[r2 % CHAMP_SLOTS.length];

  return { evo, hero, champ };
}

/** Beide Seiten haben dieselben Karten (Spiegelpartie): die Karten werden nur einmal gezeigt. */
export function sameLoadout(a: Loadout, b: Loadout): boolean {
  return a.evo === b.evo && a.hero === b.hero && a.champ === b.champ;
}

/**
 * Wie `rollMirrorLoadout`, aber nie gleich `avoid` (Erste Partie, keine Spiegelpartie).
 * Bei Gleichstand wechselt der Champion; diese eine Auswahl kommt dadurch doppelt so oft.
 */
export function rollLoadoutUnlike(seed: string, avoid: Loadout): Loadout {
  const lo = rollMirrorLoadout(seed);
  return sameLoadout(lo, avoid) ? { ...lo, champ: CHAMP_SLOTS.find((c) => c !== lo.champ) ?? null } : lo;
}

// ---------- Offener Draft ----------

export interface DraftStep {
  readonly phase: 'ban' | 'pick';
  readonly actor: Color;
}

export interface DraftBan {
  readonly by: Color;
  readonly slot: DraftSlot;
  readonly kind: Kind;
}

export interface DraftPick {
  readonly by: Color;
  readonly slot: DraftSlot;
  readonly kind: Kind | null;
  readonly auto?: boolean;
}

export interface DraftState {
  readonly steps: readonly DraftStep[];
  readonly step: number;
  readonly bans: readonly DraftBan[];
  readonly picks: readonly DraftPick[];
  readonly loadouts: Readonly<Record<Color, Readonly<Loadout>>>;
  readonly picked: Readonly<Record<Color, Readonly<Record<DraftSlot, boolean>>>>;
}

export interface DraftProgress {
  phase: 'ban' | 'pick' | 'done';
  actor: Color | null;
  step: number;
  total: number;
  remainingForActor: number;
}

const BASE_STEPS: readonly DraftStep[] = [
  { phase: 'ban', actor: 'w' },
  { phase: 'ban', actor: 'b' },
  // Reverse-Snake: W1 → B2 → W2 → B1
  { phase: 'pick', actor: 'w' },
  { phase: 'pick', actor: 'b' },
  { phase: 'pick', actor: 'b' },
  { phase: 'pick', actor: 'w' },
  { phase: 'pick', actor: 'w' },
  { phase: 'pick', actor: 'b' },
];

const NO_CHAMP_STEPS: readonly DraftStep[] = [
  { phase: 'ban', actor: 'w' },
  { phase: 'ban', actor: 'b' },
  // Wenn beide Champions gebannt wurden: W1 → B2 → W1 (je 2 offene Slots)
  { phase: 'pick', actor: 'w' },
  { phase: 'pick', actor: 'b' },
  { phase: 'pick', actor: 'b' },
  { phase: 'pick', actor: 'w' },
];

/** Erzeugt einen neuen Offenen Draft (2 Bans + Reverse-Snake-Picks). */
export function createDraft(): DraftState {
  return {
    steps: BASE_STEPS,
    step: 0,
    bans: [],
    picks: [],
    loadouts: {
      w: { evo: null, hero: null, champ: null },
      b: { evo: null, hero: null, champ: null },
    },
    picked: {
      w: { evo: false, hero: false, champ: false },
      b: { evo: false, hero: false, champ: false },
    },
  };
}

/** Prüft, ob eine Karte im Draft global gebannt wurde. */
export function isCardBanned(d: DraftState, slot: DraftSlot, kind: Kind): boolean {
  return d.bans.some((b) => b.slot === slot && b.kind === kind);
}

/** Prüft, ob der Draft vollständig abgeschlossen ist. */
export function isDraftComplete(d: DraftState): boolean {
  return d.step >= d.steps.length;
}

/** Liefert Phase, aktuellen Spieler, Schrittzähler und verbleibende direkte Züge des aktuellen Spielers. */
export function draftProgress(d: DraftState): DraftProgress {
  const total = d.steps.length;
  if (d.step >= total) {
    return { phase: 'done', actor: null, step: total, total, remainingForActor: 0 };
  }
  const cur = d.steps[d.step];
  let remainingForActor = 0;
  for (let i = d.step; i < total; i++) {
    const s = d.steps[i];
    if (s.phase !== cur.phase || s.actor !== cur.actor) break;
    remainingForActor++;
  }
  return {
    phase: cur.phase,
    actor: cur.actor,
    step: d.step,
    total,
    remainingForActor,
  };
}

/** Prüft, ob im aktuellen Schritt diese Karte gebannt werden darf. */
export function canDraftBan(d: DraftState, slot: DraftSlot, kind: Kind): boolean {
  if (isDraftComplete(d)) return false;
  const cur = d.steps[d.step];
  if (cur.phase !== 'ban') return false;
  if (!isValidSlotKind(slot, kind)) return false;
  return !isCardBanned(d, slot, kind);
}

/** Führt einen globalen Ban aus. Bei Doppel-Champion-Ban wird der Champion-Slot automatisch übersprungen. */
export function draftBan(d: DraftState, slot: DraftSlot, kind: Kind): DraftState | null {
  if (!canDraftBan(d, slot, kind)) return null;
  const cur = d.steps[d.step];
  const bans: DraftBan[] = [...d.bans, { by: cur.actor, slot, kind }];
  const nextStep = d.step + 1;

  const bothChampsBanned =
    bans.some((b) => b.slot === 'champ' && b.kind === 'k') &&
    bans.some((b) => b.slot === 'champ' && b.kind === 'q');

  if (nextStep === 2 && bothChampsBanned) {
    return {
      steps: NO_CHAMP_STEPS,
      step: nextStep,
      bans,
      picks: [
        ...d.picks,
        { by: 'w', slot: 'champ', kind: null, auto: true },
        { by: 'b', slot: 'champ', kind: null, auto: true },
      ],
      loadouts: {
        w: { ...d.loadouts.w, champ: null },
        b: { ...d.loadouts.b, champ: null },
      },
      picked: {
        w: { ...d.picked.w, champ: true },
        b: { ...d.picked.b, champ: true },
      },
    };
  }

  return {
    steps: d.steps,
    step: nextStep,
    bans,
    picks: [...d.picks],
    loadouts: {
      w: { ...d.loadouts.w },
      b: { ...d.loadouts.b },
    },
    picked: {
      w: { ...d.picked.w },
      b: { ...d.picked.b },
    },
  };
}

/** Prüft, ob der aktuelle Spieler in `slot` die Karte `kind` (oder `null` für leer) wählen darf. */
export function canDraftPick(d: DraftState, slot: DraftSlot, kind: Kind | null): boolean {
  if (isDraftComplete(d)) return false;
  const cur = d.steps[d.step];
  if (cur.phase !== 'pick') return false;
  if (slot !== 'evo' && slot !== 'hero' && slot !== 'champ') return false;
  if (d.picked[cur.actor][slot]) return false;

  if (kind === null) return true;
  if (!isValidSlotKind(slot, kind)) return false;
  if (isCardBanned(d, slot, kind)) return false;

  // Eine Karte pro Figur: Evolution und Held dürfen nicht dieselbe Figurenart belegen.
  const own = d.loadouts[cur.actor];
  if (slot === 'evo' && own.hero === kind) return false;
  if (slot === 'hero' && own.evo === kind) return false;

  return true;
}

/** Führt einen offenen Pick im aktuellen Schritt aus und gibt den neuen unveränderlichen Zustand zurück. */
export function draftPick(d: DraftState, slot: DraftSlot, kind: Kind | null): DraftState | null {
  if (!canDraftPick(d, slot, kind)) return null;
  const cur = d.steps[d.step];
  const actor = cur.actor;

  const updatedOwn: Loadout =
    slot === 'champ'
      ? { ...d.loadouts[actor], champ: kind as 'k' | 'q' | null }
      : { ...d.loadouts[actor], [slot]: kind };

  return {
    steps: d.steps,
    step: d.step + 1,
    bans: [...d.bans],
    picks: [...d.picks, { by: actor, slot, kind }],
    loadouts: {
      w: actor === 'w' ? updatedOwn : { ...d.loadouts.w },
      b: actor === 'b' ? updatedOwn : { ...d.loadouts.b },
    },
    picked: {
      w: actor === 'w' ? { ...d.picked.w, [slot]: true } : { ...d.picked.w },
      b: actor === 'b' ? { ...d.picked.b, [slot]: true } : { ...d.picked.b },
    },
  };
}

/** Ein Schritt beim Abwechselnd-Wählen: Sperren oder Wählen einer Karte (beim Wählen auch `null` = Feld leer lassen). */
export interface DraftMove {
  readonly phase: 'ban' | 'pick';
  readonly slot: DraftSlot;
  readonly kind: Kind | null;
}

/**
 * Wendet den Schritt des Sitzes `by` an, wenn er am Zug ist und die Phase stimmt; sonst null.
 * Einziger Weg für Oberfläche, Bot und Netz (`room.ts`): Felder vom Netz dürfen fremd sein.
 */
export function applyDraftMove(d: DraftState, by: Color, m: { phase: unknown; slot: unknown; kind?: unknown }): DraftState | null {
  const prog = draftProgress(d);
  if (prog.phase === 'done' || prog.actor !== by || m.phase !== prog.phase) return null;
  const slot = m.slot as DraftSlot;
  if (prog.phase === 'ban') return isValidSlotKind(slot, m.kind) ? draftBan(d, slot, m.kind) : null;
  const kind = m.kind ?? null;
  if (kind !== null && !isValidSlotKind(slot, kind)) return null;
  return draftPick(d, slot, kind);
}

/** Alle erlaubten Schritte des Spielers am Zug; das leere Feld beim Wählen nur, wenn keine Karte mehr passt. */
export function draftOptions(d: DraftState): DraftMove[] {
  const prog = draftProgress(d);
  if (prog.phase === 'done') return [];
  const out: DraftMove[] = [];
  for (const slot of ['evo', 'hero', 'champ'] as const) {
    for (const kind of slot === 'champ' ? CHAMP_SLOTS : PIECE_SLOTS) {
      if (prog.phase === 'ban' ? canDraftBan(d, slot, kind) : canDraftPick(d, slot, kind)) out.push({ phase: prog.phase, slot, kind });
    }
  }
  if (!out.length && prog.phase === 'pick') {
    for (const slot of ['evo', 'hero', 'champ'] as const) if (canDraftPick(d, slot, null)) out.push({ phase: 'pick', slot, kind: null });
  }
  return out;
}

/** Schritt des Bots: einer der erlaubten, gewählt mit `rnd` aus [0, 1) (Zufall kommt vom Aufrufer). */
export function botDraftMove(d: DraftState, rnd: number): DraftMove | null {
  const opts = draftOptions(d);
  return opts.length ? opts[Math.min(opts.length - 1, Math.floor(rnd * opts.length))] : null;
}

/** Gibt bereinigte Kopien beider gedrafteten Loadouts zurück. */
export function draftLoadouts(d: DraftState): Record<Color, Loadout> {
  return {
    w: sanitizeLoadout(d.loadouts.w),
    b: sanitizeLoadout(d.loadouts.b),
  };
}

// ---------- Neue Partie / Revanche ----------

export type RestartPlan =
  | { kind: 'draft'; me: Color | null }
  | { kind: 'start'; w: Loadout; b: Loadout; me: Color | null };

/**
 * Nächste Partie mit denselben Einstellungen (Format, Bedenkzeit, Gegner kommen vom Aufrufer).
 * `swap` = Revanche mit getauschten Farben. `me` null = lokal am selben Gerät.
 * Spiegel würfelt neu, Draft beginnt neu, Freie Wahl behält die eigenen Karten
 * (gegen den Bot bekommt der Bot einen neuen Wurf aus `seed`).
 */
export function restartPlan(
  prev: { format: GameFormat; me: Color | null; loadout: Record<Color, Loadout> },
  swap: boolean,
  seed: string,
): RestartPlan {
  const me = prev.me && swap ? other(prev.me) : prev.me;
  if (prev.format === 'draft') return { kind: 'draft', me };
  if (prev.format === 'mirror') {
    const lo = rollMirrorLoadout(seed);
    return { kind: 'start', w: lo, b: lo, me };
  }
  if (prev.me && me) {
    const mine = sanitizeLoadout(prev.loadout[prev.me]);
    const bot = rollMirrorLoadout(seed);
    return { kind: 'start', w: me === 'w' ? mine : bot, b: me === 'b' ? mine : bot, me };
  }
  // Lokal: bei Revanche tauschen die Spieler die Plätze samt Karten
  const { w, b } = prev.loadout;
  return swap ? { kind: 'start', w: b, b: w, me: null } : { kind: 'start', w, b, me: null };
}
