# Supabase-Checkliste

Prüfschritte im Supabase-Dashboard nach Änderungen an `supabase/schema.sql` (SQL Editor: ganze Datei ausführen, sie ist idempotent). Jede SQL-Änderung ergänzt hier ihren Schritt. Siehe auch [ONLINE.md](ONLINE.md).

- [ ] Rangliste (#18): im SQL Editor `explain select * from public.leaderboard(100);` ausführen, `profiles_rating_idx` muss im Plan oder unter Database > Indexes auftauchen.
- [ ] CSP (#12): auf der veröffentlichten Seite Konto-Fenster öffnen (Turnstile lädt), anmelden, Rangliste öffnen und online eine Partie starten; in der Browser-Konsole darf kein "Content Security Policy"-Fehler stehen. Bei Verstoß connect-src/frame-src in vite.config.ts ergänzen.
