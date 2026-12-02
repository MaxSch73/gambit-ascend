# Online-Funktionen einrichten (Konto, Warteschlange, Rangliste)

Die Seite läuft ohne Server. Konten, gewertete Partien und die Rangliste brauchen ein kostenloses Supabase-Projekt. Solange keins eingetragen ist, blendet die Seite diese Funktionen aus. Die Partie selbst läuft weiter direkt zwischen den Browsern (`src/net.ts`). Supabase vermittelt nur die Gegner und speichert die Elo.

## Einmalig einrichten
1. Auf supabase.com ein kostenloses Projekt anlegen.
2. Im Projekt **SQL Editor** öffnen, den Inhalt von [`supabase/schema.sql`](../supabase/schema.sql) einfügen und ausführen. Erneutes Ausführen schadet nicht.
3. **Authentication → Sign In / Providers → Email**: „Confirm email“ ausschalten, sonst braucht jede Registrierung eine Bestätigungsmail. Der eingebaute Mailversand von Supabase schafft nur wenige Mails pro Stunde.
4. **Authentication → URL Configuration**: Als „Site URL“ die Adresse der GitHub-Pages-Seite eintragen, und dieselbe Adresse unter „Redirect URLs“.
5. Optional Google-Login: **Authentication → Providers → Google** aktivieren. Dafür braucht es in der Google Cloud Console einen OAuth-Client. Supabase zeigt dort die Redirect-URL, die man bei Google einträgt.
6. **Project Settings → API**: „Project URL“ und den „anon public“-Key in die Datei `.env` im Repo eintragen:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
   Der anon-Key ist für den Browser gedacht und darf öffentlich sein. Geschützt wird über die Row-Level-Security in `schema.sql`. Der `service_role`-Key gehört **nie** ins Repo.

## Wie es funktioniert
- **Warteschlange**: `join_queue` sucht einen Gegner mit gleicher Bedenkzeit und gleichem Format und ähnlicher Elo. Das Fenster wächst mit der Wartezeit. Gefunden wird eine Partie mit Raumcode, Weiß eröffnet den Raum und startet automatisch.
- **Wertung**: Beide melden nach der Partie das Ergebnis (`report_result`). Stimmen die Meldungen überein, verbucht der Server die Elo (K = 40 für die ersten 20 Partien, danach 20). Widersprechen sie sich, gibt es keine Wertung. Meldet nur einer, gilt seine Meldung nach 10 Minuten.
- **Bekannte Grenze**: Der Server spielt die Züge nicht nach. Wer betrügen will, braucht einen Gegner, der nie meldet. Abhilfe bei Bedarf: eine Edge Function, die die Züge mit `src/core/chess.ts` nachrechnet.
- **Balance aus echten Partien**: `select * from card_winrates();` im SQL Editor zeigt die Gewinnrate je Karte aus gewerteten Partien. Die Bot-Simulation läuft zusätzlich jeden Montag als GitHub-Action („Balance-Simulation“).
- **Kosten**: Der Gratis-Tarif reicht für einige hundert Spieler. Ein Gratis-Projekt pausiert nach einer Woche ohne Zugriffe und lässt sich im Dashboard wieder starten.
