# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1573 s. Weiß gewinnt 3012, Schwarz 2932, Remis 392; Weiß-Punkte 51 (49–52).
Enden: mate 5805, repetition 285, Zuglimit Wertung 139, Zuglimit Remis 64, material 29, fifty 8, stalemate 6.
Optionen: seed=7, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 24 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, champ Kaiserin: Fähigkeit nur in 29 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 45 (41–49) ▼ | 44 (38–50) ▼ | 48 (44–53) | 51 (44–57) |
| champ | Kaiserin | 57 (52–61) ▲ | 60 (53–65) ▲ | 55 (51–59) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 73 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 56 (50–62) | 40 (35–47) | **48 (44–53)** | — |
| Monarch | 44 (38–50) | — | 46 (40–53) | **45 (41–49) ▼** | 26/61/41 |
| Kaiserin | 60 (53–65) | 54 (47–60) | — | **57 (52–61) ▲** | 48/56/24 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 75 | mate 96 %, repetition 2 %, Zuglimit Wertung 1 % |
| Monarch | 1.73 | 76 % | 33 | 387 | -0.76 | -0.71 | -0.92 | -0.81 | 34 (215) | 35 (172) | 78 (125) | 74 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.26 | 24 % | 43 | 124 | +2.40 | +2.44 | +3.85 | +3.90 | 63 (39) | 75 (85) | 52 (388) | 71 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 114 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 49 (43–56) | 44 (38–50) | **47 (42–51)** | — |
| Monarch | 51 (44–57) | — | 46 (40–52) | **48 (44–53)** | 24/83/21 |
| Kaiserin | 56 (50–62) | 54 (48–60) | — | **55 (51–59) ▲** | 38/68/22 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 111 | mate 87 %, repetition 7 %, Zuglimit Wertung 3 % |
| Monarch | 2.69 | 84 % | 50 | 432 | -0.88 | -0.87 | -0.90 | -0.89 | 40 (116) | 42 (316) | 85 (80) | 117 | mate 85 %, repetition 7 %, Zuglimit Wertung 4 % |
| Kaiserin | 0.32 | 29 % | 44 | 146 | +1.24 | +1.12 | +1.55 | +1.41 | 59 (57) | 60 (89) | 53 (366) | 113 | mate 86 %, repetition 8 %, Zuglimit Wertung 3 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 73 Halbzüge

Anzugsvorteil: Weiß 51 (49–54) Punkte (Siege 598, Niederlagen 565, Remis 37). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 49 (45–54) (446) | — | 44 (36–53) | 52 (44–60) | 51 (43–58) |
| Wilder Sprung | 53 (48–57) (458) | 56 (47–64) | — | 57 (50–65) | 46 (38–53) |
| Farbwechsler | 47 (42–51) (464) | 48 (40–56) | 43 (35–50) | — | 51 (43–59) |
| Rammbock | 51 (47–56) (492) | 49 (42–57) | 54 (47–62) | 49 (41–57) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (43–52) (470) | — | 50 (42–58) | 44 (36–52) | 47 (40–55) |
| Kundschafter | 48 (43–52) (466) | 50 (42–58) | — | 50 (42–58) | 44 (36–51) |
| Seher | 53 (48–58) (434) | 56 (48–64) | 50 (42–58) | — | 54 (45–62) |
| Bollwerk | 52 (48–57) (462) | 53 (45–60) | 56 (49–64) | 46 (38–55) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 48 (44–52) (582) | — | 48 (44–52) |
| Kaiserin | 52 (48–56) (582) | 52 (48–56) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 50 (42–57) (176) | 51 (43–58) (178) | 48 (41–55) (200) |
| Wilder Sprung | 48 (41–55) (184) | — | 52 (45–59) (186) | 55 (49–61) (228) |
| Farbwechsler | 47 (40–54) (202) | 46 (40–52) (232) | — | 51 (43–58) (166) |
| Rammbock | 49 (42–55) (232) | 50 (43–57) (202) | 54 (47–61) (214) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 113 Halbzüge

