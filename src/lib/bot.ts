// Gambit-Ascend Chess Bot: Negamax + Alpha-Beta + Iterative Deepening + Quiescence
// + Ability-Aware Evaluation + Fast Post-Game Key-Moment Review.
// Pure TypeScript, zero DOM dependencies, deterministic when seeded.

import {
  insufficientMaterial,
  castleOf, play, playKnown, searchStep, positionKey, cloneState, legalActions, sameAction, inCheck, evolved, isShielded, isFrozen,
  EVOS, fileOf, rankOf, other, covers,
  type State, type Action, type Color, type Kind,
} from '../core/chess.ts';

export type BotLevel = 1 | 2 | 3;

export interface BotResult {
  action: Action;
  score: number;
  /** Bewertung des Zugs `BotOptions.played` aus derselben Suche, aus Sicht von Weiß. */
  playedScore?: number;
  depth: number;
  nodes: number;
}

export interface BotOptions {
  timeBudgetMs?: number;
  seed?: number;
  maxDepth?: number;
  /** Überschreiben die Stufe: Tiefe der Ruhezugsuche und Zufallsbreite unter fast gleich guten Zügen (cp). */
  maxQDepth?: number;
  varietyCp?: number;
  /**
   * Partieanalyse: die gespielte Aktion (null, wenn es keine gab). Sie wird als erster Wurzelzug exakt bewertet,
   * `action` ist nur dann ein anderer Zug, wenn die Suche ihn höher bewertet. Auch bei nur einem Zug wird gesucht.
   */
  played?: Action | null;
  /** Stil des Bots (src/lib/bots.ts); ohne Angabe neutral. */
  weights?: EvalWeights;
}

/** Stil über Bewertungsgewichte: Faktoren auf Evolution, unbenutzten Helden und Bauernschild, Angriff in cp je Figur am gegnerischen König. */
import type { KeyMoment } from './analysis.ts';
export type { KeyMoment };

export interface EvalWeights {
  evo: number;
  hero: number;
  safety: number;
  attack: number;
  /** Faktor auf den Haltewert des bereiten Champions (ohne Angabe 1); 0 = nicht aufsparen. */
  champ?: number;
}
export const NEUTRAL_WEIGHTS: EvalWeights = { evo: 1, hero: 1, safety: 1, attack: 0 };

// ---------- Constants & Piece-Square Tables ----------

const MATE_SCORE = 30000;
const MATE_THRESHOLD = 28000;
const INF = 100000;

const PIECE_VALUE: Record<Kind, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

const PHASE_WEIGHT: Record<Kind, number> = {
  p: 0,
  n: 1,
  b: 1,
  r: 2,
  q: 4,
  k: 0,
};

/** Abzug (cp) je noch gesperrtem eigenem Zug der Kaiserin (höchstens 3 Züge). */
const EMPRESS_LOCK = 30;
/** Wert eines noch unbenutzten Helden (cp). */
const HERO_HOLD: Record<Kind, number> = { p: 45, n: 0, b: 10, r: 45, q: 45, k: 45 };

const EVO_BONUS: Partial<Record<Kind, number>> = {
  p: 35,
  n: 70,
  b: 55,
  r: 50,
};

// Piece-Square Tables indexed by sq = rank * 8 + file (rank 0 = White's 1st rank, a1 = 0 .. h8 = 63).
// Stored from White's perspective; Black mirrors vertically via flipSq(sq).

const PST_PAWN_MG: readonly number[] = [
  // Rank 1 (0..7)
  0,   0,   0,   0,   0,   0,   0,   0,
  // Rank 2
  5,  10,  10, -20, -20,  10,  10,   5,
  // Rank 3
  5,  -5, -10,   0,   0, -10,  -5,   5,
  // Rank 4
  0,   0,   0,  22,  22,   0,   0,   0,
  // Rank 5
  5,   5,  10,  26,  26,  10,   5,   5,
  // Rank 6
  12, 12,  20,  32,  32,  20,  12,  12,
  // Rank 7
  50, 50,  50,  55,  55,  50,  50,  50,
  // Rank 8
  0,   0,   0,   0,   0,   0,   0,   0,
];

const PST_PAWN_EG: readonly number[] = [
  0,   0,   0,   0,   0,   0,   0,   0,
  0,   0,   0,   0,   0,   0,   0,   0,
  6,   6,   6,   6,   6,   6,   6,   6,
  14, 14,  14,  16,  16,  14,  14,  14,
  26, 26,  28,  30,  30,  28,  26,  26,
  45, 45,  48,  52,  52,  48,  45,  45,
  75, 75,  80,  85,  85,  80,  75,  75,
  0,   0,   0,   0,   0,   0,   0,   0,
];

const PST_KNIGHT: readonly number[] = [
  -45, -35, -25, -25, -25, -25, -35, -45,
  -35, -18,   0,   4,   4,   0, -18, -35,
  -25,   4,  12,  16,  16,  12,   4, -25,
  -25,   6,  16,  22,  22,  16,   6, -25,
  -25,   8,  18,  24,  24,  18,   8, -25,
  -25,   6,  14,  20,  20,  14,   6, -25,
  -35, -18,   0,   4,   4,   0, -18, -35,
  -45, -35, -25, -25, -25, -25, -35, -45,
];

const PST_BISHOP: readonly number[] = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10,   5,   0,   0,   0,   0,   5, -10,
  -10,  10,  10,  12,  12,  10,  10, -10,
  -10,   4,  12,  15,  15,  12,   4, -10,
  -10,   6,  12,  15,  15,  12,   6, -10,
  -10,   4,  10,  12,  12,  10,   4, -10,
  -10,   0,   0,   0,   0,   0,   0, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK: readonly number[] = [
  0,   0,   4,   8,   8,   4,   0,   0,
  -5,  0,   0,   0,   0,   0,   0,  -5,
  -5,  0,   0,   0,   0,   0,   0,  -5,
  -5,  0,   0,   0,   0,   0,   0,  -5,
  -5,  0,   0,   0,   0,   0,   0,  -5,
  -5,  0,   0,   0,   0,   0,   0,  -5,
  10, 16,  18,  20,  20,  18,  16,  10,
  0,   2,   4,   6,   6,   4,   2,   0,
];

const PST_QUEEN: readonly number[] = [
  -20, -10, -10,  -5,  -5, -10, -10, -20,
  -10,   0,   4,   0,   0,   0,   0, -10,
  -10,   4,   6,   6,   6,   6,   0, -10,
   -5,   0,   6,   8,   8,   6,   0,  -5,
    0,   0,   6,   8,   8,   6,   0,  -5,
  -10,   0,   6,   6,   6,   6,   0, -10,
  -10,   0,   0,   0,   0,   0,   0, -10,
  -20, -10, -10,  -5,  -5, -10, -10, -20,
];

const PST_KING_MG: readonly number[] = [
  20,  30,  12,   0,   0,  10,  30,  20,
  18,  18,   0,  -8,  -8,   0,  18,  18,
  -10, -20, -20, -24, -24, -20, -20, -10,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
];

const PST_KING_EG: readonly number[] = [
  -40, -25, -20, -15, -15, -20, -25, -40,
  -25, -10,   0,   5,   5,   0, -10, -25,
  -20,   0,  15,  22,  22,  15,   0, -20,
  -15,   5,  22,  32,  32,  22,   5, -15,
  -15,   5,  22,  32,  32,  22,   5, -15,
  -20,   0,  15,  22,  22,  15,   0, -20,
  -25, -10,   0,   5,   5,   0, -10, -25,
  -40, -25, -20, -15, -15, -20, -25, -40,
];

const PASSED_PAWN_MG: readonly number[] = [0, 8, 16, 28, 48, 80, 125, 0];
const PASSED_PAWN_EG: readonly number[] = [0, 14, 24, 45, 78, 125, 190, 0];

const flipSq = (sq: number): number => ((7 - rankOf(sq)) << 3) | fileOf(sq);

