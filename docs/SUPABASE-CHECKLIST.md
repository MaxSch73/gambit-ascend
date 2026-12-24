# Supabase-Checkliste

Nach jeder Änderung an `supabase/schema.sql`, in dieser Reihenfolge:

1. Ganze Datei `supabase/schema.sql` ausführen (SQL Editor oder Supabase-MCP `execute_sql`). Sie ist idempotent. Wann das vor und wann nach dem Merge passiert, steht in [EINSPIELEN.md](EINSPIELEN.md).
2. Ganze Datei [`supabase/live-probe.sql`](../supabase/live-probe.sql) ausführen. Sie prüft Rechte und Verhalten mit eigenen Testkonten und rollt alles zurück. Gut ist die Fehlermeldung „Probe bestanden“; „Probe FEHLER: …“ nennt die Abweichung.
3. Den Deploy-Lauf neu starten, falls er an `schema-check` hing. `schema-check` vergleicht live Spalten, RPCs und `schema_version()` mit dem Code.
4. Die Punkte unten durchgehen, die zur Änderung passen.

Neues Verhalten im Schema bekommt eine Zeile in `live-probe.sql`. Hier steht nur, was erst im Browser oder mit zwei Konten sichtbar wird. Siehe auch [ONLINE.md](ONLINE.md).

## Im Browser auf der veröffentlichten Seite

- [ ] **CSP:** Konto-Fenster öffnen (Turnstile lädt), anmelden, Rangliste öffnen und online eine Partie starten. In der Konsole steht kein „Content Security Policy“-Fehler. Bei Verstoß connect-src/frame-src in `vite.config.ts` ergänzen.
- [ ] **Registrieren:** Ein neues Konto lässt sich anlegen (prüft auch den Turnstile-Schlüssel in Supabase).
- [ ] **Konto löschen:** Nach „Konto löschen“ ist man abgemeldet und kann sich nicht mehr anmelden.
- [ ] **Datenexport:** „Meine Daten herunterladen“ liefert `gambit-ascend-daten.json` mit `profile`, `email` und `matches` (eigene Züge in `my_moves`, eigene Karten in `my_cards` und die Schlüssel nach einem Gerätewechsel in `my_key_changes`, beides ergänzt die App; der erste Schlüssel steht in `my_key`). Vom Gegner steht nur der Name darin: kein Schlüssel, keine ID, keine Züge.
- [ ] **Tageszähler:** Eine Bot-Partie starten und beenden erhöht `game_start` und `game_end` für `bot/<Format>` in `daily_counts` um je 1, Verlassen mitten in der Partie `game_abort`. Die Anfragen enthalten nur `p_event` und `p_key`.
- [ ] **Fehlerzähler:** `setTimeout(() => { throw new TypeError("Test 42") })` in der Konsole ergibt heute die Zeile `TypeError: Test #`. Je Seitenaufruf werden höchstens 5 Fehlertypen gemeldet.
- [ ] **Wiederkehr:** aus, solange `REPORT_RETURN = false` in `src/lib/counter.ts` steht (Entscheidung zum Datenschutztext, #28). Zum Prüfen vorübergehend auf `true` setzen, bauen, `localStorage['s27:visits'] = '<aktuelle Woche>:1'` (z. B. `2026-W50:1`) setzen, `sessionStorage.clear()`, neu laden: genau eine Zeile `return_visit` mit leerem Schlüssel, danach `<Woche>:2`. Weitere Sitzungen derselben Woche melden nichts.
- [ ] **TURN (Verbrauch):** Geheimnisse wie in [ONLINE.md](ONLINE.md) („Weiterleitung“) gesetzt, Function `turn` veröffentlicht. Nach ein bis zwei Minuten liefert `select enabled, usage_bytes, checked_at from public.turn_state;` einen Verbrauch (nicht null) mit frischem Zeitpunkt. Bleibt `checked_at` leer, die Function-Logs lesen (Token-Recht, Konto-ID, Vault-Einträge).
- [ ] **TURN (Verbindung):** `node --no-warnings scripts/turn-probe.ts <Adresse der Seite>` meldet bei beiden Browsern „relay“, danach steht in `turn_credentials` je Browser eine Zeile.
- [ ] **TURN (Sperre):** `update public.turn_state set enabled = false;`: Nach einer Minute sind alle Zeilen in `turn_credentials` `revoked`, und das Skript endet ohne Verbindung. Danach wieder `enabled = true`.
- [ ] **Google-Anmeldung:** Vor dem Einschalten `datenschutz.html` und `privacy.html` ergänzen: was bei der Anmeldung mit Google übertragen und übernommen wird. Ob sie eingeschaltet ist, zeigt Authentication > Sign In / Providers > Google; die GitHub-Actions-Variable `VITE_GOOGLE_LOGIN` muss dazu passen. Nach dem Einschalten (ONLINE.md, Schritt 5) mit einem Google-Konto erstmals anmelden: Das Konto-Fenster fragt nach einem Namen, `profiles.name` ist `Spieler-xxxx`. „Überspringen“ behält ihn, nach dem Neuladen fragt nichts mehr. Eine Registrierung per E-Mail wird nicht gefragt.
- [ ] **Statistik für Admins:** Admin setzen, einmalig im SQL Editor: `update public.profiles set is_admin = true where id = (select id from auth.users where email = 'deine@mail.example');`. Danach erscheint „Statistik“ im Menü (mobil unter „Mehr“), und `#stats` zeigt die letzten 30 Tage. Andere sehen keinen Eintrag und landen mit `#stats` auf der Startseite.

## Mit zwei Testkonten

Diese Punkte entfallen, solange `ranked_open()` `false` liefert.

- [ ] **Wertung:** Nach einer gewerteten Partie steigt der Gewinner, der Verlierer fällt, beide `rd` sinken, `matches.delta_w/b` passen zur Differenz. Der Ergebnis-Dialog zeigt nach wenigen Sekunden „Deine Online-Wertung: <neu> (+/-<Delta>)“. Ab der 4. Partie derselben Paarung in 24 Stunden bleibt alles gleich, der Dialog zeigt (0).
- [ ] **Vorläufig:** Solange `rd > 110`, steht ein „?“ an der eigenen Wertung, und die Rangliste zeigt den Spieler nicht.
- [ ] **Gleichzeitige Wertung:** Zwei gewertete Partien desselben Spielers gleichzeitig beenden: beide zählen, `games` steigt um 2.
- [ ] **Anderes Gerät:** A (Geräte 1 und 2) und B (Gerät 3) spielen ein paar Züge. A öffnet auf Gerät 2 die Startseite, „Laufende Partie fortsetzen“ führt in die Partie. Gerät 1 zeigt „Partie auf anderem Gerät fortgesetzt“ und sendet nichts mehr, B sieht nur eine kurze Pause. Ein Zug von Gerät 2 erscheint bei B und in `match_records`, ein Zug von Gerät 1 nicht. Nach Partieende verschwindet „Laufende Partie fortsetzen“.
- [ ] **Konto löschen während einer Suche oder Partie:** Die Suche ist weg, die Partie `abandoned`, die Wertung des Gegners unverändert.