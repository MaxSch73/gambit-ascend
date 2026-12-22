# Gambit Ascend

Schach mit Evolutionen, Helden und Champions, lokal oder online (P2P) spielbar. Vite + TypeScript + Svelte 5, Deploy auf GitHub Pages bei Push auf `main`.

## Struktur
- `src/core/chess.ts`: gesamte Spiellogik inkl. Karten (`EVOS`, `HEROES`, `CHAMPS`). Kein DOM, kein Zufall, keine Uhrzeit: beide Spieler rechnen online dieselbe Partie.
- `src/net.ts`: trystero (WebRTC) bzw. `BroadcastChannel` mit `?net=local`; scheitert die Direktverbindung, holt `src/lib/turn.ts` Zugangsdaten für die Weiterleitung.
- `src/App.svelte` (Kopf, Hash-Router-Verdrahtung), `src/screens/` (ein Bildschirm pro Datei), `src/Board.svelte` (Brett, Fähigkeiten), `src/Picker.svelte` (Loadout-Wahl).
- `src/lib/session.svelte.ts` (gemeinsamer Zustand `app`), `match.ts` (Partie-Sitzung: Start, jeder Zug, Uhr, Flagge, Gesicherte Partie, atomare Abrechnung, ohne Svelte), `play.svelte.ts` (lokal, Bot, Draft), `online.svelte.ts` (Raum öffnen/verlassen, Übergabe-Link, ein Tab je Sitz über `seatLock.ts`) mit `room.ts` (Verbindung, Commit-Reveal, Wiederaufnahme, alle Netz-Nachrichten), `ranked.svelte.ts` (Warteschlange, signierte Züge), ihre Regeln ohne Svelte in `draw.ts` (Remis-Angebot), `queue.ts` und `onlineDraft.ts`, `route.ts` (Hash-Router, Seiten-Metadaten, Titel), `analysis.ts` (Bot-freie Partieanalyse), `cards.ts` (Kartenkatalog, Laufzeit-Kartenstatus), `progress.ts` (Lernfortschritt und Gerätestände), `rulesVersion.ts` (Fingerabdruck der Regeln für Links und Gesicherte Partien).
- `tests/*.test.ts`: Tests mit `node:assert`, ohne Framework; `npm test` (`tests/run.ts`) führt jede Datei aus. Online-Abläufe mit zwei Räumen (`src/lib/room.ts`): `tests/room.test.ts`.
- `supabase/schema.sql` ist idempotent und wird immer ganz ausgeführt (wer und wann: „Git und Ablauf“); nach jeder Änderung `npm run schema-version`. `supabase/live-probe.sql` prüft das Verhalten live und rollt alles zurück, neues Verhalten dort ergänzen; Handgriffe im Browser stehen in `docs/SUPABASE-CHECKLIST.md`. Ohne Datenbank prüfbar: `tests/db.test.ts` führt es in PGlite (echtes Postgres) zweimal aus und macht Rechte-Proben; neue Rechte dort mit einer Probe absichern. `scripts/schema-check.ts` bricht PR und Deploy ab, solange live Spalten oder RPCs fehlen, die der Code liest, und das Deploy auch, solange live ein anderer Stand läuft (`schema_version()`).
- `supabase/functions/ranked/`: Edge Function für gewertete Partien. Signaturen prüft `store()` dort, nicht `judge`; Doppel-Signaturen erkennt `mergeRecords` in `src/core/ranked.ts`. Code aus `src/core` kommt über `scripts/sync-functions.ts` hinein: braucht sie ein neues Modul, dort eintragen.
- `supabase/functions/turn/`: gibt kurzlebige TURN-Zugangsdaten aus und prüft den Verbrauch; die Kostengrenzen stehen in `supabase/schema.sql`, Block „TURN“.

## Regeln
- Neue Karte = Eintrag in `EVOS`/`HEROES`/`CHAMPS` plus Logik in `covers`/`pseudoMoves`/`heroTargets`/`abilityActions`/`perform` plus Test.
- Kartentexte im Spiel kommen aus `chess.ts`; README nennt keine Werte, sondern verweist dorthin.
- Vor Änderungen an Netz-Nachrichten (`room.ts`, `protocol.ts`), `supabase/` oder Wertung `CODING_STANDARDS.md` lesen; Reviewer prüfen dagegen.

