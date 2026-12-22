# Schema und Edge Functions live einspielen

Für jeden PR, der `supabase/` ändert oder eine Datei, die `scripts/sync-functions.ts` in die Functions kopiert. Der Agent spielt selbst ein, immer die ganze Datei `supabase/schema.sql`.

**Freigabe:** `execute_sql` über das Supabase-MCP verlangt eine Bestätigung des Nutzers am Bildschirm und läuft ohne Antwort ab. Vorher fragen, ob der Nutzer da ist, bei längerer Arbeit gleich am Anfang.

## Vor dem Merge: nur wenn `schema-check` im PR rot ist
Dann fehlen live Spalten oder RPCs, die der PR liest.

1. Ergänzt die Schemaänderung nur, laufen Live-App und Edge Functions damit weiter. Sonst zuerst ein eigener PR mit dem ergänzenden Teil.
2. `origin/main` hineinholen, sonst setzt die ganze Datei neuere Funktionen zurück.
3. Schema einspielen und prüfen wie unten, CI-Lauf neu starten, gleich danach mergen.

## Nach dem Merge
Vom gemergten Stand (`origin/main`), erst das Schema, dann die Functions.

1. **Schema** (wenn `supabase/schema.sql` geändert und noch nicht eingespielt ist): die ganze Datei auf der Live-Datenbank ausführen (Supabase-MCP `execute_sql` oder SQL Editor), dann `supabase/live-probe.sql` (gut ist „Probe bestanden“) und die passenden Punkte aus [SUPABASE-CHECKLIST.md](SUPABASE-CHECKLIST.md). Bis dahin steht das Deploy auf Rot; danach den neuesten Lauf auf `main` neu starten.
2. **Functions** (wenn `supabase/functions/` oder eine kopierte Datei geändert ist): im Hauptordner `git pull --ff-only`, dann `npm run fn:deploy -- --yes`. Nur dort liegt `.env`; meldet `schema-check` „übersprungen“, fehlt sie.
