// „Meine Daten herunterladen“: ergänzt die Antwort von export_my_data() um Karten und gewechselte Schlüssel. Rein, ohne Supabase.
import type { Color, Loadout } from '../core/chess.ts';
import { parseSeatKeys } from '../core/ranked.ts';

/** Spalten einer eigenen Partie, die export_my_data nicht liefert. Karten: `loadout_*` die geltenden, `setup_*` die
 *  Meldung der Seite (eigene Karten samt Nonce; ältere Zeilen: die Meldung über beide Seiten). Schlüssel: `keys_*` die
 *  nach einem Gerätewechsel gültigen (der erste steht schon als `my_key` in der Antwort). */
export interface MatchRow {
  id: string;
  keys_w?: unknown; keys_b?: unknown;
  loadout_w: Loadout | null; loadout_b: Loadout | null;
  setup_w: Report | null; setup_b: Report | null;
}
type Report = (Loadout & { nonce?: string }) | Record<Color, Loadout>;

function reported(r: Report | null | undefined, color: Color): Loadout | null {
  if (!r) return null;
  if ('w' in r) return r[color];
  const { nonce: _nonce, ...lo } = r;
  return lo;
}

export function withMyCards<T extends { matches: { id: string; color: Color }[] }>(data: T, rows: MatchRow[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    ...data,
    matches: data.matches.map((m) => {
      const r = byId.get(m.id);
      return { ...m, my_cards: r?.[`loadout_${m.color}`] ?? reported(r?.[`setup_${m.color}`], m.color) };
    }),
  };
}

/** Je Partie nur die Wechsel der eigenen Farbe: die Zeile trägt auch die Schlüssel des Gegners. */
export function withMyKeys<M extends { id: string; color: Color }>(data: { matches: M[] }, rows: MatchRow[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    ...data,
    matches: data.matches.map((m) => ({ ...m, my_key_changes: parseSeatKeys(null, byId.get(m.id)?.[`keys_${m.color}`]).changes })),
  };
}