// ---------- Static Evaluation (White's Perspective, Centipawns) ----------

/**
 * Evaluates a position in centipawns from White's perspective (+100 = +1 pawn for White).
 * Includes tapered PSTs, pawn structure, king safety, and full Gambit-Ascend ability awareness.
 */
export function evaluate(s: State, w: EvalWeights = NEUTRAL_WEIGHTS): number {
  if (s.result) {
    if (s.result.winner === null) return 0;
    const mate = MATE_SCORE - s.ply;
    return s.result.winner === 'w' ? mate : -mate;
  }
  // searchStep setzt kein Ergebnis: totes Material erkennt die Suche hier.
  if (insufficientMaterial(s)) return 0;

  const board = s.board;
  let phase = 0;

  // Pawn file tracking for structure, O(1) passed pawns, and rook open files.
  const wPawnCount = [0, 0, 0, 0, 0, 0, 0, 0];
  const bPawnCount = [0, 0, 0, 0, 0, 0, 0, 0];
  const wMinPawnRank = [8, 8, 8, 8, 8, 8, 8, 8];
  const bMaxPawnRank = [-1, -1, -1, -1, -1, -1, -1, -1];

  let wBishops = 0;
  let bBishops = 0;
  let wHasQueen = false;
  let bHasQueen = false;
  let wHasHeroPiece = false;
  let bHasHeroPiece = false;
  let wHasChampPiece = false;
  let bHasChampPiece = false;
  let wKingSq = -1;
  let bKingSq = -1;

  const wHeroKind = s.loadout.w.hero;
  const bHeroKind = s.loadout.b.hero;
  const wChampKind = s.loadout.w.champ;
  const bChampKind = s.loadout.b.champ;

  // First pass: collect phase, pawn files, piece presence.
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    phase += PHASE_WEIGHT[p.k];
    const f = fileOf(sq);
    const r = rankOf(sq);
    if (p.c === 'w') {
      if (p.k === 'p') {
        wPawnCount[f]++;
        if (r < wMinPawnRank[f]) wMinPawnRank[f] = r;
      } else if (p.k === 'b') wBishops++;
      else if (p.k === 'q') wHasQueen = true;
      else if (p.k === 'k') wKingSq = sq;
      if (p.k === wHeroKind) wHasHeroPiece = true;
      if (p.k === wChampKind) wHasChampPiece = true;
    } else {
      if (p.k === 'p') {
        bPawnCount[f]++;
        if (r > bMaxPawnRank[f]) bMaxPawnRank[f] = r;
      } else if (p.k === 'b') bBishops++;
      else if (p.k === 'q') bHasQueen = true;
      else if (p.k === 'k') bKingSq = sq;
      if (p.k === bHeroKind) bHasHeroPiece = true;
      if (p.k === bChampKind) bHasChampPiece = true;
    }
  }

  const mgPhase = Math.min(24, phase);
  const egPhase = 24 - mgPhase;

  let mg = 0;
  let eg = 0;
  let wEvoPawns = 0;
  let bEvoPawns = 0;

  // Second pass: material, PSTs, pawn structure, open files, ability statuses.
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;

    const sign = p.c === 'w' ? 1 : -1;
    const relSq = p.c === 'w' ? sq : flipSq(sq);
    const f = fileOf(sq);
    const r = rankOf(sq);
    const relRank = p.c === 'w' ? r : 7 - r;

    let pieceMg = PIECE_VALUE[p.k];
    let pieceEg = PIECE_VALUE[p.k];

    switch (p.k) {
      case 'p': {
        pieceMg += PST_PAWN_MG[relSq];
        pieceEg += PST_PAWN_EG[relSq];

        // Passed pawn check (O(1)): no enemy pawns ahead on same or adjacent files.
        let passed = true;
        const fLo = f > 0 ? f - 1 : 0;
        const fHi = f < 7 ? f + 1 : 7;
        if (p.c === 'w') {
          for (let ef = fLo; ef <= fHi; ef++) {
            if (bMaxPawnRank[ef] > r) {
              passed = false;
              break;
            }
          }
        } else {
          for (let ef = fLo; ef <= fHi; ef++) {
            if (wMinPawnRank[ef] < r) {
              passed = false;
              break;
            }
          }
        }
        if (passed) {
          pieceMg += PASSED_PAWN_MG[relRank];
          pieceEg += PASSED_PAWN_EG[relRank];
        }

        // Isolated pawn penalty.
        const friendly = p.c === 'w' ? wPawnCount : bPawnCount;
        const hasNeighbor = (f > 0 && friendly[f - 1] > 0) || (f < 7 && friendly[f + 1] > 0);
        if (!hasNeighbor) {
          pieceMg -= 12;
          pieceEg -= 14;
        }
        break;
      }
      case 'n': {
        pieceMg += PST_KNIGHT[relSq];
        pieceEg += PST_KNIGHT[relSq];
        // Knight outpost bonus: ranks 4-6 on files c..f supported by a friendly pawn.
        if (relRank >= 3 && relRank <= 5 && f >= 2 && f <= 5) {
          const backR = p.c === 'w' ? r - 1 : r + 1;
          const supported =
            (f > 0 && board[(backR << 3) | (f - 1)]?.c === p.c && board[(backR << 3) | (f - 1)]?.k === 'p') ||
            (f < 7 && board[(backR << 3) | (f + 1)]?.c === p.c && board[(backR << 3) | (f + 1)]?.k === 'p');
          if (supported) {
            pieceMg += 18;
            pieceEg += 10;
          }
        }
        break;
      }
      case 'b': {
        pieceMg += PST_BISHOP[relSq];
        pieceEg += PST_BISHOP[relSq];
        const m = slideMobility(board, sq, true, false) - 7;
        pieceMg += m * 4;
        pieceEg += m * 4;
        break;
      }
      case 'r': {
        pieceMg += PST_ROOK[relSq];
        pieceEg += PST_ROOK[relSq];
        const m = slideMobility(board, sq, false, true) - 7;
        pieceMg += m * 2;
        pieceEg += m * 4;
        const ownPawns = p.c === 'w' ? wPawnCount[f] : bPawnCount[f];
        const oppPawns = p.c === 'w' ? bPawnCount[f] : wPawnCount[f];
        if (ownPawns === 0) {
          const fileBonus = oppPawns === 0 ? 22 : 12;
          pieceMg += fileBonus;
          pieceEg += Math.round(fileBonus * 0.6);
        }
        break;
      }
      case 'q': {
        pieceMg += PST_QUEEN[relSq];
        pieceEg += PST_QUEEN[relSq];
        break;
      }
      case 'k': {
        pieceMg += PST_KING_MG[relSq];
        pieceEg += PST_KING_EG[relSq];
        break;
      }
    }

    // Gambit-Ascend Evolution awareness (progress ramp + full evolved bonus).
    const evoDef = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined;
    if (evoDef) {
      const fullBonus = EVO_BONUS[p.k] ?? 40;
      if (evolved(s, p)) {
        if (p.k === 'p') {
          // Diminishing returns for multiple Veteran pawns so the bot develops pieces too.
          const count = p.c === 'w' ? ++wEvoPawns : ++bEvoPawns;
          const pawnEvoBonus = (count === 1 ? fullBonus : count === 2 ? 20 : 8) * w.evo;
          pieceMg += pawnEvoBonus;
          pieceEg += pawnEvoBonus;
        } else {
          pieceMg += fullBonus * w.evo;
          pieceEg += fullBonus * w.evo;
        }
      } else if (p.charge > 0) {
        const progress = Math.min(1, p.charge / evoDef.need);
        const partial = Math.round(progress * fullBonus * (p.k === 'p' ? 0.25 : 0.45) * w.evo);
        pieceMg += partial;
        pieceEg += partial;
      }
    }

    // Gambit-Ascend Active Status Effects: Shield, Frozen, Stasis (Shield + Frozen).
    const shielded = isShielded(s, p);
    const frozen = isFrozen(s, p);
    if (frozen && shielded) {
      // Stasis (Seher Versteinerung): immobile yet untouchable.
      // Der Seher nimmt die Figur für die Restdauer aus dem Spiel: Abzug wächst mit Wert und verbleibenden Zügen.
      const stasisPenalty = Math.round(PIECE_VALUE[p.k] * 0.05 * Math.ceil(timedLeft(s.frozen, p.id, s.ply) / 2));
      pieceMg -= stasisPenalty;
      pieceEg -= stasisPenalty;
    } else if (frozen) {
      // Pure freeze: immobile AND vulnerable.
      const freezePenalty = p.k === 'q' ? 80 : 55;
      pieceMg -= freezePenalty;
      pieceEg -= freezePenalty;
    } else if (shielded) {
      // Active shield: invulnerable for opponent's next turn (lower on pawns so Shieldbearer
      // isn't wasted on unattacked pawns on move 1 when unused Hero is worth +45).
      const shieldBonus = p.k === 'p' ? 12 : p.k === 'q' || p.k === 'r' ? 35 : 30;
      pieceMg += shieldBonus;
      pieceEg += shieldBonus;
    }

    // Angriffslust: Figuren (ohne Bauern und König) höchstens 2 Felder vom gegnerischen König
    if (w.attack && p.k !== 'p' && p.k !== 'k') {
      const ek = p.c === 'w' ? bKingSq : wKingSq;
      if (ek >= 0 && Math.abs(fileOf(ek) - f) <= 2 && Math.abs(rankOf(ek) - r) <= 2) pieceMg += w.attack;
    }

    mg += sign * pieceMg;
    eg += sign * pieceEg;
  }

  // Doubled pawns penalty.
  for (let f = 0; f < 8; f++) {
    if (wPawnCount[f] > 1) {
      const pen = (wPawnCount[f] - 1) * 15;
      mg -= pen;
      eg -= pen;
    }
    if (bPawnCount[f] > 1) {
      const pen = (bPawnCount[f] - 1) * 15;
      mg += pen;
      eg += pen;
    }
  }

  // Bishop pair bonus.
  if (wBishops >= 2) { mg += 28; eg += 36; }
  if (bBishops >= 2) { mg -= 28; eg -= 36; }

  // King pawn shield in middlegame.
  mg += kingShieldBonus(board, wKingSq, 'w') * w.safety;
  mg -= kingShieldBonus(board, bKingSq, 'b') * w.safety;

  // Haltewert des unbenutzten Helden (HERO_HOLD, solange die Heldenfigur lebt). Je kleiner, desto eher setzt die Suche
  // ihn ein: Kundschafter (nur Stellungsgewinn) und Seher (Wirkung zeigt erst die Suche) halten kaum oder wenig zurück.
  if (wHeroKind && !s.heroUsed.w && wHasHeroPiece) { const v = HERO_HOLD[wHeroKind] * w.hero; mg += v; eg += v; }
  if (bHeroKind && !s.heroUsed.b && bHasHeroPiece) { const v = HERO_HOLD[bHeroKind] * w.hero; mg -= v; eg -= v; }

  // Haltewert des bereiten Champions (Monarch niedriger, sonst setzt ihn der Bot fast nur in Not ein), kleine Rampe in den letzten 6 Halbzügen.
  const wChampVal = championReadinessBonus(s, 'w', wHasChampPiece) * (w.champ ?? 1);
  const bChampVal = championReadinessBonus(s, 'b', bHasChampPiece) * (w.champ ?? 1);
  mg += wChampVal - bChampVal;
  eg += wChampVal - bChampVal;

  // Kaiserin nur mit Königszügen: Abzug je noch gesperrtem eigenem Zug (queenLimit = Halbzug des Einsatzes + 5), nicht pauschal,
  // sonst sähe die Suche am Blatt nach dem Sprung immer den vollen Abzug und der Sprung lohnte sich kaum.
  if (wHasQueen && s.ply < s.queenLimit.w) { const v = EMPRESS_LOCK * ((s.queenLimit.w - s.ply + (s.turn === 'w' ? 1 : 0)) >> 1); mg -= v; eg -= v; }
  if (bHasQueen && s.ply < s.queenLimit.b) { const v = EMPRESS_LOCK * ((s.queenLimit.b - s.ply + (s.turn === 'b' ? 1 : 0)) >> 1); mg += v; eg += v; }

  // Side-to-move tempo bonus.
  const tempo = s.turn === 'w' ? 10 : -10;

  return Math.round((mg * mgPhase + eg * egPhase) / 24) + tempo;
}

