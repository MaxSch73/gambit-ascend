# Gambit Ascend: Balance-Simulation

Partien: 3536, Dauer 578 s. Weiß gewinnt 1756, Schwarz 1594, Remis 186; Weiß-Punkte 52 (51–54).
Enden: mate 3274, repetition 133, Zuglimit Wertung 76, material 27, Zuglimit Remis 23, fifty 2, stalemate 1.
Optionen: seed=4, games=256, strengths=weak,strong, slots=champ, mixed=draft (1000 Partien), max-plies=240, hold=nein, workers=7, champ-ply=18. Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 500 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, champ Kaiserin: Fähigkeit nur in 28 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, champ Kaiserin: Fähigkeit nur in 27 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| champ | Monarch | 44 (40–48) ▼ | 50 (44–56) | 52 (48–56) | 57 (51–63) ▲ |
| champ | Kaiserin | 62 (57–66) ▲ | 61 (55–67) ▲ | 54 (49–58) | 54 (48–60) |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 74 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 50 (44–56) | 39 (33–45) | **45 (40–49) ▼** | — |
| Monarch | 50 (44–56) | — | 38 (32–44) | **44 (40–48) ▼** | 32/63/33 |
| Kaiserin | 61 (55–67) | 62 (56–68) | — | **62 (57–66) ▲** | 47/63/18 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 73 | mate 95 %, repetition 3 %, Zuglimit Wertung 1 % |
| Monarch | 1.61 | 72 % | 36 | 371 | -0.75 | -0.70 | -0.92 | -0.82 | 30 (172) | 36 (199) | 72 (141) | 76 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.30 | 28 % | 44 | 143 | +2.66 | +2.69 | +3.92 | +3.95 | 62 (46) | 83 (97) | 56 (369) | 73 | mate 96 %, repetition 4 %, Zuglimit Wertung 0 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 111 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 43 (37–49) | 46 (40–52) | **44 (40–49) ▼** | — |
| Monarch | 57 (51–63) | — | 47 (41–53) | **52 (48–56)** | 33/83/12 |
| Kaiserin | 54 (48–60) | 53 (47–59) | — | **54 (49–58)** | 33/77/18 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 105 | mate 92 %, repetition 4 %, Zuglimit Wertung 2 % |
| Monarch | 2.55 | 85 % | 51 | 433 | -0.70 | -0.63 | -0.74 | -0.67 | 36 (96) | 48 (337) | 87 (79) | 116 | mate 86 %, repetition 5 %, Zuglimit Wertung 5 % |
| Kaiserin | 0.30 | 27 % | 40 | 138 | +0.92 | +0.90 | +1.17 | +1.16 | 57 (62) | 66 (76) | 51 (374) | 112 | mate 89 %, repetition 4 %, Zuglimit Wertung 3 % |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1000 Partien · Ø 72 Halbzüge

Anzugsvorteil: Weiß 51 (48–55) Punkte (Siege 503, Niederlagen 474, Remis 23). Enden: mate 97 %, repetition 2 %, Zuglimit Wertung 1 %, material 0 %.

Getrennt: Weiß 51 (48–55), erster Draft-Platz 48 (45–51) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (45–54), als Schwarz 47 (42–51).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 50 (45–55) (376) | — | 51 (42–60) | 49 (41–58) | 50 (42–58) |
| Wilder Sprung | 50 (45–56) (324) | 49 (40–58) | — | 44 (34–53) | 59 (49–68) |
| Farbwechsler | 51 (46–56) (324) | 51 (42–59) | 56 (47–66) | — | 45 (36–55) |
| Rammbock | 49 (43–54) (340) | 50 (42–58) | 41 (32–51) | 55 (45–64) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–55) (334) | — | 45 (37–54) | 58 (48–68) | 46 (37–56) |
| Kundschafter | 50 (45–56) (360) | 55 (46–63) | — | 47 (38–56) | 49 (40–58) |
| Seher | 47 (42–53) (332) | 42 (32–52) | 53 (44–62) | — | 45 (37–54) |
| Bollwerk | 53 (48–58) (330) | 54 (44–63) | 51 (42–60) | 55 (46–63) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 44 (38–50) ▼ (294) | — | 44 (38–50) ▼ |
| Kaiserin | 56 (50–62) ▲ (294) | 56 (50–62) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 52 (45–59) (196) | 47 (39–54) (168) | 51 (44–59) (164) |
| Wilder Sprung | 50 (43–57) (180) | — | 48 (40–55) (166) | 53 (45–61) (146) |
| Farbwechsler | 51 (44–59) (168) | 48 (40–55) (168) | — | 53 (45–61) (132) |
| Rammbock | 46 (39–54) (154) | 51 (43–58) (184) | 50 (42–57) (174) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1000 Partien · Ø 111 Halbzüge

Anzugsvorteil: Weiß 52 (49–55) Punkte (Siege 484, Niederlagen 436, Remis 80). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 3 %, material 1 %, Zuglimit Remis 1 %.

Getrennt: Weiß 52 (49–55), erster Draft-Platz 48 (45–51) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 50 (46–54), als Schwarz 45 (41–50) ▼.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 50 (45–55) (376) | — | 49 (40–58) | 49 (41–58) | 52 (44–60) |
| Wilder Sprung | 56 (50–61) ▲ (324) | 51 (42–60) | — | 58 (49–67) | 59 (49–68) |
| Farbwechsler | 48 (43–54) (324) | 51 (42–59) | 42 (33–51) | — | 53 (43–62) |
| Rammbock | 46 (40–51) (340) | 48 (40–56) | 41 (32–51) | 47 (38–57) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 49 (44–55) (334) | — | 54 (46–62) | 49 (40–59) | 43 (34–53) |
| Kundschafter | 46 (41–51) (360) | 46 (38–54) | — | 47 (38–56) | 45 (36–54) |
| Seher | 50 (45–55) (332) | 51 (41–60) | 53 (44–62) | — | 47 (38–56) |
| Bollwerk | 55 (49–60) (330) | 57 (47–66) | 55 (46–64) | 53 (44–62) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 49 (44–55) (294) | — | 49 (44–55) |
| Kaiserin | 51 (45–56) (294) | 51 (45–56) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 50 (43–57) (196) | 51 (43–58) (168) | 50 (43–58) (164) |
| Wilder Sprung | 52 (44–59) (180) | — | 52 (45–60) (166) | 59 (50–66) ▲ (146) |
| Farbwechsler | 48 (40–55) (168) | 47 (40–55) (168) | — | 52 (44–61) (132) |
| Rammbock | 49 (41–57) (154) | 45 (38–52) (184) | 48 (40–55) (174) | — |

