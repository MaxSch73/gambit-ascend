// Einstellungen pro Gerät. localStorage kann fehlen (privates Fenster), dann gelten die Vorgaben.
import { detectLang, type Lang } from './i18n';
import { paintArt } from './iso';
import { PIECE_SETS, THEMES, type PieceSet, type ThemeId } from './looks';
import { readText, writeText } from './storage';

const storedTheme = readText('s27:board', '');
const storedPieces = readText('s27:pieces', '');
const storedLang = readText('s27:lang', '');
const initialLang: Lang =
  storedLang === 'de' || storedLang === 'en'
    ? storedLang
    : detectLang(typeof navigator !== 'undefined' ? navigator.language : undefined);

export const SCHEMES = ['auto', 'light', 'dark'] as const;
export type Scheme = (typeof SCHEMES)[number];
const storedScheme = readText('s27:scheme', '');

export const prefs = $state({
  /** Darstellung; 'auto' folgt dem Gerät. Angewandt von public/theme.js. */
  scheme: (SCHEMES.find((s) => s === storedScheme) ?? 'auto') as Scheme,
  board: (THEMES.some((t) => t === storedTheme) ? storedTheme : 'walnut') as ThemeId,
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

const darkNow = () => typeof document !== 'undefined' && document.documentElement?.dataset.scheme === 'dark';
/** Was gerade gilt (bei 'auto' die Geräteeinstellung); Canvas-Zeichnungen zeichnen danach neu */
export const look = $state({ dark: darkNow() });
paintArt(look.dark);
if (typeof window !== 'undefined') window.addEventListener?.('ga:scheme', () => { paintArt(darkNow()); look.dark = darkNow(); });
export function setScheme(s: Scheme) {
  prefs.scheme = s;
  writeText('s27:scheme', s);
  window.dispatchEvent(new CustomEvent('ga:scheme-choice', { detail: s }));
}
export function setBoard(t: ThemeId) { prefs.board = t; writeText('s27:board', t); }
export const pieceSet = (): PieceSet => prefs.pieces;
export function setPieces(p: PieceSet) { prefs.pieces = p; writeText('s27:pieces', p); }
export function toggleSound() { prefs.sound = !prefs.sound; writeText('s27:sound', prefs.sound ? 'on' : 'off'); }
export function toggleMotion() { prefs.motion = !prefs.motion; writeText('s27:motion', prefs.motion ? 'on' : 'off'); }
/** Für Canvas-Animationen, die app.css nicht anhalten kann: Einstellung und System */
export const isStill = () => !prefs.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
export function toggleVibrate() { prefs.vibrate = !prefs.vibrate; writeText('s27:vibrate', prefs.vibrate ? 'on' : 'off'); }
export function toggleFigurines() { prefs.figurines = !prefs.figurines; writeText('s27:figurines', prefs.figurines ? 'on' : 'off'); }
export function toggleCardText() { prefs.cardText = !prefs.cardText; writeText('s27:cardText', prefs.cardText ? 'on' : 'off'); }
export function toggleFocus() { prefs.focus = !prefs.focus; writeText('s27:focus', prefs.focus ? 'on' : 'off'); }
export function toggleFocusKey() { prefs.focusKey = !prefs.focusKey; writeText('s27:focusKey', prefs.focusKey ? 'on' : 'off'); }
export function setLang(l: Lang) { prefs.lang = l; writeText('s27:lang', l); }
