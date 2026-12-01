// 10 handgefertigte, schachauthentische Taktik-Puzzles — eines pro Karte.
// Abgestimmt auf die ausbalancierten Gambit-Ascend-Regeln (ohne DOM, rein und deterministisch).
import {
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

/** Alle 10 Karten-Puzzles: 4 Evolutionen, 4 Helden, 2 Champions. */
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
      de: 'Dein Bauer auf e5 kommt nicht weiter. Mach mit dem Veteran einen Schritt zur Seite, öffne die e-Linie und schaff dir einen Freibauern, den keiner mehr aufhält.',
      en: 'Your pawn on e5 is blocked. Use the Veteran’s sideways step to open the e-file and get a passed pawn nobody can stop.',
    },
    hint: {
      de: 'Auf f5 schlägt g6×f5. Gehst du stattdessen nach d5, fesselt dein Te1 den Bauern e6 an den König auf e7.',
      en: 'On f5 the pawn falls to g6×f5. Step to d5 instead, and your Re1 pins the e6 pawn to the King on e7.',
    },
    success: {
      de: 'Richtig. Nach e5-d5 ist e6 gefesselt und darf nicht schlagen, und dein neuer Freibauer entscheidet die Partie.',
      en: 'Correct. After e5-d5 the e6 pawn is pinned and can’t capture, and your new passed pawn decides the game.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('e1'), c: 'w', k: 'r' },
        { sq: sq('e5'), c: 'w', k: 'p', charge: 2 },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('e7'), c: 'b', k: 'k' },
        { sq: sq('a8'), c: 'b', k: 'r' },
        { sq: sq('e6'), c: 'b', k: 'p' },
        { sq: sq('g6'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 24,
      loadout: { w: { evo: 'p', hero: null, champ: null }, b: NONE },
    },
    steps: [{ accept: [mv('e5', 'd5')] }],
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
        { sq: sq('c5'), c: 'w', k: 'n', charge: 3 },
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
      { accept: [mv('c5', 'f6')], reply: mv('g8', 'h8') },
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
        { sq: sq('e5'), c: 'w', k: 'b', charge: 3 },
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
      { accept: [mv('e5', 'd5')], reply: mv('g8', 'h8') },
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
        { sq: sq('e1'), c: 'w', k: 'r', charge: 2 },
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
    steps: [{ accept: [mv('e1', 'e8')] }],
  },

  // ==================== HELDEN ====================
  {
    id: 'shieldbearer',
    slot: 'hero',
    kind: 'p',
    title: {
      de: 'Schildträger: Die Dame retten',
      en: 'Shieldbearer: Save the Queen',
    },
    prompt: {
      de: 'Deine Dame auf e5 ist an deinen König auf e1 gefesselt, und der gedeckte Turm auf e8 greift sie an. Rette sie.',
      en: 'Your Queen on e5 is pinned to your King on e1 and attacked by Black’s defended Rook on e8. Save her.',
    },
    hint: {
      de: 'Setz den Schildträger auf d5 ein. Er schützt sich selbst und die Dame direkt rechts neben ihm auf e5.',
      en: 'Use Shieldbearer on d5. It protects itself and your Queen right next to it on e5.',
    },
    success: {
      de: 'Gerettet. d5 und e5 sind geschützt, Te8 darf die Dame im nächsten Zug nicht schlagen, und du hast Zeit, die Fesselung aufzulösen.',
      en: 'Saved. With d5 and e5 shielded, Re8 can’t take your Queen next turn, and you have time to break the pin.',
    },
    setup: {
      pieces: [
        { sq: sq('e1'), c: 'w', k: 'k' },
        { sq: sq('e5'), c: 'w', k: 'q' },
        { sq: sq('d5'), c: 'w', k: 'p' },
        { sq: sq('f2'), c: 'w', k: 'p' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('g8'), c: 'b', k: 'k' },
        { sq: sq('e8'), c: 'b', k: 'r' },
        { sq: sq('d7'), c: 'b', k: 'b' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 18,
      loadout: { w: { evo: null, hero: 'p', champ: null }, b: NONE },
    },
    steps: [{ accept: [hero('d5')] }],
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
      de: 'Dein Turm auf b6 steckt hinter dem Bauern b7 fest, dein Springer steht auf d7. Tausch die beiden und setz in 2 Zügen matt.',
      en: 'Your Rook on b6 is stuck behind the b7 pawn, and your Knight is on d7. Swap them and mate in 2.',
    },
    hint: {
      de: 'Der Kundschafter tauscht Sd7 mit Tb6, ohne Schach zu geben. Im nächsten Zug setzt der Turm auf d8 matt.',
      en: 'Scout swaps Nd7 with your Rook on b6 without giving check. Next turn, Rd7-d8 is mate.',
    },
    success: {
      de: 'Richtig. Der Tausch Sd7↔Tb6 bringt den Turm ohne Schach auf die offene d-Linie, und Td7-d8# setzt matt.',
      en: 'Correct. The swap Nd7↔Rb6 puts the Rook on the open d-file without check, and Rd7-d8# is mate.',
    },
    setup: {
      pieces: [
        { sq: sq('g1'), c: 'w', k: 'k' },
        { sq: sq('d4'), c: 'w', k: 'b' },
        { sq: sq('h6'), c: 'w', k: 'p' },
        { sq: sq('d7'), c: 'w', k: 'n' },
        { sq: sq('b6'), c: 'w', k: 'r' },
        { sq: sq('g2'), c: 'w', k: 'p' },
        { sq: sq('h2'), c: 'w', k: 'p' },
        { sq: sq('h8'), c: 'b', k: 'k' },
        { sq: sq('f7'), c: 'b', k: 'p' },
        { sq: sq('g7'), c: 'b', k: 'p' },
        { sq: sq('h7'), c: 'b', k: 'p' },
        { sq: sq('b7'), c: 'b', k: 'p' },
        { sq: sq('a6'), c: 'b', k: 'p' },
      ],
      turn: 'w',
      ply: 24,
      loadout: { w: { evo: null, hero: 'n', champ: null }, b: NONE },
    },
    steps: [
      { accept: [hero('d7', 'b6')], reply: mv('a6', 'a5') },
      { accept: [mv('d7', 'd8')] },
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
      de: 'Setz den Seher vom Lf5 auf Tc8 ein. Versteinert kann Tc8 zwei gegnerische Züge lang nicht ziehen und versperrt Ta8 den Weg.',
      en: 'Use Seer from Bf5 on Rc8. Petrified for 2 enemy turns, Rc8 can’t defend e8 and blocks Ra8.',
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
      { accept: [hero('f5', 'c8')], reply: mv('h7', 'h6') },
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
      de: 'Setz das Bollwerk auf Te4 ein: 2 gegnerische Züge unschlagbar, 1 eigenen Zug unbeweglich. Danach zieh Kb1 nach a1 oder c1.',
      en: 'Use Bulwark on Re4: it can’t be captured for 2 enemy turns and can’t move for 1 of yours. Then play Kb1-a1 or Kb1-c1.',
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
      { accept: [hero('e4')], reply: mv('g8', 'f8') },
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
    steps: [{ accept: [champ('e4', 'g5')] }],
  },
];

/** Findet ein Puzzle anhand seiner ID. */
export function getPuzzle(id: string): Puzzle | undefined {
  return PUZZLES.find((p) => p.id === id);
}

/** Vergleicht zwei Aktionen strukturell (für Lösungsprüfung im Puzzle-Modus). */
export function actionMatches(a: Action, b: Action): boolean {
  if (a.t !== b.t) return false;
  if (a.t === 'resign' && b.t === 'resign') return a.c === b.c;
  if (a.t === 'move' && b.t === 'move') return a.from === b.from && a.to === b.to && (a.promo ?? null) === (b.promo ?? null);
  if (a.t === 'hero' && b.t === 'hero') return a.from === b.from && (a.target ?? null) === (b.target ?? null);
  if (a.t === 'champ' && b.t === 'champ') return a.from === b.from && a.to === b.to;
  return false;
}

/** Baut einen vollständigen, deterministischen Spielzustand aus einem Puzzle-Setup. */
export function buildPuzzleState(setup: PuzzleSetup): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  let nextId = 1;
  for (const spec of setup.pieces) {
    board[spec.sq] = { id: nextId++, c: spec.c, k: spec.k, charge: spec.charge ?? 0 };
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
