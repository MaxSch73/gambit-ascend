// Verdrahtung der anonymen Zähler (Logik und Regeln in counter.ts). Ohne eingetragenes Supabase-Projekt tut sie nichts.
import { countingAllowed, createCounter } from './counter.ts';

const allowed = typeof location !== 'undefined' && countingAllowed(location.hostname, location.search);

export const counter = createCounter({
  url: allowed ? ((import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '') : '',
  key: (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '',
});

/** Einmal beim Start: Wiederkehr melden (höchstens einmal pro Woche) und unbehandelte Fehler zählen (gedrosselt). */
export function initTelemetry(): void {
  counter.visit();
  addEventListener('error', (e) => {
    const err = e.error;
    if (err instanceof Error) counter.error(err.name, err.message); else counter.error('Error', e.message ?? '');
  });
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    if (r instanceof Error) counter.error(r.name, r.message); else counter.error('Rejection', '');
  });
}
