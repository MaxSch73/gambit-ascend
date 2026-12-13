# Notation und PGN in Gambit Ascend

Code: `src/lib/san.ts` (Notation), `src/lib/replay.ts` (`formatS27Pgn`, Export), Tests in `tests/analysis.test.ts`.

## Anzeige im Spiel
- Normale Züge in Standard-SAN mit Figurinen (♞ ♝ ♜ ♛ ♚), z. B. `♞f3`, `exd5`, `O-O`, `e8=♛+`.
- Die Funktion kann auch Buchstaben: deutsch (`S L T D K`) oder englisch (`N B R Q K`), siehe `Notation` in `san.ts`.
- Fähigkeiten zeigt die Zugliste mit Namen in der gewählten Sprache (`★ Kundschafter b1→d2`, `♛ Kaiserin d1→e3`).
- Nach der Analyse stehen hinter fehlerhaften Zügen `?!` (ungenau), `?` (Fehler), `??` (grober Fehler).

## PGN-Export
Der Zugteil ist sprachunabhängiges Standard-SAN mit englischen Buchstaben, damit andere Programme normale Züge lesen können. Nur die Kopfzeilen (Namen, Loadouts) folgen der Sprache.

Kopfzeilen zusätzlich zum Standard:
- `[Variant "Gambit Ascend"]`: kennzeichnet die Variante, damit Programme die Erweiterung nicht als Fehler werten.
- `[WhiteLoadout "…"]`, `[BlackLoadout "…"]`: gewählte Karten.

### Erweiterung für Fähigkeiten
Alle Token sind gültige PGN-Symbole (Buchstaben, Ziffern, `:`, `-`, `+`, `#`).

| Aktion | Token | Beispiel |
| --- | --- | --- |
| Held ohne Ziel (Schildträger, Bollwerk) | `H:` Feld der Figur | `H:a1` |
| Held mit Ziel (Kundschafter, Seher) | `H:` Feld `-` Zielfeld | `H:b1-d2` |
| Champion (Monarch, Kaiserin) | `C:` Startfeld `-` Zielfeld, `x` beim Schlagen | `C:d1-e3`, `C:d1xe3` |
| Veteran-Seitenschritt (Evolution) | Startfeld `-` Zielfeld, auch in der Anzeige | `b5-c5` |
| Evolution freigeschaltet | Kommentar nach dem Zug | `exd6 {[%evo]}` |

- Welche Karte gemeint ist, ergibt sich aus dem Loadout in den Kopfzeilen und der Figur auf dem Startfeld.
- Schach und Matt hängen wie üblich an: `C:d1xe3+`.
- `{[%evo]}` folgt der verbreiteten Form `[%befehl]` in Kommentaren; normale PGN-Leser überspringen es.
- Aufgabe ist kein Zug: Sie steht nur im Ergebnis (`1-0`, `0-1`).

Einlesen von PGN gibt es nicht; geteilte Partien laufen über Replay-Links (`#replay=…`), die jede Aktion über `play()` prüfen.