/** Erreichbare Felder einer Langschrittfigur (leer oder gegnerisch besetzt). Ohne Rammbock und Versteinerung: nur Bewertung. */
function slideMobility(board: State['board'], sq: number, diag: boolean, ortho: boolean): number {
  const c = board[sq]!.c, f0 = sq & 7, r0 = sq >> 3;
  let n = 0;
  for (let d = 0; d < 8; d++) {
    const df = MOB_DIRS[d][0], dr = MOB_DIRS[d][1];
    if (df && dr ? !diag : !ortho) continue;
    let f = f0 + df, r = r0 + dr;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const q = board[(r << 3) | f];
      if (q) { if (q.c !== c) n++; break; }
      n++;
      f += df; r += dr;
    }
  }
  return n;
}
const MOB_DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function kingShieldBonus(board: State['board'], kSq: number, c: Color): number {
  if (kSq < 0) return 0;
  const r = rankOf(kSq);
  const homeRank = c === 'w' ? 0 : 7;
  if (r !== homeRank) return 0;
  const f = fileOf(kSq);
  // Only reward shield on castled wings (a-c or f-h).
  if (f > 2 && f < 5) return 0;
  const shieldRank = c === 'w' ? 1 : 6;
  const fLo = Math.max(0, f - 1);
  const fHi = Math.min(7, f + 1);
  let bonus = 0;
  for (let sf = fLo; sf <= fHi; sf++) {
    const p = board[(shieldRank << 3) | sf];
    if (p && p.c === c && p.k === 'p') bonus += 10;
  }
  return bonus;
}

function championReadinessBonus(s: State, c: Color, hasPiece: boolean): number {
  if (!s.loadout[c].champ || !hasPiece) return 0;
  const rem = s.champReady[c] - s.ply;
  const full = s.loadout[c].champ === 'k' ? 15 : 35;
  if (rem <= 0) return full;
  if (rem <= 6) return Math.round(((6 - rem) / 6) * full * 0.5);
  return 0;
}

// ---------- Action Helpers & Move Ordering ----------

/**
 * Monarch-Gleiten auf ein Feld, das der König auch mit einem gewöhnlichen Zug (ohne Rochade) erreicht, ergibt dieselbe
 * Figurenstellung, verbraucht aber den Champion (Abklingzeit). Ohne Haltewert sieht die Bewertung keinen Unterschied, und
 * die Zugsortierung stellt Champion-Züge vor ruhige Königszüge: der Bot verschenkte den Monarchen (#92). Solche Züge
 * fallen an der Wurzel weg; in der Suche bleiben sie, dort ändern sie an der Wahl nichts.
 * Anders ist das Gleiten nur bei der Wiederholung: die Abklingzeit gehört zum Stellungsschlüssel (für die 50-Züge-Regel
 * zählt es wie ein Königszug). Ein Gleitzug fällt daher nur weg, wenn nach dem Königszug bis zum nächsten eigenen Zug keine
 * Wiederholung möglich ist: weder die Stellung nach dem Königszug noch eine nach der Antwort des Gegners stand schon auf
 * dem Brett (die Suche wertet schon die erste Wiederholung als Remis). Sonst entscheidet die Suche.
 */
