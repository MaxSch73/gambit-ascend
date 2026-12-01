// Einstellungen pro Gerät. localStorage kann fehlen (privates Fenster), dann gelten die Vorgaben.
export type BoardTheme = 'walnut' | 'slate' | 'tournament';
export const THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'walnut', name: 'Nussbaum' },
  { id: 'slate', name: 'Schiefer' },
  { id: 'tournament', name: 'Turnier' },
];

function load(key: string): string | null {
  try { return localStorage.getItem('s27:' + key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem('s27:' + key, value); } catch { /* egal */ }
}

const storedTheme = load('board');
export const prefs = $state({
  board: (THEMES.some((t) => t.id === storedTheme) ? storedTheme : 'walnut') as BoardTheme,
  sound: load('sound') !== 'off',
  motion: load('motion') !== 'off',
});

export function setBoard(t: BoardTheme) { prefs.board = t; save('board', t); }
export function toggleSound() { prefs.sound = !prefs.sound; save('sound', prefs.sound ? 'on' : 'off'); }
export function toggleMotion() { prefs.motion = !prefs.motion; save('motion', prefs.motion ? 'on' : 'off'); }

export function nextTheme() {
  const i = THEMES.findIndex((t) => t.id === prefs.board);
  setBoard(THEMES[(i + 1) % THEMES.length].id);
}
