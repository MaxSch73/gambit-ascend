# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1110 s. Weiß gewinnt 3017, Schwarz 2972, Remis 347; Weiß-Punkte 50 (49–52).
Enden: mate 5835, repetition 244, Zuglimit Wertung 154, Zuglimit Remis 60, material 29, fifty 9, stalemate 5.
Optionen: seed=8, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 46 (42–50) | 49 (43–55) | 45 (41–50) ▼ | 49 (43–55) |
| champ | Kaiserin | 57 (52–61) ▲ | 56 (50–62) | 57 (53–61) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 69 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 51 (45–57) | 44 (38–50) | **47 (43–52)** | — |
| Monarch | 49 (43–55) | — | 43 (37–49) | **46 (42–50)** | 30/66/32 |
| Kaiserin | 56 (50–62) | 57 (51–63) | — | **57 (52–61) ▲** | 38/65/25 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 68 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Monarch | 1.60 | 74 % | 32 | 379 | -0.92 | -0.85 | -1.07 | -0.98 | 33 (219) | 37 (160) | 78 (133) | 71 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.31 | 28 % | 39 | 144 | +2.53 | +2.60 | +3.67 | +3.68 | 68 (61) | 80 (83) | 49 (368) | 67 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 110 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 51 (45–57) | 44 (38–50) | **48 (43–52)** | — |
| Monarch | 49 (43–55) | — | 41 (36–48) | **45 (41–50) ▼** | 20/88/20 |
| Kaiserin | 56 (50–62) | 59 (52–64) | — | **57 (53–61) ▲** | 34/74/20 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 106 | mate 90 %, repetition 5 %, Zuglimit Wertung 2 % |
| Monarch | 2.54 | 89 % | 48 | 458 | -0.71 | -0.69 | -0.70 | -0.68 | 35 (133) | 42 (325) | 88 (54) | 113 | mate 87 %, Zuglimit Wertung 4 %, repetition 4 % |
| Kaiserin | 0.32 | 31 % | 44 | 157 | +0.80 | +0.76 | +1.19 | +1.14 | 54 (60) | 69 (97) | 54 (355) | 110 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 49 (47–52) Punkte (Siege 575, Niederlagen 589, Remis 36). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 2 %, Zuglimit Remis 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 48 (44–53) (456) | — | 41 (34–49) ▼ | 55 (47–63) | 49 (42–57) |
| Wilder Sprung | 54 (49–58) (446) | 59 (51–66) ▲ | — | 50 (42–58) | 52 (44–59) |
| Farbwechsler | 47 (43–52) (436) | 45 (37–53) | 50 (42–58) | — | 47 (39–55) |
| Rammbock | 51 (46–55) (490) | 51 (43–58) | 48 (41–56) | 53 (45–61) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (43–52) (492) | — | 46 (38–54) | 49 (41–56) | 48 (40–55) |
| Kundschafter | 50 (45–54) (468) | 54 (46–62) | — | 46 (38–54) | 48 (41–56) |
| Seher | 50 (45–54) (456) | 51 (44–59) | 54 (46–62) | — | 43 (35–52) |
| Bollwerk | 53 (49–58) (444) | 53 (45–60) | 52 (44–59) | 57 (48–65) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 42 (38–46) ▼ (628) | — | 42 (38–46) ▼ |
| Kaiserin | 58 (54–62) ▲ (628) | 58 (54–62) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 49 (43–56) (218) | 47 (40–53) (218) | 51 (43–58) (168) |
| Wilder Sprung | 52 (44–59) (188) | — | 52 (45–59) (186) | 54 (47–61) (220) |
| Farbwechsler | 44 (37–51) (186) | 48 (41–54) (202) | — | 53 (45–60) (176) |
| Rammbock | 48 (42–55) (222) | 52 (46–58) (232) | 51 (44–58) (184) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 113 Halbzüge

