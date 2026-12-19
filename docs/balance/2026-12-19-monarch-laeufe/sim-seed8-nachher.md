# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1348 s. Weiß gewinnt 3021, Schwarz 2945, Remis 370; Weiß-Punkte 51 (49–52).
Enden: mate 5827, repetition 289, Zuglimit Wertung 139, material 42, Zuglimit Remis 29, fifty 9, stalemate 1.
Optionen: seed=8, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 47 (43–51) | 50 (44–56) | 47 (43–52) | 53 (47–59) |
| champ | Kaiserin | 56 (52–60) ▲ | 56 (50–62) | 57 (53–61) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 71 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 50 (44–56) | 44 (38–50) | **47 (43–51)** | — |
| Monarch | 50 (44–56) | — | 44 (38–50) | **47 (43–51)** | 28/72/28 |
| Kaiserin | 56 (50–62) | 56 (50–62) | — | **56 (52–60) ▲** | 38/65/25 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 68 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Monarch | 1.08 | 58 % | 43 | 296 | -0.84 | -0.80 | -1.25 | -1.13 | 28 (109) | 33 (187) | 69 (216) | 74 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.29 | 28 % | 40 | 141 | +2.72 | +2.75 | +4.19 | +4.19 | 69 (58) | 80 (83) | 49 (371) | 70 | mate 96 %, repetition 2 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 108 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 44 (38–50) | **46 (41–50) ▼** | — |
| Monarch | 53 (47–59) | — | 41 (36–48) | **47 (43–52)** | 25/86/17 |
| Kaiserin | 56 (50–62) | 59 (52–64) | — | **57 (53–61) ▲** | 34/74/20 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 106 | mate 90 %, repetition 6 %, Zuglimit Remis 1 % |
| Monarch | 1.68 | 76 % | 59 | 390 | -0.48 | -0.45 | -0.56 | -0.50 | 38 (79) | 41 (311) | 70 (122) | 111 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |
| Kaiserin | 0.33 | 31 % | 45 | 157 | +0.79 | +0.76 | +1.17 | +1.12 | 57 (59) | 68 (98) | 54 (355) | 108 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 51 (48–54) Punkte (Siege 587, Niederlagen 567, Remis 46). Enden: mate 95 %, repetition 4 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 46 (41–50) (456) | — | 43 (35–51) | 49 (40–57) | 46 (38–53) |
| Wilder Sprung | 51 (47–56) (446) | 57 (49–65) | — | 47 (39–56) | 49 (42–57) |
| Farbwechsler | 52 (47–56) (436) | 51 (43–60) | 53 (44–61) | — | 51 (43–59) |
| Rammbock | 51 (47–56) (490) | 54 (47–62) | 51 (43–58) | 49 (41–57) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (47–56) (492) | — | 51 (43–59) | 53 (45–60) | 50 (42–57) |
| Kundschafter | 51 (46–55) (468) | 49 (41–57) | — | 49 (41–57) | 55 (47–62) |
| Seher | 49 (44–53) (456) | 47 (40–55) | 51 (43–59) | — | 48 (39–56) |
| Bollwerk | 49 (45–54) (444) | 50 (43–58) | 45 (38–53) | 52 (44–61) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 46 (43–50) (628) | — | 46 (43–50) |
| Kaiserin | 54 (50–57) (628) | 54 (50–57) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 48 (42–55) (218) | 46 (39–53) (218) | 46 (38–53) (168) |
| Wilder Sprung | 49 (42–56) (188) | — | 51 (43–58) (186) | 53 (47–60) (220) |
| Farbwechsler | 53 (46–60) (186) | 52 (45–59) (202) | — | 48 (41–55) (176) |
| Rammbock | 51 (44–57) (222) | 51 (45–58) (232) | 51 (44–58) (184) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 111 Halbzüge