function withoutWastedGlides(s: State, actions: Action[]): Action[] {
  if (s.loadout[s.turn].champ !== 'k' || s.ply < s.champReady[s.turn]) return actions;
  const counts = s.posCounts ?? {};
  const seen = (st: State) => !!counts[positionKey(st, false)];
  const drawRisk = (a: Action) => {
    const n = searchStep(s, a);
    return seen(n) || legalActions(n).some((r) => seen(searchStep(n, r)));
  };
  const steps = new Set<number>();
  for (const a of actions) {
    if (a.t === 'move' && s.board[a.from]?.k === 'k' && !castleOf(s, a) && !drawRisk(a)) steps.add(a.to);
  }
  return steps.size ? actions.filter((a) => a.t !== 'champ' || !steps.has(a.to)) : actions;
}

/**
 * Bollwerk nur bei Bedrohung: der Gegner könnte den Turm schlagen, wäre er jetzt am Zug. Sonst fällt es an der Wurzel weg:
 * die Bewertung zählt den Schild mehr als den zurückgehaltenen Helden, der Bot verbrauchte ihn ohne Anlass.
 * In der Suche bleibt es.
 */
function withoutIdleBulwark(s: State, actions: Action[]): Action[] {
  const bulwark = (a: Action) => a.t === 'hero' && s.board[a.from]?.k === 'r';
  if (!actions.some(bulwark)) return actions;
  const theirs = legalActions(nullStep(s));
  const kept = actions.filter((a) => !bulwark(a) || theirs.some((r) => (r.t === 'move' || r.t === 'champ') && r.to === (a as { from: number }).from));
  return kept.length ? kept : actions;
}

function isCaptureAction(s: State, a: Action): boolean {
  if (a.t === 'move') {
    const v = s.board[a.to];
    if (v !== null) return v.c !== s.turn; // Chess960: Rochade zieht den König auf den eigenen Turm
    const p = s.board[a.from];
    return !!p && p.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to);
  }
  if (a.t === 'champ') return s.board[a.to] !== null;
  return false;
}

function captureVictimValue(s: State, a: Action): number {
  if (a.t === 'move') {
    const victim = s.board[a.to];
    if (victim && victim.c !== s.turn) return PIECE_VALUE[victim.k];
    const p = s.board[a.from];
    if (p && p.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to)) return PIECE_VALUE.p;
  } else if (a.t === 'champ') {
    const victim = s.board[a.to];
    if (victim) return PIECE_VALUE[victim.k];
  }
  return 0;
}

function scoreActionForOrdering(
  s: State,
  a: Action,
  ttCode: number,
  killer0: number,
  killer1: number,
): number {
  const code = actionCode(a);
  if (ttCode && code === ttCode) return 100000;

  if (a.t === 'move') {
    const mover = s.board[a.from];
    const moverVal = mover ? PIECE_VALUE[mover.k] : 100;
    let score = 0;

    // Captures (MVV-LVA).
    const victimVal = captureVictimValue(s, a);
    if (victimVal > 0) {
      score += 10000 + victimVal * 10 - moverVal;
    }

    // Promotions.
    if (a.promo) {
      score += a.promo === 'q' ? 9500 : a.promo === 'n' ? 3500 : 2000;
    }

    if (score > 0) return score;

    // Killer quiet moves.
    if (killer0 === code) return 5000;
    if (killer1 === code) return 4500;

    if (mover) {
      // Castling.
      if (castleOf(s, a)) score += 450;

      // Evolution charge progress.
      const evoDef = s.loadout[mover.c].evo === mover.k ? EVOS[mover.k] : undefined;
      if (evoDef && mover.charge < evoDef.need) {
        score += mover.charge + 1 >= evoDef.need ? 380 : 140;
      }

      // Positional PST delta.
      const relFrom = mover.c === 'w' ? a.from : flipSq(a.from);
      const relTo = mover.c === 'w' ? a.to : flipSq(a.to);
      score += pstForOrdering(mover.k, relTo) - pstForOrdering(mover.k, relFrom);

      // Center control nudge.
      const tf = fileOf(a.to);
      const tr = rankOf(a.to);
      if (tf >= 2 && tf <= 5 && tr >= 2 && tr <= 5) score += 25;
    }

    return score;
  }

  if (a.t === 'champ') {
    const victimVal = captureVictimValue(s, a);
    if (victimVal > 0) return 11000 + victimVal * 10 - 900;
    return 1200;
  }

  if (a.t === 'hero') {
    if (a.target !== undefined) {
      const target = s.board[a.target];
      if (target) {
        // Seer freeze on high-value enemy or Scout swap with valuable ally.
        return 1400 + PIECE_VALUE[target.k];
      }
    }
    return 900;
  }

  return -10000;
}

function pstForOrdering(k: Kind, relSq: number): number {
  switch (k) {
    case 'p': return PST_PAWN_MG[relSq];
    case 'n': return PST_KNIGHT[relSq];
    case 'b': return PST_BISHOP[relSq];
    case 'r': return PST_ROOK[relSq];
    case 'q': return PST_QUEEN[relSq];
    case 'k': return PST_KING_MG[relSq];
  }
}

// ---------- Deterministic PRNG (Mulberry32) ----------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Zobrist-Hash und Transpositionstabelle ----------
// Zwei 32-Bit-Hälften: `lo` wählt den Tabellenplatz, `hi` bestätigt ihn. Fester Seed (nur Suche, nie Regeln).

const zRand = mulberry32(0x9e3779b9);
const zTable = (n: number) => {
  const t = new Int32Array(n);
  for (let i = 0; i < n; i++) t[i] = (zRand() * 4294967296) | 0;
  return t;
};
const KIND_INDEX: Record<Kind, number> = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
// Figur je Feld: Farbe (2) × Art (6) × Ladestufe (0..4)
const Z_PIECE = [zTable(64 * 60), zTable(64 * 60)];
// Restdauer je Figur: 0..TIMED_MAX Halbzüge (längste Dauer ist der Seher mit 6)
const TIMED_MAX = 6;
const Z_SHIELD = [zTable(64 * (TIMED_MAX + 1)), zTable(64 * (TIMED_MAX + 1))];
const Z_FROZEN = [zTable(64 * (TIMED_MAX + 1)), zTable(64 * (TIMED_MAX + 1))];
// 0..15 Rochade, 16..23 ep-Linie, 24 Zugrecht, 25..26 Held benutzt, 32..72 / 80..120 Champion-Abklingzeit
const Z_MISC = [zTable(128), zTable(128)];
const Z_QL = [zTable(12), zTable(12)]; // Kaiserin-Sperre je Seite

let hLo = 0, hHi = 0, hMajors = 0, hNonKing = 0;

function timedLeft(list: State['shield'], id: number, ply: number): number {
  let max = 0;
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.id === id && x.until - ply > max) max = x.until - ply;
  }
  return max > TIMED_MAX ? TIMED_MAX : max;
}

