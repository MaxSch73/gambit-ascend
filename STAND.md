# Stand des Prototyps

## Fertig
- **Spiellogik (`src/core/chess.ts`)**: vollständige Schachregeln (Schach, Matt, Patt, Rochade, en passant, Umwandlung sowie automatisches Remis bei ungenügendem Material, dreifacher Stellungswiederholung und 50-Züge-Regel) plus 4 Evolutionen, 4 Helden und 2 Champions. Abgedeckt durch Unit-Tests in `tests/engine.test.ts`.
- **Lokal zu zweit an einem Gerät**: Loadout-Wahl für Weiß und Schwarz mit eigener Übergabe-Ansicht zwischen den beiden Wahlen, Brett-Drehung und sofortiger Revanche (auch nach „Brett ansehen“).
- **Online über trystero (P2P) & `?net=local`**:
  - Echtes SHA-256-Commit-Reveal-Protokoll (`src/lib/protocol.ts`): in der Lobby wird nur das Commitment übertragen, beim Spielstart und bei der Revanche werden beide Loadouts gegeneinander geprüft. Der Gastgeber friert beim Klick auf „Start“ das Commitment des Gasts ein, ein danach geschicktes Konter-Loadout fällt durch. Aufgedeckte Nonces werden nie wiederverwendet.
  - Versionsprüfung: `hello` trägt Protokollversion und Fingerabdruck von `chess.ts` (beim Build berechnet); unterschiedliche Versionen können nicht gegeneinander starten.
  - Partie übersteht Neuladen und Tab-Schließen auf beiden Seiten: Jede Seite speichert ihre Partie lokal (`s27:match:<raum>:h|g`, nach 3 Tagen gelöscht) und prüft sie beim Laden komplett über `play()`. Nach dem Wiederverbinden beweisen beide ihren Sitz per Challenge-Response mit einem nur den zwei Spielern bekannten Schlüssel; fehlende Züge kommen per `catchup` und werden einzeln mit `validateRemoteAct` geprüft. Niemand übernimmt mehr die Partie des anderen blind.
  - Wer in einer laufenden Partie seinen Sitz nicht beweist (fremder Peer mit dem Link), wird abgewiesen und übersprungen (`Net.skip()`), damit der echte Gegner wieder hereinkommt.
  - Strenge Validierung eingehender Züge und Aufgaben (`validateRemoteAct`), sauberes Aufräumen beim Raumwechsel und robuste Storage-Wrapper (`src/net.ts`, `src/lib/storage.ts`). Abgedeckt durch Tests in `tests/net.test.ts`.
- **Oberfläche & Brett-Handwerk**:
  - Brett (`src/Board.svelte`) mit cburnett-Figuren (BSD-3, `src/assets/pieces/LICENSE`), drei Themes (`Nussbaum`, `Schiefer`, `Turnier`) mit WCAG-AA-Kontrast (≥ 4,5:1) für alle Koordinaten, Evo-Gold-Zugmarkern, Hover-Vorschau für Fähigkeiten, dezenten Vektor-Verbindern für letzte Helden-/Champion-Aktionen, überlappungsfreien Zustands-Badges (inkl. Bollwerk Schild + Schloss) sowie Roving-Tabindex mit Pfeiltasten-Navigation.
  - Schachbuch-Miniaturdiagramme (`src/lib/CardDiagram.svelte`) auf allen Loadout-Karten im Picker und im Tap-to-Inspect-Popover der Spielerleisten.
  - Interaktiver Zugverlauf (`src/MoveList.svelte`, `src/Game.svelte`) mit Klick auf einzelne Halbzüge, Vor-/Zurück-Tasten und Tastatursteuerung (`←`, `→`, `Pos1`, `Ende`).
  - Spielerleisten (`src/PlayerStrip.svelte`) mit Material-Bilanz (geschlagene Figuren + Vorsprung), gut lesbaren dunklen Figuren und per Klick/Tippen inspizierbaren Karten-Popovers.
  - Regelblatt (`src/RulesDrawer.svelte`) mit Fokusfalle, Fokus-Rückgabe, vollständiger Legende (inkl. Schlagzug-Ecken, Evo-Züge und Bollwerk) und Einstellungen (Brett, Ton, Animationen).
  - Akustische Web-Audio-Töne (`src/lib/sound.ts`) für Zug, Schlag, Rochade, Umwandlung, Schach, Evolution, Held, Champion und Partieende. UI-Helfer getestet in `tests/ui.test.ts`.

## Offen
- **P2P über fremde Netze**: Zwei getrennte Geräte hinter strengen Firmen- oder Mobilfunk-NATs sind noch nicht getestet (kein eigener TURN-Server).
- **Remis-Angebot**: Automatische Remis-Regeln sind aktiv; ein freiwilliges Remis-Angebot zwischen Spielern fehlt noch (derzeit nur Aufgeben).
- **Weitere Modi**: Noch keine Schachuhr, kein Bot, kein Punktebudget und kein Draft für Loadouts (siehe `Konzept.md`).
- **Balance**: Schwellen, Abklingzeiten und Nachteile sind geschätzt und brauchen echte Testpartien.
- **Raum-Persistenz**: Partien liegen nur lokal bei den beiden Spielern. Löscht einer seine Website-Daten oder wechselt das Gerät, kann er die Partie nicht fortsetzen.
- **Schachuhr & Zeitüberschreitung**: Wer nicht mehr zieht, blockiert die Partie; es gibt noch keine Uhr und keinen Sieg bei Abwesenheit.
- **Hörprobe**: Die Web-Audio-Töne wurden per Code geprüft, noch nicht systematisch auf verschiedenen Lautsprechern abgestimmt.
