// Einstellungen pro Gerät. localStorage kann fehlen (privates Fenster), dann gelten die Vorgaben.
import { detectLang, type Lang, type ThemeId } from './i18n';
import { readText, writeText } from './storage';

export type BoardTheme = ThemeId;
export const THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'walnut', name: 'Nussbaum' },
  { id: 'slate', name: 'Schiefer' },
  { id: 'tournament', name: 'Turnier' },
];

// Figuren-Sets, unabhängig vom Brett-Theme wählbar (Vorgabe: Merida).
export type PieceSet = 'merida' | 'chessnut' | 'cburnett';
export const PIECE_SETS: { id: PieceSet; name: string }[] = [
  { id: 'merida', name: 'Merida' },
  { id: 'chessnut', name: 'Chessnut' },
  { id: 'cburnett', name: 'Cburnett' },
];

const storedTheme = readText('s27:board', '');
const storedPieces = readText('s27:pieces', '');
const storedLang = readText('s27:lang', '');
const initialLang: Lang =
  storedLang === 'de' || storedLang === 'en'
    ? storedLang
    : detectLang(typeof navigator !== 'undefined' ? navigator.language : undefined);

export const prefs = $state({
  board: (THEMES.some((t) => t.id === storedTheme) ? storedTheme : 'walnut') as BoardTheme,
  sound: readText('s27:sound', 'on') !== 'off',
  motion: readText('s27:motion', 'on') !== 'off',
  /** Kurzes Vibrieren bei Schlag und Schach (nur Geräte mit navigator.vibrate). */
  vibrate: readText('s27:vibrate', 'on') !== 'off',
  /** Zugliste mit Figurinen (aus = Buchstaben der Sprache). */
  figurines: readText('s27:figurines', 'on') !== 'off',
  lang: initialLang,
  /** Regeltexte in der Kartenleiste während der Partie (aus = nur Name und Zustand). */
  cardText: readText('s27:cardText', 'on') !== 'off',
  /** Fokus-Modus: in der Partie nur Brett, Spielerleisten, Karten-Chips und Zugliste. */
  focus: readText('s27:focus', 'off') === 'on',
  /** Taste „F“ schaltet den Fokus-Modus um (abschaltbar: eine Einzeltaste ohne Zusatztaste, WCAG 2.1.4). */
  focusKey: readText('s27:focusKey', 'on') !== 'off',
  pieces: (PIECE_SETS.some((p) => p.id === storedPieces) ? storedPieces : 'merida') as PieceSet,
});

export function setBoard(t: BoardTheme) { prefs.board = t; writeText('s27:board', t); }
export const pieceSet = (): PieceSet => prefs.pieces;
export function setPieces(p: PieceSet) { prefs.pieces = p; writeText('s27:pieces', p); }
export function toggleSound() { prefs.sound = !prefs.sound; writeText('s27:sound', prefs.sound ? 'on' : 'off'); }
export function toggleMotion() { prefs.motion = !prefs.motion; writeText('s27:motion', prefs.motion ? 'on' : 'off'); }
export function toggleVibrate() { prefs.vibrate = !prefs.vibrate; writeText('s27:vibrate', prefs.vibrate ? 'on' : 'off'); }
export function toggleFigurines() { prefs.figurines = !prefs.figurines; writeText('s27:figurines', prefs.figurines ? 'on' : 'off'); }
export function toggleCardText() { prefs.cardText = !prefs.cardText; writeText('s27:cardText', prefs.cardText ? 'on' : 'off'); }
export function toggleFocus() { prefs.focus = !prefs.focus; writeText('s27:focus', prefs.focus ? 'on' : 'off'); }
export function toggleFocusKey() { prefs.focusKey = !prefs.focusKey; writeText('s27:focusKey', prefs.focusKey ? 'on' : 'off'); }
export function setLang(l: Lang) { prefs.lang = l; writeText('s27:lang', l); }
export function toggleLang() { setLang(prefs.lang === 'de' ? 'en' : 'de'); }

export function nextTheme() {
  const i = THEMES.findIndex((t) => t.id === prefs.board);
  setBoard(THEMES[(i + 1) % THEMES.length].id);
}

export function nextPieces() {
  const i = PIECE_SETS.findIndex((p) => p.id === prefs.pieces);
  setPieces(PIECE_SETS[(i + 1) % PIECE_SETS.length].id);
}
