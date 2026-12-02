# Stand des Prototyps

## Fertig
- **Name**: Das Spiel heißt seit Dezember 2026 „Gambit Ascend“, Repo `MaxSch73/gambit-ascend`, live unter https://maxsch73.github.io/gambit-ascend/. Intern bleiben die Speicherschlüssel `s27:`, die Hash-Präfixe im Protokoll und die Raum-ID `schach-2027` (`src/net.ts`), damit gespeicherte Partien, Rätsel-Fortschritt und Online-Räume weiter funktionieren.
- **Spiellogik (`src/core/chess.ts`)**: vollständige Schachregeln (Schach, Matt, Patt, Rochade, en passant, Umwandlung sowie automatisches Remis bei ungenügendem Material, dreifacher Stellungswiederholung und 50-Züge-Regel) plus Großmeister-balancierte 4 Evolutionen (Kampfladung: neues Feld in gegnerischer Hälfte, Schlagen oder Schach), 4 Helden und 2 Champions (ab dem 9. Zug, `CHAMP_FIRST_PLY = 16`). Abgedeckt durch Unit-Tests in `tests/engine.test.ts` und Balance-Simulation (`npm run sim`).
- **Drei Spielformate (`src/lib/modes.ts`, `src/DraftBoard.svelte`, `src/Picker.svelte`)**:
  - **Spiegelpartie** (Standard): beide Seiten spielen dasselbe ausgewürfelte Loadout (`evo !== hero`) mit 1-Klick-„Neu würfeln“ lokal/gegen Bot bzw. kryptografisch gemeinsamem Seed (`combineMirrorSeed`) im Online-P2P.
  - **Abwechselnd wählen** (intern „Draft“): je 1 globaler Bann und Reverse-Snake-Picks (`W1 → B2 → W2 → B1`) mit „Eine Karte pro Figur“-Regel — spielbar lokal, gegen den Bot und live über Online-P2P.
  - **Freie Wahl**: verdeckte Loadout-Wahl mit lokaler Übergabe-Ansicht bzw. gehärtetem Online-Commit-Reveal sowie sanftem Konflikt-Hinweis bei gleicher Figur für Evolution und Held.
