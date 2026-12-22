// Standard-Notation (SAN) für Gambit Ascend: mit Figurinen oder Buchstaben (de/en) für die Anzeige,
// Standard-SAN plus dokumentierte Erweiterung für Fähigkeiten im PGN (docs/PGN.md).
// Rein: liest nur Zustände vor und nach einer Aktion, Schach/Matt und Evolution aus `history` der Engine.
import { castleOf, legalActions, rankOf, sqName, type Action, type Kind, type State } from '../core/chess.ts';
import { formatNotation, type Lang } from './i18n.ts';

export type Notation = 'figurine' | 'de' | 'en';
type Move = Extract<Action, { t: 'move' }>;

export const LETTERS: Record<Notation, Record<Exclude<Kind, 'p'>, string>> = {
  // schwarze Figurinen: anders als ♟ ohne Emoji-Darstellung auf Mobilgeräten
  figurine: { n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' },
  de: { n: 'S', b: 'L', r: 'T', q: 'D', k: 'K' },
  en: { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' },
};

/** Engine-Eintrag der Aktion, die `after` erzeugt hat: liefert Schach/Matt und Evolution. */
function tail(after: State): { suffix: string; evo: boolean } {
  const h = after.history[after.history.length - 1] ?? '';
  return { suffix: /[+#]$/.exec(h)?.[0] ?? '', evo: h.includes('⚡') };
}

/** SAN eines normalen Zugs ohne Schach-Zeichen. */
function moveSan(before: State, a: Move, style: Notation): string {
  const p = before.board[a.from]!;
  if (castleOf(before, a)) return a.to > a.from ? 'O-O' : 'O-O-O';
  // Veteran-Seitenschritt (Evolution): gleiche Reihe, andere Linie. Standard-SAN kennt ihn nicht; „c5“ wäre mehrdeutig
  // mit einem Bauernzug von c4 oder einem zweiten Veteranen, darum immer mit Startfeld (docs/PGN.md). Nie ein Schlag.
  if (p.k === 'p' && rankOf(a.from) === rankOf(a.to)) return sqName(a.from) + '-' + sqName(a.to);
  const ep = p.k === 'p' && a.to === before.ep && (a.from & 7) !== (a.to & 7);
  const took = !!before.board[a.to] || ep;
  const to = sqName(a.to);
  if (p.k === 'p') {
    const promo = a.promo ? '=' + LETTERS[style][a.promo as Exclude<Kind, 'p'>] : '';
    return (took ? sqName(a.from)[0] + 'x' : '') + to + promo;
  }
  // Mehrdeutigkeit: andere gleiche Figuren, die dasselbe Feld erreichen (auch per Evolution)
  const rivals = legalActions(before).filter((x): x is Move =>
    x.t === 'move' && x.to === a.to && x.from !== a.from && before.board[x.from]?.k === p.k);
  let dis = '';
  if (rivals.length) {
    const from = sqName(a.from);
    if (!rivals.some((x) => (x.from & 7) === (a.from & 7))) dis = from[0];
    else if (!rivals.some((x) => rankOf(x.from) === rankOf(a.from))) dis = from[1];
    else dis = from;
  }
  return LETTERS[style][p.k] + dis + (took ? 'x' : '') + to;
}

/** Anzeige einer Aktion: Züge als SAN, Fähigkeiten wie im Verlauf der Engine (übersetzt, mit ★/♚/♛ für die Icons). */
export function displaySan(before: State, a: Action, after: State, style: Notation, lang: Lang): string {
  if (a.t !== 'move') return formatNotation(after.history[after.history.length - 1] ?? '', lang);
  const { suffix, evo } = tail(after);
  return moveSan(before, a, style) + suffix + (evo ? ' ⚡' : '');
}

/** Anzeige-Notation aller Aktionen wie `history` (ohne Aufgabe); `states[i]` ist die Stellung vor `actions[i]`. */
export function sanList(states: State[], actions: Action[], style: Notation, lang: Lang): string[] {
  const out: string[] = [];
  for (let i = 0; i < actions.length && i + 1 < states.length; i++) if (actions[i].t !== 'resign') out.push(displaySan(states[i], actions[i], states[i + 1], style, lang));
  return out;
}

/** PGN-Token einer Aktion: Standard-SAN, `H:` für Helden, `C:` für Champions, `{[%evo]}` bei Evolution (docs/PGN.md). */
export function pgnToken(before: State, a: Action, after: State): string {
  const { suffix, evo } = tail(after);
  let tok: string;
  if (a.t === 'hero') tok = 'H:' + sqName(a.from) + (a.target !== undefined ? '-' + sqName(a.target) : '');
  else if (a.t === 'champ') tok = 'C:' + sqName(a.from) + (before.board[a.to] ? 'x' : '-') + sqName(a.to);
  else if (a.t === 'move') tok = moveSan(before, a, 'en');
  else return '';
  return tok + suffix + (evo ? ' {[%evo]}' : '');
}

/** Nummerierter Zugteil eines PGN ohne Ergebnis. Aufgabe erscheint nur im Ergebnis. */
export function pgnMovetext(states: State[], actions: Action[]): string {
  const parts: string[] = [];
  for (let i = 0; i < actions.length && i + 1 < states.length; i++) {
    const tok = pgnToken(states[i], actions[i], states[i + 1]);
    if (!tok) continue;
    parts.push(i % 2 === 0 ? `${i / 2 + 1}. ${tok}` : tok);
  }
  return parts.join(' ');
}