## Git und Ablauf
- `main` ist die Live-Version: jeder Merge auf `main` geht sofort live. Nie direkt auf `main` committen oder pushen.
- Jede Session arbeitet in einem eigenen Worktree auf eigenem Branch von frischem `origin/main`, ein Worktree pro Issue: Start mit `claude -w <nummer>-<kurzname>`; ohne `-w` als Erstes EnterWorktree mit diesem Namen. Der Hauptordner bleibt auf `main`. Bei `/implement-spec` ein Integrations-Branch pro Spec mit Worktree je Ticket, wie der Skill es vorsieht.
- Mehrere Sessions dürfen parallel laufen. Committet werden nur eigene Änderungen: vor `git add <datei>` deren `git diff` ansehen. Vor dem PR `git fetch && git rebase origin/main`, damit die CI den aktuellen Stand prüft.
- Fertig heißt: Prüfbefehle lokal grün, `/code-review` gegen `origin/main` ohne offene Punkte (reine Doku-Änderungen ausgenommen), dann ein PR gegen `main` mit `Closes #<nummer>` für jedes erledigte Issue. Die CI prüft jeden PR mit denselben Schritten wie das Deploy, Smoke-Test inklusive.
- Mergen darf der Agent selbst, sobald die CI grün ist: `gh pr merge <nr> --squash && git push origin --delete <branch>`, danach den eigenen Worktree samt Branch entfernen (ExitWorktree `remove`). Offen lassen und den Nutzer fragen, wenn der PR eine Entscheidung braucht, die weder im Issue noch in der Spec steht.
- Rote CI beheben, nicht umgehen. Ausnahme `schema-check`: Fehlen live Spalten oder RPCs, die der PR liest, spielt der Agent das Schema vor dem Merge ein, sofern es nur ergänzt (Live-App und Edge Function laufen damit weiter): erst auf `origin/main` rebasen, sonst setzt die ganze Datei neuere Funktionen zurück, dann einspielen und prüfen wie unten, Lauf neu starten, gleich danach mergen. Ergänzt es nicht nur, zuerst ein eigener PR mit dem ergänzenden Teil des Schemas.
- Alles andere spielt der Agent nach dem Merge selbst live ein, vom gemergten Stand (`origin/main`). Reihenfolge: erst das Schema, dann die Function.
  - `supabase/schema.sql` geändert: die ganze Datei auf der Live-Datenbank ausführen (Supabase-MCP `execute_sql` oder SQL Editor), dann `supabase/live-probe.sql` (gut ist „Probe bestanden“) und die passenden Punkte aus `docs/SUPABASE-CHECKLIST.md`. Das Deploy steht so lange auf Rot, danach den Lauf neu starten.
  - `supabase/functions/` geändert oder Code, den `scripts/sync-functions.ts` hineinkopiert: `npm run fn:deploy -- --yes` im Hauptordner nach `git pull --ff-only` (nur dort liegt `.env`; meldet `schema-check` „übersprungen“, fehlt sie).
  - Löscht oder überschreibt die Schemaänderung bestehende Daten von Spielern: vorher den Nutzer fragen.
- `.claude/` wird nicht committet.

## Prüfbefehle (vor „fertig“)
`npm run check` führt alle Schritte der CI aus. Einzeln während der Arbeit: `node --no-warnings tests/<name>.test.ts`, `npm run smoke -- <name>` (Datei in `scripts/smoke/`, braucht `npm run build`).
Oberfläche im Browser prüfen: `npx vite preview`, zwei Tabs mit `?net=local` für den Online-Ablauf.

## Agent skills

### Issue tracker

Issues liegen in GitHub Issues von `MaxSch73/gambit-ascend` (`gh`-CLI). Siehe `docs/agents/issue-tracker.md`.

### Triage labels

Die fünf Standard-Labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Siehe `docs/agents/triage-labels.md`.

### Domain docs

Single-context: ein `GLOSSARY.md` und `docs/adr/` im Hauptordner, entstehen erst bei Bedarf. Siehe `docs/agents/domain.md`.