- **KI-Bot im Web Worker (`src/lib/bot.ts`, `src/lib/botWorker.ts`, `src/lib/botClient.ts`)**: Bots mit Charakter, je einer Stufe zugeordnet (`src/lib/bots.ts`: Name, abstraktes Porträt, Elo-Schätzung aus `npm run sim -- --bots`, Stil über Suchparameter und Bewertungsgewichte, Sprüche über die Emotes), Farbwahl (`Weiß`, `Schwarz`, `Zufall`), alle drei Formate und Bedenkzeiten. Abgedeckt durch `tests/bot.test.ts`, `tests/bots.test.ts` und den Perft-Test `tests/perft.test.ts`; Suchtiefe messen mit `npm run bench`.
- **Karten-Rätsel (`src/lib/puzzles.ts`, `src/PuzzleView.svelte`)**: zu jeder Karte mindestens ein kurzes, interaktives Rätsel (dazu Verteidigungsaufgaben und Kartenkombinationen, die Liste steht in `src/lib/puzzles.ts`) auf Deutsch und Englisch mit Fortschrittsspeicherung (`s27:puzzles`). Abgedeckt durch `tests/puzzles.test.ts`.
- **Tutorial, Tagesrätsel, Puzzle Rush (`src/PuzzleView.svelte`, `src/lib/rushPuzzles.ts`)**: Das Tutorial erklärt jede Karte mit Diagramm und lässt sie im passenden Rätsel ausprobieren. Das Tagesrätsel ist für alle am selben Tag dasselbe und zählt eine Serie (`s27:daily`). Puzzle Rush: 3 Minuten, 3 Leben, Rekord in `s27:rushBest`. Der Pool besteht aus den handgemachten Rätseln plus generierten (`scripts/gen-puzzles.ts`: Bot gegen Bot, nur Stellungen mit genau einem klar besten Zug).
- **Kampagne (`src/lib/campaign.ts`)**: Kapitel gegen den Bot, die Karten nach und nach einführen, Fortschritt in `s27:campaign`.
- **Bot-Elo & Karten-Auswertung (`src/lib/elo.ts`, `cardStats` in `src/lib/ui.ts`)**: Jede beendete Bot-Partie ändert eine lokale Elo (`s27:botElo`). Der Ergebnis-Dialog zeigt, wie oft jede Seite ihre Karten genutzt hat.
- **Bewegung (`src/Board.svelte`, `src/lib/PieceView.svelte`)**: Züge, Schläge, Zurückspulen und jede Fähigkeit sind animiert, Dauern als Tokens in `src/app.css`. Schild, Versteinerung und König-Modus zeigen Restzüge an der Figur, Evolution warnt einen Treffer vorher. Der Bot denkt sichtbar an der Spielerleiste. `prefers-reduced-motion` und die Einstellung „Animationen“ schalten alles ab.
- **Prämoves (`src/Game.svelte`)**: Während der Gegner zieht, lässt sich ein eigener Zug vormerken (rot markiert, Esc löscht). Er wird ausgeführt, sobald er legal ist.
- **Konto, gewertete Partien, Rangliste (`src/lib/account.svelte.ts`, `src/AccountPanel.svelte`, `supabase/schema.sql`)**: Login per E-Mail/Passwort oder Google, Warteschlange nach Elo, Server-Elo und Rangliste über Supabase. Gewertet wird serverseitig: signierte Züge, Nachspielen mit `chess.ts` in der Edge Function `ranked` (`src/core/ranked.ts`, getestet in `tests/ranked.test.ts`). Ohne eingetragenes Projekt ausgeblendet, Einrichtung in [docs/ONLINE.md](docs/ONLINE.md).
- **Schachuhren, Abbruch-Timer, Remis-Angebot & Reaktionen (`src/lib/clock.ts`, `src/lib/emotes.ts`, `src/EmoteBar.svelte`)**:
  - Bedenkzeiten laut `TIME_CONTROLS` in `src/lib/clock.ts`, Zehntelsekunden unter 10 s, P2P-Uhrensynchronisation (±4 s Toleranz). Die Uhr startet erst mit dem ersten Zug. Zeitüberschreitung ist Remis, wenn der Gegner nur König oder König plus einen Läufer oder Springer hat (`timeoutResult`).
  - 60-Sekunden-Abbruch-Timer im Online-P2P bei getrenntem Gegner.
  - Freiwilliges Remis-Angebot (`Remis anbieten` mit Bestätigung lokal und über P2P).
  - Zurückhaltende Schachclub-Kurzreaktionen (Emotes) mit 3-Sekunden-Sperre und Stummschalten im Online-P2P.
- **Texte**: alle sichtbaren Texte (DE/EN) in `src/lib/i18n.ts` und `src/lib/puzzles.ts` sind auf klare Alltagssprache umgeschrieben, ohne Fachbegriffe wie Loadout, Commitment oder Draft.
- **Replay-Links, PGN & Schlüsselmoment-Analyse (`src/lib/replay.ts`, `src/Game.svelte`)**:
  - Teilbare `#replay=...`-URLs (ohne Backend, komplett über `play()` verifiziert) mit direktem Start im schreibgeschützten Replay-Modus.
  - PGN-Export (DE/EN) per Klick in die Zwischenablage.
  - Asynchrone Schlüsselmoment-Analyse im Web Worker nach Partieende (ab 6 Halbzügen) und im Replay-Modus mit Klick-Sprüngen zu Wendepunkten.
  - Alle v2-Features abgedeckt durch `tests/features.test.ts`.
