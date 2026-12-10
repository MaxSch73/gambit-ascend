// Verdrahtung der anonymen Zähler (Logik und Regeln in counter.ts). Ohne eingetragenes Supabase-Projekt tut sie nichts.
import { createCounter } from './counter.ts';

export const counter = createCounter({
  url: (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '',
  key: (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '',
});
