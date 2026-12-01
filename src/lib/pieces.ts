// Figuren-SVGs (cburnett, BSD-3-Clause, siehe src/assets/pieces/LICENSE).
import type { Color, Kind } from '../core/chess';

const files = import.meta.glob('../assets/pieces/cburnett/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const pieceUrl = (c: Color, k: Kind): string => files[`../assets/pieces/cburnett/${c}${k.toUpperCase()}.svg`];
