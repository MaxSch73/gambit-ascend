# Gambit Ascend

Schach mit Evolutionen, Helden und Champions, lokal oder online (P2P) spielbar. Vite + TypeScript + Svelte 5, Deploy auf GitHub Pages bei Push auf `main`.

## Struktur
- `src/core/chess.ts`: gesamte Spiellogik inkl. Karten (`EVOS`, `HEROES`, `CHAMPS`). Kein DOM, kein Zufall, keine Uhrzeit: beide Spieler rechnen online dieselbe Partie.
- `src/net.ts`: trystero (WebRTC) bzw. `BroadcastChannel` mit `?net=local`; scheitert die Direktverbindung, holt `src/lib/turn.ts` Zugangsdaten für die Weiterleitung.
- `src/App.svelte` (Kopf, Hash-Router-Verdrahtung), `src/screens/` (ein Bildschirm pro Datei), `src/Board.svelte` (Brett, Fähigkeiten), `src/Picker.svelte` (Kartenwahl).
- `src/lib/`: ein Modul je Aufgabe, Übersicht mit `head -qn 1 src/lib/*.ts` (neue Module beginnen mit so einer Zeile). Einstieg: `session.svelte.ts` (gemeinsamer Zustand `app`), `match.ts` (laufende Partie, jeder Zug), `room.ts` (Online-Verbindung, alle Netz-Nachrichten). Logik mit Zustand steht in Modulen ohne Svelte (`docs/adr/0002-app-als-sammelobjekt.md`).
- `tests/*.test.ts`: Tests mit `node:assert`, ohne Framework; `npm test` (`tests/run.ts`) führt jede Datei aus. Online-Abläufe mit zwei Räumen (`src/lib/room.ts`): `tests/room.test.ts`.
- `supabase/schema.sql` ist idempotent und wird immer ganz ausgeführt (wer und wann: `docs/EINSPIELEN.md`); nach jeder Änderung `npm run schema-version`. `supabase/live-probe.sql` prüft das Verhalten live und rollt alles zurück, neues Verhalten dort ergänzen; Handgriffe im Browser stehen in `docs/SUPABASE-CHECKLIST.md`. Ohne Datenbank prüfbar: `tests/db.test.ts` führt es in PGlite (echtes Postgres) zweimal aus und macht Rechte-Proben; neue Rechte dort mit einer Probe absichern. `scripts/schema-check.ts` bricht PR und Deploy ab, solange live Spalten oder RPCs fehlen, die der Code liest, und das Deploy auch, solange live ein anderer Stand läuft (`schema_version()`).
- `supabase/functions/ranked/`: Edge Function für gewertete Partien, mit Adapter und Schema in PGlite getestet in `tests/rankedE2e.test.ts`. Anfragen prüft `handler.ts` dort, Signaturen `store()` in `src/core/rankedFlow.ts`, nicht `judge`; Doppel-Signaturen erkennt `mergeRecords` in `src/core/ranked.ts`. Code aus `src/core` kommt über `scripts/sync-functions.ts` hinein: braucht sie ein neues Modul, dort eintragen.
- `supabase/functions/turn/`: gibt kurzlebige TURN-Zugangsdaten aus und prüft den Verbrauch; die Kostengrenzen stehen in `supabase/schema.sql`, Block „TURN“.

## Regeln
- Neue Karte = Eintrag in `EVOS`/`HEROES`/`CHAMPS` plus Logik in `covers`/`pseudoMoves`/`heroTargets`/`abilityActions`/`perform` plus volle Regel in `src/lib/i18n.ts` (`EVO_COPY`/`HERO_COPY`/`CHAMP_COPY`) plus Test.
- Kartenwerte und Kurzsätze stehen in `chess.ts`, die vollen Kartenregeln in `src/lib/i18n.ts` (Zahlen aus den Konstanten in `chess.ts`); README nennt keine Werte, sondern verweist dorthin.
- Vor Änderungen an Netz-Nachrichten (`room.ts`, `protocol.ts`), `supabase/` oder Wertung `CODING_STANDARDS.md` lesen; Reviewer prüfen dagegen.

