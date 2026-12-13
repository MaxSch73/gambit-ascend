# Architektur-Kandidaten (Stand 13.12.2026)

Suche nach Modulen, die tiefer werden könnten (Begriffe wie in `codebase-design`: Modul, Interface, Seam, Tiefe). Umgesetzt sind die Kandidaten 1 bis 4. Kandidat 5 ist bewusst zurückgestellt (Bedingung unten). Offene sichere Kandidaten gibt es keine.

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

## Verworfen

- `i18n.ts` (1400 Zeilen) nach Bereichen aufteilen: reine Verschiebung, besteht den Deletion-Test nicht.
- `app` aufteilen: schon in ADR 0002 verworfen.
