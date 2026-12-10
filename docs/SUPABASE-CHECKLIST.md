# Supabase-Checkliste

Prüfschritte im Supabase-Dashboard nach Änderungen an `supabase/schema.sql` (SQL Editor: ganze Datei ausführen, sie ist idempotent). Jede SQL-Änderung ergänzt hier ihren Schritt. Siehe auch [ONLINE.md](ONLINE.md).

- [ ] Rangliste (#18): im SQL Editor `explain select * from public.leaderboard(100);` ausführen, `profiles_rating_idx` muss im Plan oder unter Database > Indexes auftauchen.
- [ ] CSP (#12): auf der veröffentlichten Seite Konto-Fenster öffnen (Turnstile lädt), anmelden, Rangliste öffnen und online eine Partie starten; in der Browser-Konsole darf kein "Content Security Policy"-Fehler stehen. Bei Verstoß connect-src/frame-src in vite.config.ts ergänzen.
- [ ] Konto löschen (#22): Schema ausführen (ändert `matches.white/black` auf `on delete set null`). Mit zwei Testkonten A und B eine Partie abschließen (oder eine Zeile in `matches` mit Status `done` anlegen), dann als A im Konto-Dialog "Konto löschen" bestätigen. Erwartet: A ist abgemeldet und kann sich nicht mehr anmelden; Authentication > Users und `profiles` enthalten A nicht mehr; die Partie existiert weiter mit `white` bzw. `black` = null, und B behält `rating`, `games` und das Ergebnis unverändert. Läuft bei A eine Suche oder aktive Partie, ist sie danach beendet (`queue` ohne A, Partie `abandoned`). Als nicht angemeldeter Nutzer schlägt `select public.delete_account();` fehl.
