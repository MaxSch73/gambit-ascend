# Gambit Ascend: Balance-Simulation

Partien: 3536, Dauer 562 s. Weiß gewinnt 1775, Schwarz 1568, Remis 193; Weiß-Punkte 53 (51–55).
Enden: mate 3260, repetition 135, Zuglimit Wertung 83, material 30, Zuglimit Remis 24, fifty 3, stalemate 1.
Optionen: seed=4, games=256, strengths=weak,strong, slots=champ, mixed=draft (1000 Partien), max-plies=240, hold=nein, workers=7, champ-ply=16. Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 500 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, champ Kaiserin: Fähigkeit nur in 26 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 44 (40–49) ▼ | 51 (45–57) | 50 (46–54) | 56 (50–62) |
| champ | Kaiserin | 61 (57–65) ▲ | 60 (54–66) ▲ | 56 (52–60) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 75 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 49 (43–55) | 40 (34–46) | **45 (40–49) ▼** | — |
| Monarch | 51 (45–57) | — | 38 (32–44) | **44 (40–49) ▼** | 27/75/26 |
| Kaiserin | 60 (54–66) | 62 (56–68) | — | **61 (57–65) ▲** | 44/65/19 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 75 | mate 95 %, repetition 3 %, Zuglimit Wertung 2 % |
| Monarch | 1.66 | 75 % | 35 | 384 | -0.72 | -0.67 | -0.95 | -0.86 | 34 (192) | 37 (192) | 71 (128) | 77 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.29 | 28 % | 46 | 141 | +2.74 | +2.78 | +3.85 | +3.86 | 67 (46) | 78 (95) | 56 (371) | 74 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 113 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 44 (38–50) | 44 (38–50) | **44 (40–48) ▼** | — |
| Monarch | 56 (50–62) | — | 44 (38–50) | **50 (46–54)** | 32/81/15 |
| Kaiserin | 56 (50–62) | 56 (50–62) | — | **56 (52–60) ▲** | 34/79/15 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 107 | mate 91 %, repetition 4 %, Zuglimit Wertung 3 % |
| Monarch | 2.70 | 86 % | 51 | 439 | -0.66 | -0.58 | -0.66 | -0.59 | 31 (100) | 48 (339) | 86 (73) | 119 | mate 85 %, repetition 6 %, Zuglimit Wertung 5 % |
| Kaiserin | 0.29 | 26 % | 40 | 133 | +1.07 | +1.01 | +1.33 | +1.27 | 62 (58) | 65 (75) | 53 (379) | 113 | mate 89 %, repetition 4 %, Zuglimit Wertung 3 % |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1000 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 52 (49–55) Punkte (Siege 504, Niederlagen 471, Remis 25). Enden: mate 97 %, repetition 2 %, Zuglimit Wertung 1 %, material 0 %.

Getrennt: Weiß 52 (49–55), erster Draft-Platz 48 (45–51) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (46–54), als Schwarz 47 (42–51).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 48 (43–53) (376) | — | 50 (41–59) | 45 (37–54) | 49 (41–57) |
| Wilder Sprung | 51 (46–56) (324) | 50 (41–59) | — | 46 (36–55) | 57 (48–66) |
| Farbwechsler | 52 (46–57) (324) | 55 (46–63) | 54 (45–64) | — | 45 (35–55) |
| Rammbock | 50 (44–55) (340) | 51 (43–59) | 43 (34–52) | 55 (45–65) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 50 (45–55) (334) | — | 45 (37–54) | 56 (46–65) | 51 (42–61) |
| Kundschafter | 50 (45–55) (360) | 55 (46–63) | — | 47 (38–56) | 49 (39–58) |
| Seher | 49 (43–54) (332) | 44 (35–54) | 53 (44–62) | — | 47 (39–56) |
| Bollwerk | 51 (46–56) (330) | 49 (39–58) | 51 (42–61) | 53 (44–61) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 44 (38–49) ▼ (294) | — | 44 (38–49) ▼ |
| Kaiserin | 56 (51–62) ▲ (294) | 56 (51–62) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 51 (44–57) (196) | 46 (39–54) (168) | 48 (41–56) (164) |
| Wilder Sprung | 49 (42–56) (180) | — | 49 (42–57) (166) | 54 (46–62) (146) |
| Farbwechsler | 54 (47–62) (168) | 49 (42–57) (168) | — | 49 (41–58) (132) |
| Rammbock | 47 (39–55) (154) | 51 (43–58) (184) | 52 (44–59) (174) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1000 Partien · Ø 113 Halbzüge

Anzugsvorteil: Weiß 53 (50–56) ▲ Punkte (Siege 490, Niederlagen 428, Remis 82). Enden: mate 88 %, repetition 5 %, Zuglimit Wertung 4 %, material 1 %, Zuglimit Remis 1 %.

Getrennt: Weiß 53 (50–56) ▲, erster Draft-Platz 49 (46–52) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 52 (48–56), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 51 (46–56) (376) | — | 50 (41–59) | 50 (41–58) | 55 (46–63) |
| Wilder Sprung | 55 (50–61) (324) | 50 (41–59) | — | 58 (49–67) | 58 (49–67) |
| Farbwechsler | 47 (42–53) (324) | 50 (42–59) | 42 (33–51) | — | 49 (40–59) |
| Rammbock | 46 (41–51) (340) | 45 (37–54) | 42 (33–51) | 51 (41–60) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–55) (334) | — | 52 (44–61) | 49 (40–59) | 46 (36–55) |
| Kundschafter | 46 (41–51) (360) | 48 (39–56) | — | 48 (39–57) | 41 (32–51) |
| Seher | 51 (46–56) (332) | 51 (41–60) | 52 (43–61) | — | 50 (42–59) |
| Bollwerk | 54 (49–59) (330) | 54 (45–64) | 59 (49–68) | 50 (41–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 49 (44–55) (294) | — | 49 (44–55) |
| Kaiserin | 51 (45–56) (294) | 51 (45–56) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 52 (45–59) (196) | 53 (45–60) (168) | 48 (41–56) (164) |
| Wilder Sprung | 51 (44–58) (180) | — | 53 (45–60) (166) | 58 (49–65) (146) |
| Farbwechsler | 46 (38–53) (168) | 46 (39–54) (168) | — | 54 (45–62) (132) |
| Rammbock | 52 (44–60) (154) | 43 (37–51) (184) | 47 (40–54) (174) | — |