Anzugsvorteil: Weiß 50 (47–52) Punkte (Siege 552, Niederlagen 562, Remis 86). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 4 %, material 1 %, Zuglimit Remis 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 55 (51–60) ▲ (456) | — | 58 (50–65) | 57 (48–65) | 52 (45–60) |
| Wilder Sprung | 48 (43–53) (446) | 42 (35–50) | — | 47 (39–56) | 53 (46–61) |
| Farbwechsler | 50 (45–54) (436) | 43 (35–52) | 53 (44–61) | — | 52 (45–60) |
| Rammbock | 47 (43–52) (490) | 48 (40–55) | 47 (39–54) | 48 (40–55) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–50) (492) | — | 45 (37–53) | 49 (41–56) | 43 (36–51) |
| Kundschafter | 54 (49–58) (468) | 55 (47–63) | — | 54 (46–62) | 52 (44–59) |
| Seher | 49 (44–53) (456) | 51 (44–59) | 46 (38–54) | — | 48 (40–57) |
| Bollwerk | 52 (48–57) (444) | 57 (49–64) | 48 (41–56) | 52 (43–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 52 (48–56) (628) | — | 52 (48–56) |
| Kaiserin | 48 (44–52) (628) | 48 (44–52) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 59 (53–66) ▲ (218) | 49 (42–55) (218) | 54 (46–61) (168) |
| Wilder Sprung | 48 (41–55) (188) | — | 47 (40–54) (186) | 50 (44–57) (220) |
| Farbwechsler | 49 (42–56) (186) | 48 (41–55) (202) | — | 52 (45–59) (176) |
| Rammbock | 43 (37–50) ▼ (222) | 50 (44–56) (232) | 51 (44–58) (184) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 50 (47–52) Punkte (Siege 571, Niederlagen 581, Remis 48). Enden: mate 95 %, repetition 4 %, Zuglimit Wertung 1 %, material 0 %, Zuglimit Remis 0 %.

Getrennt: Weiß 50 (47–52), erster Draft-Platz 51 (48–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (46–54), als Schwarz 51 (47–55).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 46 (42–51) (410) | — | 46 (38–54) | 44 (36–53) | 49 (40–57) |
| Wilder Sprung | 52 (47–57) (406) | 54 (46–62) | — | 45 (37–54) | 57 (48–65) |
| Farbwechsler | 53 (48–58) (394) | 56 (47–64) | 55 (46–63) | — | 50 (41–58) |
| Rammbock | 48 (43–53) (390) | 51 (43–60) | 43 (35–52) | 50 (42–59) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–54) (388) | — | 49 (41–58) | 47 (38–56) | 51 (43–59) |
| Kundschafter | 51 (46–56) (406) | 51 (42–59) | — | 54 (46–62) | 48 (39–56) |
| Seher | 50 (45–55) (404) | 53 (44–62) | 46 (38–54) | — | 52 (43–60) |
| Bollwerk | 50 (45–55) (398) | 49 (41–57) | 52 (44–61) | 48 (40–57) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 45 (40–50) ▼ (416) | — | 45 (40–50) ▼ |
| Kaiserin | 55 (50–60) ▲ (416) | 55 (50–60) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 50 (43–56) (208) | 47 (41–53) (242) | 47 (40–53) (208) |
| Wilder Sprung | 50 (43–57) (200) | — | 51 (44–58) (192) | 53 (46–59) (222) |
| Farbwechsler | 51 (44–58) (202) | 56 (48–63) (188) | — | 51 (44–57) (196) |
| Rammbock | 47 (40–55) (178) | 47 (40–54) (186) | 52 (45–59) (178) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 112 Halbzüge

Anzugsvorteil: Weiß 54 (51–56) ▲ Punkte (Siege 592, Niederlagen 504, Remis 104). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 3 %, material 2 %, Zuglimit Remis 0 %.

Getrennt: Weiß 54 (51–56) ▲, erster Draft-Platz 50 (47–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 53 (49–57), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 52 (47–57) (410) | — | 50 (42–58) | 50 (42–58) | 57 (49–65) |
| Wilder Sprung | 52 (47–56) (406) | 50 (42–58) | — | 52 (44–61) | 53 (44–61) |
| Farbwechsler | 51 (46–56) (394) | 50 (42–58) | 48 (39–56) | — | 54 (46–62) |
| Rammbock | 45 (40–50) (390) | 43 (35–51) | 47 (39–56) | 46 (38–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (42–52) (388) | — | 44 (36–53) | 47 (39–56) | 49 (41–57) |
| Kundschafter | 52 (47–57) (406) | 56 (47–64) | — | 51 (43–58) | 50 (41–59) |
| Seher | 53 (48–58) (404) | 53 (44–61) | 49 (42–57) | — | 58 (50–66) |
| Bollwerk | 47 (43–52) (398) | 51 (43–59) | 50 (41–59) | 42 (34–50) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 50 (45–54) (416) | — | 50 (45–54) |
| Kaiserin | 50 (46–55) (416) | 50 (46–55) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 55 (48–61) (208) | 52 (46–58) (242) | 47 (41–54) (208) |
| Wilder Sprung | 55 (48–62) (200) | — | 53 (46–60) (192) | 46 (39–52) (222) |
| Farbwechsler | 46 (40–53) (202) | 53 (46–60) (188) | — | 53 (46–59) (196) |
| Rammbock | 42 (35–49) ▼ (178) | 47 (40–54) (186) | 51 (44–58) (178) | — |

