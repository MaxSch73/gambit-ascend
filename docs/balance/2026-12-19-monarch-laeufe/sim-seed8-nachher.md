# Gambit Ascend: Balance-Simulation

Partien: 6336, Dauer 1308 s. Weiß gewinnt 3030, Schwarz 2944, Remis 362; Weiß-Punkte 51 (49–52).
Enden: mate 5819, repetition 274, Zuglimit Wertung 155, material 40, Zuglimit Remis 38, fifty 9, stalemate 1.
Optionen: seed=8, games=256, strengths=weak,strong, slots=champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 27 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 46 (41–50) ▼ | 48 (42–54) | 47 (42–51) | 53 (47–59) |
| champ | Kaiserin | 56 (52–61) ▲ | 56 (50–62) | 57 (53–62) ▲ | 56 (50–62) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 71 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 52 (46–58) | 44 (38–50) | **48 (44–52)** | — |
| Monarch | 48 (42–54) | — | 43 (37–49) | **46 (41–50) ▼** | 28/65/35 |
| Kaiserin | 56 (50–62) | 57 (51–63) | — | **56 (52–61) ▲** | 38/65/25 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 70 | mate 96 %, repetition 2 %, Zuglimit Wertung 2 % |
| Monarch | 1.19 | 60 % | 42 | 306 | -0.81 | -0.77 | -1.19 | -1.07 | 28 (113) | 30 (193) | 70 (206) | 75 | mate 96 %, repetition 3 %, Zuglimit Wertung 2 % |
| Kaiserin | 0.29 | 27 % | 41 | 140 | +2.78 | +2.81 | +4.01 | +4.01 | 68 (58) | 78 (82) | 50 (372) | 69 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 109 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 44 (38–50) | **46 (42–50)** | — |
| Monarch | 53 (47–59) | — | 41 (35–47) | **47 (42–51)** | 27/80/21 |
| Kaiserin | 56 (50–62) | 59 (53–65) | — | **57 (53–62) ▲** | 34/74/20 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 107 | mate 90 %, repetition 6 %, Zuglimit Remis 2 % |
| Monarch | 1.83 | 78 % | 58 | 399 | -0.51 | -0.48 | -0.57 | -0.50 | 38 (79) | 40 (320) | 71 (113) | 112 | mate 88 %, repetition 6 %, Zuglimit Wertung 3 % |
| Kaiserin | 0.33 | 31 % | 44 | 157 | +0.82 | +0.78 | +1.18 | +1.13 | 58 (59) | 68 (98) | 55 (355) | 109 | mate 89 %, repetition 6 %, Zuglimit Wertung 2 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 73 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 581, Niederlagen 580, Remis 39). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %, material 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 45 (41–50) ▼ (456) | — | 44 (37–52) | 47 (39–55) | 44 (37–52) |
| Wilder Sprung | 51 (46–56) (446) | 56 (48–63) | — | 47 (39–55) | 50 (42–58) |
| Farbwechsler | 52 (47–57) (436) | 53 (45–61) | 53 (45–61) | — | 51 (43–59) |
| Rammbock | 52 (47–56) (490) | 56 (48–63) | 50 (42–58) | 49 (41–57) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 52 (48–56) (492) | — | 51 (43–58) | 55 (47–62) | 50 (43–58) |
| Kundschafter | 52 (47–56) (468) | 49 (42–57) | — | 49 (41–57) | 57 (49–64) |
| Seher | 47 (43–52) (456) | 45 (38–53) | 51 (43–59) | — | 46 (37–54) |
| Bollwerk | 49 (44–53) (444) | 50 (42–57) | 43 (36–51) | 54 (46–63) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 46 (42–50) ▼ (628) | — | 46 (42–50) ▼ |
| Kaiserin | 54 (50–58) ▲ (628) | 54 (50–58) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 48 (42–55) (218) | 44 (37–50) (218) | 47 (40–55) (168) |
| Wilder Sprung | 49 (42–56) (188) | — | 51 (44–58) (186) | 52 (45–59) (220) |
| Farbwechsler | 54 (47–61) (186) | 53 (47–60) (202) | — | 47 (40–54) (176) |
| Rammbock | 52 (45–59) (222) | 52 (46–58) (232) | 49 (42–56) (184) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 113 Halbzüge

