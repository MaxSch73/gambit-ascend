# Architektur-Kandidaten

Suche nach Modulen, die tiefer werden könnten (Begriffe wie in `codebase-design`: Modul, Interface, Seam, Tiefe). Ob ein Kandidat umgesetzt, zurückgestellt oder verworfen ist, steht jeweils an seiner Überschrift; zurückgestellte nennen die Bedingung, unter der sie wieder aufgenommen werden.

## 1. Rätsel-Schritte bewerten (umgesetzt)

`judgeStep(puzzle, stepIdx, state, action)` und `solve(puzzle)` in `src/lib/puzzles.ts`. Vorher stand die Logik (Aktion akzeptiert? Gegner antwortet? letzter Schritt?) nur im Skript von `src/PuzzleView.svelte`, und `tests/puzzles.test.ts` baute den Ablauf für einzelne Rätsel von Hand nach. Jetzt nutzen Oberfläche und Tests dieselbe Funktion, und ein Test spielt jedes Rätsel aus Liste, Tutorial, Grundkurs und Rush-Pool durch. Zeitverzögerung, Töne und Rush-Leben bleiben in der Ansicht.

## 2. Auswahl und Fähigkeits-Zielen auf dem Brett (umgesetzt 13.12.2026)

`src/Game.svelte` und `src/PuzzleView.svelte` leiten dieselben Werte aus Stellung und Auswahl ab: `fromSel`, `heroHere`, `champHere`, `evoMoves`, `preview`, `aimText`, dazu `useAbility` und das Zurücksetzen von `hoverAbil`. Eine reine Funktion `selection(state, legal, sel, abil, hoverAbil)` in `src/lib/ui.ts` würde beide Kopien ersetzen und wäre ohne Svelte testbar. Umgesetzt als `selection(state, legal, sel, abil, hoverAbil)` und `abilityClick(list, kind, abil)` in `src/lib/ui.ts`, Tests in `tests/ui.test.ts`. Die Partie übergibt im Rückblick `sel = null`. Der Hinweistext (`abilityHint`) bleibt in den Komponenten, weil er vom jeweiligen „darf ziehen“ abhängt.

## 3. Eine Auswahlgruppe für alle Segment- und Pillenwahlen (umgesetzt 13.12.2026, ohne eigene Komponente)

`role="radio"`-Knöpfe ohne Pfeiltasten stehen in Home, Lobby, Queue, BotSetup, LocalSetup, StartPos und Picker, mit drei verschiedenen Stilen (`.pill`, `.seg-card`, Home-Pillen). Lobby und Queue kopieren dieselben `.pill`/`.cfg-*`-Regeln. Gelöst ohne `Choice.svelte`: Die Tastatur steckt in `src/lib/roving.ts` (einmal in `App.svelte` installiert, gilt für jede `radiogroup` und `tablist`, auch Picker und Draft), die kopierten `.cfg-*`/`.seg-*`/`.pills > .pill`-Regeln stehen einmal in `src/app.css`. Eine Komponente hätte die sieben Stellen mit unterschiedlichem Inhalt (Bot-Porträts, Formatkarten, Pillen) in ein gemeinsames Props-Schema zwingen müssen, ohne mehr Verhalten zu bündeln.

## 4. Partie-Knöpfe auf die gemeinsamen Klassen (umgesetzt 13.12.2026)

`src/Game.svelte` und `src/PuzzleView.svelte` haben eine eigene eckige `.btn`-Familie (36 px, „primary“ in Elfenbein). Umstellen auf `.btn-ghost`/`.btn-ghost.btn-sm` und die Rätsel-Hauptaktion auf `.btn-primary` (Kritik F10). Entschieden: Die lokale `.btn`-Familie bleibt (flacher wegen der Seitenspalte), sieht aber aus wie `.btn-ghost`/`.btn-primary` (Pille, Gold für die Hauptaktion) und hat auf Touch 44 px; im sehr flachen Querformat bleibt sie flacher. Kein Menü nötig, die Höhe reicht (Befund A2 in `docs/BEFUNDE.md`).

## 5. Rätsel-Sitzung (Rush, Tagesrätsel, Fortschritt) ohne Svelte (zurückgestellt)

Nach Kandidat 1 bleiben in `PuzzleView.svelte` Rush-Zähler, Tagesserie, „nächstes ungelöstes Rätsel“ und das Speichern. Davon ist nur `nextPuzzle` echte Regel; der Rest ist Speichern und Timer. Lohnt erst, wenn Rush oder Tagesrätsel neue Regeln bekommen; bis dahin wäre es eine Verschiebung ohne neue Tiefe (besteht den Deletion-Test nicht). Wieder aufnehmen, sobald eine solche Regel ansteht.

## Zweite Runde (13.12.2026, improve-codebase-architecture)

Hot Spots nach den Commits seit Oktober: `Game.svelte`, `play.svelte.ts`, `room.ts`, `Play.svelte`. Gemeinsame Ursache: Regeln steckten in Modulen mit Svelte-Runen oder in Komponenten, die kein Test erreicht, und wurden darum in `room.ts` und den Tests nachgebaut.

### 6. Ein Schritt beim Abwechselnd-Wählen (umgesetzt)

