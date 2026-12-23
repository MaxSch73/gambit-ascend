# Online-Funktionen einrichten (Konto, Warteschlange, Rangliste)

Gewertete Partien und Rangliste haben einen Schalter: `src/lib/rankedOpen.ts` (Oberfläche) und `ranked_open()` in `supabase/schema.sql` (Server). Ist er aus, zeigt die Seite keinen Einstieg und der Server nimmt keine neue Suche an; Konten bleiben. Zum Einschalten beide auf `true` setzen und das Schema ausführen.

Die Seite läuft ohne eigenen Server. Konten, gewertete Partien und die Rangliste brauchen ein kostenloses Supabase-Projekt. Solange keins eingetragen ist, blendet die Seite diese Funktionen aus. Die Partie selbst läuft weiter direkt zwischen den Browsern (`src/net.ts`). Supabase vermittelt die Gegner, prüft die Züge gewerteter Partien und speichert die Online-Wertung.

## Einmalig einrichten
1. Auf supabase.com ein kostenloses Projekt anlegen.
2. Im Projekt **SQL Editor** öffnen, den Inhalt von [`supabase/schema.sql`](../supabase/schema.sql) einfügen und ausführen. Erneutes Ausführen schadet nicht, auch nach jeder Änderung an der Datei: wieder komplett ausführen.
3. **Authentication → Sign In / Providers → Email**: „Confirm email“ ausschalten, sonst braucht jede Registrierung eine Bestätigungsmail. Der eingebaute Mailversand von Supabase schafft nur wenige Mails pro Stunde.
4. **Authentication → URL Configuration**: Als „Site URL“ die Adresse der GitHub-Pages-Seite eintragen, und dieselbe Adresse unter „Redirect URLs“.
5. Optional Google-Login: **Authentication → Providers → Google** aktivieren. Dafür braucht es in der Google Cloud Console einen OAuth-Client. Supabase zeigt dort die Redirect-URL, die man bei Google einträgt. Erst danach `VITE_GOOGLE_LOGIN=1` in `.env` und als GitHub-Actions-Variable setzen, sonst bleibt der Google-Knopf ausgeblendet (ohne eingeschalteten Anbieter meldet Supabase „provider is not enabled“). Vorher muss das aktuelle `supabase/schema.sql` live sein: erst damit bekommen Google-Konten einen neutralen Namen statt des Namens aus dem Google-Profil. Vor dem Einschalten in `datenschutz.html` und `privacy.html` ergänzen, was bei der Anmeldung mit Google übertragen und übernommen wird.
6. **Project Settings → API**: „Project URL“ und den „anon public“-Key eintragen, lokal in `.env` (Vorlage: `.env.example`) und für den Deploy als GitHub-Actions-Variablen gleichen Namens (**Settings → Secrets and variables → Actions → Variables**):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
   Der anon-Key ist für den Browser gedacht und darf öffentlich sein. Geschützt wird über die Row-Level-Security in `schema.sql`. Der `service_role`-Key gehört **nie** ins Repo und nie in eine `VITE_`-Variable.
7. **Edge Function „ranked“** (wertet gewertete Partien): einmalig `npx supabase login` und `npx supabase link --project-ref <ref>`, dann bei jeder Änderung an `src/core/chess.ts`, `src/core/ranked.ts`, `src/core/rankedFlow.ts`, `src/core/glicko.ts`, `src/lib/clock.ts`, `src/lib/protocol.ts`, `src/lib/modes.ts` oder `supabase/functions/ranked/`:
   ```
   npm run fn:deploy
   ```
   Das kopiert die Spiellogik nach `supabase/functions/_shared/` (nicht eingecheckt) und deployt mit `--no-verify-jwt`, weil die Funktion Spieler selbst prüft und der Cron-Aufruf kein JWT hat. Danach ein Geheimnis für den Cron-Aufruf setzen (beliebige lange Zufallszeichenkette):
   ```
   npx supabase secrets set SWEEP_SECRET=<zufall>
   ```
