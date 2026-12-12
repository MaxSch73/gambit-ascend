# Gambit Ascend: Balance-Simulation

Partien: 3536, Dauer 735 s. Weiß gewinnt 1698, Schwarz 1634, Remis 204; Weiß-Punkte 51 (49–53).
Enden: mate 3256, repetition 137, Zuglimit Wertung 76, Zuglimit Remis 36, material 22, fifty 5, stalemate 4.
Optionen: seed=5, games=256, strengths=weak,strong, slots=champ, mixed=draft (1000 Partien), max-plies=240, hold=nein, workers=7, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 500 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 26 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 49 (45–53) | 53 (47–59) | 50 (45–54) | 53 (47–59) |
| champ | Kaiserin | 55 (51–60) ▲ | 55 (49–61) | 52 (48–57) | 51 (45–57) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 72 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 45 (39–51) | **46 (42–50)** | — |
| Monarch | 53 (47–59) | — | 45 (39–51) | **49 (45–53)** | 35/68/25 |
| Kaiserin | 55 (49–61) | 55 (49–61) | — | **55 (51–60) ▲** | 35/71/22 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 72 | mate 96 %, repetition 4 %, Zuglimit Wertung 0 % |
| Monarch | 1.63 | 73 % | 33 | 372 | -0.81 | -0.76 | -1.14 | -1.05 | 38 (202) | 39 (170) | 76 (140) | 73 | mate 97 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.29 | 26 % | 40 | 134 | +2.41 | +2.45 | +3.73 | +3.70 | 72 (48) | 72 (86) | 49 (378) | 70 | mate 96 %, repetition 4 %, Zuglimit Wertung 0 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 114 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 47 (41–53) | 49 (43–55) | **48 (44–52)** | — |
| Monarch | 53 (47–59) | — | 46 (40–52) | **50 (45–54)** | 25/89/14 |
| Kaiserin | 51 (45–57) | 54 (48–60) | — | **52 (48–57)** | 28/74/26 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 113 | mate 87 %, repetition 7 %, Zuglimit Wertung 3 % |
| Monarch | 2.55 | 84 % | 49 | 431 | -0.76 | -0.80 | -0.75 | -0.78 | 35 (135) | 46 (296) | 86 (81) | 114 | mate 88 %, Zuglimit Wertung 4 %, repetition 4 % |
| Kaiserin | 0.34 | 32 % | 45 | 163 | +1.29 | +1.19 | +1.72 | +1.61 | 57 (62) | 62 (101) | 49 (349) | 113 | mate 88 %, repetition 5 %, Zuglimit Wertung 3 % |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1000 Partien · Ø 73 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 487, Niederlagen 480, Remis 33). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, material 0 %, fifty 0 %.

Getrennt: Weiß 50 (47–53), erster Draft-Platz 49 (46–52) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (45–54), als Schwarz 49 (44–53).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 49 (44–55) (298) | — | 47 (38–57) | 51 (40–61) | 50 (40–59) |
| Wilder Sprung | 54 (48–59) (354) | 53 (43–62) | — | 56 (47–64) | 52 (43–61) |
| Farbwechsler | 49 (44–55) (342) | 49 (39–60) | 44 (36–53) | — | 55 (46–63) |
| Rammbock | 48 (43–53) (358) | 50 (41–60) | 48 (39–57) | 45 (37–54) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–55) (332) | — | 52 (42–61) | 45 (37–54) | 53 (43–62) |
| Kundschafter | 45 (40–51) (326) | 48 (39–58) | — | 42 (33–52) | 45 (36–54) |
| Seher | 54 (48–59) (346) | 55 (46–63) | 58 (48–67) | — | 49 (39–58) |
| Bollwerk | 52 (46–57) (332) | 47 (38–57) | 55 (46–64) | 51 (42–61) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 40 (35–45) ▼ (316) | — | 40 (35–45) ▼ |
| Kaiserin | 60 (55–65) ▲ (316) | 60 (55–65) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 49 (41–57) (148) | 53 (45–60) (152) | 46 (37–55) (122) |
| Wilder Sprung | 52 (45–60) (162) | — | 52 (45–59) (196) | 53 (45–60) (164) |
| Farbwechsler | 47 (40–54) (190) | 49 (41–57) (138) | — | 53 (46–61) (170) |
| Rammbock | 50 (43–57) (188) | 43 (36–50) (184) | 53 (46–60) (186) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1000 Partien · Ø 115 Halbzüge

Anzugsvorteil: Weiß 50 (46–53) Punkte (Siege 455, Niederlagen 465, Remis 80). Enden: mate 89 %, repetition 4 %, Zuglimit Wertung 4 %, Zuglimit Remis 2 %, material 1 %.

Getrennt: Weiß 50 (46–53), erster Draft-Platz 52 (49–55) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 52 (47–56), als Schwarz 53 (48–57).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 54 (48–60) (298) | — | 52 (42–61) | 53 (43–63) | 57 (48–66) |
| Wilder Sprung | 51 (46–56) (354) | 48 (39–58) | — | 52 (43–60) | 53 (44–61) |
| Farbwechsler | 51 (46–56) (342) | 47 (37–57) | 48 (40–57) | — | 57 (48–65) |
| Rammbock | 45 (39–50) ▼ (358) | 43 (34–52) | 47 (39–56) | 43 (35–52) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (45–56) (332) | — | 51 (41–61) | 52 (44–61) | 48 (39–58) |
| Kundschafter | 49 (43–54) (326) | 49 (39–59) | — | 47 (38–57) | 50 (41–58) |
| Seher | 50 (45–56) (346) | 48 (39–56) | 53 (43–62) | — | 51 (42–60) |
| Bollwerk | 50 (45–56) (332) | 52 (42–61) | 50 (42–59) | 49 (40–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 47 (42–53) (316) | — | 47 (42–53) |
| Kaiserin | 53 (47–58) (316) | 53 (47–58) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 58 (50–66) ▲ (148) | 53 (45–61) (152) | 46 (37–55) (122) |
| Wilder Sprung | 48 (41–56) (162) | — | 51 (44–58) (196) | 52 (45–60) (164) |
| Farbwechsler | 55 (48–62) (190) | 44 (36–53) (138) | — | 51 (44–59) (170) |
| Rammbock | 48 (41–55) (188) | 45 (38–53) (184) | 47 (39–54) (186) | — |