`applyDraftMove(d, by, {phase, slot, kind})`, `draftOptions(d)` und `botDraftMove(d, rnd)` in `src/lib/modes.ts`. Vorher stand „wer darf jetzt sperren oder wählen“ viermal da: `handleDraftBan`/`handleDraftPick` (Zeile für Zeile gleich), Bot-Schritt in `play.svelte.ts`, `onDraftStep` in `room.ts` und eine eigene Kartenliste in `tests/room.test.ts`. Dabei gefunden: Fehler F2 in `docs/BEFUNDE.md`.

### 7. Zug mit Uhr und Zeitablauf (umgesetzt)

`timedAction(s, next, a, clock, now, remoteMs?)` und `flagSide(clock, s, c, now)` in `src/lib/clock.ts`. Eigener Zug (`onact`), Zug des Gegners (`room.ts`), Takt und Flaggen-Nachricht nutzen dieselben zwei Funktionen statt eigener Reihenfolgen. Dabei gefunden: Fehler F3.

### 8. Partie-Regeln für Anzeige und Durchsetzung (umgesetzt)

`forfeitPending`, `mayHandover`, `mayOfferDraw` in `src/lib/matchRules.ts` über den Ausschnitt `matchView(g)` aus `play.svelte.ts`. Vorher standen die drei Bedingungen je einmal in `Play.svelte` und einmal in `play.svelte.ts`/`online.svelte.ts`. Tests: `tests/matchRules.test.ts`.

### 9. Vorzug (umgesetzt)

`premoveTargets(s, me)` und `resolvePremove(legal, p)` in `src/lib/ui.ts`, vorher als `$derived` und `$effect` in `Game.svelte`. Test in `tests/ui.test.ts`.

### 10. Abrechnung nach Partieende (zurückgestellt)

Bot-Elo, Erfolge und Kampagne sind drei Effekte in `play.svelte.ts` mit je eigenem „nur einmal“-Merker. Die Bausteine (`rateVsBot`, `updateAch`) sind schon rein und getestet; übrig ist Verdrahtung mit Speichern. Ein Zusammenlegen wäre fast nur eine Verschiebung (Deletion-Test knapp). Wieder aufnehmen, sobald eine neue Abrechnungsregel ansteht.

### Geprüft und verworfen

- Kopieren in die Zwischenablage an vier Stellen: ein gemeinsamer Helfer wäre flach.
- Zweimal klicken zum Aufgeben oder Verlassen in `Game.svelte`: lokal und harmlos.

## Dritte Runde (14.12.2026, improve-codebase-architecture)

Hot Spots wie in Runde zwei. Kandidat 7 hatte nur den Kern der Zugabwicklung herausgelöst; die Hülle drumherum und die Kartenregeln standen weiter mehrfach da.

### 11. Partie-Sitzung (umgesetzt)

`createMatch` in `src/lib/match.ts` (ohne Svelte, Port `MatchPort` nach ADR 0002): `own`, `remote`, `catchup`, `remoteFlag`, `tick`, `finish`, `start`, `reset`, `view`. Vorher stand die Abwicklung (Uhr, Remis-Angebot, Ergebnis, Flagge senden) in `onact`, Takt-Effekt, `onRemoteAct`, `onCatchup` und Flaggen-Handler je einzeln, und `tests/room.test.ts` baute `applyStart`/`finishGame`/`onact` ohne Uhr nach. Jetzt nutzt der Raum-Test die echte Sitzung, mit Szenarien für Flagge, Remis, Abgang und Nachholen. Dabei gefunden: Fehler F5 in `docs/BEFUNDE.md`. Remis anbieten und beantworten (`offerDraw`/`replyDraw`) bleiben in `play.svelte.ts`, weil sie nur senden und den Banner setzen.

### 12. Angriffsregel im Bot (umgesetzt)

`covers(s, from, target)` in `src/core/chess.ts`; `bot.ts` hatte eine eigene Kopie (`pieceAttacksSquare`, `clearRay`). Gleich schnell laut `npm run bench`. Dabei gefunden: Fehler F4.

### 13. Ziele einer Fähigkeit (umgesetzt)

`heroTargets(s, sq)` in `chess.ts` liefert die Ziele von Kundschafter und Seher; `abilityActions` und `abilityHint` (`ui.ts`) lesen sie, statt sie nachzubauen. `lastAbility(s)` in `ui.ts` nennt dem Brett die Karte der letzten Aktion aus den Karten des Ziehenden (vorher aus dem Springerabstand geraten). Englische PGN-Namen kommen aus `i18n.ts` statt aus einer Kopie in `replay.ts`. Eine gemeinsame Kartentabelle (Diagramm, Texte, Regeln) ist nicht gebaut: Wieder aufnehmen, wenn eine neue Karte ansteht.

### 14. Raum-Anzeige zurücksetzen (umgesetzt)

`resetRoomView(v)` in `room.ts` für Betreten und `leave()`; `peerLost()` im Raum für „Gegner weg, Abbruch-Frist beginnt“ (vorher zweimal wörtlich).

### 15. Eigener Sitz und Namen (umgesetzt)

`seatColor`, `draftSeat`, `pairNames` in `src/lib/modes.ts`; vorher `isHost ? hostColor : other(hostColor)` an fünf Stellen, einmal gespiegelt.

## Verworfen

- `i18n.ts` (1400 Zeilen) nach Bereichen aufteilen: reine Verschiebung, besteht den Deletion-Test nicht.
- `app` aufteilen: schon in ADR 0002 verworfen.