8. **Zeitkontrolle im Hintergrund**: Im SQL Editor dieselbe Zufallszeichenkette und die Projekt-URL im Vault ablegen (einmalig):
   ```sql
   select vault.create_secret('https://xxxx.supabase.co', 'ga_project_url');
   select vault.create_secret('<zufall>', 'ga_sweep_secret');
   ```
   Der Cron-Job `ga-ranked-sweep` aus `schema.sql` ruft damit jede Minute die Edge Function auf. Ohne diesen Schritt werden Partien, die durch Zeit oder Verlassen enden, erst gewertet, wenn ein Spieler die Seite noch offen hat.
9. Optional Captcha (Cloudflare Turnstile): bei Cloudflare ein Turnstile-Widget für die Seiten-Domain anlegen. Den geheimen Schlüssel in Supabase unter **Authentication → Attack Protection → Captcha** eintragen, den Site-Key als `VITE_TURNSTILE_SITEKEY` in `.env` und als GitHub-Actions-Variable. Beides gleichzeitig: Ist das Captcha in Supabase an, aber kein Site-Key im Build, schlägt jeder Login fehl.

## Weiterleitung (TURN) für Online-Partien
Braucht Cloudflare Realtime (Zahlungsart nötig, abgerechnet wird erst über dem Freikontingent). Ohne die Geheimnisse gibt die Function nichts aus und das Spiel verhält sich wie ohne TURN.

