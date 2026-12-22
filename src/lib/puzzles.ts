// Handgefertigte Taktik-Puzzles: zuerst eines pro Karte, danach weitere Motive und Kartenkombinationen.
// Abgestimmt auf die ausbalancierten Gambit-Ascend-Regeln (ohne DOM, rein und deterministisch).
import {
  play,
  sameAction,
  sanitizeLoadout,
  type Action,
  type Color,
  type Kind,
  type Loadout,
  type Piece,
  type State,
  type Timed,
} from '../core/chess.ts';

export type CardSlot = 'evo' | 'hero' | 'champ';

export interface LocalizedText {
  de: string;
  en: string;
}

export interface PuzzlePiece {
  sq: number;
  c: Color;
  k: Kind;
  charge?: number;
  visited?: number[];
}

export interface PuzzleSetup {
  pieces: PuzzlePiece[];
  turn: Color;
  ply: number;
  loadout: Record<Color, Loadout>;
  castle?: State['castle'];
  ep?: number;
  heroUsed?: Record<Color, boolean>;
  champReady?: Record<Color, number>;
  queenLimit?: Record<Color, number>;
  shield?: Timed[];
  frozen?: Timed[];
}

export interface PuzzleStep {
  accept: Action[];
  reply?: Action;
  /** Naheliegende Fehlzüge mit Grund (optional): Aktion und zweisprachige Erklärung, warum sie hier nicht passt. */
  wrong?: { action: Action; why: LocalizedText }[];
}

export interface Puzzle {
  id: string;
  slot: CardSlot;
  kind: Kind;
  title: LocalizedText;
  prompt: LocalizedText;
  hint: LocalizedText;
  success: LocalizedText;
  setup: PuzzleSetup;
  steps: PuzzleStep[];
  /** Generiertes Rätsel ohne Kartenbezug: Kartenbox ausblenden. */
  generic?: boolean;
}

const NONE: Loadout = { evo: null, hero: null, champ: null };

/** Wandelt algebraische Feldnamen („e5“) in Brettindizes (0..63, a1=0, h8=63) um. */
export function parseSq(name: string): number {
  const file = name.charCodeAt(0) - 97;
  const rank = Number(name[1]) - 1;
  if (name.length !== 2 || file < 0 || file > 7 || rank < 0 || rank > 7) {
    throw new Error(`Invalid square: ${name}`);
  }
  return rank * 8 + file;
}

const sq = parseSq;

const mv = (from: string, to: string, promo?: Kind): Action =>
  promo ? { t: 'move', from: sq(from), to: sq(to), promo } : { t: 'move', from: sq(from), to: sq(to) };
const hero = (from: string, target?: string): Action =>
  target !== undefined ? { t: 'hero', from: sq(from), target: sq(target) } : { t: 'hero', from: sq(from) };
const champ = (from: string, to: string): Action => ({ t: 'champ', from: sq(from), to: sq(to) });
/** Fehlzug mit Grund (de, en); von den Karten-Rätseln hier und vom Grundkurs (basics.ts) genutzt. */
export const wrongMove = (action: Action, de: string, en: string): NonNullable<PuzzleStep['wrong']>[number] => ({ action, why: { de, en } });