/** Hash nach hLo/hHi; zählt nebenbei Nicht-Könige (hNonKing) und Figuren außer Bauern der Seite am Zug (hMajors). */
function hashState(s: State): void {
  let lo = 0, hi = 0, majors = 0, nonKing = 0;
  const b = s.board, ply = s.ply;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p) continue;
    const ci = p.c === 'w' ? 0 : 1;
    const e = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined;
    const charge = e ? (p.charge < e.need ? p.charge : e.need) : 0;
    const code = sq * 60 + (ci * 6 + KIND_INDEX[p.k]) * 5 + charge;
    lo ^= Z_PIECE[0][code]; hi ^= Z_PIECE[1][code];
    if (p.k !== 'k') {
      nonKing++;
      if (p.k !== 'p' && p.c === s.turn) majors++;
    }
    if (s.shield.length) {
      const r = timedLeft(s.shield, p.id, ply);
      if (r) { lo ^= Z_SHIELD[0][sq * (TIMED_MAX + 1) + r]; hi ^= Z_SHIELD[1][sq * (TIMED_MAX + 1) + r]; }
    }
    if (s.frozen.length) {
      const r = timedLeft(s.frozen, p.id, ply);
      if (r) { lo ^= Z_FROZEN[0][sq * (TIMED_MAX + 1) + r]; hi ^= Z_FROZEN[1][sq * (TIMED_MAX + 1) + r]; }
    }
  }
  const ca = (s.castle.w.k ? 1 : 0) | (s.castle.w.q ? 2 : 0) | (s.castle.b.k ? 4 : 0) | (s.castle.b.q ? 8 : 0);
  lo ^= Z_MISC[0][ca]; hi ^= Z_MISC[1][ca];
  if (s.ep >= 0) { lo ^= Z_MISC[0][16 + fileOf(s.ep)]; hi ^= Z_MISC[1][16 + fileOf(s.ep)]; }
  if (s.turn === 'b') { lo ^= Z_MISC[0][24]; hi ^= Z_MISC[1][24]; }
  if (s.heroUsed.w) { lo ^= Z_MISC[0][25]; hi ^= Z_MISC[1][25]; }
  if (s.heroUsed.b) { lo ^= Z_MISC[0][26]; hi ^= Z_MISC[1][26]; }
  const cw = s.loadout.w.champ ? Math.min(40, Math.max(0, s.champReady.w - ply)) : 0;
  const cb = s.loadout.b.champ ? Math.min(40, Math.max(0, s.champReady.b - ply)) : 0;
  lo ^= Z_MISC[0][32 + cw] ^ Z_MISC[0][80 + cb]; hi ^= Z_MISC[1][32 + cw] ^ Z_MISC[1][80 + cb];
  const qw = Math.min(5, Math.max(0, s.queenLimit.w - ply)), qb = Math.min(5, Math.max(0, s.queenLimit.b - ply));
  lo ^= Z_QL[0][qw] ^ Z_QL[0][6 + qb]; hi ^= Z_QL[1][qw] ^ Z_QL[1][6 + qb];
  hLo = lo; hHi = hi; hMajors = majors; hNonKing = nonKing;
}

/** Zobrist-Hash als Paar (für Tests). */
export function positionHash(s: State): [number, number] {
  hashState(s);
  return [hLo, hHi];
}

const TT_SIZE = 1 << 18;
const TT_MASK = TT_SIZE - 1;
const ttLo = new Int32Array(TT_SIZE);
const ttHi = new Int32Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Int8Array(TT_SIZE); // 0 leer
const EXACT = 1, LOWER = 2, UPPER = 3;

// Mattwerte relativ zur Wurzel ↔ relativ zur Stellung, damit sie aus der Tabelle bei anderem Abstand stimmen.
const toTT = (v: number, ply: number) => (v >= MATE_THRESHOLD ? v + ply : v <= -MATE_THRESHOLD ? v - ply : v);
const fromTT = (v: number, ply: number) => (v >= MATE_THRESHOLD ? v - ply : v <= -MATE_THRESHOLD ? v + ply : v);

/** Zug als Zahl (nie 0): Art, Start, Ziel, Umwandlung. */
function actionCode(a: Action): number {
  if (a.t === 'move') return (1 << 20) | (a.from << 10) | (a.to << 3) | (a.promo ? KIND_INDEX[a.promo] + 1 : 0);
  if (a.t === 'hero') return (2 << 20) | (a.from << 10) | ((a.target ?? 64) << 3);
  if (a.t === 'champ') return (3 << 20) | (a.from << 10) | (a.to << 3);
  return 4 << 20;
}

/** Zug aussetzen (nur für Null-Move-Pruning). */
function nullStep(s: State): State {
  const n = cloneState(s, true);
  n.turn = other(s.turn);
  n.ply = s.ply + 1;
  n.ep = -1;
  n.halfmove = 0;
  if (n.shield.length) n.shield = n.shield.filter((x) => n.ply < x.until);
  if (n.frozen.length) n.frozen = n.frozen.filter((x) => n.ply < x.until);
  return n;
}

// ---------- Negamax + Alpha-Beta + Iterative Deepening + Quiescence ----------

interface LevelConfig {
  defaultBudgetMs: number;
  maxDepth: number;
  maxQDepth: number;
  varietyCp: number;
}

const LEVEL_CONFIG: Record<BotLevel, LevelConfig> = {
  1: { defaultBudgetMs: 120, maxDepth: 2, maxQDepth: 1, varietyCp: 45 },
  2: { defaultBudgetMs: 350, maxDepth: 3, maxQDepth: 3, varietyCp: 0 },
  3: { defaultBudgetMs: 850, maxDepth: 64, maxQDepth: 4, varietyCp: 0 }, // Tiefe nur durch das Zeitbudget begrenzt
};

/**
 * Selects a legal move for `s.turn`: Negamax mit Alpha-Beta (PVS), Iterative Deepening, Transpositionstabelle,
 * Null-Move-Pruning, Late-Move-Reductions, Killer-Zügen und Quiescence.
 * Wurzelzüge laufen über `playKnown` (exaktes Partieende inkl. Wiederholung), das Innere über `searchStep`.
 * Returns `null` if the game is already over or no legal actions exist.
 */
