# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1138 s. Weiß gewinnt 3032, Schwarz 2945, Remis 359; Weiß-Punkte 51 (49–52).
Enden: mate 5834, repetition 273, Zuglimit Wertung 143, material 42, Zuglimit Remis 34, fifty 9, stalemate 1.
Optionen: seed=8, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 47 (42–51) | 51 (44–57) | 47 (43–52) | 53 (47–59) |
| champ | Kaiserin | 57 (52–61) ▲ | 56 (50–62) | 57 (53–61) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 71 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 49 (43–56) | 44 (38–50) | **47 (42–51)** | — |
| Monarch | 51 (44–57) | — | 43 (37–49) | **47 (42–51)** | 30/70/28 |
| Kaiserin | 56 (50–62) | 57 (51–63) | — | **57 (52–61) ▲** | 38/65/25 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 69 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Monarch | 1.17 | 59 % | 42 | 302 | -0.79 | -0.75 | -1.19 | -1.08 | 27 (113) | 34 (189) | 69 (210) | 74 | mate 97 %, repetition 2 %, Zuglimit Wertung 2 % |
| Kaiserin | 0.30 | 28 % | 40 | 142 | +2.62 | +2.67 | +4.13 | +4.13 | 69 (58) | 77 (84) | 50 (370) | 70 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 108 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 44 (38–50) | **46 (41–50) ▼** | — |
| Monarch | 53 (47–59) | — | 42 (36–48) | **47 (43–52)** | 27/82/19 |
| Kaiserin | 56 (50–62) | 58 (52–64) | — | **57 (53–61) ▲** | 34/74/20 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 106 | mate 91 %, repetition 6 %, material 1 % |
| Monarch | 1.69 | 78 % | 59 | 398 | -0.50 | -0.47 | -0.58 | -0.51 | 39 (79) | 41 (319) | 71 (114) | 111 | mate 89 %, repetition 5 %, Zuglimit Wertung 3 % |
| Kaiserin | 0.33 | 31 % | 45 | 158 | +0.80 | +0.76 | +1.17 | +1.11 | 56 (59) | 67 (99) | 54 (354) | 108 | mate 89 %, repetition 6 %, Zuglimit Wertung 3 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 51 (48–54) Punkte (Siege 588, Niederlagen 568, Remis 44). Enden: mate 95 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 46 (41–50) (456) | — | 43 (35–51) | 46 (38–54) | 48 (40–55) |
| Wilder Sprung | 51 (47–56) (446) | 57 (49–65) | — | 47 (39–55) | 50 (42–57) |
| Farbwechsler | 52 (47–56) (436) | 54 (46–62) | 53 (45–61) | — | 48 (41–56) |
| Rammbock | 51 (47–56) (490) | 52 (45–60) | 50 (43–58) | 52 (44–59) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (47–56) (492) | — | 51 (43–58) | 53 (45–60) | 51 (43–58) |
| Kundschafter | 51 (46–55) (468) | 49 (42–57) | — | 48 (40–56) | 55 (47–63) |
| Seher | 49 (44–53) (456) | 47 (40–55) | 52 (44–60) | — | 47 (39–56) |
| Bollwerk | 49 (44–53) (444) | 49 (42–57) | 45 (37–53) | 53 (44–61) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 46 (43–50) (628) | — | 46 (43–50) |
| Kaiserin | 54 (50–57) (628) | 54 (50–57) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 48 (42–55) (218) | 45 (39–52) (218) | 47 (39–54) (168) |
| Wilder Sprung | 50 (43–57) (188) | — | 51 (43–58) (186) | 52 (46–59) (220) |
| Farbwechsler | 54 (47–61) (186) | 52 (46–59) (202) | — | 47 (40–55) (176) |
| Rammbock | 50 (43–57) (222) | 51 (45–57) (232) | 52 (45–60) (184) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 111 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 555, Niederlagen 561, Remis 84). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 4 %, material 1 %, Zuglimit Remis 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 55 (50–59) ▲ (456) | — | 57 (49–65) | 55 (47–63) | 52 (44–59) |
| Wilder Sprung | 48 (43–53) (446) | 43 (35–51) | — | 47 (39–56) | 53 (46–61) |
| Farbwechsler | 50 (45–55) (436) | 45 (37–53) | 53 (44–61) | — | 52 (45–60) |
| Rammbock | 48 (43–52) (490) | 48 (41–56) | 47 (39–54) | 48 (40–55) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–50) (492) | — | 45 (37–53) | 49 (41–56) | 43 (36–51) |
| Kundschafter | 53 (49–58) (468) | 55 (47–63) | — | 54 (46–62) | 51 (43–59) |
| Seher | 49 (44–53) (456) | 51 (44–59) | 46 (38–54) | — | 48 (40–57) |
| Bollwerk | 52 (48–57) (444) | 57 (49–64) | 49 (41–57) | 52 (43–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 52 (48–56) (628) | — | 52 (48–56) |
| Kaiserin | 48 (44–52) (628) | 48 (44–52) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 59 (52–65) ▲ (218) | 49 (42–55) (218) | 53 (45–60) (168) |
| Wilder Sprung | 48 (41–55) (188) | — | 47 (39–54) (186) | 51 (44–57) (220) |
| Farbwechsler | 49 (42–56) (186) | 48 (41–55) (202) | — | 53 (45–60) (176) |
| Rammbock | 43 (37–50) ▼ (222) | 50 (44–56) (232) | 52 (44–59) (184) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 575, Niederlagen 581, Remis 44). Enden: mate 95 %, repetition 3 %, Zuglimit Wertung 1 %, material 0 %, Zuglimit Remis 0 %.