Anzugsvorteil: Weiß 51 (48–53) Punkte (Siege 561, Niederlagen 547, Remis 92). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 4 %, Zuglimit Remis 1 %, material 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 54 (49–59) (456) | — | 57 (49–65) | 55 (47–63) | 51 (43–58) |
| Wilder Sprung | 48 (44–53) (446) | 43 (35–51) | — | 47 (39–56) | 54 (47–62) |
| Farbwechsler | 50 (45–55) (436) | 45 (37–53) | 53 (44–61) | — | 52 (44–59) |
| Rammbock | 48 (43–52) (490) | 49 (42–57) | 46 (38–53) | 48 (41–56) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–50) (492) | — | 45 (37–53) | 50 (42–57) | 43 (35–50) |
| Kundschafter | 53 (49–58) (468) | 55 (47–63) | — | 54 (46–61) | 51 (43–59) |
| Seher | 48 (44–53) (456) | 50 (43–58) | 46 (39–54) | — | 48 (40–57) |
| Bollwerk | 53 (48–57) (444) | 57 (50–65) | 49 (41–57) | 52 (43–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 52 (48–55) (628) | — | 52 (48–55) |
| Kaiserin | 48 (45–52) (628) | 48 (45–52) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 58 (52–65) ▲ (218) | 48 (42–55) (218) | 52 (45–60) (168) |
| Wilder Sprung | 48 (41–56) (188) | — | 46 (39–53) (186) | 51 (45–58) (220) |
| Farbwechsler | 49 (42–56) (186) | 48 (41–55) (202) | — | 53 (45–60) (176) |
| Rammbock | 43 (37–50) ▼ (222) | 50 (44–57) (232) | 52 (45–59) (184) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 50 (47–52) Punkte (Siege 576, Niederlagen 584, Remis 40). Enden: mate 95 %, repetition 3 %, Zuglimit Wertung 2 %, material 0 %.

Getrennt: Weiß 50 (47–52), erster Draft-Platz 51 (48–54) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 51 (47–54), als Schwarz 51 (47–55).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 47 (42–52) (410) | — | 48 (40–56) | 45 (37–54) | 47 (39–56) |
| Wilder Sprung | 50 (45–54) (406) | 52 (44–60) | — | 43 (35–52) | 54 (45–62) |
| Farbwechsler | 54 (49–58) (394) | 55 (46–63) | 57 (48–65) | — | 49 (41–58) |
| Rammbock | 50 (45–55) (390) | 53 (44–61) | 46 (38–55) | 51 (42–59) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 48 (43–53) (388) | — | 48 (40–57) | 44 (35–53) | 51 (43–59) |
| Kundschafter | 52 (47–57) (406) | 52 (43–60) | — | 55 (47–63) | 49 (40–57) |
| Seher | 50 (45–55) (404) | 56 (47–65) | 45 (37–53) | — | 50 (42–58) |
| Bollwerk | 50 (45–55) (398) | 49 (41–57) | 51 (43–60) | 50 (42–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 45 (41–50) (416) | — | 45 (41–50) |
| Kaiserin | 55 (50–59) (416) | 55 (50–59) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 49 (42–56) (208) | 47 (41–53) (242) | 49 (42–56) (208) |
| Wilder Sprung | 49 (42–56) (200) | — | 51 (44–58) (192) | 50 (43–56) (222) |
| Farbwechsler | 50 (44–57) (202) | 56 (48–63) (188) | — | 51 (44–58) (196) |
| Rammbock | 47 (39–54) (178) | 50 (43–57) (186) | 53 (46–61) (178) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 114 Halbzüge

Anzugsvorteil: Weiß 53 (51–56) ▲ Punkte (Siege 590, Niederlagen 507, Remis 103). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 4 %, material 1 %, Zuglimit Remis 1 %.

Getrennt: Weiß 53 (51–56) ▲, erster Draft-Platz 50 (47–53) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 53 (49–57), als Schwarz 46 (42–50).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 53 (48–57) (410) | — | 51 (43–59) | 50 (42–58) | 57 (49–65) |
| Wilder Sprung | 52 (47–56) (406) | 49 (41–57) | — | 53 (44–61) | 53 (45–62) |
| Farbwechsler | 51 (46–56) (394) | 50 (42–58) | 47 (39–56) | — | 55 (46–63) |
| Rammbock | 45 (40–50) ▼ (390) | 43 (35–51) | 47 (38–55) | 45 (37–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 47 (43–52) (388) | — | 45 (36–53) | 47 (38–56) | 51 (43–59) |
| Kundschafter | 52 (47–57) (406) | 55 (47–64) | — | 50 (42–57) | 51 (42–59) |
| Seher | 53 (49–58) (404) | 53 (44–62) | 50 (43–58) | — | 57 (49–65) |
| Bollwerk | 47 (42–52) (398) | 49 (41–57) | 49 (41–58) | 43 (35–51) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 50 (45–55) (416) | — | 50 (45–55) |
| Kaiserin | 50 (45–55) (416) | 50 (45–55) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 55 (48–61) (208) | 52 (46–59) (242) | 48 (41–54) (208) |
| Wilder Sprung | 56 (49–63) (200) | — | 53 (46–60) (192) | 44 (38–51) (222) |
| Farbwechsler | 47 (40–53) (202) | 52 (45–59) (188) | — | 53 (46–60) (196) |
| Rammbock | 41 (34–49) ▼ (178) | 47 (40–54) (186) | 51 (44–58) (178) | — |

