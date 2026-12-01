// 10 handgefertigte, schachauthentische Taktik-Puzzles — eines pro Karte.
// Abgestimmt auf die ausbalancierten Schach-2027-Regeln (ohne DOM, rein und deterministisch).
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
      de: 'Veteran — Der Seitenschritt',
      en: 'Veteran — The Sidestep Pin',
    },
    prompt: {
      de: 'Dein Bauer auf e5 steckt fest. Nutze den Veteran-Seitenschritt, um die e-Linie zu öffnen und einen unaufhaltsamen Freibauern zu schaffen.',
      en: 'Your e5 pawn is blockaded. Use Veteran’s sideways step to open the e-file and create an unstoppable passed pawn.',
    },
    hint: {
      de: 'Vorsicht vor g6×f5! Gehst du stattdessen nach d5, fesselt Te1 den Bauern e6 an den König auf e7.',
      en: 'Watch out for g6×f5! Stepping to d5 instead lets Re1 pin Black’s e6 pawn to the King on e7.',
    },
    success: {
      de: 'Stark! Nach e5-d5 ist e6 gefesselt und darf nicht schlagen — dein neuer Freibauer entscheidet die Partie.',
      en: 'Brilliant! After e5-d5, e6 is pinned to the King and cannot capture — your new passed pawn wins on the spot.',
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
      de: 'Wilder Sprung — Die Kamel-Gabel',
      en: 'Wild Leap — The Camel Fork',
    },
    prompt: {
      de: 'Die schwarze Dame greift deinen Springer auf c5 an. Schlage mit dem 3+1-Kamel-Sprung zurück und gewinne die Dame!',
      en: 'Black’s Queen attacks your c5 Knight. Counter with a 3+1 camel leap and win the Queen!',
    },
    hint: {
      de: 'Von c5 erreicht der entwickelte Springer das Feld f6 (3 nach rechts, 1 nach oben) mit Königsgabel auf g8 und d5.',
      en: 'From c5, your evolved Knight reaches f6 (3 right, 1 up) for a royal fork on g8 and d5.',
    },
    success: {
      de: 'Sauber! Der Kamel-Sprung Sc5-f6+ gabelt König und Dame — auf dem Rückweg räumt Sf6×d5 die Dame ab.',
      en: 'Clinical! The camel leap Nc5-f6+ forks King and Queen, and Nf6×d5 collects the Queen.',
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
      de: 'Farbwechsler — Die helle Gabel',
      en: 'Colorchanger — The Light-Square Fork',
    },
    prompt: {
      de: 'Dein Läufer auf e5 läuft auf dunklen Feldern, doch König g8 und Turm a8 stehen auf hellen! Wechsle die Feldfarbe und gewinne den Turm.',
      en: 'Your e5 Bishop is bound to dark squares, while Black’s King on g8 and Rook on a8 stand on light squares! Switch colors and win the Rook.',
    },
    hint: {
      de: 'Ein gerader Schritt auf das leere helle Feld d5 gibt Schach auf g8 und greift gleichzeitig Ta8 an.',
      en: 'A 1-square orthogonal step onto the empty light square d5 checks g8 and attacks Ra8 at the same time.',
    },
    success: {
      de: 'Meisterhaft! Le5-d5+ wechselt auf ein freies helles Feld, gabelt König und Turm und erobert danach Ta8.',
      en: 'Masterful! Be5-d5+ steps onto the empty light square, forks King and Rook, and wins Ra8.',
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
      de: 'Rammbock — Durch die eigene Linie',
      en: 'Battering Ram — Through Your Own Pawn',
    },
    prompt: {
      de: 'Dein eigener Bauer auf e5 blockiert die e-Linie — doch dein Rammbock-Turm ist geladen. Setze in einem Zug Matt!',
      en: 'Your own e5 pawn blocks the e-file — but your Battering Ram Rook is charged. Deliver checkmate in one!',
    },
    hint: {
      de: 'Der entwickelte Turm darf über genau eine eigene Figur hinwegziehen: Te1 überspringt e5 direkt nach e8.',
      en: 'Your evolved Rook can leap over exactly one friendly piece: Re1 jumps over e5 straight to e8.',
    },
    success: {
      de: 'Grundreihenmatt! Te1-e8# stürmt über den eigenen Bauern hinweg und lässt dem schwarzen König keinen Ausweg.',
      en: 'Back-rank mate! Re1-e8# crashes right over your own pawn, leaving Black’s King with no escape.',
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
      de: 'Schildträger — Die gerettete Dame',
      en: 'Shieldbearer — Saving the Pinned Queen',
    },
    prompt: {
      de: 'Deine Dame auf e5 ist an den König auf e1 gefesselt und droht gegen den gedeckten Turm auf e8 verloren zu gehen. Rette sie!',
      en: 'Your e5 Queen is pinned to your King on e1 and threatened by Black’s defended Rook on e8. Save her!',
    },
    hint: {
      de: 'Aktiviere den Schildträger auf d5 — er schützt sich selbst und die eigene Dame direkt rechts daneben auf e5.',
      en: 'Activate Shieldbearer on d5 — it shields both itself and your Queen directly to its right on e5.',
    },
    success: {
      de: 'Gerettet! Durch den Schild auf d5 und e5 darf Te8 die Dame im nächsten Zug nicht schlagen — dein König kann sich in Ruhe entfesseln.',
      en: 'Saved! With both d5 and e5 shielded, Re8 cannot capture your Queen next turn — leaving you time to unpin cleanly.',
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
      de: 'Kundschafter — Der Turm-Tausch',
      en: 'Scout — The Rook Invasion',
    },
    prompt: {
      de: 'Dein Turm auf b6 ist hinter dem Bauern b7 blockiert, doch dein Springer steht auf d7. Tausche die Plätze und erzwinge das Matt in 2!',
      en: 'Your b6 Rook is blocked behind b7, while your Knight commands d7. Swap them and force mate in 2!',
    },
    hint: {
      de: 'Kundschafter tauscht Sd7 mit deinem Turm Tb6 (ohne Schach!) — im nächsten Zug landet der Turm auf d8 Matt.',
      en: 'Use Scout to swap Nd7 with your Rook on b6 (without giving check!) — next turn Rd7-d8# is unstoppable.',
    },
    success: {
      de: 'Genial! Der Platztausch Sd7↔Tb6 bringt den Turm ohne Schach auf die offene d-Linie, und Td7-d8# setzt Matt.',
      en: 'Brilliant! Swapping Nd7↔Rb6 plants the Rook on the open d-file without giving check, and Rd7-d8# delivers checkmate.',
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
      de: 'Seher — Die Versteinerung',
      en: 'Seer — Petrifying the Battery',
    },
    prompt: {
      de: 'Schwarz verdoppelt seine Türme auf der 8. Reihe — Lf5×c8 scheitert an Ta8×c8. Versteinere den vorderen Verteidiger und setze Matt in 2!',
      en: 'Black’s Rooks form a battery on the 8th rank — Bf5×c8 fails to Ra8×c8. Petrify the front defender and mate in 2!',
    },
    hint: {
      de: 'Nutze den Seher auf Lf5 gegen Tc8: Versteinert bleibt Tc8 zwei gegnerische Züge lang unbeweglich und blockiert gleichzeitig Ta8!',
      en: 'Use Seer from Bf5 on Rc8: petrified for 2 enemy turns, Rc8 cannot defend e8 and physically blocks Ra8!',
    },
    success: {
      de: 'Großmeisterlich! Der versteinerte Tc8 blockiert Ta8 wie eine Statue — nach Te1-e8# kann Schwarz nichts mehr tun.',
      en: 'Grandmaster class! The petrified Rc8 turns into a statue blocking Ra8, and Re1-e8# is unstoppable checkmate.',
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
      de: 'Bollwerk — Die unerschütterliche Festung',
      en: 'Bulwark — The Unbreakable Pin',
    },
    prompt: {
      de: 'Dein Turm auf e4 ist durch Lg6 an deinen König auf b1 gefesselt. Aktiviere das Bollwerk und befreie danach deinen König aus der Fesselung!',
      en: 'Your e4 Rook is pinned to your b1 King by Bg6. Anchor Bulwark first, then step your King off the diagonal!',
    },
    hint: {
      de: 'Aktiviere Bollwerk auf Te4 (2 gegnerische Züge unschlagbar, 1 eigener Zug unbeweglich) und ziehe im nächsten Zug Kb1 nach a1 oder c1.',
      en: 'Activate Bulwark on Re4 (invulnerable for 2 enemy turns, frozen 1 own turn), then unpin with Kb1-a1 or Kb1-c1.',
    },
    success: {
      de: 'Perfekt geplant! Weil das Bollwerk zwei gegnerische Züge hält, bleibt Te4 auch nach dem Königszug geschützt und entkommt danach frei.',
      en: 'Textbook timing! Because Bulwark lasts 2 enemy turns, Re4 stays invulnerable while your King steps off the pin, then escapes safely.',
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
      de: 'Monarch — Die einzige Fluchtlinie',
      en: 'Monarch — The Open Escape Lane',
    },
    prompt: {
      de: 'Dein König auf e1 steht im Schach und hätte im normalen Schach verloren! Finde das einzige freie 2-Felder-Gleitfeld für den Monarchen.',
      en: 'Your e1 King is in check and mated in standard chess! Find the only unobstructed 2-square slide for Monarch.',
    },
    hint: {
      de: 'Der Monarch darf nicht über eigene Bauern (d2, e2) springen — doch über das freie Feld f2 gleitet er sicher bis nach g3!',
      en: 'Monarch cannot jump over your d2 or e2 pawns — but through the empty f2 square it slides safely to g3!',
    },
    success: {
      de: 'Entkommen! Über die offene Diagonale e1-f2-g3 entzieht sich der Monarch dem Grundreihenschach auf ein sicheres Feld.',
      en: 'Escaped! Sliding along the open e1-f2-g3 diagonal carries Monarch cleanly out of check onto a safe square.',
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
      de: 'Kaiserin — Sprung über den Bauernwall',
      en: 'Empress — Over the Pawn Wall',
    },
    prompt: {
      de: 'Der schwarze Bauer auf f5 bedroht deine Dame auf e4, doch die gegnerische Dame auf g5 steht ungedeckt hinter dem Wall. Schlag zu!',
      en: 'Black’s f5 pawn threatens your e4 Queen, but Black’s Queen on g5 stands undefended behind the pawn wall. Strike!',
    },
    hint: {
      de: 'Aktiviere die Kaiserin auf De4 und springe im Rösselsprung nach g5 — kein Schach, aber die schwarze Dame ist weg!',
      en: 'Activate Empress on Qe4 and knight-leap to g5 — no check given, and Black’s Queen vanishes!',
    },
    success: {
      de: 'Volltreffer! De4×g5 überspringt die Bauernkette ohne Schach und kassiert die ungedeckte schwarze Dame.',
      en: 'Bullseye! Qe4×g5 leaps straight over the pawn chain without giving check and wins Black’s undefended Queen.',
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
