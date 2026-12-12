# Architektur-Kandidaten (Stand 12.12.2026)

Suche nach Modulen, die tiefer werden könnten (Begriffe wie in `codebase-design`: Modul, Interface, Seam, Tiefe). Umgesetzt wurde Kandidat 1, die übrigen sind offen.

## 1. Rätsel-Schritte bewerten (umgesetzt)

`judgeStep(puzzle, stepIdx, state, action)` und `solve(puzzle)` in `src/lib/puzzles.ts`. Vorher stand die Logik (Aktion akzeptiert? Gegner antwortet? letzter Schritt?) nur im Skript von `src/PuzzleView.svelte`, und `tests/puzzles.test.ts` baute den Ablauf für einzelne Rätsel von Hand nach. Jetzt nutzen Oberfläche und Tests dieselbe Funktion, und ein Test spielt jedes Rätsel aus Liste, Tutorial, Grundkurs und Rush-Pool durch. Zeitverzögerung, Töne und Rush-Leben bleiben in der Ansicht.

## 2. Auswahl und Fähigkeits-Zielen auf dem Brett (offen, empfohlen als Nächstes)

`src/Game.svelte` und `src/PuzzleView.svelte` leiten dieselben Werte aus Stellung und Auswahl ab: `fromSel`, `heroHere`, `champHere`, `evoMoves`, `preview`, `aimText`, dazu `useAbility` und das Zurücksetzen von `hoverAbil`. Eine reine Funktion `selection(state, legal, sel, abil, hoverAbil)` in `src/lib/ui.ts` würde beide Kopien ersetzen und wäre ohne Svelte testbar. Risiko gering (nur Ableitungen), aber beide Bildschirme müssen danach im Browser geprüft werden, deshalb nicht in derselben Nacht wie Kandidat 1.

## 3. Eine Auswahlgruppe für alle Segment- und Pillenwahlen (offen)

`role="radio"`-Knöpfe ohne Pfeiltasten stehen in Home, Lobby, Queue, BotSetup, LocalSetup, StartPos und Picker, mit drei verschiedenen Stilen (`.pill`, `.seg-card`, Home-Pillen). Lobby und Queue kopieren dieselben `.pill`/`.cfg-*`-Regeln. Eine Komponente `Choice.svelte` (Optionen, Wert, Beschriftung) mit Roving-Tabindex würde die Tastaturbedienung an einer Stelle lösen (Kritik F11, Home-Kritik F6). Betrifft `Home.svelte` und `Picker.svelte`, deshalb nur mit Absprache.

## 4. Partie-Knöpfe auf die gemeinsamen Klassen (offen)

`src/Game.svelte` und `src/PuzzleView.svelte` haben eine eigene eckige `.btn`-Familie (36 px, „primary“ in Elfenbein). Umstellen auf `.btn-ghost`/`.btn-ghost.btn-sm` und die Rätsel-Hauptaktion auf `.btn-primary` (Kritik F10). Die Partie hat wenig Höhe: zuerst entscheiden, ob die Partie-Aktionen auf dem Handy 44 px bekommen (Kritik F4) und dafür in ein Menü wandern.

## 5. Rätsel-Sitzung (Rush, Tagesrätsel, Fortschritt) ohne Svelte (offen, kleiner Gewinn)

Nach Kandidat 1 bleiben in `PuzzleView.svelte` Rush-Zähler, Tagesserie, „nächstes ungelöstes Rätsel“ und das Speichern. Davon ist nur `nextPuzzle` echte Regel; der Rest ist Speichern und Timer. Lohnt erst, wenn Rush oder Tagesrätsel neue Regeln bekommen.

## Verworfen

- `i18n.ts` (1400 Zeilen) nach Bereichen aufteilen: reine Verschiebung, besteht den Deletion-Test nicht.
- `app` aufteilen: schon in ADR 0002 verworfen.
