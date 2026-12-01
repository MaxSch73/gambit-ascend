// Einstellungen pro Gerät. localStorage kann fehlen (privates Fenster), dann gelten die Vorgaben.
import { detectLang, type Lang, type ThemeId } from './i18n';
import { readText, writeText } from './storage';

export type BoardTheme = ThemeId;
export const THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'walnut', name: 'Nussbaum' },
  { id: 'slate', name: 'Schiefer' },
  { id: 'tournament', name: 'Turnier' },
];

const storedTheme = readText('s27:board', '');
const storedLang = readText('s27:lang', '');
const initialLang: Lang =
  storedLang === 'de' || storedLang === 'en'
    ? storedLang
    : detectLang(typeof navigator !== 'undefined' ? navigator.language : undefined);

export const prefs = $state({
  board: (THEMES.some((t) => t.id === storedTheme) ? storedTheme : 'walnut') as BoardTheme,
  sound: readText('s27:sound', 'on') !== 'off',
  motion: readText('s27:motion', 'on') !== 'off',
  lang: initialLang,
});

export function setBoard(t: BoardTheme) { prefs.board = t; writeText('s27:board', t); }
export function toggleSound() { prefs.sound = !prefs.sound; writeText('s27:sound', prefs.sound ? 'on' : 'off'); }
export function toggleMotion() { prefs.motion = !prefs.motion; writeText('s27:motion', prefs.motion ? 'on' : 'off'); }
export function setLang(l: Lang) { prefs.lang = l; writeText('s27:lang', l); }
export function toggleLang() { setLang(prefs.lang === 'de' ? 'en' : 'de'); }

export function nextTheme() {
  const i = THEMES.findIndex((t) => t.id === prefs.board);
  setBoard(THEMES[(i + 1) % THEMES.length].id);
}