1. In Cloudflare unter **Realtime → TURN Server** einen TURN-Key anlegen und ein API-Token nur mit dem Recht „Account Analytics: Read“.
2. Geheimnisse der Edge Function in Supabase setzen (nie ins Repo, nie als `VITE_`-Variable): `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, `CF_ACCOUNT_ID`, `CF_ANALYTICS_TOKEN`. Dazu `SWEEP_SECRET` und die Vault-Einträge aus den Schritten 7 und 8 oben.
3. Schema ausführen, dann `npm run fn:deploy`.
4. Prüfen: Schritt „TURN“ in [SUPABASE-CHECKLIST.md](SUPABASE-CHECKLIST.md).

Ablauf: Meldet trystero eine gescheiterte Direktverbindung, holt der Browser Zugangsdaten (`src/lib/turn.ts`) und betritt denselben Raum damit neu (`src/net.ts`). Solange zeigt die Lobby, dass eine Weiterleitung versucht wird; ohne Zugangsdaten oder ohne Verbindung nach zwei Minuten folgt die übliche Fehlermeldung. Zuschauer bekommen keine Weiterleitung. Die Function (`supabase/functions/turn`) braucht kein Konto; Gültigkeit 2 Stunden, die Grenzen (Verbrauch, Alter der Prüfung, Ausgaben je Tag und Anschluss) stehen in `supabase/schema.sql`. Der Cron-Job `ga-turn-sweep` fragt jede Minute den Verbrauch ab (`egressBytes` des ganzen Kontos über 31 Tage) und widerruft an der Grenze alle noch gültigen Zugangsdaten, ebenso wenn der letzte gültige Wert älter als 15 Minuten ist (kürzere Ausfälle trennen keine laufende Partie). Von Hand abschalten: `update public.turn_state set enabled = false;`.

## Wie es funktioniert
- **Warteschlange**: `join_queue` sucht einen Gegner mit gleicher Bedenkzeit, gleichem Format und ähnlicher Online-Wertung. Das Fenster wächst mit der Wartezeit. Wer sucht, frischt alle 2 s sein Lebenszeichen auf (`poll_queue`). Wer 20 s schweigt (Tab zu, Rechner im Ruhezustand), fällt aus der Suche; beim Schließen des Tabs verlässt man sie sofort. Je Konto läuft höchstens eine gewertete Partie: Solange sie läuft, lehnt `join_queue` eine neue Suche ab.
- **Partiestart**: Beide Seiten erzeugen ein Schlüsselpaar und binden den öffentlichen Schlüssel an ihre Seite (`register_key`). Dann hinterlegt jede Seite eine Prüfsumme ihrer Karten samt Nonce (`commit_setup`); ein neues Gerät darf sie ersetzen, solange noch keine Seite gemeldet hat. Erst wenn beide liegen, meldet sie Karten und Nonce (`report_loadout`). Die Edge Function prüft die Meldung gegen die Prüfsumme und legt die Karten fest: bei Spiegelpartien aus beiden Nonces gewürfelt, bei freier Wahl die gemeldeten, beim Abwechselnd-Wählen aus den signierten Schritten beider Seiten (Einträge der Art `draft`, je Schritt die Frist eines Zugs ohne Uhr). Erst dann nimmt sie Züge an, und beide Seiten beginnen die Partie aus diesen Daten (`startFromServer()` in `src/lib/room.ts`), auch ohne direkte Verbindung; ebenso stellen ein neues Gerät oder ein neu geladener Tab den Stand wieder her. Die Fristen stehen in `src/core/ranked.ts`: Wer `SETUP_MS` nach der Meldung des Gegners nicht gemeldet hat, wer `SETUP_MS` nach dem Beginn als Einziger keine Prüfsumme hinterlegt hat oder etwas meldet, das nicht zur Prüfsumme passt, verliert; sonst wird eine Partie ohne Karten nicht gewertet. Macht Weiß keinen ersten Zug (weg länger als `ABSENT_MS` oder `ABORT_MS` gewartet), verliert Weiß, solange Schwarz noch da ist, sonst wird nicht gewertet. Den Grund speichert `matches.reason`; beide Seiten sehen ihn.
- **Züge**: Jeder Zug, jede Aufgabe und jede Remis-Zustimmung wird vom Spieler signiert, zusammen mit allen Zügen davor (`recordText()` in `src/core/ranked.ts`), und mit Signatur an den Gegner geschickt. Auch die Ablehnung eines Remis ist signiert (`nodraw`), der Anbieter reicht sie ein; bei diesem Halbzug kommt dann keines mehr zustande. Der Gegner nimmt nur Züge mit gültiger Signatur an. Beide Clients schicken alle signierten Einträge an die Edge Function „ranked“. Sie prüft die Signatur und speichert in `match_records` nur, was zum nachgespielten Stand passt (Züge fortlaufend von der Seite am Zug, `acceptRecords()` in `src/core/ranked.ts`).
- **Zweiter Weg über den Server**: Die Antwort der Function nennt ihren Halbzug, die Einträge der Gegenseite ab dem Halbzug des Aufrufers (dazu eigene, wo er etwas anderes vorgelegt hat, als gilt) und, wenn entschieden, Ergebnis und Grund. Der Client prüft die Signaturen und spielt die Züge wie nach einem Wiederverbinden ein (`deliver()` in `src/lib/room.ts`); was der Server noch nicht angenommen hat, reicht er erneut ein. Eine gewertete Partie läuft so auch ohne direkte Verbindung weiter. Wie oft abgerufen wird, steht in `src/lib/rankedLog.ts`.
- **Ergebnisse ohne Zug** (Zeit, Abwesenheit) stellt in gewerteten Partien nur der Server fest; weder die eigene Uhr noch eine Meldung des Gegners beendet sie im Browser.
- **Wertung**: Die Edge Function spielt die Züge mit derselben `src/core/chess.ts` nach (`judge()` in `src/core/ranked.ts`). Sie wertet bei Matt, Patt, Remis-Regeln, Aufgabe, beidseitigem Remis (die zweite Zustimmung muss vor einer Ablehnung und vor Ablauf der Uhr kommen), illegalem Zug, abgelaufener Zeit (aus den Ankunftszeiten beim Server, mit Puffer für die Netzlatenz; ein verspätet eingereichter Zug zählt, wenn der Gegner ihn schon beantwortet hat; die Bedenkzeit läuft erst, wenn die Seite den Zug des Gegners haben konnte, gedeckelt durch `DELIVERY_BUFFER_MS` je Seite und Partie) und bei Abwesenheit (wer am Zug ist und 90 s kein Lebenszeichen schickt). Ein Ergebnis meldet niemand.
- **Warum ein Verlierer die Wertung nicht verhindern kann**: Wer nicht mehr einreicht, verliert auf Zeit, denn der Gegner reicht seine Züge weiter ein. Wer dem Server einen anderen Zug meldet als dem Gegner, hat mit demselben Schlüssel zwei Signaturen für denselben Halbzug erzeugt. Der Gegner reicht die andere ein, und die Doppel-Signatur verliert. Nach einem Gerätewechsel (`switch_key`) gelten auch Züge, die das frühere Gerät schon gezeigt hat; liegen dann zwei verschiedene vor, zählt der, der zuerst beim Server war, und das andere Brett übernimmt ihn.
- **Wertung**: Glicko-2, gerechnet in der Edge Function mit `src/core/glicko.ts`, die Datenbank verbucht nur. Wertungen mit RD über `PROVISIONAL_RD` sind vorläufig („?“, nicht in der Rangliste). Die Rangliste verlangt außerdem gewertete Partien gegen verschiedene Gegner (`leaderboard()` in `supabase/schema.sql`). Dieselbe Paarung zählt höchstens dreimal in 24 Stunden (gegen Farming mit zwei Konten).
- **Sweep**: Der Cron-Aufruf prüft alle laufenden Partien, älteste zuerst. Ein Aufruf bearbeitet höchstens `SWEEP_LIMIT` Partien (`src/core/rankedFlow.ts`), für den Rest ruft sich die Function selbst auf. Ein Fehler in einer Partie hält die übrigen nicht auf und steht im Log der Function.
- **Aufräumen**: `finalize_stale()` läuft per `pg_cron` jede Minute. Sie entfernt Geister aus der Warteschlange und bricht Partien ab, die nach 6 Stunden noch laufen.
- **Namen**: A–Z, a–z, Ziffern und dazwischen einzeln `_` oder `-`, 2 bis 20 Zeichen; eindeutig ohne Groß- und Kleinschreibung, mit kurzer Sperrliste gegen Namen, die nach Betreiber aussehen. Ein Trigger (`profiles_name_check` in `supabase/schema.sql`) prüft neue und geänderte Namen; ältere Namen bleiben.
- **Balance aus echten Partien**: `select * from card_winrates();` im SQL Editor zeigt die Gewinnrate je Karte aus gewerteten Partien. Die Karten stammen aus den Meldungen, die der Server gegen die Prüfsummen geprüft hat. Die Bot-Simulation läuft zusätzlich jeden Montag als GitHub-Action („Balance-Simulation“).
- **Kosten**: Der Gratis-Tarif reicht für einige hundert Spieler. Ein Gratis-Projekt pausiert nach einer Woche ohne Zugriffe und lässt sich im Dashboard wieder starten.

## Prüfen mit zwei Konten
Zwei Browser (oder ein normales und ein privates Fenster), zwei Konten, beide in die Suche mit gleicher Bedenkzeit. Eine Partie spielen, ein Spieler gibt auf oder wird mattgesetzt. Danach im SQL Editor:
```sql
select status, result, delta_w, delta_b, equivocated from matches order by created_at desc limit 1;
select ply, kind, by, at from match_records where match_id = (select id from matches order by created_at desc limit 1) order by ply;
```
`status` muss `done` sein, ohne dass jemand ein Ergebnis gemeldet hat. Zweiter Test: der Verlierer schließt mitten in der Partie den Tab, der andere wartet. Nach spätestens 90 s plus einer Cron-Minute ist die Partie gewertet.

## Supabase-Prüfschritte
Nach jeder SQL-Änderung: [SUPABASE-CHECKLIST.md](SUPABASE-CHECKLIST.md).
