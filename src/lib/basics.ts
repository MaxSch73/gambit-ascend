// Grundkurs für Totalanfänger: Lektionen mit Erklärung und interaktiven Aufgaben, nur Grundschach (keine Karten).
// Jede Aufgabe ist ein ganz normales Puzzle (puzzles.ts): Der Spieler zieht, play() prüft über sameAction die Lösung.
// Fortschritt liegt getrennt von den Karten-Rätseln unter BASICS_KEY (lesen/schreiben in progress.ts).
import type { Action, Kind, Loadout } from '../core/chess.ts';
import { parseSq, wrongMove, type LocalizedText, type Puzzle, type PuzzleSetup, type PuzzleStep } from './puzzles.ts';

export const BASICS_KEY = 's27:basics';

export interface BasicsLesson {
  id: string;
  title: LocalizedText;
  intro: LocalizedText;
  /** Die erste Aufgabe zeigt zugleich die Diagramm-Stellung der Lektion. */
  tasks: Puzzle[];
}

const NONE: Loadout = { evo: null, hero: null, champ: null };

/** Stellung aus Text: Großbuchstabe = weiß, klein = schwarz, dann Feld, z. B. "Ke1 Pe2 ke8". Weiß ist am Zug. */
const pos = (s: string, extra: Partial<PuzzleSetup> = {}): PuzzleSetup => ({
  pieces: s.split(' ').map((t) => ({
    sq: parseSq(t.slice(1)),
    c: t[0] === t[0].toUpperCase() ? 'w' : 'b',
    k: t[0].toLowerCase() as Kind,
  })),
  turn: 'w',
  ply: 0,
  loadout: { w: NONE, b: NONE },
  ...extra,
});

/** Zug als "e2e4", mit Umwandlung "e7e8q". */
const mv = (s: string): Action => {
  const from = parseSq(s.slice(0, 2));
  const to = parseSq(s.slice(2, 4));
  return s[4] ? { t: 'move', from, to, promo: s[4] as Kind } : { t: 'move', from, to };
};

/** Aufgabe ohne Kartenbezug (generic blendet die Kartenbox aus; slot/kind sind nur Platzhalter). */

const task = (
  id: string,
  title: LocalizedText,
  prompt: LocalizedText,
  hint: LocalizedText,
  success: LocalizedText,
  setup: PuzzleSetup,
  accept: string[],
  wrong: NonNullable<PuzzleStep['wrong']> = [],
): Puzzle => ({
  id,
  slot: 'evo',
  kind: 'p',
  title,
  prompt,
  hint,
  success,
  setup,
  steps: [{ accept: accept.map(mv), ...(wrong.length ? { wrong } : {}) }],
  generic: true,
});

