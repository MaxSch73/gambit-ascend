# Stand des Prototyps

## Fertig
- Spiellogik in `src/core/chess.ts`: alle Schachregeln (Schach, Matt, Patt, Rochade, en passant, Umwandlung) plus 4 Evolutionen, 4 Helden und 2 Champions. Tests in `tests/engine.test.ts`.
- Lokal zu zweit an einem Gerät, mit Loadout-Wahl für Weiß und Schwarz.
- Online über trystero (P2P): Raum erstellen, Link teilen, der Gastgeber wählt die Farbe, Revanche mit getauschten Farben. Lädt ein Spieler neu, bekommt er die Partie nachgeschickt.
- Im Browser geprüft: lokale Partie, alle Fähigkeiten-Knöpfe (Seher, Bollwerk, Monarch), zwei Tabs mit `?net=local` inklusive Neuladen, echtes P2P zwischen zwei getrennten Browser-Kontexten auf einem Rechner, Handy-Ansicht.
- Oberfläche überarbeitet (Art Direction freigegeben): Brett mit cburnett-Figuren (BSD-3, `src/assets/pieces/LICENSE`), drei Brett-Themes, Ziehen per Klick, Drag und Tastatur, Markierungen für Zug, Schlagzug, Schach und Fähigkeits-Ziele, Zustände direkt an der Figur (Evolution lädt, Held, Champion-Wartezeit, Schild, eingefroren). Seitenspalte mit Spielern, Zugliste und Aktionen, auf dem Handy gestapelt. Loadout-Wahl mit Vorlagen, Regeln als Seitenblatt mit Legende und Einstellungen (Brett, Ton, Animationen). Töne per Web Audio, ohne Dateien. UI-Helfer in `src/lib/ui.ts`, Tests in `tests/ui.test.ts`.
- Oberfläche im Browser geprüft: Desktop, Handy hoch (375×667, 390×844) und quer (844×390), alle drei Themes, en passant, Umwandlung inklusive Abbrechen und Unterverwandlung, Schach-Markierung, Aufgeben mit Ergebnis-Dialog, gedrehtes Brett, Champion vor dem 6. Zug, Seher, Kaiserin, Monarch, Schildträger, Kundschafter, Tastatur, zwei Tabs mit `?net=local` inklusive Neuladen. Texte erreichen mindestens 5:1 Kontrast.

## Offen
- Nicht getestet: zwei verschiedene Geräte in verschiedenen Netzen. Es gibt keinen TURN-Server, hinter strengen Firmen- oder Mobilfunk-NATs kann die Verbindung scheitern.
- Keine Remis-Regeln (50 Züge, dreifache Wiederholung, zu wenig Material) und kein Remis-Angebot, nur Aufgeben.
- Keine Schachuhr, kein Bot, kein Punktebudget und kein Draft für Loadouts (siehe `Konzept.md`).
- Balance ist ungetestet: Schwellen und Abklingzeiten sind geschätzt.
- Verlässt der Gastgeber den Raum, ist die Partie weg (keine Speicherung).
- Töne nur im Code geprüft, nicht mit dem Ohr.
- Brett-Koordinaten auf Nussbaum haben nur etwa 2,7:1 Kontrast (Feldfarben-Paar, wie bei üblichen Holzbrettern). Sie sind Zusatz, die Felder haben eigene Beschriftungen für Screenreader.
- Im Online-Raum schickt der Gast sein Loadout schon in der `hello`-Nachricht; die Verdeckung ist nur in der Oberfläche, nicht gegen einen manipulierten Client.
