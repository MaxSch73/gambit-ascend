# Gambit Ascend

Schach mit Evolutionen, Helden und Champions, lokal oder online (P2P) spielbar. Vite + TypeScript + Svelte 5, Deploy auf GitHub Pages bei Push auf `main`.

## Struktur
- `src/core/chess.ts`: gesamte Spiellogik inkl. Karten (`EVOS`, `HEROES`, `CHAMPS`). Kein DOM, kein Zufall, keine Uhrzeit: beide Spieler rechnen online dieselbe Partie.
- `src/net.ts`: trystero (WebRTC) bzw. `BroadcastChannel` mit `?net=local`.
- `src/App.svelte` (Bildschirme, Online-Ablauf), `src/Board.svelte` (Brett, Fähigkeiten), `src/Picker.svelte` (Loadout-Wahl).
- `tests/engine.test.ts`: Tests mit `node:assert`, ohne Framework.

## Regeln
- Eingaben vom Netz sind fremd: nur über `play()` bzw. `sanitizeLoadout()` übernehmen, nie direkt.
- Neue Karte = Eintrag in `EVOS`/`HEROES`/`CHAMPS` plus Logik in `attacks`/`pseudoMoves`/`abilityActions`/`perform` plus Test.
- Kartentexte im Spiel kommen aus `chess.ts`; README nennt keine Werte, sondern verweist dorthin.

## Git
- Jeder Agent arbeitet direkt auf `main`: kein eigener Branch, kein Pull Request. Committen und auf `main` pushen ist ausdrücklich erlaubt.
- Vor dem Push die Prüfbefehle unten laufen lassen, denn jeder Push auf `main` geht sofort live.
- Vor dem Arbeiten `git pull`, damit kein Agent auf einem alten Stand aufsetzt. `.claude/` wird nicht committet.

## Prüfbefehle (vor „fertig“)
```
npx tsc --noEmit -p .
npm test
npm run build
```
Oberfläche im Browser prüfen: `npx vite preview`, zwei Tabs mit `?net=local` für den Online-Ablauf.
