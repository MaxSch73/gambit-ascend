// Aufstieg: drei Runden mit je einer Karte (Champion, Held, Evolution) als reine Funktionen über die echte Spiellogik. Bild in ascentScene.ts, Bildschirm in src/screens/Ascent.svelte.
import { legalActions, play, type Action, type State } from '../core/chess.ts';
import { PUZZLES, buildPuzzleState, type Puzzle } from './puzzles.ts';

export type MoveAction = Extract<Action, { from: number; to: number }>;
export interface Round extends Pick<Puzzle, 'slot' | 'kind' | 'steps'> { start: State; /** Feld der Figur, zu der die Karte gehört */ hero: number }

export const ROUNDS: readonly Round[] = ['monarch', 'bulwark-guard', 'battering-ram'].map((id) => {
  const p = PUZZLES.find((x) => x.id === id)!;
  return { slot: p.slot, kind: p.kind, steps: p.steps, start: buildPuzzleState(p.setup), hero: (p.steps[0].accept[0] as { from: number }).from };
});

/** Stellungen, nachdem die Karte auf dem Brett liegt: Der Held wirkt sofort und Schwarz antwortet, Champion und Evolution ändern erst den Zug. */
export function playCard(i: number): State[] {
  const { slot, start, steps } = ROUNDS[i];
  if (slot !== 'hero') return [start];
  const used = play(start, steps[0].accept[0])!;
  return [used, play(used, steps[0].reply ?? legalActions(used)[0])!];
}

/** Züge, die die Runde lösen: Runde mit Champion jeder Zug der Karte, sonst jeder Zug, der matt setzt. */
export const targets = (i: number, s: State): MoveAction[] =>
  legalActions(s).filter((a): a is MoveAction => (ROUNDS[i].slot === 'champ' ? a.t === 'champ' : a.t === 'move' && play(s, a)?.result?.reason === 'mate'));
