// „Meine Daten herunterladen“: ergänzt die Antwort von export_my_data() um die gewählten Karten. Rein, ohne Supabase.
import type { Color, Loadout } from '../core/chess.ts';

/** Spalten einer eigenen Partie, in denen Karten stehen: `loadout_*` gewertet, `setup_*` die Meldung einer Seite über beide. */
export interface CardRow {
  id: string;
  loadout_w: Loadout | null; loadout_b: Loadout | null;
  setup_w: Record<Color, Loadout> | null; setup_b: Record<Color, Loadout> | null;
}

export function withMyCards<T extends { matches: { id: string; color: Color }[] }>(data: T, rows: CardRow[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    ...data,
    matches: data.matches.map((m) => {
      const r = byId.get(m.id);
      return { ...m, my_cards: r?.[`loadout_${m.color}`] ?? r?.[`setup_${m.color}`]?.[m.color] ?? null };
    }),
  };
}
