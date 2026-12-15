// Wertungstext, rein: fest „1200“, vorläufig knapp „1200?“, mit `word` ausgeschrieben „1200 · vorläufig“ (GLOSSARY.md: Vorläufige Wertung).
export const formatRating = (rating: number, provisional: boolean, word?: string): string =>
  !provisional ? String(rating) : word ? `${rating} · ${word}` : `${rating}?`;

/** Änderung mit Vorzeichen, echtes Minuszeichen. */
export const signedDelta = (d: number): string => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');
