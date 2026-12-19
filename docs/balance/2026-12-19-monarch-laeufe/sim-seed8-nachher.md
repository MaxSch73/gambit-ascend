# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1277 s. Weiß gewinnt 3023, Schwarz 2945, Remis 368; Weiß-Punkte 51 (49–52).
Enden: mate 5834, repetition 284, Zuglimit Wertung 134, material 41, Zuglimit Remis 33, fifty 9, stalemate 1.
Optionen: seed=8, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 47 (43–51) | 50 (44–56) | 47 (43–51) | 53 (47–59) |
| champ | Kaiserin | 56 (52–60) ▲ | 56 (50–62) | 57 (53–62) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 70 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 50 (44–56) | 44 (38–50) | **47 (43–51)** | — |
| Monarch | 50 (44–56) | — | 44 (38–50) | **47 (43–51)** | 28/71/29 |
| Kaiserin | 56 (50–62) | 56 (50–62) | — | **56 (52–60) ▲** | 38/65/25 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 68 | mate 97 %, repetition 3 %, Zuglimit Wertung 1 % |
| Monarch | 1.07 | 58 % | 43 | 295 | -0.84 | -0.81 | -1.25 | -1.14 | 28 (109) | 33 (186) | 69 (217) | 73 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.29 | 28 % | 40 | 141 | +2.72 | +2.70 | +4.19 | +4.14 | 69 (58) | 80 (83) | 49 (371) | 70 | mate 96 %, repetition 2 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 109 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 44 (38–50) | **46 (41–50) ▼** | — |
| Monarch | 53 (47–59) | — | 41 (35–47) | **47 (43–51)** | 27/83/18 |
| Kaiserin | 56 (50–62) | 59 (53–65) | — | **57 (53–62) ▲** | 34/74/20 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 106 | mate 91 %, repetition 6 %, Zuglimit Remis 1 % |
| Monarch | 1.70 | 77 % | 59 | 396 | -0.50 | -0.47 | -0.58 | -0.51 | 39 (79) | 41 (317) | 71 (116) | 111 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |
| Kaiserin | 0.33 | 31 % | 44 | 157 | +0.81 | +0.77 | +1.18 | +1.12 | 58 (59) | 68 (98) | 55 (355) | 108 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 51 (48–54) Punkte (Siege 589, Niederlagen 566, Remis 45). Enden: mate 95 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 46 (41–50) (456) | — | 43 (35–51) | 48 (40–56) | 46 (38–53) |
| Wilder Sprung | 51 (47–56) (446) | 57 (49–65) | — | 47 (39–56) | 49 (42–57) |
| Farbwechsler | 52 (47–56) (436) | 52 (44–60) | 53 (44–61) | — | 51 (43–59) |
| Rammbock | 51 (47–56) (490) | 54 (47–62) | 51 (43–58) | 49 (41–57) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (47–56) (492) | — | 51 (43–59) | 53 (45–60) | 50 (42–57) |
| Kundschafter | 51 (46–55) (468) | 49 (41–57) | — | 50 (42–57) | 54 (46–62) |
| Seher | 48 (44–53) (456) | 47 (40–55) | 50 (43–58) | — | 48 (39–56) |
| Bollwerk | 49 (45–54) (444) | 50 (43–58) | 46 (38–54) | 52 (44–61) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 46 (42–50) (628) | — | 46 (42–50) |
| Kaiserin | 54 (50–58) (628) | 54 (50–58) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 48 (42–55) (218) | 45 (39–52) (218) | 46 (39–54) (168) |
| Wilder Sprung | 49 (42–56) (188) | — | 51 (43–58) (186) | 53 (47–60) (220) |
| Farbwechsler | 53 (46–60) (186) | 53 (46–59) (202) | — | 48 (41–55) (176) |
| Rammbock | 51 (45–58) (222) | 51 (45–57) (232) | 51 (44–58) (184) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 111 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 555, Niederlagen 561, Remis 84). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 4 %, material 1 %, Zuglimit Remis 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 55 (51–60) ▲ (456) | — | 58 (50–65) | 56 (47–64) | 52 (45–60) |
| Wilder Sprung | 48 (43–53) (446) | 42 (35–50) | — | 47 (39–55) | 54 (46–61) |
| Farbwechsler | 50 (45–55) (436) | 44 (36–53) | 53 (45–61) | — | 52 (45–60) |
| Rammbock | 47 (43–52) (490) | 48 (40–55) | 46 (39–54) | 48 (40–55) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–50) ▼ (492) | — | 45 (37–52) | 49 (41–56) | 43 (35–51) |
| Kundschafter | 54 (49–58) (468) | 55 (48–63) | — | 54 (46–62) | 51 (43–59) |
| Seher | 49 (44–53) (456) | 51 (44–59) | 46 (38–54) | — | 48 (40–57) |
| Bollwerk | 53 (48–57) (444) | 57 (49–65) | 49 (41–57) | 52 (43–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 52 (48–56) (628) | — | 52 (48–56) |
| Kaiserin | 48 (44–52) (628) | 48 (44–52) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 60 (53–66) ▲ (218) | 49 (42–55) (218) | 53 (45–60) (168) |
| Wilder Sprung | 48 (41–55) (188) | — | 47 (39–54) (186) | 50 (44–57) (220) |
| Farbwechsler | 49 (42–56) (186) | 48 (41–55) (202) | — | 53 (46–60) (176) |
| Rammbock | 43 (36–49) ▼ (222) | 50 (44–56) (232) | 52 (44–59) (184) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 49 (47–52) Punkte (Siege 569, Niederlagen 582, Remis 49). Enden: mate 95 %, repetition 4 %, Zuglimit Wertung 1 %, material 0 %, Zuglimit Remis 0 %.

Getrennt: Weiß 49 (47–52), erster Draft-Platz 51 (48–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (46–54), als Schwarz 51 (47–55).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 47 (42–51) (410) | — | 46 (38–54) | 45 (36–53) | 49 (40–57) |
| Wilder Sprung | 52 (47–57) (406) | 54 (46–62) | — | 45 (37–54) | 57 (48–65) |
| Farbwechsler | 53 (48–58) (394) | 55 (47–64) | 55 (46–63) | — | 50 (41–58) |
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
| Veteran | — | 50 (43–57) (208) | 47 (41–54) (242) | 46 (40–53) (208) |
| Wilder Sprung | 50 (43–57) (200) | — | 51 (44–58) (192) | 53 (46–59) (222) |
| Farbwechsler | 51 (44–58) (202) | 55 (48–62) (188) | — | 51 (44–57) (196) |
| Rammbock | 47 (40–55) (178) | 47 (40–54) (186) | 52 (45–59) (178) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 112 Halbzüge

Anzugsvorteil: Weiß 54 (51–56) ▲ Punkte (Siege 591, Niederlagen 504, Remis 105). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 3 %, material 1 %, Zuglimit Remis 1 %.

Getrennt: Weiß 54 (51–56) ▲, erster Draft-Platz 50 (47–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 54 (50–58), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 52 (47–57) (410) | — | 50 (42–58) | 49 (41–58) | 58 (49–66) |
| Wilder Sprung | 52 (47–56) (406) | 50 (42–58) | — | 52 (44–61) | 53 (45–62) |
| Farbwechsler | 51 (46–56) (394) | 51 (42–59) | 48 (39–56) | — | 54 (46–62) |
| Rammbock | 45 (40–50) ▼ (390) | 42 (34–51) | 47 (38–55) | 46 (38–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (42–52) (388) | — | 45 (37–54) | 47 (38–56) | 50 (42–58) |
| Kundschafter | 52 (47–57) (406) | 55 (46–63) | — | 51 (43–58) | 50 (41–59) |
| Seher | 53 (48–58) (404) | 53 (44–62) | 49 (42–57) | — | 58 (50–66) |
| Bollwerk | 47 (43–52) (398) | 50 (42–58) | 50 (41–59) | 42 (34–50) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 50 (45–55) (416) | — | 50 (45–55) |
| Kaiserin | 50 (45–55) (416) | 50 (45–55) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 54 (48–61) (208) | 52 (46–59) (242) | 47 (41–54) (208) |
| Wilder Sprung | 55 (48–62) (200) | — | 53 (46–60) (192) | 45 (39–52) (222) |
| Farbwechsler | 47 (40–54) (202) | 53 (46–60) (188) | — | 53 (46–59) (196) |
| Rammbock | 42 (35–49) ▼ (178) | 47 (39–54) (186) | 51 (44–58) (178) | — |

