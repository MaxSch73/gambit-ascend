# Gambit Ascend: Balance-Simulation

Partien: 3536, Dauer 590 s. Weiß gewinnt 1794, Schwarz 1556, Remis 186; Weiß-Punkte 53 (52–55).
Enden: mate 3275, repetition 135, Zuglimit Wertung 75, material 24, Zuglimit Remis 23, fifty 3, stalemate 1.
Optionen: seed=4, games=256, strengths=weak,strong, slots=champ, mixed=draft (1000 Partien), max-plies=240, hold=nein, workers=7, champ-ply=14. Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 500 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 44 (40–49) ▼ | 53 (47–59) | 50 (46–54) | 56 (50–62) |
| champ | Kaiserin | 62 (58–66) ▲ | 60 (54–66) ▲ | 56 (51–60) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 73 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 40 (34–46) | **43 (39–48) ▼** | — |
| Monarch | 53 (47–59) | — | 36 (30–42) | **44 (40–49) ▼** | 30/74/24 |
| Kaiserin | 60 (54–66) | 64 (58–70) | — | **62 (58–66) ▲** | 44/67/17 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 72 | mate 95 %, repetition 4 %, Zuglimit Wertung 1 % |
| Monarch | 1.64 | 75 % | 33 | 386 | -0.74 | -0.68 | -0.91 | -0.80 | 34 (211) | 36 (175) | 73 (126) | 75 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.30 | 28 % | 43 | 141 | +2.61 | +2.65 | +3.89 | +3.91 | 71 (50) | 81 (91) | 56 (371) | 71 | mate 96 %, repetition 4 %, Zuglimit Wertung 0 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 111 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 44 (38–50) | 44 (38–50) | **44 (40–49) ▼** | — |
| Monarch | 56 (50–62) | — | 44 (38–50) | **50 (46–54)** | 32/81/15 |
| Kaiserin | 56 (50–62) | 56 (50–62) | — | **56 (51–60) ▲** | 34/77/17 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 106 | mate 92 %, repetition 4 %, Zuglimit Wertung 3 % |
| Monarch | 2.58 | 85 % | 52 | 433 | -0.71 | -0.63 | -0.72 | -0.64 | 34 (102) | 46 (331) | 86 (79) | 117 | mate 87 %, repetition 5 %, Zuglimit Wertung 4 % |
| Kaiserin | 0.31 | 28 % | 38 | 141 | +1.11 | +1.03 | +1.36 | +1.28 | 54 (68) | 68 (73) | 54 (371) | 112 | mate 90 %, repetition 3 %, Zuglimit Wertung 2 % |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1000 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 53 (50–56) Punkte (Siege 515, Niederlagen 463, Remis 22). Enden: mate 97 %, repetition 2 %, Zuglimit Wertung 1 %, material 0 %.

Getrennt: Weiß 53 (50–56), erster Draft-Platz 49 (46–52) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 52 (47–56), als Schwarz 46 (42–51).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 49 (44–54) (376) | — | 48 (39–57) | 46 (38–55) | 53 (44–61) |
| Wilder Sprung | 51 (46–57) (324) | 52 (43–61) | — | 46 (37–56) | 56 (47–65) |
| Farbwechsler | 52 (47–58) (324) | 54 (45–62) | 54 (44–63) | — | 49 (40–59) |
| Rammbock | 47 (42–53) (340) | 47 (39–56) | 44 (35–53) | 51 (41–60) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–54) (334) | — | 46 (38–55) | 54 (44–64) | 48 (39–58) |
| Kundschafter | 51 (46–57) (360) | 54 (45–62) | — | 51 (42–60) | 49 (40–58) |
| Seher | 49 (43–54) (332) | 46 (36–56) | 49 (40–58) | — | 50 (42–59) |
| Bollwerk | 51 (45–56) (330) | 52 (42–61) | 51 (42–60) | 50 (41–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 44 (39–50) (294) | — | 44 (39–50) |
| Kaiserin | 56 (50–61) (294) | 56 (50–61) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 54 (47–61) (196) | 46 (39–54) (168) | 47 (40–55) (164) |
| Wilder Sprung | 48 (41–56) (180) | — | 48 (41–56) (166) | 57 (49–65) (146) |
| Farbwechsler | 55 (48–62) (168) | 52 (44–59) (168) | — | 47 (39–56) (132) |
| Rammbock | 44 (37–52) (154) | 47 (40–54) (184) | 53 (45–60) (174) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1000 Partien · Ø 112 Halbzüge

Anzugsvorteil: Weiß 53 (50–56) ▲ Punkte (Siege 491, Niederlagen 427, Remis 82). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 4 %, Zuglimit Remis 1 %, material 1 %.

Getrennt: Weiß 53 (50–56) ▲, erster Draft-Platz 50 (47–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 53 (49–57), als Schwarz 47 (42–51).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 52 (47–57) (376) | — | 50 (41–59) | 47 (39–56) | 57 (49–65) |
| Wilder Sprung | 56 (50–61) ▲ (324) | 50 (41–59) | — | 60 (50–69) ▲ | 57 (48–66) |
| Farbwechsler | 48 (42–53) (324) | 53 (44–61) | 40 (31–50) ▼ | — | 49 (40–59) |
| Rammbock | 45 (40–50) (340) | 43 (35–51) | 43 (34–52) | 51 (41–60) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (43–54) (334) | — | 50 (41–58) | 50 (40–60) | 47 (37–56) |
| Kundschafter | 47 (42–52) (360) | 50 (42–59) | — | 48 (39–57) | 42 (33–52) |
| Seher | 50 (45–56) (332) | 50 (40–60) | 52 (43–61) | — | 50 (41–58) |
| Bollwerk | 54 (48–59) (330) | 53 (44–63) | 58 (48–67) | 50 (42–59) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 48 (42–54) (294) | — | 48 (42–54) |
| Kaiserin | 52 (46–58) (294) | 52 (46–58) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 53 (46–60) (196) | 51 (44–59) (168) | 49 (41–56) (164) |
| Wilder Sprung | 52 (44–59) (180) | — | 53 (45–60) (166) | 57 (49–65) (146) |
| Farbwechsler | 45 (38–53) (168) | 48 (41–56) (168) | — | 53 (45–61) (132) |
| Rammbock | 51 (43–58) (154) | 43 (36–50) (184) | 47 (40–55) (174) | — |

