// Alle Bretter und Figurensätze an einer Stelle; Oberfläche, Tests und Messskript lesen diese Listen. Was erst ein Erfolg freischaltet: rewards.ts.
// Ein neuer Eintrag braucht: Brett = Farben in src/app.css und Namen in i18n.ts, Figurensatz = Ordner src/assets/pieces/<id>/ mit LICENSE. Die Tests melden, was fehlt.
export const THEMES = ['walnut', 'slate', 'tournament', 'sea'] as const;
export type ThemeId = (typeof THEMES)[number];

/** Unabhängig vom Brett wählbar, Vorgabe: Merida. */
export const PIECE_SETS = [
  { id: 'merida', name: 'Merida' },
  { id: 'chessnut', name: 'Chessnut' },
  { id: 'cburnett', name: 'Cburnett' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'rhosgfx', name: 'RhosGFX' },
] as const;
export type PieceSet = (typeof PIECE_SETS)[number]['id'];
