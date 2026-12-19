// Kampagne: feste Kapitel gegen den Bot, die die Karten nach und nach einführen. Fortschritt nur lokal.
import type { Loadout } from '../core/chess.ts';
import type { BotLevel } from './bot.ts';
import type { LocalizedText } from './puzzles.ts';

export interface Chapter {
  title: LocalizedText;
  story: LocalizedText;
  level: BotLevel;
  me: Loadout;
  bot: Loadout;
}

const L = (evo: Loadout['evo'], hero: Loadout['hero'], champ: Loadout['champ']): Loadout => ({ evo, hero, champ });

export const CHAPTERS: readonly Chapter[] = [
  {
    title: { de: 'Der Lehrling', en: 'The Apprentice' },
    story: { de: 'Beide Seiten haben nur den Veteran. Lerne, wann der Seitenschritt eine Linie öffnet.', en: 'Both sides only have the Veteran. Learn when the sidestep opens a file.' },
    level: 1, me: L('p', null, null), bot: L('p', null, null),
  },
  {
    title: { de: 'Der lange Sprung', en: 'The Long Leap' },
    story: { de: 'Dein Springer lernt den Kamelsprung. Der Gegner hält mit dem Schildträger dagegen.', en: 'Your Knight learns the camel leap. The opponent answers with the Shieldbearer.' },
    level: 1, me: L('n', 'p', null), bot: L('p', 'p', null),
  },
  {
    title: { de: 'Farbenspiel', en: 'Change of Colour' },
    story: { de: 'Läufer, die die Farbe wechseln, und ein Kundschafter, der Figuren tauscht.', en: 'Bishops that switch colour and a Scout that swaps pieces.' },
    level: 1, me: L('b', 'n', null), bot: L('n', 'b', null),
  },
  {
    title: { de: 'Durch die Mauer', en: 'Through the Wall' },
    story: { de: 'Der Rammbock springt über eigene Figuren. Der Gegner ist jetzt aufmerksamer.', en: 'The Battering Ram jumps over its own pieces. The opponent is sharper now.' },
    level: 2, me: L('r', 'b', null), bot: L('b', 'r', null),
  },
  {
    title: { de: 'Der Monarch', en: 'The Monarch' },
    story: { de: 'Nach der Eröffnung gleitet dein König bis zu 2 Felder, sogar aus dem Schach. Der Gegner kann das auch.', en: 'After the opening your King glides up to 2 squares, even out of check. So can the opponent’s.' },
    level: 2, me: L('n', 'p', 'k'), bot: L('r', 'n', 'k'),
  },
  {
    title: { de: 'Die Kaiserin', en: 'The Empress' },
    story: { de: 'Deine Dame springt wie ein Springer, zieht danach aber kurz nur wie ein König.', en: 'Your Queen jumps like a Knight, but then briefly moves only like a King.' },
    level: 2, me: L('p', 'r', 'q'), bot: L('n', 'b', 'q'),
  },
  {
    title: { de: 'Das Bollwerk', en: 'The Bulwark' },
    story: { de: 'Ein unschlagbarer Turm gegen eine Kaiserin. Der Bot rechnet jetzt tief.', en: 'An untouchable Rook against an Empress. The bot now calculates deeply.' },
    level: 3, me: L('b', 'r', 'k'), bot: L('r', 'n', 'q'),
  },
  {
    title: { de: 'Großmeister', en: 'Grandmaster' },
    story: { de: 'Volle Ausrüstung auf beiden Seiten, stärkster Bot. Das Finale.', en: 'Full loadouts on both sides, strongest bot. The finale.' },
    level: 3, me: L('n', 'b', 'q'), bot: L('p', 'r', 'k'),
  },
];

export const sanitizeProgress = (x: unknown): number =>
  Number.isInteger(x) && (x as number) >= 0 ? Math.min(x as number, CHAPTERS.length) : 0;

/** Welche Kapitel die Kampagne zeigt: die ersten open sind spielbar, next (Index) ist das nächste gesperrte, more der Rest dahinter. */
export function visibleChapters(done: number, total: number): { open: number; next: number | null; more: number } {
  const open = Math.min(Math.max(done, 0) + 1, total);
  return { open, next: open < total ? open : null, more: Math.max(0, total - open - 1) };
}

/** Womit die Kampagne nach einer Partie weitermacht: Kapitelindex zum Starten oder `done` nach dem Sieg im letzten Kapitel. Niederlage wiederholt das Kapitel. */
export const chapterAfter = (idx: number, won: boolean, total: number): number | 'done' =>
  !won ? idx : idx + 1 < total ? idx + 1 : 'done';

/** „Fortschritt sichern“ nach der Partie: nur beim ersten Sieg in Kapitel 1, also mit Kapitelstand 0 vor der Partie (`doneBefore`). */
export const offerSaveProgress = (chapter: number | undefined, won: boolean, doneBefore: number | undefined): boolean =>
  chapter === 0 && won && doneBefore === 0;