const LESSONS: BasicsLesson[] = [
  {
    id: 'pieces',
    title: { de: 'Wie sich die Figuren bewegen', en: 'How the pieces move' },
    intro: {
      de: 'Jede Figur zieht anders. Der Bauer geht geradeaus, der Springer hüpft im L, der Läufer läuft diagonal, der Turm gerade, die Dame beides und der König nur ein Feld. Probier jede Figur kurz aus.',
      en: 'Every piece moves differently. The pawn goes straight ahead, the knight hops in an L, the bishop runs diagonally, the rook in straight lines, the queen both ways and the king just one square. Try each piece.',
    },
    tasks: [
      task(
        'pawn',
        { de: 'Der Bauer', en: 'The pawn' },
        { de: 'Ein Bauer geht geradeaus. Aus der Grundstellung darf er einmal zwei Felder ziehen: Bring ihn nach e4.', en: 'A pawn moves straight ahead. From its start square it may move two squares once: take it to e4.' },
        { de: 'Der Bauer steht auf e2 und zieht gerade nach oben.', en: 'The pawn is on e2 and moves straight up.' },
        { de: 'Richtig. Bauern ziehen nur vorwärts und schlagen schräg.', en: 'Correct. Pawns only move forward and capture diagonally.' },
        pos('Kg1 Pe2 ke8'),
        ['e2e4'],
        [
          wrongMove(mv('e2e3'), 'Ein Feld ist erlaubt, aber nicht das Ziel: Aus der Grundstellung darf der Bauer zwei Felder ziehen, also nach e4.', 'One square is allowed, but it is not the goal: from its start square the pawn may move two squares, to e4.'),
          wrongMove(mv('g1g2'), 'Das ist ein Zug mit dem König. Die Aufgabe verlangt den Bauern auf e2.', 'That moves the king. The task needs the pawn on e2.'),
        ],
      ),
      task(
        'knight',
        { de: 'Der Springer', en: 'The knight' },
        { de: 'Der Springer zieht zwei Felder in eine Richtung und eins zur Seite. Bring ihn nach f3.', en: 'The knight moves two squares one way and one to the side. Take it to f3.' },
        { de: 'Von g1: ein Feld nach links, zwei nach oben.', en: 'From g1: one square left, two up.' },
        { de: 'Richtig. Der Springer ist die einzige Figur, die über andere springt.', en: 'Correct. The knight is the only piece that jumps over others.' },
        pos('Ke1 Ng1 ke8'),
        ['g1f3'],
        [
          wrongMove(mv('g1h3'), 'Auch h3 ist ein Springersprung, aber das Ziel ist f3: ein Feld nach links, zwei nach oben.', 'h3 is a knight jump too, but the goal is f3: one square left, two up.'),
          wrongMove(mv('e1e2'), 'Das ist ein Zug mit dem König. Bewege den Springer auf g1.', 'That moves the king. Move the knight on g1.'),
        ],
      ),
      task(
        'bishop',
        { de: 'Der Läufer', en: 'The bishop' },
        { de: 'Der Läufer zieht beliebig weit diagonal. Bring ihn nach h6.', en: 'The bishop moves any distance diagonally. Take it to h6.' },
        { de: 'Von c1 geht es schräg nach oben rechts: d2, e3, f4, g5, h6.', en: 'From c1 go up and to the right: d2, e3, f4, g5, h6.' },
        { de: 'Richtig. Ein Läufer bleibt immer auf Feldern einer Farbe.', en: 'Correct. A bishop always stays on squares of one colour.' },
        pos('Ke1 Bc1 ke8'),
        ['c1h6'],
        [
          wrongMove(mv('c1g5'), 'Die Richtung stimmt, aber g5 ist ein Feld zu kurz: Das Ziel h6 liegt am Ende der Diagonale.', 'The direction is right, but g5 is one square short: the goal h6 is at the end of the diagonal.'),
          wrongMove(mv('e1e2'), 'Das ist ein Zug mit dem König. Bewege den Läufer auf c1.', 'That moves the king. Move the bishop on c1.'),
        ],
      ),
      task(
        'rook',
        { de: 'Der Turm', en: 'The rook' },
        { de: 'Der Turm zieht beliebig weit gerade, waagerecht oder senkrecht. Bring ihn nach a5.', en: 'The rook moves any distance in a straight line, sideways or up and down. Take it to a5.' },
        { de: 'Von a1 gerade nach oben.', en: 'From a1 straight up.' },
        { de: 'Richtig. Der Turm läuft nie schräg.', en: 'Correct. The rook never moves diagonally.' },
        pos('Ke1 Ra1 ke8'),
        ['a1a5'],
        [
          wrongMove(mv('a1a4'), 'Die Richtung stimmt, aber a4 ist ein Feld zu kurz: Das Ziel ist a5.', 'The direction is right, but a4 is one square short: the goal is a5.'),
          wrongMove(mv('a1b1'), 'Waagerecht darf der Turm auch, aber das Ziel a5 liegt senkrecht über ihm.', 'The rook may move sideways too, but the goal a5 is straight above it.'),
        ],
      ),
      task(
        'queen',
        { de: 'Die Dame', en: 'The queen' },
        { de: 'Die Dame darf wie Turm und Läufer ziehen. Bring sie nach h5.', en: 'The queen may move like a rook and a bishop. Take her to h5.' },
        { de: 'Von d1 diagonal: e2, f3, g4, h5.', en: 'From d1 diagonally: e2, f3, g4, h5.' },
        { de: 'Richtig. Die Dame ist die stärkste Figur.', en: 'Correct. The queen is the strongest piece.' },
        pos('Ke1 Qd1 ke8'),
        ['d1h5'],
        [
          wrongMove(mv('d1d5'), 'Gerade nach oben darf die Dame auch, aber h5 liegt diagonal: e2, f3, g4, h5.', 'The queen may go straight up too, but h5 is on the diagonal: e2, f3, g4, h5.'),
          wrongMove(mv('d1g4'), 'Die Richtung stimmt, aber g4 ist ein Feld zu kurz: Das Ziel ist h5.', 'The direction is right, but g4 is one square short: the goal is h5.'),
        ],
      ),
      task(
        'king',
        { de: 'Der König', en: 'The king' },
        { de: 'Der König zieht ein Feld in jede Richtung. Geh nach d5.', en: 'The king moves one square in any direction. Go to d5.' },
        { de: 'Von e4 ein Feld schräg nach oben links.', en: 'From e4 one square up and to the left.' },
        { de: 'Richtig. Den König musst du schützen: Wird er matt, ist die Partie verloren.', en: 'Correct. You must protect your king: if it is mated, the game is lost.' },
        pos('Ke4 kh8'),
        ['e4d5'],
        [
          wrongMove(mv('e4d4'), 'd4 ist erlaubt, aber nicht das Ziel: Der König soll ein Feld schräg nach oben links ziehen, nicht zur Seite.', 'd4 is allowed but not the goal: the king should move one square diagonally up and to the left, not sideways.'),
          wrongMove(mv('e4e5'), 'Ein Feld gerade nach oben darf der König auch, aber das Ziel d5 liegt schräg nach oben links.', 'The king may go one square straight up too, but the goal d5 is diagonally up and to the left.'),
        ],
      ),
    ],
  },
  {
    id: 'capture',
    title: { de: 'Schlagen', en: 'Capturing' },
    intro: {
      de: 'Zieht eine Figur auf ein Feld mit einer gegnerischen Figur, schlägt sie diese und nimmt ihren Platz ein. Die geschlagene Figur ist aus dem Spiel. Eigene Figuren darfst du nicht schlagen.',
      en: 'If a piece moves onto a square with an enemy piece, it captures it and takes its place. The captured piece is out of the game. You can never capture your own pieces.',
    },
    tasks: [
      task(
        'rook',
        { de: 'Figur schlagen', en: 'Capture a piece' },
        { de: 'Schlag den schwarzen Läufer mit deinem Turm.', en: 'Capture the black bishop with your rook.' },
        { de: 'Der Läufer steht auf d6, dein Turm auf d1: dieselbe Linie.', en: 'The bishop is on d6 and your rook on d1: the same file.' },
        { de: 'Richtig. Der Turm nimmt den Platz des Läufers ein.', en: 'Correct. The rook takes the bishop’s square.' },
        pos('Kg1 Rd1 kg8 bd6'),
        ['d1d6'],
        [
          wrongMove(mv('d1d5'), 'Du stehst direkt vor dem Läufer, hast ihn aber nicht geschlagen. Geschlagen wird nur durch einen Zug auf sein Feld d6.', 'You stop right in front of the bishop without capturing it. You only capture by moving onto its square, d6.'),
          wrongMove(mv('d1d3'), 'Das ist ein normaler Turmzug ohne Schlag. Schlagen heißt: auf das Feld des Läufers ziehen, also d6.', 'That is an ordinary rook move without a capture. To capture, move onto the bishop’s square, d6.'),
        ],
      ),
      task(
        'pawn',
        { de: 'Der Bauer schlägt schräg', en: 'Pawns capture diagonally' },
        { de: 'Ein Bauer schlägt anders, als er zieht: ein Feld schräg nach vorn. Schlag mit dem Bauern auf e4 einen schwarzen Bauern.', en: 'A pawn captures differently from how it moves: one square diagonally forward. Capture a black pawn with your pawn on e4.' },
        { de: 'Der Bauer auf e5 steht direkt vor deinem. Geradeaus geht es nicht, aber schräg nach d5.', en: 'The pawn on e5 is right in front of yours. Straight ahead is blocked, but d5 is diagonal.' },
        { de: 'Richtig. Geradeaus blockiert ein Bauer den anderen, schlagen geht nur schräg.', en: 'Correct. Straight ahead pawns block each other; capturing only works diagonally.' },
        pos('Kg1 Pe4 ke8 pd5 pe5'),
        ['e4d5'],
        [
          wrongMove(mv('g1g2'), 'Das ist ein Zug mit dem König. Schlag mit dem Bauern auf e4: schräg nach d5.', 'That moves the king. Capture with the pawn on e4: diagonally to d5.'),
          wrongMove(mv('g1f2'), 'Das ist ein Zug mit dem König. Schlag mit dem Bauern auf e4: schräg nach d5.', 'That moves the king. Capture with the pawn on e4: diagonally to d5.'),
        ],
      ),
    ],
  },
  {
    id: 'check',
    title: { de: 'Schach und Ausweg', en: 'Check and escape' },
    intro: {
      de: 'Greift eine Figur den gegnerischen König an, heißt das Schach. Wer im Schach steht, muss es sofort beenden: den König wegziehen, den Angriff blockieren oder die angreifende Figur schlagen.',
      en: 'When a piece attacks the enemy king, that is check. A player in check must end it at once: move the king away, block the attack, or capture the attacking piece.',
    },
    tasks: [
      task(
        'give',
        { de: 'Schach geben', en: 'Give check' },
        { de: 'Gib dem schwarzen König Schach.', en: 'Give the black king check.' },
        { de: 'Dein Turm greift entlang einer Linie an, die zum König führt: die e-Linie oder die 8. Reihe.', en: 'Your rook attacks along a line leading to the king: the e-file or the 8th rank.' },
        { de: 'Richtig. Der König ist angegriffen und muss reagieren.', en: 'Correct. The king is attacked and has to respond.' },
        pos('Kg1 Ra1 ke8'),
        ['a1a8', 'a1e1'],
        [
          wrongMove(mv('a1a7'), 'Auf a7 greift der Turm die 7. Reihe an, der König steht aber auf e8. Dein Turm muss auf die e-Linie oder die 8. Reihe.', 'On a7 the rook attacks the 7th rank, but the king is on e8. Your rook must reach the e-file or the 8th rank.'),
          wrongMove(mv('a1d1'), 'Der Turm auf d1 steht weder auf der e-Linie noch auf der 8. Reihe, er greift den König nicht an.', 'A rook on d1 is neither on the e-file nor on the 8th rank, so it does not attack the king.'),
        ],
      ),
      task(
        'escape',
        { de: 'Dem Schach ausweichen', en: 'Step out of check' },
        { de: 'Dein König steht im Schach des schwarzen Turms. Zieh ihn auf ein Feld, das der Turm nicht angreift.', en: 'Your king is in check from the black rook. Move it to a square the rook does not attack.' },
        { de: 'Der Turm greift die ganze e-Linie an. Geh auf die d- oder f-Linie.', en: 'The rook attacks the whole e-file. Step to the d-file or the f-file.' },
        { de: 'Richtig. Der König darf nie auf ein angegriffenes Feld ziehen.', en: 'Correct. A king may never move onto an attacked square.' },
        pos('Ke1 kh8 re8'),
        ['e1d1', 'e1f1', 'e1d2', 'e1f2'],
      ),
      task(
        'block',
        { de: 'Schach abblocken', en: 'Block the check' },
        { de: 'Der schwarze Turm gibt Schach, und dein König kann nirgends hin. Stell eine Figur dazwischen.', en: 'The black rook gives check and your king has nowhere to go. Put a piece in between.' },
        { de: 'Dein Turm auf c2 kann auf die 1. Reihe ziehen.', en: 'Your rook on c2 can move onto the 1st rank.' },
        { de: 'Richtig. Dazwischenstellen rettet den König, wenn er nicht fliehen kann.', en: 'Correct. Blocking saves the king when it cannot flee.' },
        pos('Kg1 Pf2 Pg2 Ph2 Rc2 ke8 ra1'),
        ['c2c1'],
      ),
    ],
  },
  {
    id: 'mate',
    title: { de: 'Schachmatt', en: 'Checkmate' },
    intro: {
      de: 'Schachmatt heißt: Der König steht im Schach und kann dem nicht mehr entkommen, weder durch Wegziehen noch durch Blocken oder Schlagen. Wer den König mattsetzt, gewinnt die Partie.',
      en: 'Checkmate means the king is in check and cannot escape it, neither by moving away, blocking nor capturing. Whoever checkmates the king wins the game.',
    },
    tasks: [
      task(
        'backrank',
        { de: 'Das Grundreihenmatt', en: 'The back-rank mate' },
        { de: 'Der schwarze König ist von seinen eigenen Bauern eingemauert. Setz ihn mit dem Turm matt.', en: 'The black king is walled in by its own pawns. Checkmate it with your rook.' },
        { de: 'Zieh den Turm auf die 8. Reihe.', en: 'Move the rook to the 8th rank.' },
        { de: 'Matt. Die eigenen Bauern nehmen dem König alle Fluchtfelder.', en: 'Checkmate. The king’s own pawns take away all its escape squares.' },
        pos('Kg1 Pf2 Pg2 Ph2 Ra1 kg8 pf7 pg7 ph7'),
        ['a1a8'],
        [
          wrongMove(mv('a1a7'), 'Auf a7 gibt der Turm kein Schach, der König hat noch Fluchtfelder. Matt gibt nur die 8. Reihe.', 'On a7 the rook gives no check and the king still has squares. Only the 8th rank gives mate.'),
          wrongMove(mv('a1c1'), 'Der Turm auf c1 bedroht den König nicht. Zieh ihn auf die 8. Reihe.', 'A rook on c1 does not threaten the king. Move it to the 8th rank.'),
        ],
      ),
      task(
        'queen',
        { de: 'Matt mit der Dame', en: 'Mate with the queen' },
        { de: 'Dein König deckt zwei Fluchtfelder. Setz mit der Dame matt.', en: 'Your king covers two escape squares. Checkmate with the queen.' },
        { de: 'Die Dame muss auf die h-Linie ziehen und auch h7 sichern.', en: 'The queen must go to the h-file, which also covers h7.' },
        { de: 'Matt. König und Dame zusammen sind unschlagbar.', en: 'Checkmate. King and queen together are unbeatable.' },
        pos('Kf7 Qe6 kh8'),
        ['e6h6', 'e6h3'],
        [
          wrongMove(mv('e6g6'), 'Das wäre Patt: Der König hätte keinen Zug mehr, stünde aber nicht im Schach. Matt gibt die Dame auf der h-Linie.', 'That would be stalemate: the king would have no move but would not be in check. Mate comes from the queen on the h-file.'),
          wrongMove(mv('e6e8'), 'Auf e8 gibt die Dame Schach, aber der König entkommt nach h7. Das ist noch kein Matt.', 'On e8 the queen gives check, but the king escapes to h7. That is not mate yet.'),
        ],
      ),
    ],
  },
  {
    id: 'stalemate',
    title: { de: 'Patt', en: 'Stalemate' },
    intro: {
      de: 'Patt ist das Gegenteil von Matt: Der Spieler am Zug steht nicht im Schach, hat aber keinen erlaubten Zug. Dann endet die Partie sofort unentschieden. Vorsicht, wenn du klar vorn liegst.',
      en: 'Stalemate is the opposite of mate: the player to move is not in check but has no legal move. The game ends at once in a draw. Be careful when you are clearly ahead.',
    },
    tasks: [
      task(
        'trap',
        { de: 'Patt vermeiden', en: 'Avoid stalemate' },
        { de: 'Setz matt, aber nimm dich in Acht: Ein Damenzug würde den schwarzen König ohne Zug und ohne Schach zurücklassen, also Patt.', en: 'Give mate, but beware: one queen move would leave the black king with no move and no check, which is stalemate.' },
        { de: 'Dame nach g6 wäre Patt. Das Matt gibt die Dame auf der h-Linie.', en: 'Queen to g6 would be stalemate. The mate is the queen on the h-file.' },
        { de: 'Matt statt Patt. Prüf immer: Gebe ich Schach?', en: 'Mate instead of stalemate. Always check: am I giving check?' },
        pos('Kf7 Qe6 kh8'),
        ['e6h6', 'e6h3'],
        [
          wrongMove(mv('e6g6'), 'Genau diese Falle ist gemeint: Auf g6 wäre es Patt, der König hätte keinen Zug und stünde nicht im Schach.', 'This is the trap: on g6 it would be stalemate, the king would have no move and not be in check.'),
          wrongMove(mv('e6e8'), 'Auf e8 gibt die Dame Schach, aber der König entkommt nach h7. Das ist noch kein Matt.', 'On e8 the queen gives check, but the king escapes to h7. That is not mate yet.'),
        ],
      ),
    ],
  },
  {
    id: 'castle',
    title: { de: 'Rochade', en: 'Castling' },
    intro: {
      de: 'Bei der Rochade zieht der König zwei Felder zum Turm, und der Turm springt auf die andere Seite des Königs. Das geht nur, wenn beide noch nie gezogen haben, kein Feld dazwischen besetzt ist und der König nicht im Schach steht oder durch ein angegriffenes Feld zieht.',
      en: 'In castling the king moves two squares toward a rook and the rook jumps to the other side of the king. It only works if neither has moved yet, no piece is in between, and the king is not in check or passing through an attacked square.',
    },
    tasks: [
      task(
        'short',
        { de: 'Kurze Rochade', en: 'Short castling' },
        { de: 'Rochiere kurz: der König zum Turm auf h1.', en: 'Castle short: the king toward the rook on h1.' },
        { de: 'Zieh den König von e1 zwei Felder nach rechts, nach g1.', en: 'Move the king two squares right from e1, to g1.' },
        { de: 'Richtig. Der König steht sicher, der Turm ist im Spiel.', en: 'Correct. The king is safe and the rook is in play.' },
        pos('Ke1 Ra1 Rh1 ke8', { castle: { w: { k: true, q: true }, b: { k: false, q: false } } }),
        ['e1g1'],
        [
          wrongMove(mv('e1f1'), 'Der König zieht nur ein Feld. Bei der Rochade zieht er zwei Felder, nach g1.', 'The king moves just one square. In castling it moves two squares, to g1.'),
          wrongMove(mv('h1g1'), 'Das ist nur ein Turmzug. Die Rochade beginnt mit dem König: zwei Felder nach g1.', 'That is just a rook move. Castling starts with the king: two squares to g1.'),
        ],
      ),
      task(
        'long',
        { de: 'Lange Rochade', en: 'Long castling' },
        { de: 'Rochiere jetzt lang: der König zum Turm auf a1.', en: 'Now castle long: the king toward the rook on a1.' },
        { de: 'Zieh den König von e1 zwei Felder nach links, nach c1.', en: 'Move the king two squares left from e1, to c1.' },
        { de: 'Richtig. Auch hier zieht der König zwei Felder und der Turm daneben.', en: 'Correct. Again the king moves two squares and the rook lands next to it.' },
        pos('Ke1 Ra1 ke8', { castle: { w: { k: false, q: true }, b: { k: false, q: false } } }),
        ['e1c1'],
        [
          wrongMove(mv('e1d1'), 'Der König zieht nur ein Feld. Bei der Rochade zieht er zwei Felder, nach c1.', 'The king moves just one square. In castling it moves two squares, to c1.'),
          wrongMove(mv('a1d1'), 'Das ist nur ein Turmzug. Die Rochade beginnt mit dem König: zwei Felder nach c1.', 'That is just a rook move. Castling starts with the king: two squares to c1.'),
        ],
      ),
    ],
  },
  {
    id: 'enpassant',
    title: { de: 'En passant', en: 'En passant' },
    intro: {
      de: 'Zieht ein Bauer zwei Felder und landet neben einem gegnerischen Bauern, darf dieser ihn im nächsten Zug schlagen, als hätte er nur ein Feld gezogen. Das gilt nur sofort, danach nie wieder.',
      en: 'If a pawn moves two squares and lands next to an enemy pawn, that pawn may capture it on the very next move as if it had moved only one square. This works only immediately, never later.',
    },
    tasks: [
      task(
        'capture',
        { de: 'Im Vorbeigehen schlagen', en: 'Capture in passing' },
        { de: 'Schwarz hat eben d7-d5 gezogen, direkt neben deinen Bauern. Schlag ihn en passant.', en: 'Black has just played d7-d5, right next to your pawn. Capture it en passant.' },
        { de: 'Zieh auf das Feld, über das der Bauer gesprungen ist: d6.', en: 'Move to the square the pawn jumped over: d6.' },
        { de: 'Richtig. Dein Bauer landet auf d6, der schwarze Bauer auf d5 verschwindet.', en: 'Correct. Your pawn lands on d6 and the black pawn on d5 disappears.' },
        pos('Kg1 Pe5 ke8 pd5', { ep: parseSq('d6') }),
        ['e5d6'],
        [
          wrongMove(mv('e5e6'), 'Geradeaus zieht der Bauer ohne zu schlagen. En passant geht schräg, auf das Feld d6 hinter dem schwarzen Bauern.', 'Straight ahead the pawn just moves. En passant goes diagonally, onto d6 behind the black pawn.'),
          wrongMove(mv('g1g2'), 'Das ist ein Zug mit dem König. Schlag mit dem Bauern auf e5 en passant nach d6, und zwar sofort.', 'That moves the king. Capture en passant with the pawn on e5, to d6, and do it right now.'),
        ],
      ),
    ],
  },
  {
    id: 'promotion',
    title: { de: 'Umwandlung', en: 'Promotion' },
    intro: {
      de: 'Erreicht ein Bauer die letzte Reihe, wird er zur Dame, zum Turm, Läufer oder Springer deiner Wahl. Meist ist die Dame am besten, manchmal ist ein Springer klüger.',
      en: 'When a pawn reaches the last rank, it becomes a queen, rook, bishop or knight of your choice. Usually the queen is best, sometimes a knight is smarter.',
    },
    tasks: [
      task(
        'queen',
        { de: 'Zur Dame umwandeln', en: 'Promote to a queen' },
        { de: 'Dein Bauer ist an der letzten Reihe angekommen. Wandle ihn in eine Dame um.', en: 'Your pawn has reached the last rank. Promote it to a queen.' },
        { de: 'Zieh den Bauern nach a8 und wähle die Dame.', en: 'Move the pawn to a8 and choose the queen.' },
        { de: 'Richtig. Aus einem Bauern wurde die stärkste Figur.', en: 'Correct. A pawn became the strongest piece.' },
        pos('Kg1 Pa7 kh6'),
        ['a7a8q'],
        [
          wrongMove(mv('a7a8r'), 'Das ist zwar eine Umwandlung, aber in einen Turm. Gesucht ist die Dame.', 'That is a promotion, but to a rook. The task asks for the queen.'),
          wrongMove(mv('a7a8n'), 'Das ist zwar eine Umwandlung, aber in einen Springer. Gesucht ist die Dame.', 'That is a promotion, but to a knight. The task asks for the queen.'),
        ],
      ),
      task(
        'knight',
        { de: 'Zum Springer umwandeln', en: 'Promote to a knight' },
        { de: 'Wandle so um, dass du dem König auf g7 Schach gibst. Die Dame würde das nicht schaffen.', en: 'Promote so that you give check to the king on g7. A queen would not manage that.' },
        { de: 'Ein Springer auf e8 greift g7 an.', en: 'A knight on e8 attacks g7.' },
        { de: 'Richtig. Manchmal ist der Springer die bessere Wahl.', en: 'Correct. Sometimes the knight is the better choice.' },
        pos('Ka1 Pe7 kg7'),
        ['e7e8n'],
        [
          wrongMove(mv('e7e8q'), 'Die Dame auf e8 gibt kein Schach: Sie greift g7 nicht an. Nur ein Springer auf e8 tut das.', 'A queen on e8 gives no check: it does not attack g7. Only a knight on e8 does.'),
          wrongMove(mv('e7e8r'), 'Der Turm auf e8 gibt kein Schach: Er greift g7 nicht an. Nur ein Springer auf e8 tut das.', 'A rook on e8 gives no check: it does not attack g7. Only a knight on e8 does.'),
        ],
      ),
    ],
  },
];

/** Aufgaben-IDs werden hier mit Lektion präfixiert (basics-<lektion>-<aufgabe>), damit sie nie mit Karten-Rätseln kollidieren. */
export const BASICS: readonly BasicsLesson[] = LESSONS.map((l) => ({
  ...l,
  tasks: l.tasks.map((t) => ({ ...t, id: `basics-${l.id}-${t.id}` })),
}));

export const BASICS_TASKS: readonly Puzzle[] = BASICS.flatMap((l) => l.tasks);

/** Lektion, zu der eine Aufgabe gehört. */
export const lessonOf = (id: string): BasicsLesson | undefined => BASICS.find((l) => l.tasks.some((t) => t.id === id));
