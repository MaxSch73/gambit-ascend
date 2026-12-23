# Coding-Standards: Netz und Datenbank

Für Implementer und Reviewer. Mechanisch prüfbare Regeln stehen nicht hier, sondern als Test in `tests/schema.test.ts`: `security definer` nur mit `set search_path`, jede Tabelle mit RLS, jedes `update` und `delete` mit `where`, `profiles` nur spaltenweise lesbar, jede Spalte und RPC, die der Code nutzt, existiert in `supabase/schema.sql`. Rechte-Proben gegen echtes Postgres (anon/authenticated dürfen, was sie sollen, und nicht mehr) stehen in `tests/db.test.ts`.

Was ein Test nicht fängt, prüft das Review:

- **Frische für Peer-Nachrichten, die Sitz oder Gerät wechseln.** Wer einen Sitz übernimmt, eine Partie wiederaufnimmt oder ein Gerät wechselt, beweist das mit einer Antwort auf eine Challenge oder mit einer einmaligen Nonce. Eine mitgeschnittene Nachricht darf beim zweiten Senden nichts bewirken.
- **Schlüssel und Geheimnisse gehen an genau einen Peer.** Nie per `sendAll` oder an den ganzen Raum, dort hören Zuschauer mit.
- **Signierte Einträge: Einreicher und Empfänger klären.** Für jede Art von Eintrag, die ein Ergebnis ändert, steht fest, welche Seite sie einreichen darf und wie die andere davon erfährt. Was das Brett der Gegenseite nicht zeigt, ändert ihr Ergebnis nicht. Ein Test spielt den Fall, dass eine Seite den Eintrag verschweigt.
- **Wertungen unter Sperre.** Rechnet die Edge Function oder SQL eine Wertung, dann unter Zeilensperre (`for update`) oder optimistisch geprüft, also mit der Partienzahl, auf der gerechnet wurde, und Abbruch, wenn sie nicht mehr stimmt. Kein Lesen, Rechnen und Schreiben ohne eine der beiden.
- **Neue Spalten in `profiles` sind zuerst unsichtbar.** Die Leseregel gilt für alle Zeilen, darum steht jede lesbare Spalte einzeln im `grant select (...)`. Eine neue Spalte kommt nur dorthin, wenn sie öffentlich sein darf. Private Werte liest der Client über eine RPC für das eigene Konto (Muster: `is_admin()`).
- **Netz-Eingaben sind fremd.** Züge und Karten nur über `play()` bzw. `sanitizeLoadout()` übernehmen. Ergebnisse ohne Zug (`end`) nur über `parseResult()` und `mergeResults()`, geprüft an der eigenen Beobachtung. Ausnahme: In gewerteten Partien entscheidet der Server, sein Urteil gilt ohne diese Prüfung (`verdict()` in `src/lib/match.ts`).