- **Online über trystero (P2P) & `?net=local`**:
  - Echtes SHA-256-Commit-Reveal-Protokoll (`src/lib/protocol.ts`): in der Lobby wird nur das Commitment übertragen, beim Spielstart und bei der Revanche werden beide Loadouts (bzw. Spiegel-Seeds) gegeneinander geprüft. Der Gastgeber friert beim Klick auf „Start“ das Commitment des Gasts ein; aufgedeckte Nonces werden nie wiederverwendet.
  - Versionsprüfung: `hello` trägt Protokollversion und Fingerabdruck von `chess.ts` (beim Build berechnet); unterschiedliche Versionen können nicht gegeneinander starten.
  - Partie übersteht Neuladen und Tab-Schließen auf beiden Seiten (`s27:match:<raum>:h|g`, nach 3 Tagen gelöscht, beim Laden komplett über `play()` geprüft) mit Challenge-Response-Sitznachweis (`resume`), Nachholen fehlender Züge (`catchup`) und Abweisung fremder Peers (`busy` + `Net.skip()`). Abgedeckt durch `tests/net.test.ts`.
- **Oberfläche, Zweisprachigkeit (DE/EN) & Brett-Handwerk**:
  - Vollständig zweisprachige Oberfläche (`src/lib/i18n.ts`, getestet in `tests/i18n.test.ts`).
  - Brett (`src/Board.svelte`) mit drei Figuren-Sets (merida, chessnut, cburnett; Lizenz je Set in `src/assets/pieces/<set>/LICENSE`), drei Themes (`Nussbaum`, `Schiefer`, `Turnier`), Evo-Gold-Zugmarkern, Hover-Vorschau, Vektor-Verbindern, Zustands-Badges und Tastatursteuerung.
  - Schachbuch-Miniaturdiagramme (`src/lib/CardDiagram.svelte`), interaktiver Zugverlauf (`src/MoveList.svelte`), Spielerleisten (`src/PlayerStrip.svelte`) mit 1-Zug-Champion-Vorwarnung, Uhren und Popovers, Regelblatt (`src/RulesDrawer.svelte`) und Web-Audio-Töne (`src/lib/sound.ts`). UI-Helfer getestet in `tests/ui.test.ts`.

- **Struktur und Adressen (Ausbau Phase 4, struktureller Teil)**: `src/App.svelte` ist nur noch Kopf, Router und Bildschirmwahl; jeder Bildschirm steht in `src/screens/`. Gemeinsamer Zustand `app` in `src/lib/session.svelte.ts`, Logik in `play.svelte.ts`, `online.svelte.ts` und `ranked.svelte.ts` (Effekte laufen über `initPlayEffects` usw. aus `App.svelte`). Hash-Router ohne Bibliothek: `src/lib/route.ts` (reine Funktionen, `tests/route.test.ts`), Verdrahtung in `App.svelte`. Adressen: `#local`, `#bot`, `#campaign`, `#ranked`, `#leaderboard`, `#puzzles[/tutorial|daily|rush]`, `#room=<code>`, `#replay=<daten>`, `#play` für alles Flüchtige (Partie, Auswahl, Draft). Zurück aus einer laufenden Partie verwirft sie nicht, sondern löst die Nachfrage „Wirklich verlassen?“ aus (`leaveClick` in `Game.svelte`); Zurück aus Lobby oder beendeter Partie verlässt den Raum.
- **Plattform (Ausbau Phase 6)**:
  - PWA: Manifest `public/manifest.webmanifest`, Icons in `public/`. Handgeschriebener Service Worker `src/sw.js`; Dateiliste und Version setzt das Plugin `sw` in `vite.config.ts` beim Build. Alles wird vorgeladen, Bot, Rätsel und lokale Partien laufen offline. Eine neue Version wartet, bis der Spieler im Hinweis `src/lib/UpdateToast.svelte` auf „Neu laden“ klickt.
  - Link-Vorschau: ein festes `og:image` (`public/og.png`) in `index.html`. Einladungs- und Replay-Links stehen im `#`-Teil, den Link-Vorschauen nie sehen, darum gibt es auf GitHub Pages kein Bild pro Partie. Icons und Vorschaubild neu erzeugen: `npm run images`.
  - Rätsel samt Rush-Pool laden erst beim Öffnen (`import()` in `src/App.svelte`).
  - Browser-Smoke-Test `npm run smoke` (`scripts/smoke.ts`, Playwright mit installiertem Chrome): Bot-Partie und Online-Partie in zwei Tabs mit `?net=local` gegen den Build, läuft auch im Deploy-Workflow.

