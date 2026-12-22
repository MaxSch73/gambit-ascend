// Figuren-SVGs, ein Ordner pro Set (Lizenz je Set in src/assets/pieces/<set>/LICENSE).
// Liest das gewählte Set aus prefs, damit jede Anzeige beim Umschalten mitzieht.
import type { Color, Kind } from '../core/chess';
import type { PieceSet } from './looks';
import { pieceSet } from './prefs.svelte';

const files = import.meta.glob('../assets/pieces/*/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const pieceUrl = (c: Color, k: Kind, set: PieceSet = pieceSet()): string => files[`../assets/pieces/${set}/${c}${k.toUpperCase()}.svg`];
