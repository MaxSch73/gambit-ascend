// Prüfer für Rätsel und Aufgaben: Suche fester Tiefe über die Spiellogik, unabhängig von src/lib/bot.ts.
// Bewertet wird nur Material (Schlagfolgen bis zur Ruhe) und Matt, immer aus Sicht der Seite am Zug.
import { inCheck, legalActions, searchStep, type Action, type Kind, type State } from '../src/core/chess.ts';

const VALUE: Record<Kind, number> = { p: 100, n: 300, b: 320, r: 500, q: 900, k: 0 };
/** Matt im n-ten Halbzug ab der Wurzel zählt MATE - n; alles ab MATED ist ein erzwungenes Matt. */
export const MATE = 100000;
export const MATED = MATE - 100;

function material(s: State): number {
  let v = 0;
  for (const p of s.board) if (p) v += p.c === s.turn ? VALUE[p.k] : -VALUE[p.k];
  return v;
}

/** Schlagzüge zuerst, wertvollstes Opfer mit billigstem Angreifer: nur für die Abschneidungen. */
function ordered(s: State, actions: Action[]): Action[] {
  const rank = (a: Action) => {
    if (a.t === 'resign' || a.t === 'hero') return 0;
    const victim = s.board[a.to];
    return victim ? 10 * VALUE[victim.k] - VALUE[s.board[a.from]!.k] / 10 : 0;
  };
  return actions.sort((a, b) => rank(b) - rank(a));
}

function search(s: State, depth: number, alpha: number, beta: number, ply: number): number {
  const quiet = depth <= 0;
  const check = inCheck(s, s.turn);
  // In Ruhestellungen nur Schlagzüge; im Schach alle Züge, damit Matt am Horizont auffällt.
  if (quiet && !check) {
    const stand = material(s);
    if (stand >= beta) return stand;
    let best = stand;
    for (const a of ordered(s, legalActions(s, true))) {
      const v = -search(searchStep(s, a), depth - 1, -beta, -Math.max(alpha, best), ply + 1);
      if (v > best) best = v;
      if (best >= beta) break;
    }
    return best;
  }
  const actions = legalActions(s);
  if (!actions.length) return check ? -(MATE - ply) : 0;
  if (depth < -6) return material(s); // Dauerschach in der Ruhesuche abbrechen
  let best = -MATE;
  for (const a of ordered(s, actions)) {
    const v = -search(searchStep(s, a), depth - 1, -beta, -Math.max(alpha, best), ply + 1);
    if (v > best) best = v;
    if (best >= beta) break;
  }
  return best;
}

/** Wert einer Aktion aus Sicht des Ziehenden; `depth` zählt die Halbzüge samt der Aktion selbst. */
export function actionValue(s: State, a: Action, depth: number, alpha = -MATE, beta = MATE): number {
  return -search(searchStep(s, a), depth - 1, -beta, -alpha, 1);
}

/** Erste andere Aktion, die mindestens `threshold` wert ist, sonst undefined. */
export function rival(s: State, solution: readonly Action[], threshold: number, depth: number): Action | undefined {
  const key = (a: Action) => JSON.stringify(a);
  const skip = new Set(solution.map(key));
  return ordered(s, legalActions(s)).find((a) => !skip.has(key(a)) && actionValue(s, a, depth, threshold - 1, threshold) >= threshold);
}

export const MARGIN = 200;
const PAWN = 100;
/** Halbzüge, mit denen `flaw` ein Matt in 3 Zügen sieht: für den Generator und die Rätselprüfung in der CI. */
export const FULL_DEPTH = 5;

/**
 * Prüft die Lösung(en) einer Stellung; null heißt in Ordnung. Kein abgelehnter Zug darf einen Bauern besser sein
 * oder ebenso schnell mattsetzen.
 */
export function flaw(s: State, accept: readonly Action[], depth: number): string | null {
  for (const a of accept) {
    const n = searchStep(s, a);
    if (legalActions(n).length && forcesMate(n, 1)) return `Matt in 1 nach ${JSON.stringify(a)}`;
  }
  const best = Math.max(...accept.map((a) => actionValue(s, a, depth)));
  if (best <= -MATED) return 'Lösung führt in ein erzwungenes Matt';
  const other = rival(s, accept, best >= MATED ? best : best + PAWN, depth);
  return other ? `besser oder gleich schnell matt: ${JSON.stringify(other)}` : null;
}

/** Kann die Seite am Zug in höchstens `moves` eigenen Zügen mattsetzen, egal was der Gegner tut? */
export function forcesMate(s: State, moves: number): boolean {
  return legalActions(s).some((a) => {
    const n = searchStep(s, a);
    const replies = legalActions(n);
    if (!replies.length) return inCheck(n, n.turn);
    return moves > 1 && replies.every((r) => forcesMate(searchStep(n, r), moves - 1));
  });
}