## Git und Ablauf
- `main` ist die Live-Version: jeder Merge auf `main` geht sofort live. Nie direkt auf `main` committen oder pushen.
- Jede Session arbeitet in einem eigenen Worktree auf eigenem Branch von frischem `origin/main`, ein Worktree pro Pull Request: Start mit `claude -w <nummer>-<kurzname>`; ohne `-w` als Erstes EnterWorktree mit diesem Namen. Der Hauptordner bleibt auf `main`. Bei `/implement-spec` ein Integrations-Branch pro Spec mit Worktree je Ticket, wie der Skill es vorsieht.
- Mehrere Sessions dürfen parallel laufen. Committet werden nur eigene Änderungen: vor `git add <datei>` deren `git diff` ansehen. Vor dem PR den aktuellen Stand holen, damit die CI ihn prüft: `git fetch`, dann vor dem ersten Push `git rebase origin/main`, danach `git merge origin/main`.
- Prüfstufe, im Zweifel streng:
  - Streng: alles, was Netz-Nachrichten, laufende oder gewertete Partien (auch `match.ts`), Warteschlange, Konto oder gespeicherte Spielerdaten verarbeitet, dazu `supabase/`, `src/core/`, Abhängigkeiten, CI und Deploy. `/code-review` und `security-review` gegen `origin/main` ohne offene Punkte. Ändern Korrekturen danach Netz-Nachrichten, `supabase/` oder Wertung, prüft ein zweiter Durchgang deren Diff.
  - Leicht: alles andere mit Code. Ein Prüfer (`sonnet`) liest einmal den Diff und meldet nur Kritisches in höchstens 10 Zeilen.
  - Ohne Prüfer: Texte, Doku, Regeln und kleine Korrekturen. Der Hauptchat sieht den Diff selbst an.
- Ein PR umfasst ein Thema, Richtwert fünf Issues oder mehr. Geprüft wird einmal am Schluss, nicht je Issue.
- Fertig heißt: Prüfbefehle lokal grün, Prüfung nach Prüfstufe erledigt, dann ein PR gegen `main` mit `Closes #<nummer>` für jedes erledigte Issue. Die CI prüft jeden PR mit denselben Schritten wie das Deploy, Smoke-Test inklusive.
- Mergen darf der Agent selbst, sobald die CI grün ist: `gh pr merge <nr> --squash && git push origin --delete <branch>`, danach den eigenen Worktree samt Branch entfernen (ExitWorktree `remove`). Offen lassen und den Nutzer fragen, wenn der PR eine Entscheidung braucht, die weder im Issue noch in der Spec steht.
- Zeigt ein PR gar keinen CI-Lauf, hat er Konflikte mit `main` (`gh pr view <nr> --json mergeable`): `origin/main` hineinholen, dann läuft sie an.
- Rote CI beheben, nicht umgehen. Ist nur `schema-check` rot: `docs/EINSPIELEN.md`.
- Ändert der PR `supabase/` oder eine Datei, die `scripts/sync-functions.ts` kopiert (auch `src/core/chess.ts`), ist er erst fertig, wenn der Agent Schema und Functions live eingespielt hat. Vor dem Merge `docs/EINSPIELEN.md` lesen.
- Löscht oder überschreibt eine Schemaänderung bestehende Daten von Spielern: vorher den Nutzer fragen.
- `.claude/` wird nicht committet. Im Hauptordner ist es aus einem Worktree nur lesbar: Ergebnis unter demselben Pfad im Worktree ablegen und dem Nutzer den `cp`-Befehl nennen, bevor der Worktree entfernt wird.

## Prüfbefehle (vor „fertig“)
`npm run check` führt alle Schritte der CI aus. Einzeln während der Arbeit: `node --no-warnings tests/<name>.test.ts`, `npm run fn:check` (Edge Functions, `tsc` prüft sie nicht), `npm run smoke -- <name>` (Datei in `scripts/smoke/`, braucht `npm run build`).
Oberfläche im Browser prüfen: `npx vite preview`, zwei Tabs mit `?net=local` für den Online-Ablauf.

## Agent skills

### Issue tracker

Issues liegen in GitHub Issues von `MaxSch73/gambit-ascend` (`gh`-CLI). Siehe `docs/agents/issue-tracker.md`.

### Triage labels

Die fünf Standard-Labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Siehe `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` und `docs/adr/` im Hauptordner. Siehe `docs/agents/domain.md`.
