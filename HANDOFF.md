# Übergabe an die nächste Session (1. Dezember 2026)

Vor dem Start: `git pull`, dann [CLAUDE.md](CLAUDE.md) (Regeln, Prüfbefehle) und [STAND.md](STAND.md) lesen. Agenten arbeiten direkt auf `main`, jeder Push geht live.

## Erledigt und auf `main`

| Commit | Was |
|---|---|
| `3b7864f` | Seitenhintergrund folgt dem Brett-Theme (Nussbaum braun, Schiefer blau, Turnier grün): `html[data-board]` in `src/app.css`, Effekt in `src/App.svelte` |
| `a8e92d3` | Drei Figuren-Sets (Merida, Chessnut, Cburnett), Einstellung „Figuren“ im Regelblatt, Lizenzen unter `src/assets/pieces/<set>/LICENSE` |
| `d5090e9` | Pfeile und Feldmarkierungen per Rechtsklick wie auf chess.com (4 Farben, Linksklick oder Zug löscht) |
| `d8e0d4e` | Pfeiltasten: links/rechts ein Zug, oben Anfang, unten Ende. Feldsteuerung per Pfeiltasten nur noch bei Tastatur-Fokus (Tab), für Barrierefreiheit |
| `8440573` | 10 neue Rätsel (jetzt 20) in `src/lib/puzzles.ts`, Lösungen eindeutig über `play()` geprüft |
| `5f174d4` | Kartenleiste `src/CardRail.svelte`: Fähigkeiten und Live-Zustand beider Spieler ohne Klick sichtbar, Popovers entfernt |
| `16d02dc` | Ergebnis-Dialog nach Partieende: „Neue Partie“ (gleiche Einstellungen), Revanche, „Partie ansehen“, Hauptmenü |
| `b839e22` | Rätsel-Brett größer (bei 1440×900 706 statt 580 px), Rätselleiste einzeilig |
| `efb28fe` | Fix: Kaiserin konnte den König schlagen; Partie-Ende übersteht Neuladen |
| `12e6e3b` | Fix: Bedenkzeit und Uhrenstand überstehen Neuladen einer Online-Partie |

Ideenliste (nichts davon gebaut): [IDEEN.md](IDEEN.md).

## Offen

### 1. Balance (wichtigste offene Aufgabe)
- Branch `claude/happy-archimedes-a033be` (Worktree `.claude/worktrees/happy-archimedes-a033be`), Commit `a9236c2` „perf: faster bot search, card-vs-card balance simulation“. **Noch nicht auf `main`.**
- Dort enthalten: neu geschriebenes `scripts/balance-sim.ts` (Bot gegen Bot, Karte gegen Karte, beide Farben, 16 Eröffnungen, drei Bot-Stärken, Gewinnraten-Matrix, Nutzung pro Karte mit/ohne Einsatz) und ein schnellerer Bot.
- Eine Baseline-Simulation mit rund 2200 Partien lief zuletzt noch im Hintergrund. Ob sie fertig ist, im Worktree nachsehen. Kartenwerte sind **noch unverändert**.
- Nächste Schritte: Baseline auswerten, Karten anpassen, nachsimulieren, Tests und Rätsel grün halten, Ergebnis in `STAND.md`, auf `main` bringen.
- Kritik des Nutzers, gezielt prüfen:
  - **Seher:** Oft ist einfaches Schlagen besser. Das Versteinern macht das Ziel sogar unschlagbar (`frozen` + `shield` in `perform`). Eine versteinerte Figur greift weiter an: `attacks()`/`pieceAttacks()` ignorieren `frozen`, sie gibt also Schach, fesselt und deckt Felder gegen den König, kann aber nicht schlagen oder zurückschlagen. Das ist unintuitiv.
  - **Schildträger:** kostet einen ganzen Zug für einen gegnerischen Zug Schutz und hilft praktisch nur bei Zugzwang oder Gabeln.
  - **Bollwerk:** dasselbe Tempo-Problem.
  - Mögliche Richtungen, nicht verbindlich: Schildträger als Teil eines Bauernzugs („zieht und schützt“), Seher ohne Schutz für das Ziel oder mit längerer Dauer, Bollwerk ohne Zugsperre.
  - Wunsch des Nutzers: keine Meta, eher Schere-Stein-Papier. Stark, aber schwer zu spielen, ist okay. Keine neuen Karten, bevor die Balance steht.
- **Stockfish:** `Stockfish/` (untracked, nicht committen) enthält nur C++-Quellcode. Es gibt keinen Compiler auf dem Rechner. Stockfish kennt außerdem nur Standardschach und kann die Fähigkeiten nicht durchsuchen, deshalb simuliert die Balance mit `src/lib/bot.ts`. Ein Abschlussfazit der Balance-Session dazu fehlt noch.

### 2. Regelfragen (Entscheidung des Nutzers nötig)
- Eingefrorene Figuren geben weiter Schach und fesseln (siehe Seher oben).
- Der Kundschafter darf mit einer eingefrorenen eigenen Figur tauschen. Laut Test so gewollt, im Kartentext steht nichts davon.
- Kaiserin-Fähigkeit und Nachteil gelten für alle Damen einer Farbe, auch für umgewandelte.
- Zeitablauf gegen einen Gegner mit nur König zählt als Sieg. Nach FIDE wäre das Remis.
- Die weiße Uhr läuft ab Partiebeginn statt ab dem ersten Zug (chess.com startet später).

### 3. Kleinere Punkte
- Kartenleiste und Ergebnis-Dialog sind online nur teilweise getestet: Die Kartenleiste noch gar nicht mit `?net=local`, der Ergebnis-Dialog schon (Revanche).
- Veralteter Kommentar `src/core/chess.ts` beim Farbwechsler („kein Schach“): Der Code prüft das nicht, und der Kartentext verspricht es nicht.
- Der Perf-Test in `tests/engine.test.ts` ist lastabhängig und meldet unter Last nur eine Warnung. Bei Bedarf trotzdem jede Testdatei einzeln laufen lassen.
- Nicht committet, bewusst: `.claude/` (u. a. `launch.json` mit `preview` auf Port 4173), `Stockfish/`.
- Vorschlag für die globale CLAUDE.md, wartet auf das OK des Nutzers: „Wenn eine Testdatei mitten im `npm test` abbricht, laufen die folgenden nicht mehr. Vor dem Push alle Testdateien einzeln laufen lassen.“

### 4. Danach: neue Features
Erst wenn Balance und Regelfragen erledigt sind. Top 5 laut `IDEEN.md`: geführtes Tutorial, Tagesrätsel, lokale Elo gegen den Bot, Uhr ab dem ersten Zug plus mehr Bedenkzeiten (3+2), Karten-Auswertung nach der Partie. Weitere chess.com-Muster dort: Prämoves, „Wieder spielen“ auf der Startseite, Einstellungs-Zahnrad, Fokus-Modus.

## Alte Sessions (zum Nachlesen)
- Balance: `local_cbd6d376-0995-4f8b-8546-d78c735c1e19` (Branch siehe oben, nicht fertig)
- Review & Ideen: `local_af90da65-6435-4ba0-91b0-315faae51a22` (fertig)
- Rätsel, Figuren-Sets, Pfeile, Kartenleiste, Ergebnis-Dialog: fertig
- Worktrees unter `.claude/worktrees/` (`funny-rosalind-a27830`, `recursing-ellis-8bc0cb`, `spielablauf`) sind gemergt und können aufgeräumt werden. `happy-archimedes-a033be` erst nach dem Balance-Merge löschen.