/** Alle Puzzles: erst eines pro Karte (4 Evolutionen, 4 Helden, 2 Champions), dann weitere Motive. */
export const PUZZLES: readonly Puzzle[] = [
  // ==================== EVOLUTIONEN ====================
  {
    id: 'veteran',
    slot: 'evo',
    kind: 'p',
    title: {
      de: 'Veteran: Der Seitenschritt',
      en: 'Veteran: The Sidestep',
    },
    prompt: {
      de: 'Dein Bauer auf e5 kommt nicht weiter, vor ihm steht ein schwarzer Turm. Greif mit einem Seitenschritt des Veterans zwei Figuren auf einmal an.',
      en: 'Your pawn on e5 is stuck behind Black’s Rook. Use the Veteran’s sideways step to attack two pieces at once.',
    },
    hint: {
      de: 'Ein Bauer schlägt schräg nach vorn. Von d5 aus trifft er den Springer c6 und den Turm e6, und dein Turm d1 deckt ihn.',
      en: 'A pawn captures diagonally forward. From d5 it hits the Knight on c6 and the Rook on e6, and your Rook on d1 covers it.',
    },
    success: {
      de: 'Gabel. Nach e5-d5 kann Schwarz nicht beide Figuren retten, und du gewinnst Material.',
      en: 'Fork. After e5-d5 Black can’t save both pieces, and you win material.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('d1'), c: 'w', k: 'r' },
        { sq: sq('c1'), c: 'w', k: 'r' },
        { sq: sq('e5'), c: 'w', k: 'p', charge: 2 },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'k' },
        { sq: sq('e6'), c: 'b', k: 'r' },
        { sq: sq('c6'), c: 'b', k: 'n' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g6'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 24,
      loadout: { w: { evo: 'p', hero: null, champ: null }, b: NONE },
    },
    steps: [{
      accept: [mv('e5', 'd5')],
      wrong: [
        wrongMove(mv('e5', 'f5'), 'Auf f5 schlägt der schwarze Bauer g6 deinen Bauern: g6×f5. Der andere Seitenschritt greift zwei Figuren an.', 'On f5 Black’s g6 pawn captures yours: g6×f5. The other sidestep attacks two pieces.'),
        wrongMove(mv('c1', 'c6'), 'Turm×Springer wird zurückgeschlagen: Te6×c6. Du tauschst einen Turm gegen einen Springer.', 'Rook takes Knight is recaptured: Re6×c6. You trade a Rook for a Knight.'),
      ],
    }],
  },
  {
    id: 'wild-leap',
    slot: 'evo',
    kind: 'n',
    title: {
      de: 'Wilder Sprung: Die Kamel-Gabel',
      en: 'Wild Leap: The Camel Fork',
    },
    prompt: {
      de: 'Die schwarze Dame greift deinen Springer auf c5 an. Antworte mit dem langen Kamelsprung (3+1) und gewinne die Dame.',
      en: 'Black’s Queen attacks your Knight on c5. Answer with the long camel leap (3+1) and win the Queen.',
    },
    hint: {
      de: 'Von c5 erreicht der Springer mit dem Kamelsprung f6 (3 nach rechts, 1 nach oben). Dort greift er König g8 und Dame d5 zugleich an.',
      en: 'From c5 the camel leap reaches f6 (3 right, 1 up). From there the Knight attacks the King on g8 and the Queen on d5.',
    },
    success: {
      de: 'Richtig. Sc5-f6+ gabelt König und Dame, danach holt Sf6×d5 die Dame.',
      en: 'Correct. Nc5-f6+ forks King and Queen, then Nf6×d5 takes the Queen.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('c5'), c: 'w', k: 'n', charge: 4 },
        { sq: sq('f2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('d5'), c: 'b', k: 'q' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g6'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 22,
      loadout: { w: { evo: 'n', hero: null, champ: null }, b: NONE },
    },
    steps: [
      {
        accept: [mv('c5', 'f6')],
        reply: mv('g8', 'h8'),
        wrong: [
          wrongMove(mv('c5', 'd7'), 'Sd7 gibt zwar Schach, steht aber auf der d-Linie der schwarzen Dame: Dd5×d7 holt den Springer.', 'Nd7 does give check, but it stands on the d-file of Black’s Queen: Qd5×d7 takes the Knight.'),
          wrongMove(mv('c5', 'e4'), 'Auf e4 schlägt die Dame d5 den Springer. Ohne den Kamelsprung und seine Gabel ist er dort verloren.', 'On e4 the Queen on d5 takes the Knight. Without the camel leap and its fork it is simply lost there.'),
        ],
      },
      { accept: [mv('f6', 'd5')] },
    ],
  },
  {
    id: 'colorchanger',
    slot: 'evo',
    kind: 'b',
    title: {
      de: 'Farbwechsler: Die Gabel auf Hell',
      en: 'Colorchanger: The Light-Square Fork',
    },
    prompt: {
      de: 'Dein Läufer auf e5 steht auf einem dunklen Feld, König g8 und Turm a8 stehen auf hellen. Wechsle die Feldfarbe und gewinne den Turm.',
      en: 'Your Bishop on e5 is on a dark square, while Black’s King on g8 and Rook on a8 are on light squares. Switch colors and win the Rook.',
    },
    hint: {
      de: 'Ein gerader Schritt auf das freie helle Feld d5 gibt Schach auf g8 und greift zugleich Ta8 an.',
      en: 'One straight step to the empty light square d5 checks the King on g8 and attacks the Rook on a8.',
    },
    success: {
      de: 'Richtig. Le5-d5+ wechselt auf ein helles Feld, gabelt König und Turm und gewinnt danach Ta8.',
      en: 'Correct. Be5-d5+ steps to a light square, forks King and Rook, and then wins Ra8.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e5'), c: 'w', k: 'b', charge: 2 },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a8'), c: 'b', k: 'r' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 26,
      loadout: { w: { evo: 'b', hero: null, champ: null }, b: NONE },
    },
    steps: [
      {
        accept: [mv('e5', 'd5')],
        reply: mv('g8', 'h8'),
        wrong: [
          wrongMove(mv('e5', 'g7'), 'Auf g7 steht der Läufer vor dem König: Kg8×g7 schlägt ihn, denn nichts deckt das Feld.', 'On g7 the Bishop stands next to the King: Kg8×g7 takes it, nothing covers the square.'),
          wrongMove(mv('e5', 'e6'), 'e6 ist hell und gibt Schach, aber der Läufer greift Ta8 von dort nicht an. Schwarz weicht aus, und du gewinnst nichts.', 'e6 is light and gives check, but from there the Bishop doesn’t attack Ra8. Black steps aside and you win nothing.'),
        ],
      },
      { accept: [mv('d5', 'a8')] },
    ],
  },
  {
    id: 'battering-ram',
    slot: 'evo',
    kind: 'r',
    title: {
      de: 'Rammbock: Durch den eigenen Bauern',
      en: 'Battering Ram: Through Your Own Pawn',
    },
    prompt: {
      de: 'Dein eigener Bauer auf e5 sperrt die e-Linie, aber dein Turm hat den Rammbock schon freigeschaltet. Setz in einem Zug matt.',
      en: 'Your own pawn on e5 blocks the e-file, but your Rook has already unlocked Battering Ram. Mate in one.',
    },
    hint: {
      de: 'Der Turm darf über genau eine eigene Figur ziehen: Te1 zieht über e5 hinweg direkt nach e8.',
      en: 'The Rook may move over exactly one of your own pieces: Re1 goes over e5 straight to e8.',
    },
    success: {
      de: 'Grundreihenmatt. Te1-e8# zieht über den eigenen Bauern, und der schwarze König hat kein Feld mehr.',
      en: 'Back-rank mate. Re1-e8# passes over your own pawn, and Black’s King has no square left.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e1'), c: 'w', k: 'r', charge: 3 },
        { sq: sq('e5'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('b2'), c: 'b', k: 'r' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 20,
      loadout: { w: { evo: 'r', hero: null, champ: null }, b: NONE },
    },
    steps: [{
      accept: [mv('e1', 'e8')],
      wrong: [
        wrongMove(mv('e1', 'e7'), 'Te7 steht auf der 7. Reihe, nicht auf der 8.: Das ist kein Matt, der schwarze König hat noch Züge.', 'Re7 is on the 7th rank, not the 8th: that isn’t mate, Black’s King still has moves.'),
        wrongMove(mv('e5', 'e6'), 'Der Bauernzug kostet einen Zug, und Schwarz antwortet z. B. mit Tb2×g2+. Matt gibt es sofort mit Te1-e8, über den eigenen Bauern hinweg.', 'The pawn move costs a tempo, and Black can answer with Rb2×g2+. Mate is available right now with Re1-e8, over your own pawn.'),
      ],
    }],
  },

  // ==================== HELDEN ====================
  {
    id: 'shieldbearer',
    slot: 'hero',
    kind: 'p',
    title: {
      de: 'Schildträger: Gegen die Gabel',
      en: 'Shieldbearer: Against the Fork',
    },
    prompt: {
      de: 'Der schwarze Bauer auf e7 greift deinen Turm auf d6 und deinen Läufer auf f6 zugleich an. Zwischen den beiden steht dein Bauer e6. Rette beide Figuren.',
      en: 'Black’s pawn on e7 attacks your Rook on d6 and your Bishop on f6 at once. Your pawn on e6 stands between them. Save both pieces.',
    },
    hint: {
      de: 'Setz den Schildträger auf e6 ein. Turm und Läufer direkt daneben sind für den nächsten Zug unschlagbar, der Bauer selbst für zwei.',
      en: 'Use Shieldbearer on e6. The Rook and Bishop right next to it can’t be captured next turn, the pawn itself not for two turns.',
    },
    success: {
      de: 'Gerettet. Der Bauer e7 darf weder d6 noch f6 schlagen, und du kannst die Gabel auflösen, etwa mit Schach durch e6×f7: Der König darf den geschützten Bauern nicht schlagen.',
      en: 'Saved. The e7 pawn can take neither d6 nor f6, and you get to break the fork, for example with check by e6×f7: the King can’t capture the shielded pawn.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('d6'), c: 'w', k: 'r' },
        { sq: sq('e6'), c: 'w', k: 'p' },
        { sq: sq('f6'), c: 'w', k: 'b' },
        { sq: sq('f2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('f8'), c: 'b', k: 'b' },
        { sq: sq('e7'), c: 'b', k: 'p' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 18,
      loadout: { w: { evo: null, hero: 'p', champ: null }, b: NONE },
    },
    steps: [{
      accept: [hero('e6')],
      wrong: [
        wrongMove(mv('d6', 'd8'), 'Der Turm kommt weg, aber der Läufer bleibt stehen: e7×f6.', 'The Rook gets away, but the Bishop is left behind: e7×f6.'),
        wrongMove(mv('f6', 'e7'), 'Läufer×Bauer e7 wird zurückgeschlagen: Lf8×e7. Du gibst den Läufer für einen Bauern.', 'Bishop takes pawn on e7 is recaptured: Bf8×e7. You give a Bishop for a pawn.'),
        wrongMove(hero('f2'), 'So schützt du nur Bauern vor deinem König. Turm und Läufer stehen weiter in der Gabel des Bauern e7.', 'That only shields the pawns in front of your King. Rook and Bishop are still forked by the e7 pawn.'),
      ],
    }],
  },
  {
    id: 'scout',
    slot: 'hero',
    kind: 'n',
    title: {
      de: 'Kundschafter: Der Platztausch',
      en: 'Scout: The Swap',
    },
    prompt: {
      de: 'Dein Turm auf a1 ist hinter dem Bauern a2 und dem Läufer b1 eingesperrt, dein Springer steht auf c2. Tausch die beiden und setz in 2 Zügen matt.',
      en: 'Your Rook on a1 is shut in behind the a2 pawn and the Bishop on b1, and your Knight is on c2. Swap them and mate in 2.',
    },
    hint: {
      de: 'Der Kundschafter tauscht Sc2 mit Ta1, ohne Schach zu geben. Dann steht der Turm auf der offenen c-Linie und setzt im nächsten Zug auf c8 matt.',
      en: 'Scout swaps Nc2 with your Rook on a1 without giving check. The Rook then stands on the open c-file and mates on c8 next turn.',
    },
    success: {
      de: 'Richtig. Der Tausch Sc2↔Ta1 bringt den Turm ohne Schach auf die offene c-Linie, und Tc2-c8# setzt matt.',
      en: 'Correct. The swap Nc2↔Ra1 puts the Rook on the open c-file without check, and Rc2-c8# is mate.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('a1'), c: 'w', k: 'r' },
        { sq: sq('b1'), c: 'w', k: 'b' },
        { sq: sq('c2'), c: 'w', k: 'n' },
        { sq: sq('a2'), c: 'w', k: 'p' },
        { sq: sq('f2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('f6'), c: 'w', k: 'p' },
        { sq: sq('h6'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a6'), c: 'b', k: 'p' },
        { sq: sq('b7'), c: 'b', k: 'p' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 24,
      loadout: { w: { evo: null, hero: 'n', champ: null }, b: NONE },
    },
    steps: [
      {
        accept: [hero('c2', 'a1')],
        reply: mv('a6', 'a5'),
        wrong: [
          wrongMove(mv('a2', 'a3'), 'Der Bauernzug gibt dem Turm nur das Feld a2. Für Matt in 2 ist das zu langsam, der Kundschafter-Tausch bringt ihn sofort auf die offene Linie.', 'The pawn move only gives the Rook the a2 square. That is too slow for mate in 2, while Scout’s swap puts it on an open file at once.'),
          wrongMove(mv('c2', 'd4'), 'Der Springer macht nur den Läufer frei. Der Turm bleibt hinter a2 und b1 eingesperrt.', 'The Knight only frees the Bishop. The Rook stays shut in behind a2 and b1.'),
        ],
      },
      { accept: [mv('c2', 'c8')] },
    ],
  },
  {
    id: 'seer',
    slot: 'hero',
    kind: 'b',
    title: {
      de: 'Seher: Die Versteinerung',
      en: 'Seer: Petrify the Defender',
    },
    prompt: {
      de: 'Schwarz hat beide Türme auf der 8. Reihe, deshalb scheitert Lf5×c8 an Ta8×c8. Versteinere den vorderen Turm und setz in 2 Zügen matt.',
      en: 'Black has both Rooks on the 8th rank, so Bf5×c8 fails to Ra8×c8. Petrify the front Rook and mate in 2.',
    },
    hint: {
      de: 'Setz den Seher vom Lf5 auf Tc8 ein. Versteinert kann Tc8 drei gegnerische Züge lang nicht ziehen und versperrt Ta8 den Weg.',
      en: 'Use Seer from Bf5 on Rc8. Petrified for 3 enemy turns, Rc8 can’t defend e8 and blocks Ra8.',
    },
    success: {
      de: 'Richtig. Der versteinerte Tc8 versperrt Ta8, und nach Te1-e8# hat Schwarz keine Verteidigung.',
      en: 'Correct. The petrified Rc8 blocks Ra8, and after Re1-e8# Black has no defense.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e1'), c: 'w', k: 'r' },
        { sq: sq('f5'), c: 'w', k: 'b' },
        { sq: sq('h5'), c: 'w', k: 'n' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('h8'), c: 'b', k: 'k' },
        { sq: sq('a8'), c: 'b', k: 'r' },
        { sq: sq('c8'), c: 'b', k: 'r' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 22,
      loadout: { w: { evo: null, hero: 'b', champ: null }, b: NONE },
    },
    steps: [
      {
        accept: [hero('f5', 'c8')],
        reply: mv('h7', 'h6'),
        wrong: [
          wrongMove(mv('e1', 'e8'), 'Te8+ wird von Tc8 geschlagen: Tc8×e8. Erst muss der Turm auf c8 ausgeschaltet sein.', 'Re8+ is captured by Rc8: Rc8×e8. The Rook on c8 has to be switched off first.'),
          wrongMove(mv('f5', 'c8'), 'Lf5×c8 wird von Ta8 zurückgeschlagen: Ta8×c8. Mit dem Seher bleibt der Turm c8 stehen und versteinert.', 'Bf5×c8 is taken back by Ra8: Ra8×c8. With Seer the Rook stays on c8, petrified.'),
          wrongMove(hero('f5', 'h7'), 'Auf h7 versteinerst du nur einen Bauern. Der Turm c8 bleibt frei und verteidigt e8.', 'On h7 you only petrify a pawn. The Rook on c8 stays free and defends e8.'),
        ],
      },
      { accept: [mv('e1', 'e8')] },
    ],
  },
  {
    id: 'bulwark',
    slot: 'hero',
    kind: 'r',
    title: {
      de: 'Bollwerk: Die Fesselung überstehen',
      en: 'Bulwark: Survive the Pin',
    },
    prompt: {
      de: 'Dein Turm auf e4 ist durch Lg6 an deinen König auf b1 gefesselt. Setz das Bollwerk ein und zieh danach den König aus der Fesselung.',
      en: 'Your Rook on e4 is pinned to your King on b1 by Bg6. Use Bulwark first, then step your King off the diagonal.',
    },
    hint: {
      de: 'Setz das Bollwerk auf Te4 ein: 2 gegnerische Züge unschlagbar. Danach zieh Kb1 nach a1 oder c1.',
      en: 'Use Bulwark on Re4: it can’t be captured for 2 enemy turns. Then play Kb1-a1 or Kb1-c1.',
    },
    success: {
      de: 'Richtig. Das Bollwerk hält zwei gegnerische Züge, also ist Te4 auch nach dem Königszug noch geschützt und kommt danach frei.',
      en: 'Correct. Bulwark lasts 2 enemy turns, so Re4 is still protected after your King moves, and then it gets away.',
    },
    setup: {
      pieces: [
        { sq: sq('b1'), c: 'w', k: 'k' },
        { sq: sq('e4'), c: 'w', k: 'r' },
        { sq: sq('a2'), c: 'w', k: 'p' },
        { sq: sq('b2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('g6'), c: 'b', k: 'b' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 20,
      loadout: { w: { evo: null, hero: 'r', champ: null }, b: NONE },
    },
    steps: [
      {
        accept: [hero('e4')],
        reply: mv('g8', 'f8'),
        wrong: [
          wrongMove(mv('b1', 'a1'), 'Der König verlässt zwar die Diagonale, aber der Turm e4 ist ungeschützt: Lg6×e4. Das Bollwerk muss zuerst stehen.', 'The King does leave the diagonal, but the Rook on e4 is unprotected: Bg6×e4. Bulwark has to be in place first.'),
          wrongMove(mv('a2', 'a3'), 'Ein Wartezug: Der Turm bleibt gefesselt und ungeschützt, und Lg6×e4 gewinnt ihn.', 'A waiting move: the Rook stays pinned and unprotected, and Bg6×e4 wins it.'),
        ],
      },
      { accept: [mv('b1', 'a1'), mv('b1', 'c1')] },
    ],
  },

  // ==================== CHAMPIONS ====================
  {
    id: 'monarch',
    slot: 'champ',
    kind: 'k',
    title: {
      de: 'Monarch: Der einzige Ausweg',
      en: 'Monarch: The Only Way Out',
    },
    prompt: {
      de: 'Dein König auf e1 steht im Schach, und im normalen Schach wäre das matt. Finde das einzige freie Feld, auf das der Monarch 2 Felder weit gleiten kann.',
      en: 'Your King on e1 is in check, and in normal chess this would be mate. Find the only free square Monarch can slide 2 squares to.',
    },
    hint: {
      de: 'Der Monarch kann nicht über deine Bauern auf d2 und e2. Über das freie Feld f2 gleitet er aber bis g3.',
      en: 'Monarch can’t pass over your pawns on d2 and e2. Through the empty square f2, though, it slides to g3.',
    },
    success: {
      de: 'Entkommen. Über die freie Diagonale e1-f2-g3 kommt der Monarch aus dem Schach auf ein sicheres Feld.',
      en: 'Escaped. Along the open diagonal e1-f2-g3, Monarch gets out of check to a safe square.',
    },
    setup: {
      pieces: [
        { sq: sq('e1'), c: 'w', k: 'k' },
        { sq: sq('d2'), c: 'w', k: 'p' },
        { sq: sq('e2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a1'), c: 'b', k: 'r' },
        { sq: sq('c5'), c: 'b', k: 'b' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 16,
      loadout: { w: { evo: null, hero: null, champ: 'k' }, b: NONE },
      champReady: { w: 16, b: 16 },
    },
    steps: [{ accept: [champ('e1', 'g3')] }],
  },
  {
    id: 'empress',
    slot: 'champ',
    kind: 'q',
    title: {
      de: 'Kaiserin: Über den Bauernwall',
      en: 'Empress: Over the Pawn Wall',
    },
    prompt: {
      de: 'Der schwarze Bauer auf f5 greift deine Dame auf e4 an. Hinter den Bauern steht die schwarze Dame auf g5, ungedeckt. Hol sie dir.',
      en: 'Black’s pawn on f5 attacks your Queen on e4. Behind the pawns, Black’s Queen on g5 is undefended. Take it.',
    },
    hint: {
      de: 'Setz die Kaiserin auf e4 ein und spring wie ein Springer nach g5. Das gibt kein Schach, und die schwarze Dame ist weg.',
      en: 'Use Empress on e4 and leap like a knight to g5. It gives no check, and Black’s Queen is gone.',
    },
    success: {
      de: 'Richtig. De4×g5 springt ohne Schach über die Bauern und schlägt die ungedeckte Dame.',
      en: 'Correct. Qe4×g5 leaps over the pawns without check and takes the undefended Queen.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e4'), c: 'w', k: 'q' },
        { sq: sq('d4'), c: 'w', k: 'p' },
        { sq: sq('e5'), c: 'w', k: 'p' },
        { sq: sq('f3'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('g5'), c: 'b', k: 'q' },
        { sq: sq('d5'), c: 'b', k: 'p' },
        { sq: sq('e6'), c: 'b', k: 'p' },
        { sq: sq('f5'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 16,
      loadout: { w: { evo: null, hero: null, champ: 'q' }, b: NONE },
      champReady: { w: 16, b: 16 },
    },
    steps: [{
      accept: [champ('e4', 'g5')],
      wrong: [
        wrongMove(mv('e4', 'f5'), 'Dame×Bauer f5 wird sofort zurückgeschlagen: Dg5×f5 oder e6×f5. Du verlierst die Dame für einen Bauern.', 'Queen takes pawn on f5 is recaptured at once: Qg5×f5 or e6×f5. You lose the Queen for a pawn.'),
        wrongMove(mv('e4', 'f4'), 'Auf f4 schlägt die schwarze Dame: Dg5×f4. Als normale Dame kommst du nicht an sie heran; der Springersprung der Kaiserin schon.', 'On f4 Black’s Queen takes: Qg5×f4. As an ordinary Queen you can’t reach her; the Empress’s knight leap can.'),
      ],
    }],
  },

  // ==================== WEITERE MOTIVE ====================
  {
    id: 'veteran-discovery',
    slot: 'evo',
    kind: 'p',
    title: {
      de: 'Veteran: Abzugsmatt',
      en: 'Veteran: Discovered Mate',
    },
    prompt: {
      de: 'Dein Bauer auf e5 steht deinem Turm im Weg. Ein Seitenschritt des Veteranen gibt die e-Linie frei. Setz in einem Zug matt.',
      en: 'Your pawn on e5 is in your Rook’s way. One Veteran sidestep clears the e-file. Mate in one.',
    },
    hint: {
      de: 'Auf d5 steht ein schwarzer Bauer. Geh nach f5: Dann gibt Te1 Schach, und deine Läufer decken d8 und f8.',
      en: 'd5 is taken by a black pawn. Step to f5: then Re1 gives check, and your Bishops cover d8 and f8.',
    },
    success: {
      de: 'Matt. e5-f5 öffnet die e-Linie, der Turm gibt Schach, und der König findet kein freies Feld mehr.',
      en: 'Mate. e5-f5 opens the e-file, the Rook gives check, and the King has no free square left.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e1'), c: 'w', k: 'r' },
        { sq: sq('e5'), c: 'w', k: 'p', charge: 2 },
        { sq: sq('h6'), c: 'w', k: 'b' },
        { sq: sq('b6'), c: 'w', k: 'b' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('e8'), c: 'b', k: 'k' },
        { sq: sq('d7'), c: 'b', k: 'p' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('d5'), c: 'b', k: 'p' },
        { sq: sq('a7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 28,
      loadout: { w: { evo: 'p', hero: null, champ: null }, b: NONE },
    },
    steps: [{ accept: [mv('e5', 'f5')] }],
  },
  {
    id: 'camel-smother',
    slot: 'evo',
    kind: 'n',
    title: {
      de: 'Wilder Sprung: Ersticktes Matt',
      en: 'Wild Leap: Smothered Mate',
    },
    prompt: {
      de: 'Du spielst Schwarz. Der weiße König auf h1 ist von seinen eigenen Figuren eingesperrt. Setz mit dem Kamelsprung (3+1) in einem Zug matt.',
      en: 'You play Black. White’s King on h1 is boxed in by his own pieces. Mate in one with the camel leap (3+1).',
    },
    hint: {
      de: 'Von e5 erreicht dein Springer f2 (1 nach rechts, 3 nach unten). Von dort greift er h1 an, und keine weiße Figur kann ihn schlagen.',
      en: 'From e5 your Knight reaches f2 (1 right, 3 down). From there it attacks h1, and no white piece can take it.',
    },
    success: {
      de: 'Ersticktes Matt. Se5-f2# greift den König an, und Turm und Bauern versperren ihm jeden Ausweg.',
      en: 'Smothered mate. Ne5-f2# attacks the King, and his own Rook and pawns block every escape.',
    },
    setup: {
      pieces: [
        { sq: sq('h1'), c: 'w', k: 'k' },
        { sq: sq('g1'), c: 'w', k: 'r' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('d7'), c: 'w', k: 'q' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('e5'), c: 'b', k: 'n', charge: 4 },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'b',
      ply: 25,
      loadout: { w: NONE, b: { evo: 'n', hero: null, champ: null } },
    },
    steps: [{ accept: [mv('e5', 'f2')] }],
  },
  {
    id: 'colorchanger-block',
    slot: 'evo',
    kind: 'b',
    title: {
      de: 'Farbwechsler: Der Block auf Dunkel',
      en: 'Colorchanger: The Dark-Square Block',
    },
    prompt: {
      de: 'Die schwarze Dame gibt auf einer dunklen Diagonale Schach. Dein Läufer steht auf Hell und kommt normal nie dorthin. Blocke das Schach, ohne den Läufer zu verlieren.',
      en: 'Black’s Queen gives check along a dark diagonal. Your Bishop stands on a light square and normally can’t get there. Block the check without losing the Bishop.',
    },
    hint: {
      de: 'Mit einem geraden Schritt kommt der Läufer nach c5 oder d4. Nur auf d4 ist er vom Bauern c3 gedeckt.',
      en: 'One straight step takes the Bishop to c5 or d4. Only on d4 is it covered by your pawn on c3.',
    },
    success: {
      de: 'Richtig. Lc4-d4 blockt das Schach auf einem dunklen Feld. Schlägt die Dame, nimmt c3 zurück.',
      en: 'Correct. Bc4-d4 blocks the check on a dark square. If the Queen takes, c3 takes back.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('c4'), c: 'w', k: 'b', charge: 2 },
        { sq: sq('c3'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a7'), c: 'b', k: 'q' },
        { sq: sq('g3'), c: 'b', k: 'n' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 30,
      loadout: { w: { evo: 'b', hero: null, champ: null }, b: NONE },
    },
    steps: [{ accept: [mv('c4', 'd4')] }],
  },
  {
    id: 'ram-skewer',
    slot: 'evo',
    kind: 'r',
    title: {
      de: 'Rammbock: Der Spieß',
      en: 'Battering Ram: The Skewer',
    },
    prompt: {
      de: 'König und Dame stehen auf der e-Linie hintereinander, aber dein eigener Bauer e3 steht dazwischen. Gewinn die Dame in 2 Zügen.',
      en: 'Black’s King and Queen stand one behind the other on the e-file, but your own pawn on e3 is in the way. Win the Queen in 2 moves.',
    },
    hint: {
      de: 'Zieh den Turm nach e1. Mit dem Rammbock greift er über e3 hinweg an: Schach. Der König muss weg, dann holst du die Dame auf e8.',
      en: 'Move the Rook to e1. With Battering Ram it attacks over e3: check. The King has to step aside, then you take the Queen on e8.',
    },
    success: {
      de: 'Richtig. Tb1-e1+ gibt über den eigenen Bauern Schach, und nach dem Königszug schlägt Te1×e8 die Dame.',
      en: 'Correct. Rb1-e1+ checks over your own pawn, and after the King moves, Re1×e8 takes the Queen.',
    },
    setup: {
      pieces: [
        { sq: sq('h2'), c: 'w', k: 'k' },
        { sq: sq('b1'), c: 'w', k: 'r', charge: 3 },
        { sq: sq('e3'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('e6'), c: 'b', k: 'k' },
        { sq: sq('e8'), c: 'b', k: 'q' },
        { sq: sq('d7'), c: 'b', k: 'p' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('a6'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 32,
      loadout: { w: { evo: 'r', hero: null, champ: null }, b: NONE },
    },
    steps: [
      { accept: [mv('b1', 'e1')], reply: mv('e6', 'f6') },
      { accept: [mv('e1', 'e8')] },
    ],
  },
  {
    id: 'shield-wall',
    slot: 'hero',
    kind: 'p',
    title: {
      de: 'Schildträger: Der Schutzwall',
      en: 'Shieldbearer: The Shield Wall',
    },
    prompt: {
      de: 'Schwarz droht Da3×b2 matt. Dein Bauer b2 ist durch den Turm b6 gefesselt, und dein Springer e2 ist noch einen Zug lang versteinert. Gewinn einen Zug Zeit.',
      en: 'Black threatens Qa3×b2 mate. Your b2 pawn is pinned by the Rook on b6, and your Knight on e2 is still petrified for one more turn. Buy yourself a move.',
    },
    hint: {
      de: 'Setz den Schildträger auf b2 selbst ein. Nur er ist dann für zwei gegnerische Züge geschützt, seine Nachbarn bloß für einen.',
      en: 'Use Shieldbearer on b2 itself. Only that pawn is then shielded for two enemy turns, its neighbors for just one.',
    },
    success: {
      de: 'Gehalten. Mit dem Schild ist D×b2 verboten, und im nächsten Zug schlägt dein Springer den Bauern c3, der die Dame stützt.',
      en: 'Held. With the shield, Q×b2 is not allowed, and next turn your Knight takes the c3 pawn that backs up the Queen.',
    },
    setup: {
      pieces: [
        // id 1 (erste Figur): der von Schwarz versteinerte Springer, siehe `frozen` und `shield` unten
        { sq: sq('e2'), c: 'w', k: 'n' },
        { sq: sq('b1'), c: 'w', k: 'k' },
        { sq: sq('a2'), c: 'w', k: 'p' },
        { sq: sq('b2'), c: 'w', k: 'p' },
        { sq: sq('c2'), c: 'w', k: 'p' },
        { sq: sq('h1'), c: 'w', k: 'r' },
        { sq: sq('g3'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('a8'), c: 'b', k: 'k' },
        { sq: sq('g4'), c: 'b', k: 'b' },
        { sq: sq('a3'), c: 'b', k: 'q' },
        { sq: sq('c3'), c: 'b', k: 'p' },
        { sq: sq('b6'), c: 'b', k: 'r' },
        { sq: sq('a7'), c: 'b', k: 'p' },
        { sq: sq('b7'), c: 'b', k: 'p' },
        { sq: sq('c7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 26,
      loadout: { w: { evo: null, hero: 'p', champ: null }, b: { evo: null, hero: 'b', champ: null } },
      heroUsed: { w: false, b: true },
      frozen: [{ id: 1, until: 28 }],
      shield: [{ id: 1, until: 28 }],
    },
    steps: [{
      accept: [hero('b2')],
      wrong: [
        wrongMove(hero('a2'), 'Als Nachbar ist b2 nur einen Zug lang geschützt. Schwarz wartet, etwa mit Lg4-h5, und schlägt danach trotzdem mit D×b2 zu: Du wirst sofort oder einen Zug später matt.', 'As a neighbor, b2 is shielded for one turn only. Black waits, for example with Bg4-h5, and then still strikes with Q×b2: you are mated at once or one move later.'),
        wrongMove(hero('c2'), 'Als Nachbar ist b2 nur einen Zug lang geschützt. Schwarz wartet, etwa mit Lg4-h5, und schlägt danach trotzdem mit D×b2 zu: Du wirst sofort oder einen Zug später matt.', 'As a neighbor, b2 is shielded for one turn only. Black waits, for example with Bg4-h5, and then still strikes with Q×b2: you are mated at once or one move later.'),
      ],
    }],
  },
  {
    id: 'seer-pinned',
    slot: 'hero',
    kind: 'b',
    title: {
      de: 'Seher: Gefesselt, aber nicht machtlos',
      en: 'Seer: Pinned but Not Helpless',
    },
    prompt: {
      de: 'Schwarz droht Dh4×h2 matt. Dein Läufer e1 ist durch den Turm a1 gefesselt und darf die Dame nicht schlagen. Finde die einzige Rettung.',
      en: 'Black threatens Qh4×h2 mate. Your Bishop on e1 is pinned by the Rook on a1 and can’t take the Queen. Find the only defense.',
    },
    hint: {
      de: 'Ziehen darf der Läufer nicht, seine Fähigkeit nutzen aber schon. Versteinere die Dame auf h4, dann kann sie 3 Züge lang nicht ziehen.',
      en: 'The Bishop may not move, but it can still use its ability. Petrify the Queen on h4 so she can’t move for 3 turns.',
    },
    success: {
      de: 'Gerettet. Die versteinerte Dame kommt nicht nach h2. Jeder andere Zug hätte spätestens nach 2 Zügen zum Matt geführt.',
      en: 'Saved. The petrified Queen can’t reach h2. Any other move would have led to mate within 2 moves.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e1'), c: 'w', k: 'b' },
        { sq: sq('c2'), c: 'w', k: 'n' },
        { sq: sq('a2'), c: 'w', k: 'p' },
        { sq: sq('b2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a1'), c: 'b', k: 'r' },
        { sq: sq('h4'), c: 'b', k: 'q' },
        { sq: sq('g4'), c: 'b', k: 'n' },
        { sq: sq('c4'), c: 'b', k: 'b' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 24,
      loadout: { w: { evo: null, hero: 'b', champ: null }, b: NONE },
    },
    steps: [{ accept: [hero('e1', 'h4')] }],
  },
  {
    id: 'bulwark-guard',
    slot: 'hero',
    kind: 'r',
    title: {
      de: 'Bollwerk: Der unverwundbare Wächter',
      en: 'Bulwark: The Untouchable Guard',
    },
    prompt: {
      de: 'Dein Turm auf h7 steht direkt neben dem schwarzen König. Ta1-a8+ scheitert noch an K×h7. Setz in 2 Zügen matt.',
      en: 'Your Rook on h7 stands right next to Black’s King. Ra1-a8+ still fails to K×h7. Mate in 2.',
    },
    hint: {
      de: 'Mach den Turm h7 mit dem Bollwerk unschlagbar. Er bewacht weiter die 7. Reihe und die h-Linie.',
      en: 'Make the Rook on h7 untouchable with Bulwark. It keeps guarding the 7th rank and the h-file.',
    },
    success: {
      de: 'Matt. Der König darf den Bollwerk-Turm nicht schlagen, also setzt Ta1-a8# oder Th7-h8# matt.',
      en: 'Mate. The King can’t take the Bulwark Rook, so Ra1-a8# or Rh7-h8# is mate.',
    },
    setup: {
      pieces: [
        { sq: sq('d1'), c: 'w', k: 'k' },
        { sq: sq('h6'), c: 'w', k: 'b' },
        { sq: sq('h7'), c: 'w', k: 'r' },
        { sq: sq('a1'), c: 'w', k: 'r' },
        { sq: sq('b2'), c: 'w', k: 'p' },
        { sq: sq('c2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('c5'), c: 'b', k: 'p' },
        { sq: sq('d6'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 34,
      loadout: { w: { evo: null, hero: 'r', champ: null }, b: NONE },
    },
    steps: [
      { accept: [hero('h7')], reply: mv('d6', 'd5') },
      { accept: [mv('a1', 'a8'), mv('h7', 'h8')] },
    ],
  },
  {
    id: 'monarch-march',
    slot: 'champ',
    kind: 'k',
    title: {
      de: 'Monarch: Der König greift an',
      en: 'Monarch: The King Joins the Attack',
    },
    prompt: {
      de: 'Turm und König gegen König, aber dein König auf e4 ist zu weit weg. Hol ihn mit dem Monarchen in einem Zug heran und setz in 2 Zügen matt.',
      en: 'Rook and King against King, but your King on e4 is too far away. Bring him closer in one go with Monarch and mate in 2.',
    },
    hint: {
      de: 'Der Monarch gleitet von e4 über f5 nach g6. Dann kann der schwarze König nur noch nach g8, und der Turm setzt auf der 8. Reihe matt.',
      en: 'Monarch slides from e4 via f5 to g6. Then Black’s King can only go to g8, and the Rook mates on the 8th rank.',
    },
    success: {
      de: 'Matt. Der Monarch nimmt dem König g7 und h7 weg, und Ta1-a8# erledigt den Rest.',
      en: 'Mate. Monarch takes g7 and h7 away from the King, and Ra1-a8# does the rest.',
    },
    setup: {
      pieces: [
        { sq: sq('e4'), c: 'w', k: 'k' },
        { sq: sq('a1'), c: 'w', k: 'r' },
        { sq: sq('b2'), c: 'w', k: 'p' },
        { sq: sq('h8'), c: 'b', k: 'k' },
        { sq: sq('c6'), c: 'b', k: 'p' },
        { sq: sq('d7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 40,
      loadout: { w: { evo: null, hero: null, champ: 'k' }, b: NONE },
      champReady: { w: 40, b: 40 },
    },
    steps: [
      { accept: [champ('e4', 'g6')], reply: mv('h8', 'g8') },
      { accept: [mv('a1', 'a8')] },
    ],
  },
  {
    id: 'empress-rescue',
    slot: 'champ',
    kind: 'q',
    title: {
      de: 'Kaiserin: Rettung über die Mauer',
      en: 'Empress: Rescue Over the Wall',
    },
    prompt: {
      de: 'Der Springer auf c2 greift deine Dame auf e1 an, und sie ist eingemauert: Ringsum stehen nur eigene Figuren. Rette sie.',
      en: 'The Knight on c2 attacks your Queen on e1, and she is walled in by your own pieces. Save her.',
    },
    hint: {
      de: 'Die Kaiserin springt wie ein Springer über die Mauer. Nicht jedes Feld ist sicher: c2 und d3 deckt der Läufer f5.',
      en: 'Empress leaps over the wall like a knight. Not every square is safe: the Bishop on f5 covers c2 and d3.',
    },
    success: {
      de: 'Gerettet. De1-f3 springt über die Mauer auf ein Feld, das weder Läufer noch Springer erreichen.',
      en: 'Saved. Qe1-f3 leaps over the wall to a square that neither Bishop nor Knight can reach.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('d1'), c: 'w', k: 'r' },
        { sq: sq('e1'), c: 'w', k: 'q' },
        { sq: sq('f1'), c: 'w', k: 'r' },
        { sq: sq('d2'), c: 'w', k: 'p' },
        { sq: sq('e2'), c: 'w', k: 'p' },
        { sq: sq('f2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('a8'), c: 'b', k: 'r' },
        { sq: sq('b8'), c: 'b', k: 'r' },
        { sq: sq('f5'), c: 'b', k: 'b' },
        { sq: sq('c2'), c: 'b', k: 'n' },
        { sq: sq('a7'), c: 'b', k: 'p' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 30,
      loadout: { w: { evo: null, hero: null, champ: 'q' }, b: NONE },
      champReady: { w: 30, b: 30 },
    },
    steps: [{
      accept: [champ('e1', 'f3')],
      wrong: [
        wrongMove(champ('e1', 'c2'), 'Die Dame schlägt zwar den Springer, aber der Läufer f5 schlägt zurück: Lf5×c2.', 'The Queen does take the Knight, but the Bishop on f5 takes back: Bf5×c2.'),
        wrongMove(champ('e1', 'd3'), 'Auf d3 landet die Dame im Visier des Läufers: Lf5×d3.', 'On d3 the Queen lands in the Bishop’s sights: Bf5×d3.'),
        wrongMove(mv('e2', 'e4'), 'Das macht der Dame keinen Platz rechtzeitig: Der Springer schlägt sie, Sc2×e1.', 'That doesn’t make room for the Queen in time: the Knight takes her, Nc2×e1.'),
      ],
    }],
  },
  {
    id: 'scout-ram',
    slot: 'hero',
    kind: 'n',
    title: {
      de: 'Kundschafter und Rammbock',
      en: 'Scout and Battering Ram',
    },
    prompt: {
      de: 'Dein Turm auf h1 hat den Rammbock freigeschaltet, steckt aber in der Ecke fest. Hol ihn mit dem Kundschafter heraus und setz in 2 Zügen matt.',
      en: 'Your Rook on h1 has unlocked Battering Ram, but it’s stuck in the corner. Get it out with Scout and mate in 2.',
    },
    hint: {
      de: 'Tausch Sf2 mit Th1. Danach zieht der Turm von f2 über deinen Bauern f4 hinweg bis f8.',
      en: 'Swap Nf2 with Rh1. Then the Rook goes from f2 over your pawn on f4 all the way to f8.',
    },
    success: {
      de: 'Matt. Der Tausch befreit den Turm, und Tf2-f8# springt über f4 auf die 8. Reihe.',
      en: 'Mate. The swap frees the Rook, and Rf2-f8# jumps over f4 to the 8th rank.',
    },
    setup: {
      pieces: [
        { sq: sq('f1'), c: 'w', k: 'k' },
        { sq: sq('g1'), c: 'w', k: 'b' },
        { sq: sq('h1'), c: 'w', k: 'r', charge: 3 },
        { sq: sq('f2'), c: 'w', k: 'n' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('h3'), c: 'w', k: 'p' },
        { sq: sq('f4'), c: 'w', k: 'p' },
        { sq: sq('d5'), c: 'w', k: 'b' },
        { sq: sq('b5'), c: 'w', k: 'n' },
        { sq: sq('a8'), c: 'b', k: 'k' },
        { sq: sq('b7'), c: 'b', k: 'p' },
        { sq: sq('g6'), c: 'b', k: 'p' },
        { sq: sq('h5'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 30,
      loadout: { w: { evo: 'r', hero: 'n', champ: null }, b: NONE },
    },
    steps: [
      { accept: [hero('f2', 'h1')], reply: mv('a8', 'b8') },
      { accept: [mv('f2', 'f8')] },
    ],
  },
];

/** Findet ein Puzzle anhand seiner ID. */
export function getPuzzle(id: string): Puzzle | undefined {
  return PUZZLES.find((p) => p.id === id);
}

/** Ergebnis eines Lösungsversuchs, siehe `judgeStep`. */
export type StepResult =
  /** Nicht die gesuchte Aktion (oder die Aufgabe ist schon fertig): Stellung bleibt. */
  | { kind: 'wrong'; why?: LocalizedText }
  /** Richtig, der Gegner antwortet noch: nach `reply` geht es mit dem nächsten Schritt weiter. */
  | { kind: 'reply'; after: State; reply: Action }
  /** Richtig, gleich der nächste eigene Schritt (ohne Gegnerantwort). */
  | { kind: 'next'; after: State }
  /** Richtig, und es war der letzte Schritt. */
  | { kind: 'solved'; after: State };

/**
 * Bewertet Aktion `a` im Schritt `stepIdx` eines Rätsels in Stellung `s`. Rein: spielt die Aktion über `play()`,
 * die Gegnerantwort spielt der Aufrufer (verzögert) selbst. Eine Antwort hat Vorrang vor „gelöst“.
 */
export function judgeStep(p: Puzzle, stepIdx: number, s: State, a: Action): StepResult {
  const step = p.steps[stepIdx];
  if (!step || !step.accept.some((ok) => sameAction(ok, a))) {
    const why = step?.wrong?.find((w) => sameAction(w.action, a))?.why;
    return why ? { kind: 'wrong', why } : { kind: 'wrong' };
  }
  const after = play(s, a);
  if (!after) return { kind: 'wrong' };
  if (step.reply) return { kind: 'reply', after, reply: step.reply };
  return stepIdx + 1 < p.steps.length ? { kind: 'next', after } : { kind: 'solved', after };
}

/** Vorführ-Aktion (Kartenkurs, Geisterzug): die erste akzeptierte Aktion der Musterlösung. */
export const demoAction = (p: Puzzle) => p.steps[0].accept[0] as Exclude<Action, { t: 'resign' }>;

/** Gemeinte Figur(en) und Zielfelder eines Schritts, aus den akzeptierten Aktionen abgeleitet (Markierung am Brett). Held ohne Ziel: die Figur selbst. */
export function taskMarks(p: Puzzle, stepIdx: number): { pieces: number[]; targets: number[] } {
  const acts = (p.steps[stepIdx]?.accept ?? []).filter((a) => a.t !== 'resign');
  const uniq = (xs: number[]) => [...new Set(xs)];
  return {
    pieces: uniq(acts.map((a) => a.from)),
    targets: uniq(acts.map((a) => (a.t === 'hero' ? (a.target ?? a.from) : a.to))),
  };
}

/** Spielt die Musterlösung (je erste akzeptierte Aktion samt Antworten) durch `judgeStep`: Endstellung oder null. */
export function solve(p: Puzzle): State | null {
  let s = buildPuzzleState(p.setup);
  for (let i = 0; i < p.steps.length; i++) {
    const r = judgeStep(p, i, s, p.steps[i].accept[0]);
    if (r.kind === 'wrong') return null;
    if (r.kind === 'solved') return i === p.steps.length - 1 ? r.after : null;
    if (r.kind === 'next') { s = r.after; continue; }
    const after = play(r.after, r.reply);
    if (!after) return null;
    s = after;
  }
  return null;
}

/** Baut einen vollständigen, deterministischen Spielzustand aus einem Puzzle-Setup. */
export function buildPuzzleState(setup: PuzzleSetup): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  let nextId = 1;
  for (const spec of setup.pieces) {
    board[spec.sq] = { id: nextId++, c: spec.c, k: spec.k, charge: spec.charge ?? 0 };
    if (spec.visited?.length) board[spec.sq]!.visited = [...spec.visited];
  }
  const w = sanitizeLoadout(setup.loadout.w);
  const b = sanitizeLoadout(setup.loadout.b);
  return {
    board,
    turn: setup.turn,
    ply: setup.ply,
    castle: setup.castle
      ? { w: { ...setup.castle.w }, b: { ...setup.castle.b } }
      : { w: { k: false, q: false }, b: { k: false, q: false } },
    ep: setup.ep ?? -1,
    loadout: { w, b },
    heroUsed: setup.heroUsed ? { ...setup.heroUsed } : { w: false, b: false },
    champReady: setup.champReady ? { ...setup.champReady } : { w: 16, b: 16 },
    queenLimit: setup.queenLimit ? { ...setup.queenLimit } : { w: 0, b: 0 },
    shield: setup.shield ? setup.shield.map((x) => ({ ...x })) : [],
    frozen: setup.frozen ? setup.frozen.map((x) => ({ ...x })) : [],
    nextId,
    history: [],
    last: [],
    halfmove: 0,
    posCounts: {},
    result: null,
  };
}

/** Tutorial: das erste Rätsel jeder Karte, in Reihenfolge der Karten. */
export const TUTORIAL_PUZZLES: readonly Puzzle[] = PUZZLES.filter((p, i) => PUZZLES.findIndex((q) => q.slot === p.slot && q.kind === p.kind) === i);

/** Tageszahl seit 1970 im lokalen Kalender (Tagesrätsel, Serie). */
export function dayNumber(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}