Getrennt: Weiß 50 (47–53), erster Draft-Platz 51 (48–54) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 51 (47–55), als Schwarz 51 (47–55).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 45 (40–50) ▼ (410) | — | 44 (37–52) | 43 (35–52) | 48 (40–57) |
| Wilder Sprung | 53 (48–58) (406) | 56 (48–63) | — | 45 (36–53) | 57 (49–66) |
| Farbwechsler | 54 (49–59) (394) | 57 (48–65) | 55 (47–64) | — | 49 (41–58) |
| Rammbock | 48 (44–53) (390) | 52 (43–60) | 43 (34–51) | 51 (42–59) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (46–56) (388) | — | 52 (44–61) | 50 (41–58) | 50 (42–58) |
| Kundschafter | 51 (46–56) (406) | 48 (39–56) | — | 54 (46–62) | 50 (41–59) |
| Seher | 49 (44–54) (404) | 50 (42–59) | 46 (38–54) | — | 52 (43–60) |
| Bollwerk | 49 (44–54) (398) | 50 (42–58) | 50 (41–59) | 48 (40–57) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 46 (42–51) (416) | — | 46 (42–51) |
| Kaiserin | 54 (49–58) (416) | 54 (49–58) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 49 (42–55) (208) | 47 (41–53) (242) | 46 (39–52) (208) |
| Wilder Sprung | 52 (45–59) (200) | — | 51 (44–58) (192) | 52 (46–59) (222) |
| Farbwechsler | 51 (44–58) (202) | 56 (49–63) (188) | — | 50 (43–57) (196) |
| Rammbock | 48 (41–56) (178) | 47 (40–54) (186) | 52 (44–59) (178) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 112 Halbzüge

Anzugsvorteil: Weiß 54 (51–57) ▲ Punkte (Siege 593, Niederlagen 502, Remis 105). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 3 %, material 1 %, Zuglimit Remis 1 %.

Getrennt: Weiß 54 (51–57) ▲, erster Draft-Platz 50 (47–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 54 (50–58), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 52 (48–57) (410) | — | 50 (42–58) | 50 (41–58) | 58 (49–66) |
| Wilder Sprung | 51 (47–56) (406) | 50 (42–58) | — | 52 (43–60) | 53 (45–62) |
| Farbwechsler | 51 (46–56) (394) | 50 (42–59) | 48 (40–57) | — | 55 (46–63) |
| Rammbock | 45 (40–50) ▼ (390) | 42 (34–51) | 47 (38–55) | 45 (37–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (42–52) (388) | — | 45 (36–53) | 47 (39–56) | 49 (41–57) |
| Kundschafter | 52 (47–57) (406) | 55 (47–64) | — | 50 (43–58) | 50 (41–59) |
| Seher | 53 (48–58) (404) | 53 (44–61) | 50 (42–57) | — | 58 (50–66) |
| Bollwerk | 47 (43–52) (398) | 51 (43–59) | 50 (41–59) | 42 (34–50) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 49 (45–54) (416) | — | 49 (45–54) |
| Kaiserin | 51 (46–55) (416) | 51 (46–55) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 54 (47–61) (208) | 53 (46–59) (242) | 48 (41–54) (208) |
| Wilder Sprung | 55 (48–61) (200) | — | 53 (46–60) (192) | 45 (39–52) (222) |
| Farbwechsler | 47 (41–54) (202) | 53 (46–60) (188) | — | 53 (46–59) (196) |
| Rammbock | 42 (35–49) ▼ (178) | 47 (39–54) (186) | 51 (43–58) (178) | — |