export function pickBotMove(s: State, level: BotLevel, opts?: BotOptions): BotResult | null {
  if (s.result) return null;
  const legal = legalActions(s);
  if (legal.length === 0) return null;

  const sideSign = s.turn === 'w' ? 1 : -1;
  if (legal.length === 1 && opts?.played === undefined) {
    return { action: legal[0], score: evaluate(s), depth: 1, nodes: 1 };
  }
  const rootActions = withoutIdleBulwark(s, withoutWastedGlides(s, legal));
  const played = opts?.played ? legal.find((a) => sameAction(a, opts.played!)) : undefined;
  if (played && !rootActions.includes(played)) rootActions.push(played);
  let playedScore: number | undefined;

  const cfg = LEVEL_CONFIG[level];
  const budgetMs = Math.max(1, opts?.timeBudgetMs ?? cfg.defaultBudgetMs);
  const maxDepth = Math.max(1, opts?.maxDepth ?? cfg.maxDepth);
  const maxQDepth = opts?.maxQDepth ?? cfg.maxQDepth;
  const varietyCp = opts?.varietyCp ?? cfg.varietyCp;
  const weights = opts?.weights ?? NEUTRAL_WEIGHTS;
  const startTime = performance.now();
  const deadline = startTime + budgetMs;

  // Notationsverlauf weglassen, damit Kopien klein bleiben; posCounts bleibt für die Wiederholung an der Wurzel.
  const searchRoot: State = { ...s, history: [] };
  const rootCounts = s.posCounts;

  let nodes = 0;
  let timedOut = false;
  ttFlag.fill(0);

  const killers = new Int32Array(512);
  // Hashes entlang des Suchpfads für Wiederholungen innerhalb der Suche
  const pathLo = new Int32Array(256), pathHi = new Int32Array(256);
  hashState(searchRoot);
  pathLo[0] = hLo; pathHi[0] = hHi;

  const recordKiller = (ply: number, code: number) => {
    if (killers[ply * 2] !== code) {
      killers[ply * 2 + 1] = killers[ply * 2];
      killers[ply * 2] = code;
    }
  };

  const checkTime = (): boolean => {
    if (timedOut) return true;
    if ((nodes & 7) === 0 && performance.now() >= deadline) {
      timedOut = true;
      return true;
    }
    return false;
  };

  const terminal = (st: State, ply: number): number => {
    if (st.result!.winner === null) return 0;
    return st.result!.winner === st.turn ? (MATE_SCORE - ply) : -(MATE_SCORE - ply);
  };

  const quiescence = (st: State, alpha: number, beta: number, qDepth: number, ply: number, legalIn: Action[] | null): number => {
    nodes++;
    if (st.result) return terminal(st, ply);

    const standPat = (st.turn === 'w' ? 1 : -1) * evaluate(st, weights);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0 || checkTime()) return alpha;

    // Nur Schlagzüge und Damenumwandlungen. Wird nur außerhalb von Schach betreten (siehe negamax),
    // ein Patt ohne taktische Züge bleibt hier unerkannt: ponytail, wie in üblichen Ruhezugsuchen.
    const legal = legalIn ?? legalActions(st, true);
    const tactical: { action: Action; order: number }[] = [];
    for (let i = 0; i < legal.length; i++) {
      const a = legal[i];
      if (a.t === 'resign') continue;
      const cap = isCaptureAction(st, a);
      const promoQ = a.t === 'move' && a.promo === 'q';
      if (!cap && !promoQ) continue;
      const victimVal = captureVictimValue(st, a) + (promoQ ? 800 : 0);
      // Delta pruning: skip hopeless captures that cannot raise alpha even optimistically.
      if (!promoQ && standPat + victimVal + 180 < alpha) continue;
      const mover = st.board[a.from];
      const moverVal = mover ? PIECE_VALUE[mover.k] : 100;
      tactical.push({ action: a, order: victimVal * 10 - moverVal });
    }
    if (tactical.length === 0) return alpha;
    tactical.sort((x, y) => y.order - x.order);

    for (let i = 0; i < tactical.length; i++) {
      if (checkTime()) return alpha;
      const child = searchStep(st, tactical[i].action);
      const score = -quiescence(child, -beta, -alpha, qDepth - 1, ply + 1, null);
      if (timedOut) return alpha;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  };

  const negamax = (
    st: State, depth: number, alpha: number, beta: number, ply: number, legalIn: Action[] | null, allowNull: boolean,
  ): number => {
    nodes++;
    if (st.result) return terminal(st, ply);
    if (st.halfmove >= 100 && !inCheck(st, st.turn)) return 0; // im Schach geht ein Matt vor

    hashState(st);
    const lo = hLo, hi = hHi, majors = hMajors;
    if (hNonKing === 0) return 0; // nur Könige
    pathLo[ply] = lo; pathHi[ply] = hi;
    // Wiederholung im Suchpfad seit dem letzten unumkehrbaren Zug: als Remis werten
    for (let i = ply - 2; i >= 0 && i >= ply - st.halfmove; i -= 2) {
      if (pathLo[i] === lo && pathHi[i] === hi) return 0;
    }
    // Ebenso Stellungen aus der Partie vor der Wurzel, solange der Pfad dorthin umkehrbar ist
    // (dann gibt es kein en passant, daher epLegal = false).
    if (ply > 0 && ply <= st.halfmove && rootCounts[positionKey(st, false)]) return 0;

    const checked = inCheck(st, st.turn);
    if (depth <= 0) {
      if (!checked) {
        if (maxQDepth > 0) return quiescence(st, alpha, beta, maxQDepth, ply, legalIn);
        return (st.turn === 'w' ? 1 : -1) * evaluate(st, weights);
      }
      depth = 1; // im Schach am Horizont einen Halbzug weiter
    }
    if (checkTime()) return 0;

    const pv = beta - alpha > 1;
    const idx = lo & TT_MASK;
    let ttCode = 0;
    if (ttFlag[idx] && ttLo[idx] === lo && ttHi[idx] === hi) {
      ttCode = ttMove[idx];
      if (!pv && ttDepth[idx] >= depth) {
        const v = fromTT(ttScore[idx], ply);
        const f = ttFlag[idx];
        if (f === EXACT || (f === LOWER && v >= beta) || (f === UPPER && v <= alpha)) return v;
      }
    }

    // Null-Move: Liegt selbst Aussetzen noch über beta, lohnt der Ast nicht.
    // Nicht im Schach und nicht ohne Figuren (Zugzwang im Bauernendspiel).
    if (!pv && allowNull && !checked && depth >= 3 && majors > 0 && (st.turn === 'w' ? 1 : -1) * evaluate(st, weights) >= beta) {
      const R = depth >= 6 ? 3 : 2;
      const score = -negamax(nullStep(st), depth - 1 - R, -beta, -beta + 1, ply + 1, null, false);
      if (timedOut) return 0;
      if (score >= beta) return score >= MATE_THRESHOLD ? beta : score;
    }

    const actions = legalIn ?? legalActions(st);
    if (actions.length === 0) return checked ? -(MATE_SCORE - ply) : 0;

    const k0 = killers[ply * 2], k1 = killers[ply * 2 + 1];
    const scored = actions.map((a) => ({ action: a, order: scoreActionForOrdering(st, a, ttCode, k0, k1) }));
    scored.sort((x, y) => y.order - x.order);

    const alphaOrig = alpha;
    let bestScore = -INF;
    let bestCode = 0;

    for (let i = 0; i < scored.length; i++) {
      if (checkTime()) return 0;
      const act = scored[i].action;
      const child = searchStep(st, act);

      let score: number;
      if (i === 0) {
        score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, null, true);
      } else {
        // Late-Move-Reduction: späte ruhige Züge (kein Schlag, keine Umwandlung, kein Killer, kein Schach) flacher
        let reduce = 0;
        if (depth >= 3 && i >= 3 && !checked && act.t === 'move' && !act.promo && scored[i].order < 4500 &&
            !isCaptureAction(st, act) && !inCheck(child, child.turn)) {
          reduce = i >= 8 && depth >= 5 ? 2 : 1;
        }
        // Principal Variation Search: erst Nullfenster
        score = -negamax(child, depth - 1 - reduce, -alpha - 1, -alpha, ply + 1, null, true);
        if (!timedOut && reduce && score > alpha) {
          score = -negamax(child, depth - 1, -alpha - 1, -alpha, ply + 1, null, true);
        }
        if (!timedOut && score > alpha && score < beta) {
          score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, null, true);
        }
      }
      if (timedOut) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestCode = actionCode(act);
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) {
            if (!isCaptureAction(st, act)) recordKiller(ply, bestCode);
            break;
          }
        }
      }
    }

    ttLo[idx] = lo; ttHi[idx] = hi;
    ttMove[idx] = bestCode;
    ttScore[idx] = toTT(bestScore, ply);
    ttDepth[idx] = depth;
    ttFlag[idx] = bestScore <= alphaOrig ? UPPER : bestScore >= beta ? LOWER : EXACT;
    return bestScore;
  };

  // Initial static ordering at root.
  let orderedRoot = rootActions
    .map((a) => ({ action: a, score: scoreActionForOrdering(searchRoot, a, 0, 0, 0) }))
    .sort((x, y) => y.score - x.score);
  const playedFirst = (list: typeof orderedRoot) =>
    played ? [...list].sort((x, y) => Number(y.action === played) - Number(x.action === played)) : list;
  orderedRoot = playedFirst(orderedRoot);
  // Wurzelzüge einmal exakt ausführen (Partieende inkl. dreifacher Wiederholung), für alle Tiefen wiederverwendet
  const rootChildren = new Map<Action, { state: State; legal: Action[] } | null>();
  const rootChild = (a: Action) => {
    if (!rootChildren.has(a)) rootChildren.set(a, playKnown(searchRoot, a, rootActions));
    return rootChildren.get(a)!;
  };

  let bestAction: Action = orderedRoot[0].action;
  let bestScore = -INF;
  let completedDepth = 0;
  let completedRootScores: { action: Action; score: number }[] = [];

  // Iterative Deepening loop.
  for (let depth = 1; depth <= maxDepth; depth++) {
    // Before starting a deeper iteration, check if >65% of time budget is already spent.
    if (depth > 1 && performance.now() - startTime >= budgetMs * 0.65) break;

    timedOut = false;
    let iterBestAction = orderedRoot[0].action;
    let iterBestScore = -INF;
    let alpha = -INF;
    const beta = INF;
    const iterScores: { action: Action; score: number }[] = [];

    for (let i = 0; i < orderedRoot.length; i++) {
      // Always finish evaluating at least the top move at depth 1; check deadline otherwise.
      if ((depth > 1 || i > 0) && performance.now() >= deadline) {
        timedOut = true;
        break;
      }

      const act = orderedRoot[i].action;
      const child = rootChild(act);
      if (!child) continue;

      let score: number;
      if (varietyCp > 0) {
        // Keep a slightly wider root alpha window for Level 1 so candidate moves within varietyCp get exact scores.
        const wideAlpha = iterBestScore > -MATE_THRESHOLD
          ? Math.max(-INF, iterBestScore - varietyCp - 5)
          : alpha;
        score = -negamax(child.state, depth - 1, -beta, -wideAlpha, 1, child.legal, true);
      } else if (i === 0) {
        score = -negamax(child.state, depth - 1, -beta, -alpha, 1, child.legal, true);
      } else {
        score = -negamax(child.state, depth - 1, -alpha - 1, -alpha, 1, child.legal, true);
        if (!timedOut && score > alpha && score < beta) {
          score = -negamax(child.state, depth - 1, -beta, -alpha, 1, child.legal, true);
        }
      }

      if (timedOut) break;
      iterScores.push({ action: act, score });

      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestAction = act;
        if (score > alpha) alpha = score;
      }

      // Forced mate-in-1 found right at the root -> stop searching immediately.
      if (iterBestScore >= MATE_SCORE - 2) break;
    }

    if (!timedOut && iterScores.length > 0) {
      bestAction = iterBestAction;
      bestScore = iterBestScore;
      completedDepth = depth;
      completedRootScores = iterScores;
      if (played) playedScore = iterScores[0].score;

      // Re-order root actions by iteration scores (PV first) for the next depth.
      const scoreMap = new Map(iterScores.map((x) => [x.action, x.score]));
      orderedRoot = playedFirst([...orderedRoot].sort(
        (x, y) => (scoreMap.get(y.action) ?? -INF) - (scoreMap.get(x.action) ?? -INF),
      ));

      // Stop iterative deepening early if a forced mate is already guaranteed.
      if (bestScore >= MATE_THRESHOLD || bestScore <= -MATE_THRESHOLD) break;
    } else if (completedDepth === 0 && iterScores.length > 0) {
      // Depth 1 hit a tiny budget mid-loop: still take the best evaluated move so far.
      bestAction = iterBestAction;
      bestScore = iterBestScore;
      completedDepth = 1;
      completedRootScores = iterScores;
      break;
    } else {
      break;
    }
  }

  // Controlled Level-1 variety: pick among moves within `varietyCp` of best,
  // NEVER if best is a forced mate or clearly winning tactic (> varietyCp ahead of 2nd best).
  if (
    varietyCp > 0 &&
    completedRootScores.length > 1 &&
    bestScore < MATE_THRESHOLD &&
    bestScore > -MATE_THRESHOLD
  ) {
    const pool = completedRootScores.filter((x) => x.score >= bestScore - varietyCp);
    if (pool.length > 1) {
      const rand = opts?.seed !== undefined
        ? mulberry32((opts.seed ^ Math.imul(s.ply + 1, 2654435761)) >>> 0)()
        : Math.random();
      // Slight weighting toward higher-scoring moves in the pool.
      const poolWeights = pool.map((x) => Math.max(5, varietyCp + 15 - (bestScore - x.score)));
      const totalWeight = poolWeights.reduce((acc, w) => acc + w, 0);
      let pick = rand * totalWeight;
      for (let i = 0; i < pool.length; i++) {
        pick -= poolWeights[i];
        if (pick <= 0) {
          bestAction = pool[i].action;
          bestScore = pool[i].score;
          break;
        }
      }
    }
  }

  // Return score from White's perspective (matching evaluate(s) and UI eval gauges).
  const finalScore = bestScore === -INF ? evaluate(s) : sideSign * bestScore;

  return {
    action: bestAction,
    score: finalScore,
    playedScore: playedScore === undefined ? undefined : sideSign * playedScore,
    depth: Math.max(1, completedDepth),
    nodes: Math.max(1, nodes),
  };
}