Anzugsvorteil: Weiß 49 (46–52) Punkte (Siege 537, Niederlagen 564, Remis 99). Enden: mate 89 %, repetition 6 %, Zuglimit Wertung 3 %, Zuglimit Remis 2 %, material 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 51 (46–56) (446) | — | 50 (41–59) | 52 (44–60) | 51 (44–58) |
| Wilder Sprung | 56 (51–60) ▲ (458) | 50 (41–59) | — | 56 (48–63) | 60 (53–67) ▲ |
| Farbwechsler | 46 (42–51) (464) | 48 (40–56) | 44 (37–52) | — | 46 (39–54) |
| Rammbock | 47 (43–52) (492) | 49 (42–56) | 40 (33–47) ▼ | 54 (46–61) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (42–51) (470) | — | 45 (37–53) | 43 (36–52) | 49 (42–57) |
| Kundschafter | 53 (48–57) (466) | 55 (47–63) | — | 52 (44–60) | 52 (44–59) |
| Seher | 54 (50–59) (434) | 57 (48–64) | 48 (40–56) | — | 60 (51–68) ▲ |
| Bollwerk | 47 (42–52) (462) | 51 (43–58) | 48 (41–56) | 40 (32–49) ▼ | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 48 (44–52) (582) | — | 48 (44–52) |
| Kaiserin | 52 (48–56) (582) | 52 (48–56) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 54 (47–61) (176) | 53 (46–60) (178) | 46 (39–53) (200) |
| Wilder Sprung | 51 (44–58) (184) | — | 59 (52–66) ▲ (186) | 54 (47–60) (228) |
| Farbwechsler | 48 (41–55) (202) | 50 (44–57) (232) | — | 41 (34–49) ▼ (166) |
| Rammbock | 43 (37–50) ▼ (232) | 53 (46–59) (202) | 49 (42–55) (214) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 75 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 580, Niederlagen 582, Remis 38). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Getrennt: Weiß 50 (47–53), erster Draft-Platz 52 (49–54) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 51 (47–55), als Schwarz 52 (48–56).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 53 (48–58) (392) | — | 54 (45–62) | 52 (43–60) | 54 (46–62) |
| Wilder Sprung | 48 (43–53) (406) | 46 (38–55) | — | 47 (39–55) | 51 (42–59) |
| Farbwechsler | 51 (46–56) (404) | 48 (40–57) | 53 (45–61) | — | 50 (42–59) |
| Rammbock | 48 (43–53) (386) | 46 (38–54) | 49 (41–58) | 50 (41–58) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 50 (45–55) (400) | — | 52 (44–60) | 48 (39–57) | 51 (42–59) |
| Kundschafter | 52 (47–57) (402) | 48 (40–56) | — | 55 (47–63) | 53 (44–61) |
| Seher | 48 (43–53) (386) | 52 (43–61) | 45 (37–53) | — | 46 (38–55) |
| Bollwerk | 50 (45–55) (372) | 49 (41–58) | 47 (39–56) | 54 (45–62) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 45 (40–51) (344) | — | 45 (40–51) |
| Kaiserin | 55 (49–60) (344) | 55 (49–60) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 53 (46–59) (200) | 49 (42–55) (208) | 56 (49–63) (176) |
| Wilder Sprung | 50 (43–57) (200) | — | 47 (40–54) (192) | 49 (42–56) (198) |
| Farbwechsler | 51 (45–57) (252) | 54 (47–61) (198) | — | 46 (40–53) (206) |
| Rammbock | 49 (42–57) (168) | 47 (40–54) (204) | 50 (43–57) (198) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 117 Halbzüge

Anzugsvorteil: Weiß 51 (48–54) Punkte (Siege 554, Niederlagen 535, Remis 111). Enden: mate 87 %, repetition 6 %, Zuglimit Wertung 4 %, Zuglimit Remis 2 %, material 1 %.

Getrennt: Weiß 51 (48–54), erster Draft-Platz 51 (48–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 51 (47–55), als Schwarz 50 (46–54).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 53 (48–58) (392) | — | 53 (45–61) | 55 (47–64) | 50 (42–59) |
| Wilder Sprung | 49 (44–54) (406) | 47 (39–55) | — | 50 (42–58) | 49 (41–58) |
| Farbwechsler | 48 (43–53) (404) | 45 (36–53) | 50 (42–58) | — | 48 (40–57) |
| Rammbock | 51 (46–56) (386) | 50 (41–58) | 51 (42–59) | 52 (43–60) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 45 (40–50) ▼ (400) | — | 45 (37–53) | 46 (38–55) | 43 (35–52) |
| Kundschafter | 52 (48–57) (402) | 55 (47–63) | — | 50 (42–58) | 52 (43–61) |
| Seher | 50 (45–55) (386) | 54 (45–62) | 50 (42–58) | — | 45 (37–54) |
| Bollwerk | 53 (48–58) (372) | 57 (48–65) | 48 (39–57) | 55 (46–63) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 51 (46–57) (344) | — | 51 (46–57) |
| Kaiserin | 49 (43–54) (344) | 49 (43–54) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 53 (46–59) (200) | 47 (40–54) (208) | 57 (50–64) (176) |
| Wilder Sprung | 47 (40–54) (200) | — | 49 (42–56) (192) | 51 (44–58) (198) |
| Farbwechsler | 46 (40–52) (252) | 52 (45–59) (198) | — | 49 (42–55) (206) |
| Rammbock | 47 (40–55) (168) | 51 (44–58) (204) | 53 (46–60) (198) | — |

