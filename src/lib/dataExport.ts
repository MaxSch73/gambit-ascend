// „Meine Daten herunterladen“: ergänzt die Antwort von export_my_data() um die gewählten Karten. Rein, ohne Supabase.
import type { Color, Loadout } from '../core/chess.ts';

/** Spalten einer eigenen Partie, in denen Karten stehen: `loadout_*` die geltenden, `setup_*` die Meldung der Seite
 *  (eigene Karten samt Nonce; ältere Zeilen: die Meldung über beide Seiten). */
export interface CardRow {
  id: string;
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

export function withMyCards<T extends { matches: { id: string; color: Color }[] }>(data: T, rows: CardRow[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    ...data,
    matches: data.matches.map((m) => {
      const r = byId.get(m.id);
      return { ...m, my_cards: r?.[`loadout_${m.color}`] ?? reported(r?.[`setup_${m.color}`], m.color) };
    }),
  };
}