Anzugsvorteil: Weiß 51 (48–54) Punkte (Siege 570, Niederlagen 545, Remis 85). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 4 %, Zuglimit Remis 2 %, material 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 55 (50–59) ▲ (456) | — | 55 (47–63) | 55 (47–63) | 53 (46–61) |
| Wilder Sprung | 50 (45–55) (446) | 45 (37–53) | — | 51 (43–59) | 54 (47–62) |
| Farbwechsler | 49 (44–53) (436) | 45 (37–53) | 49 (41–57) | — | 52 (44–59) |
| Rammbock | 47 (43–51) (490) | 47 (39–54) | 46 (38–53) | 48 (41–56) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–50) (492) | — | 46 (39–54) | 49 (42–57) | 42 (35–50) ▼ |
| Kundschafter | 54 (49–58) (468) | 54 (46–61) | — | 55 (47–63) | 53 (45–61) |
| Seher | 48 (44–53) (456) | 51 (43–58) | 45 (37–53) | — | 48 (40–57) |
| Bollwerk | 52 (48–57) (444) | 58 (50–65) ▲ | 47 (39–55) | 52 (43–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 50 (46–54) (628) | — | 50 (46–54) |
| Kaiserin | 50 (46–54) (628) | 50 (46–54) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 58 (51–64) ▲ (218) | 50 (43–56) (218) | 52 (45–60) (168) |
| Wilder Sprung | 50 (43–57) (188) | — | 45 (38–53) (186) | 54 (48–61) (220) |
| Farbwechsler | 48 (41–55) (186) | 50 (44–57) (202) | — | 48 (41–56) (176) |
| Rammbock | 43 (37–50) ▼ (222) | 50 (43–56) (232) | 51 (43–58) (184) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 49 (46–51) Punkte (Siege 564, Niederlagen 597, Remis 39). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %, material 0 %.

Getrennt: Weiß 49 (46–51), erster Draft-Platz 51 (48–54) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (46–54), als Schwarz 52 (48–56).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 50 (45–55) (410) | — | 52 (44–60) | 52 (43–60) | 47 (38–55) |
| Wilder Sprung | 51 (46–56) (406) | 48 (40–56) | — | 46 (38–55) | 59 (51–67) ▲ |
| Farbwechsler | 52 (47–57) (394) | 48 (40–57) | 54 (45–62) | — | 53 (44–61) |
| Rammbock | 47 (42–52) (390) | 53 (45–62) | 41 (33–49) ▼ | 47 (39–56) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (42–52) (388) | — | 48 (39–56) | 49 (40–58) | 45 (37–54) |
| Kundschafter | 53 (48–58) (406) | 52 (44–61) | — | 54 (46–62) | 53 (44–61) |
| Seher | 49 (44–54) (404) | 51 (42–60) | 46 (38–54) | — | 51 (42–59) |
| Bollwerk | 51 (46–55) (398) | 55 (46–63) | 47 (39–56) | 49 (41–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 44 (39–49) ▼ (416) | — | 44 (39–49) ▼ |
| Kaiserin | 56 (51–61) ▲ (416) | 56 (51–61) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 50 (44–57) (208) | 50 (44–56) (242) | 50 (43–56) (208) |
| Wilder Sprung | 50 (43–57) (200) | — | 52 (45–59) (192) | 50 (44–57) (222) |
| Farbwechsler | 48 (41–55) (202) | 54 (47–61) (188) | — | 51 (44–58) (196) |
| Rammbock | 46 (39–53) (178) | 52 (45–59) (186) | 46 (39–53) (178) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 113 Halbzüge

Anzugsvorteil: Weiß 53 (51–56) ▲ Punkte (Siege 590, Niederlagen 510, Remis 100). Enden: mate 87 %, repetition 6 %, Zuglimit Wertung 4 %, Zuglimit Remis 1 %, material 1 %.

Getrennt: Weiß 53 (51–56) ▲, erster Draft-Platz 50 (47–52) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 53 (49–57), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 53 (48–58) (410) | — | 54 (46–62) | 48 (40–57) | 57 (48–65) |
| Wilder Sprung | 50 (45–54) (406) | 46 (38–54) | — | 52 (44–61) | 51 (43–60) |
| Farbwechsler | 51 (46–56) (394) | 52 (43–60) | 48 (39–56) | — | 54 (46–62) |
| Rammbock | 46 (41–51) (390) | 43 (35–52) | 49 (40–57) | 46 (38–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–51) (388) | — | 44 (36–53) | 45 (36–54) | 49 (41–57) |
| Kundschafter | 52 (47–57) (406) | 56 (47–64) | — | 50 (43–58) | 50 (41–59) |
| Seher | 54 (49–58) (404) | 55 (46–64) | 50 (42–57) | — | 57 (48–65) |
| Bollwerk | 48 (43–53) (398) | 51 (43–59) | 50 (41–59) | 43 (35–52) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 48 (43–53) (416) | — | 48 (43–53) |
| Kaiserin | 52 (47–57) (416) | 52 (47–57) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 55 (48–61) (208) | 51 (45–57) (242) | 50 (43–56) (208) |
| Wilder Sprung | 52 (45–58) (200) | — | 56 (49–63) (192) | 43 (36–49) ▼ (222) |
| Farbwechsler | 48 (41–54) (202) | 51 (43–58) (188) | — | 55 (48–61) (196) |
| Rammbock | 43 (36–50) (178) | 49 (42–56) (186) | 50 (43–57) (178) | — |