// ---------- Fast Tactical Lookahead & Post-Game Key-Moment Review ----------

const KNIGHT_DIRS: readonly [number, number][] = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const CAMEL_DIRS: readonly [number, number][] = [
  [1, 3], [3, 1], [3, -1], [1, -3], [-1, -3], [-3, -1], [-3, 1], [-1, 3],
];
const ORTHO_DIRS: readonly [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
];
const DIAG_DIRS: readonly [number, number][] = [
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const ALL8_DIRS: readonly [number, number][] = [...ORTHO_DIRS, ...DIAG_DIRS];

function inBounds(f: number, r: number): boolean {
  return f >= 0 && f < 8 && r >= 0 && r < 8;
}

/**
 * Computes the cheapest piece value of `by` that attacks `targetSq` (ignoring frozen pieces,
 * respecting evolved abilities and Empress queenLimit). Returns Infinity if not attacked.
 * Zero allocations — runs in microseconds!
 */
function lowestAttackerValue(s: State, targetSq: number, by: Color): number {
  const board = s.board;
  let lowest = Infinity;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.c !== by || isFrozen(s, p)) continue;

    const val = p.k === 'k' ? 20000 : PIECE_VALUE[p.k];
    if (val >= lowest) continue;

    if (pieceAttacksSquare(s, sq, targetSq)) {
      lowest = val;
    }
  }
  return lowest;
}

