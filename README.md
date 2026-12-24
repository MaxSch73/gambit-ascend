# Gambit Ascend

Schach mit **Evolutionen**, **Helden** und **Champions**. Vor der Partie wählst du bis zu drei Karten, danach gelten die normalen Schachregeln, nur deine Figuren können mehr.

Spielen: lokal zu zweit an einem Gerät, gegen den Computer oder online. Online erstellt einer einen Raum und schickt den Link, der andere öffnet ihn.

Live: https://maxsch73.github.io/gambit-ascend/

Bis Dezember 2026 hieß das Projekt „Schach 2027“ (Repo `schach-2027`). Die alte Adresse `maxsch73.github.io/schach-2027` funktioniert nicht mehr.

## Regeln

Normales Schach: Schachmatt gewinnt, Patt ist Remis, mit Rochade, en passant und Umwandlung. Dazu kommen drei Slots:

| Slot | Art | Wie |
|---|---|---|
| Evolution | passiv | gilt für alle eigenen Figuren einer Art (Bauer, Springer, Läufer, Turm). Jede lädt sich durch ihre eigenen Züge auf (Regel: Glossar in den Regeln der App). Ist sie voll, leuchtet sie golden. |
| Held | aktiv | einmal pro Partie setzt eine Figur dieser Art statt eines Zugs ihre Fähigkeit ein. |
| Champion | aktiv | König oder Dame. Fähigkeit statt eines Zugs, erst ab einem festen Zug, danach mit Abklingzeit, dafür mit Nachteil. |

Eine Fähigkeit darf den eigenen König nie im Schach lassen. Die einzelnen Karten mit Werten stehen in `src/core/chess.ts` (`EVOS`, `HEROES`, `CHAMPS`) und im Spiel unter „Regeln“.

## Spielformate und Extras

- **Spiegelpartie** (Standard): beide spielen mit denselben zufälligen Karten. Online würfeln beide gemeinsam, keiner kann den Wurf allein bestimmen.
- **Abwechselnd wählen**: jeder sperrt eine Karte, dann wählt ihr abwechselnd offen, jede Figurenart bekommt höchstens eine Karte.
- **Freie Wahl**: jeder wählt verdeckt, aufgedeckt wird erst beim Start.
- **Computergegner** mit eigenem Stil und Bot-Wertung, läuft im Web Worker und blockiert die Oberfläche nicht.
- **Rätsel**: kurze Aufgaben zu jeder Karte und zu Kartenkombinationen, Liste in `src/lib/puzzles.ts`.
- **Schachuhr** mit mehreren Bedenkzeiten, **Remis-Angebot** und kurze **Reaktionen** (online stummschaltbar).
- **Replay-Link** (`#replay=…`) und PGN-Export. Nach der Partie markiert die Partieanalyse die Wendepunkte.
- **Erfolge** und eine Serie beim Tagesrätsel, rein lokal auf dem Gerät (Liste: `src/lib/achievements.ts`; Übersicht unter „Lernen“). Einige schalten einen Figurensatz oder ein Brett frei, ohne Spielwirkung (`src/lib/rewards.ts`).

## Technik

- Vite + TypeScript + Svelte 5. Die Spiellogik (`src/core/chess.ts`) ist reines TypeScript ohne DOM und deterministisch.
- Online über [trystero](https://github.com/dmotz/trystero): WebRTC direkt zwischen den beiden Spielern, vermittelt über öffentliche Nostr-Relays. Scheitert die Direktverbindung, leitet ein TURN-Server weiter (`docs/ONLINE.md`, „Weiterleitung“). Es gibt keinen eigenen Server, gehostet wird statisch auf GitHub Pages.
- Beide Seiten rechnen dieselbe Partie. Übers Netz gehen nur Aktionen (`{ ply, a }`), jede Seite prüft sie mit `play()`, bevor sie sie übernimmt.
- Jede Seite speichert ihre Partie lokal. Lädt ein Spieler neu oder öffnet den Link wieder, weisen sich beide gegenseitig aus und holen fehlende Züge nach (`resume`, `catchup`). Fremde mit dem Link kommen in eine laufende Partie nicht hinein.
- Ohne Konto lässt sich eine laufende Partie mit einem Übergabe-Link auf einem anderen Gerät fortsetzen (`#handover=`, Nachricht `takeover`, siehe `src/lib/handover.ts`): Wer ihn öffnet, sitzt am Platz des Spielers; das alte Gerät wird stumm.
- Sperren und Wahlen beim Abwechselnd wählen, Uhr-Ablauf, Remis und Reaktionen gehen ebenfalls übers Netz und werden vor der Übernahme geprüft. Eine Zeitüberschreitung des Gegners zählt nur, wenn auch die eigene Uhr sie bestätigt.
- `?net=local` verbindet Tabs desselben Browsers über `BroadcastChannel`, zum Testen ohne Internet.

## Entwickeln

```
npm install
npm run dev               # Entwicklungsserver
npx tsc --noEmit -p .     # Typprüfung
npm test                  # Tests (Spiellogik, Netz, Bot, Formate, Puzzles)
npm run sim               # Balance-Simulation der Karten (scripts/balance-sim.ts)
npm run build             # Produktions-Build nach dist/
```

Jeder Push auf `main` baut und veröffentlicht über `.github/workflows/deploy.yml` auf GitHub Pages.

## Lizenz

Der eigene Code steht unter der GNU Affero General Public License, Version 3 oder später (`AGPL-3.0-or-later`, voller Text in `LICENSE`). Kurz: Du darfst ihn nutzen, ändern und weitergeben. Wer eine geänderte Fassung weitergibt oder als Website betreibt, muss deren Quellcode unter derselben Lizenz anbieten. Warum diese Lizenz: `docs/adr/0003-agpl-lizenz.md`. Fremde Bestandteile behalten ihre eigene Lizenz, siehe Credits.

## Credits

- Figuren (Lizenz je Set in `src/assets/pieces/<set>/LICENSE`):
  - „cburnett“ von Colin M. L. Burnett ([Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)), BSD-3-Clause.
  - „merida“ von Armando Hernandez Marroquin, GPLv2+, SVGs aus [lichess](https://github.com/lichess-org/lila/tree/master/public/piece/merida).
  - „chessnut“ von [Alexis Luengas](https://github.com/LexLuengas/chessnut-pieces), Apache 2.0, SVGs aus [lichess](https://github.com/lichess-org/lila/tree/master/public/piece/chessnut).
  - „fantasy“ von [Maurizio Monge](https://github.com/maurimo/chess-art), MIT, SVGs aus [lichess](https://github.com/lichess-org/lila/tree/master/public/piece/fantasy).
  - „rhosgfx“ von [RhosGFX](https://rhosgfx.itch.io/vector-chess-pieces), CC0 1.0, SVGs aus [lichess](https://github.com/lichess-org/lila/tree/master/public/piece/rhosgfx).
- Schriften (lokal aus `src/assets/fonts/`, alle SIL Open Font License): [Young Serif](https://github.com/noirblancrouge/YoungSerif), [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) und [Dela Gothic One](https://github.com/syakuzen/DelaGothic).
- Eröffnungsnamen aus [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings), CC0.
- Alle Urheber und Lizenztexte, auch die der Bibliotheken: `lizenzen.txt` im Build (`scripts/licenses.ts`), verlinkt im Impressum.