- **Analyse und Notation (Ausbau Phase 5)**:
  - Partieanalyse nach dem Spiel und im Replay: `src/lib/review.ts` (Bewertung je Stellung mit der Bot-Suche, Fehlerstufen nach Gewinnchance, bester Zug), läuft im Bot-Worker. Oberfläche `src/Analysis.svelte`: Bewertungsleiste, Bewertungsgraph (Klick springt zum Zug), Einstufung des gezeigten Zugs mit besserer Alternative, Schlüsselmomente; die Alternative erscheint als Pfeil auf dem Brett.
  - Zugliste in SAN mit Figurinen, Fähigkeiten mit Namen in der gewählten Sprache (`src/lib/san.ts`). PGN-Export in Standard-SAN mit Erweiterung für Helden, Champions und Evolution, beschrieben in [docs/PGN.md](docs/PGN.md).
  - Eröffnungsname über der Zugliste (`src/lib/openings.ts`), bis zur ersten Fähigkeit. Tests in `tests/analysis.test.ts`.

## Offen
- **P2P über fremde Netze**: Zwei getrennte Geräte hinter strengen Firmen- oder Mobilfunk-NATs sind noch nicht getestet (kein eigener TURN-Server).
- **Menschliche Testpartien**: Die Balance ist simuliert (siehe „Balance“ unten), braucht aber langfristig Feedback aus echten Partien.
- **Raum-Persistenz**: Partien liegen nur lokal bei den beiden Spielern. Löscht einer seine Website-Daten oder wechselt das Gerät, kann er die Partie nicht fortsetzen.
- **Hörprobe**: Die Web-Audio-Töne wurden per Code geprüft, noch nicht systematisch auf verschiedenen Lautsprechern abgestimmt.

## Balance
- **Methode**: `npm run sim -- --games=32 --strengths=weak,strong --slots=evo,hero,champ` lässt den Bot (`src/lib/bot.ts`) Karte gegen Karte spielen, beide Farben, mehrere Eröffnungen, mehrere Bot-Stärken. Ausgabe: Punkte-Matrix mit 95-%-Intervall, Nutzung pro Partie und Punkte mit/ohne Einsatz. Die aktuellen Zahlen liefert immer ein neuer Lauf, hier stehen bewusst keine.
- **Laufend**: GitHub-Action „Balance-Simulation“ (`.github/workflows/balance.yml`) jeden Montag. Echte Gewinnraten aus gewerteten Partien liefert `card_winrates()` in der Datenbank.
- **Stockfish**: kennt nur Standardschach und kann die Fähigkeiten nicht durchsuchen. Deshalb simuliert der eigene Bot. `Stockfish/` liegt nur als lokale Referenz im Ordner (nicht im Repo).
- **Dezember 2026 geändert** (Werte in `src/core/chess.ts`): Kaiserin längere Abklingzeit; Monarch darf wieder rochieren, Gleiten vom Königsfeld kostet die Rochade; Wilder Sprung und Rammbock brauchen mehr Ladung, Veteran weniger; Bollwerk ohne Zugsperre; vom Seher versteinerte Figuren greifen nicht mehr an (kein Schach, keine Deckung); Schildträger schützt 2 gegnerische Züge statt einem.
- **Kundschafter**: Ohne eigene Heuristik nutzte der Bot ihn fast nie. Jetzt hält die Bewertung ihn niedriger und die Wurzel gibt Tauschen einen kleinen Bonus (`scoutBonus` in `src/lib/bot.ts`), damit die Simulation ihn überhaupt bewertet.
- **Bekannte Grenze**: Mit 32 Partien pro Paarung liegen die Intervalle bei etwa ±13 Prozentpunkten; nur deutliche Ausreißer sind belastbar.