/** Deckt die Figur auf `sq` das Feld? Regel aus `covers`, dazu der Schlag per Kaiserin-Sprung. */
function pieceAttacksSquare(s: State, sq: number, targetSq: number): boolean {
  if (covers(s, sq, targetSq)) return true;
  const p = s.board[sq]!;
  if (p.k !== 'q' || s.ply < s.queenLimit[p.c] || s.loadout[p.c].champ !== 'q' || s.ply < s.champReady[p.c]) return false;
  const adf = Math.abs((targetSq & 7) - (sq & 7)), adr = Math.abs((targetSq >> 3) - (sq >> 3));
  return (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
}

/**
 * Fast shallow tactical evaluation (~0.05ms per state, zero cloning):
 * Combines static `evaluate(s)` with immediate hanging-piece / capture-threat /
 * promotion / double-attack (fork) lookahead for `s.turn`, so a 60-ply game
 * finishes full review well under 150ms while pinpointing blunders on the exact ply!
 */
function fastTacticalEval(s: State): number {
  if (s.result) return evaluate(s);

  const base = evaluate(s);
  const mover = s.turn;
  const opp = other(mover);
  const moverSign = mover === 'w' ? 1 : -1;
  const board = s.board;

  // Estimate best immediate capture or promotion gain for the side to move.
  let bestMoverGain = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.c !== mover || isFrozen(s, p)) continue;

    const f = fileOf(sq);
    const r = rankOf(sq);
    const attVal = p.k === 'k' ? 20000 : PIECE_VALUE[p.k];
    const attShielded = isShielded(s, p);

    const considerTarget = (tSq: number, isEmpressJump = false) => {
      const victim = board[tSq];
      if (!victim || victim.c === mover || victim.k === 'k' || isShielded(s, victim)) return;
      const vVal = PIECE_VALUE[victim.k];
      const defVal = lowestAttackerValue(s, tSq, opp);
      let gain: number;
      if (defVal === Infinity || attShielded) {
        gain = vVal;
      } else {
        if (p.k === 'k') return; // King cannot take a defended piece
        gain = vVal - attVal;
      }
      if (isEmpressJump) gain -= 120; // Account for Empress king-only drawback
      if (gain > bestMoverGain) bestMoverGain = gain;
    };

    const evo = evolved(s, p);
    const effectiveKind: Kind = p.k === 'q' && s.ply < s.queenLimit[mover] ? 'k' : p.k;

    if (effectiveKind === 'p') {
      const dir = mover === 'w' ? 1 : -1;
      const promoRank = mover === 'w' ? 7 : 0;
      const nr = r + dir;
      if (inBounds(f, nr)) {
        // Immediate open promotion push.
        if (nr === promoRank && !board[(nr << 3) | f]) {
          const defVal = lowestAttackerValue(s, (nr << 3) | f, opp);
          const gain = defVal === Infinity ? 800 : Math.max(0, 800 - 900);
          if (gain > bestMoverGain) bestMoverGain = gain;
        }
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (!inBounds(nf, nr)) continue;
          const tSq = (nr << 3) | nf;
          if (board[tSq]) {
            const victim = board[tSq]!;
            if (victim.c !== mover && victim.k !== 'k' && !isShielded(s, victim)) {
              const promoBonus = nr === promoRank ? 800 : 0;
              const defVal = lowestAttackerValue(s, tSq, opp);
              const gain = defVal === Infinity || attShielded
                ? PIECE_VALUE[victim.k] + promoBonus
                : PIECE_VALUE[victim.k] + promoBonus - (promoBonus ? 900 : PIECE_VALUE.p);
              if (gain > bestMoverGain) bestMoverGain = gain;
            }
          } else if (tSq === s.ep) {
            const epVictim = board[(r << 3) | nf];
            if (epVictim && epVictim.c !== mover && !isShielded(s, epVictim)) {
              const defVal = lowestAttackerValue(s, tSq, opp);
              const gain = defVal === Infinity || attShielded ? PIECE_VALUE.p : 0;
              if (gain > bestMoverGain) bestMoverGain = gain;
            }
          }
        }
      }
    } else if (effectiveKind === 'n') {
      const dirs = evo ? [...KNIGHT_DIRS, ...CAMEL_DIRS] : KNIGHT_DIRS;
      for (const [df, dr] of dirs) {
        if (inBounds(f + df, r + dr)) considerTarget(((r + dr) << 3) | (f + df));
      }
    } else if (effectiveKind === 'b') {
      for (const [df, dr] of DIAG_DIRS) {
        for (let i = 1; ; i++) {
          const nf = f + df * i, nr = r + dr * i;
          if (!inBounds(nf, nr)) break;
          const tSq = (nr << 3) | nf;
          if (board[tSq]) { considerTarget(tSq); break; }
        }
      }
      if (evo) {
        for (const [df, dr] of ORTHO_DIRS) {
          if (inBounds(f + df, r + dr)) considerTarget(((r + dr) << 3) | (f + df));
        }
      }
    } else if (effectiveKind === 'r') {
      for (const [df, dr] of ORTHO_DIRS) {
        let jumped = !evo;
        for (let i = 1; ; i++) {
          const nf = f + df * i, nr = r + dr * i;
          if (!inBounds(nf, nr)) break;
          const tSq = (nr << 3) | nf;
          const q = board[tSq];
          if (!q) continue;
          if (q.c !== mover) { considerTarget(tSq); break; }
          if (jumped) break;
          jumped = true;
        }
      }
    } else if (effectiveKind === 'q') {
      for (const [df, dr] of ALL8_DIRS) {
        for (let i = 1; ; i++) {
          const nf = f + df * i, nr = r + dr * i;
          if (!inBounds(nf, nr)) break;
          const tSq = (nr << 3) | nf;
          if (board[tSq]) { considerTarget(tSq); break; }
        }
      }
      if (s.loadout[mover].champ === 'q' && s.ply >= s.champReady[mover]) {
        for (const [df, dr] of KNIGHT_DIRS) {
          if (inBounds(f + df, r + dr)) considerTarget(((r + dr) << 3) | (f + df), true);
        }
      }
    } else if (effectiveKind === 'k') {
      for (const [df, dr] of ALL8_DIRS) {
        if (inBounds(f + df, r + dr)) considerTarget(((r + dr) << 3) | (f + df));
      }
    }
  }

  // Also detect opponent forks against the side to move: if >= 2 of `mover`'s pieces
  // are simultaneously hanging, `mover` can rescue at most one of them!
  let topOppThreat = 0;
  let secondOppThreat = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.c !== mover || p.k === 'k' || isShielded(s, p)) continue;
    const oppAtt = lowestAttackerValue(s, sq, opp);
    if (oppAtt === Infinity) continue;
    const myDef = lowestAttackerValue(s, sq, mover);
    const loss = myDef === Infinity
      ? PIECE_VALUE[p.k]
      : Math.max(0, PIECE_VALUE[p.k] - oppAtt);
    if (loss > topOppThreat) {
      secondOppThreat = topOppThreat;
      topOppThreat = loss;
    } else if (loss > secondOppThreat) {
      secondOppThreat = loss;
    }
  }

  const tacticalAdj = Math.round(bestMoverGain * 0.9 - secondOppThreat * 0.65);
  return base + moverSign * tacticalAdj;
}

/** Win-chance curve (0..1) so decisive turning points outrank garbage-time swings. */
function winChance(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 1 / (1 + Math.exp(-0.00368208 * clamped));
}

/**
 * Analyzes a completed (or in-progress) game's state list and returns the top
 * `maxMoments` decisive evaluation swings (>= 180cp), ordered chronologically.
 * Runs in well under 150ms for a full 60+ ply game.
 * `given`: Bewertungen je Stellung aus einer tieferen Analyse (review.ts) statt der schnellen Taktikbewertung.
 * `moves`: je Zug die Bewertung aus derselben Suche wie `given` und seine Fehlerstufe; dann gibt es nur Momente zu markierten Zügen.
 */
export function findKeyMoments(
  states: State[],
  maxMoments = 3,
  given?: number[],
  moves?: { after: number[]; marks: (string | null)[] },
): KeyMoment[] {
  if (states.length < 2 || maxMoments <= 0) return [];

  const scores = new Array<number>(states.length);
  for (let i = 0; i < states.length; i++) {
    scores[i] = given?.[i] ?? fastTacticalEval(states[i]);
  }

  interface Candidate {
    moment: KeyMoment;
    importance: number;
  }

  const candidates: Candidate[] = [];

  for (let i = 1; i < states.length; i++) {
    const prev = states[i - 1];
    const curr = states[i];
    const mover = prev.turn;
    const scoreBefore = scores[i - 1];
    const scoreAfter = moves ? moves.after[i - 1] : scores[i];
    if (moves && !moves.marks[i - 1]) continue;

    // Cap raw mate scores for swing magnitude comparison so garbage-time mates
    // don't drown out real middlegame blunders, while preserving exact scoreBefore/scoreAfter.
    const capBefore = Math.max(-1500, Math.min(1500, scoreBefore));
    const capAfter = Math.max(-1500, Math.min(1500, scoreAfter));
    const effectiveSwing = Math.abs(capAfter - capBefore);
    if (effectiveSwing < 180) continue;

    // Delta from the mover's perspective: negative = blunder/mistake, positive = brilliant.
    const moverDelta = mover === 'w' ? capAfter - capBefore : capBefore - capAfter;
    const signFlipped =
      (capBefore >= 100 && capAfter <= -100) ||
      (capBefore <= -100 && capAfter >= 100);

    let kind: KeyMoment['kind'];
    if (moves?.marks[i - 1] === 'blunder' || moverDelta <= -320) {
      kind = 'blunder';
    } else if (moverDelta <= -180) {
      kind = signFlipped ? 'turning' : 'mistake';
    } else if (signFlipped) {
      kind = 'turning';
    } else {
      kind = 'brilliant';
    }

    const wpSwing = Math.abs(winChance(scoreAfter) - winChance(scoreBefore));
    const importance = wpSwing * 1000 + effectiveSwing * 0.25;

    candidates.push({
      moment: {
        ply: curr.ply,
        mover,
        swing: Math.round(effectiveSwing),
        scoreBefore: Math.round(scoreBefore),
        scoreAfter: Math.round(scoreAfter),
        kind,
      },
      importance,
    });
  }

  if (candidates.length === 0) return [];

  candidates.sort((a, b) => b.importance - a.importance);

  const selected: KeyMoment[] = [];
  for (const c of candidates) {
    // Avoid picking two adjacent plies from the same tactical echo if we have other moments.
    if (selected.some((m) => Math.abs(m.ply - c.moment.ply) <= 1)) continue;
    selected.push(c.moment);
    if (selected.length >= maxMoments) break;
  }

  // Return chronologically so MoveList highlights follow the story of the game.
  selected.sort((a, b) => a.ply - b.ply);
  return selected;
}
