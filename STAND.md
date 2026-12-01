# Stand des Prototyps

## Fertig
- Spiellogik in `src/core/chess.ts`: alle Schachregeln (Schach, Matt, Patt, Rochade, en passant, Umwandlung) plus 4 Evolutionen, 4 Helden und 2 Champions. Tests in `tests/engine.test.ts`.
- Lokal zu zweit an einem Gerät, mit Loadout-Wahl für Weiß und Schwarz.
- Online über trystero (P2P): Raum erstellen, Link teilen, der Gastgeber wählt die Farbe, Revanche mit getauschten Farben. Lädt ein Spieler neu, bekommt er die Partie nachgeschickt.
- Im Browser geprüft: lokale Partie, alle Fähigkeiten-Knöpfe (Seher, Bollwerk, Monarch), zwei Tabs mit `?net=local` inklusive Neuladen, echtes P2P zwischen zwei getrennten Browser-Kontexten auf einem Rechner, Handy-Ansicht.

## Offen
- Nicht getestet: zwei verschiedene Geräte in verschiedenen Netzen. Es gibt keinen TURN-Server, hinter strengen Firmen- oder Mobilfunk-NATs kann die Verbindung scheitern.
- Keine Remis-Regeln (50 Züge, dreifache Wiederholung, zu wenig Material) und kein Remis-Angebot, nur Aufgeben.
- Keine Schachuhr, kein Bot, kein Punktebudget und kein Draft für Loadouts (siehe `Konzept.md`).
- Balance ist ungetestet: Schwellen und Abklingzeiten sind geschätzt.
- Verlässt der Gastgeber den Raum, ist die Partie weg (keine Speicherung).
