# Gambit Ascend: Balance-Simulation

Partien: 16576, Dauer 3779 s. Weiß gewinnt 7852, Schwarz 7756, Remis 968; Weiß-Punkte 50 (50–51).
Enden: mate 15243, repetition 680, Zuglimit Wertung 365, Zuglimit Remis 137, material 103, fifty 27, stalemate 21.
Optionen: seed=6, games=256, strengths=weak,strong, slots=evo,hero,champ, mixed=mixed,draft (1200 Partien), max-plies=240, hold=nein, workers=12, champ-ply=Standard (16). Eröffnungsbuch: 119 Grundlinien aus src/lib/openings.ts, 600 Eröffnungen je Lauf, je Paar eine andere.

## Hinweise zur Belastbarkeit

- Bot weak, evo Wilder Sprung: Evolution nur in 16 % der Partien erreicht (gezählt wird das Erreichen der Aufladung durch die Bot-Züge, nicht der gespielte Zusatzzug): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot weak, evo Rammbock: Evolution nur in 25 % der Partien erreicht (gezählt wird das Erreichen der Aufladung durch die Bot-Züge, nicht der gespielte Zusatzzug): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot weak, hero Kundschafter: Fähigkeit nur in 13 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot weak, hero Seher: Fähigkeit nur in 24 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot weak, champ Kaiserin: Fähigkeit nur in 23 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, evo Wilder Sprung: Evolution nur in 26 % der Partien erreicht (gezählt wird das Erreichen der Aufladung durch die Bot-Züge, nicht der gespielte Zusatzzug): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.
- Bot strong, hero Kundschafter: Fähigkeit nur in 20 % der Partien eingesetzt (situative Fähigkeit oder Bot-Eigenheit; die Simulation spart Held und Champion nicht auf, siehe --hold): die Gewinnrate misst überwiegend „Karte vorhanden, aber selten wirksam“, kein Urteil über die Karte.

## Zusammenfassung je Karte

„gesamt“ = Punkte gegen alle anderen Optionen des Slots, „vs ohne“ = direkt gegen die Option ohne Karte (Wilson-Intervall 95 %); ▲/▼ = Intervall ganz über/unter 50 %. Die zwei Partien eines Paars (gleiche Eröffnung, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng.

| Slot | Karte | weak gesamt | weak vs ohne | strong gesamt | strong vs ohne |
| --- | --- | ---: | ---: | ---: | ---: |
| evo | Veteran | 51 (48–55) | 51 (45–57) | 53 (50–56) | 57 (51–63) ▲ |
| evo | Wilder Sprung | 48 (45–51) | 52 (45–58) | 51 (48–54) | 55 (49–61) |
| evo | Farbwechsler | 52 (49–55) | 52 (46–58) | 51 (48–54) | 53 (47–59) |
| evo | Rammbock | 50 (47–53) | 48 (42–54) | 50 (47–53) | 55 (49–61) |
| hero | Schildträger | 48 (45–51) | 47 (41–53) | 50 (47–53) | 49 (43–55) |
| hero | Kundschafter | 50 (47–53) | 51 (45–57) | 51 (48–54) | 51 (45–57) |
| hero | Seher | 52 (49–55) | 52 (45–58) | 49 (46–53) | 51 (45–57) |
| hero | Bollwerk | 49 (46–52) | 46 (40–53) | 50 (47–53) | 51 (45–57) |
| champ | Monarch | 46 (41–50) ▼ | 46 (40–53) | 51 (47–55) | 56 (50–62) |
| champ | Kaiserin | 55 (51–60) ▲ | 55 (49–61) | 55 (51–60) ▲ | 57 (51–63) ▲ |

## evo · Bot weak (Tiefe 1) · 2560 Partien · Ø 73 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Veteran | Wilder Sprung | Farbwechsler | Rammbock | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 49 (43–55) | 48 (42–55) | 48 (42–54) | 52 (46–58) | **50 (46–53)** | — |
| Veteran | 51 (45–57) | — | 56 (50–62) | 49 (43–55) | 50 (44–56) | **51 (48–55)** | 30/69/29 |
| Wilder Sprung | 52 (45–58) | 44 (38–50) | — | 45 (39–51) | 49 (43–56) | **48 (45–51)** | 35/63/30 |
| Farbwechsler | 52 (46–58) | 51 (45–57) | 55 (49–61) | — | 49 (43–55) | **52 (49–55)** | 30/71/27 |
| Rammbock | 48 (42–54) | 50 (44–56) | 51 (44–57) | 51 (45–57) | — | **50 (47–53)** | 24/77/27 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 73 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Veteran | 1.88 | 84 % | 22 | 864 | +0.74 | +0.68 | +0.60 | +0.55 | 52 (674) | 52 (190) | 48 (160) | 75 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Wilder Sprung | 0.17 | 16 % | 59 | 162 | +0.70 | +0.68 | +0.73 | +0.56 | 73 (26) | 78 (136) | 42 (862) | 72 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Farbwechsler | 0.80 | 62 % | 34 | 635 | +0.11 | +0.09 | +0.04 | -0.03 | 57 (335) | 59 (300) | 41 (389) | 72 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Rammbock | 0.29 | 25 % | 68 | 251 | +0.73 | +0.69 | +0.88 | +0.80 | 75 (4) | 67 (247) | 44 (773) | 73 | mate 96 %, repetition 2 %, Zuglimit Wertung 1 % |

## hero · Bot weak (Tiefe 1) · 2560 Partien · Ø 74 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Schildträger | Kundschafter | Seher | Bollwerk | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 53 (47–59) | 49 (43–55) | 48 (42–55) | 54 (47–60) | **51 (48–54)** | — |
| Schildträger | 47 (41–53) | — | 52 (46–58) | 47 (41–53) | 46 (40–53) | **48 (45–51)** | 26/69/33 |
| Kundschafter | 51 (45–57) | 48 (42–54) | — | 51 (45–57) | 51 (45–57) | **50 (47–53)** | 30/71/27 |
| Seher | 52 (45–58) | 53 (47–59) | 49 (43–55) | — | 53 (47–59) | **52 (49–55)** | 36/59/33 |
| Bollwerk | 46 (40–53) | 54 (47–60) | 49 (43–55) | 47 (41–53) | — | **49 (46–52)** | 29/60/39 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 73 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Schildträger | 0.93 | 93 % | 14 | 948 | -0.35 | -0.40 | -0.20 | -0.23 | 48 (912) | 31 (36) | 57 (76) | 74 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Kundschafter | 0.13 | 13 % | 34 | 138 | -0.50 | -0.52 | -0.50 | -0.51 | 38 (73) | 46 (65) | 51 (886) | 74 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |
| Seher | 0.24 | 24 % | 27 | 248 | -0.18 | -0.20 | -0.16 | -0.17 | 51 (167) | 53 (81) | 52 (776) | 75 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |
| Bollwerk | 0.80 | 80 % | 20 | 818 | -0.39 | -0.42 | -0.28 | -0.28 | 46 (701) | 54 (117) | 57 (206) | 75 | mate 97 %, repetition 2 %, Zuglimit Wertung 1 % |

## champ · Bot weak (Tiefe 1) · 768 Partien · Ø 74 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 54 (47–60) | 45 (39–51) | **49 (45–53)** | — |
| Monarch | 46 (40–53) | — | 45 (39–51) | **46 (41–50) ▼** | 30/59/39 |
| Kaiserin | 55 (49–61) | 55 (49–61) | — | **55 (51–60) ▲** | 36/70/22 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 75 | mate 95 %, repetition 3 %, Zuglimit Wertung 2 % |
| Monarch | 1.76 | 76 % | 33 | 387 | -0.94 | -0.94 | -1.06 | -0.99 | 34 (212) | 36 (175) | 79 (125) | 75 | mate 96 %, repetition 2 %, Zuglimit Wertung 1 % |
| Kaiserin | 0.24 | 23 % | 43 | 117 | +2.65 | +2.64 | +3.70 | +3.70 | 69 (39) | 72 (78) | 51 (395) | 72 | mate 96 %, repetition 3 %, Zuglimit Wertung 1 % |

## evo · Bot strong (Tiefe 3) · 2560 Partien · Ø 114 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Veteran | Wilder Sprung | Farbwechsler | Rammbock | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 43 (37–49) | 45 (39–51) | 47 (41–53) | 45 (39–51) | **45 (42–48) ▼** | — |
| Veteran | 57 (51–63) | — | 48 (42–54) | 52 (46–58) | 53 (47–59) | **53 (50–56)** | 42/63/23 |
| Wilder Sprung | 55 (49–61) | 52 (46–58) | — | 49 (43–55) | 51 (44–57) | **51 (48–54)** | 39/64/25 |
| Farbwechsler | 53 (47–59) | 48 (42–54) | 51 (45–57) | — | 53 (46–59) | **51 (48–54)** | 40/57/31 |
| Rammbock | 55 (49–61) | 47 (41–53) | 49 (43–56) | 47 (41–54) | — | **50 (47–53)** | 30/82/16 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 116 | mate 87 %, repetition 6 %, Zuglimit Wertung 4 % |
| Veteran | 3.47 | 97 % | 21 | 993 | +1.04 | +0.93 | +0.87 | +0.76 | 54 (795) | 48 (198) | 40 (31) | 114 | mate 88 %, repetition 6 %, Zuglimit Wertung 4 % |
| Wilder Sprung | 0.28 | 26 % | 70 | 268 | +0.70 | +0.75 | +0.47 | +0.51 | 78 (16) | 79 (252) | 42 (756) | 113 | mate 90 %, repetition 4 %, Zuglimit Wertung 4 % |
| Farbwechsler | 0.93 | 71 % | 37 | 732 | +0.13 | +0.19 | +0.02 | +0.09 | 52 (340) | 59 (392) | 40 (292) | 115 | mate 86 %, repetition 6 %, Zuglimit Wertung 4 % |
| Rammbock | 0.67 | 54 % | 72 | 553 | +0.30 | +0.33 | +0.10 | +0.13 | 67 (3) | 61 (550) | 36 (471) | 115 | mate 87 %, repetition 6 %, Zuglimit Wertung 3 % |

## hero · Bot strong (Tiefe 3) · 2560 Partien · Ø 113 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Schildträger | Kundschafter | Seher | Bollwerk | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 51 (45–57) | 49 (43–55) | 49 (43–55) | 49 (43–55) | **50 (46–53)** | — |
| Schildträger | 49 (43–55) | — | 50 (44–56) | 50 (44–56) | 52 (46–58) | **50 (47–53)** | 26/74/28 |
| Kundschafter | 51 (45–57) | 50 (44–56) | — | 51 (45–57) | 52 (45–58) | **51 (48–54)** | 13/104/11 |
| Seher | 51 (45–57) | 50 (44–56) | 49 (43–55) | — | 48 (42–54) | **49 (46–53)** | 40/56/32 |
| Bollwerk | 51 (45–57) | 48 (42–54) | 48 (42–55) | 52 (46–58) | — | **50 (47–53)** | 35/61/32 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 112 | mate 87 %, repetition 6 %, Zuglimit Wertung 3 % |
| Schildträger | 0.84 | 84 % | 40 | 862 | -0.43 | -0.43 | -0.28 | -0.28 | 44 (363) | 49 (499) | 68 (162) | 111 | mate 89 %, repetition 5 %, Zuglimit Wertung 3 % |
| Kundschafter | 0.20 | 20 % | 37 | 201 | -0.29 | -0.25 | -0.22 | -0.18 | 52 (84) | 50 (117) | 51 (823) | 113 | mate 88 %, repetition 5 %, Zuglimit Wertung 4 % |
| Seher | 0.57 | 57 % | 32 | 588 | -0.44 | -0.30 | -0.39 | -0.26 | 46 (337) | 49 (251) | 52 (436) | 115 | mate 86 %, repetition 6 %, Zuglimit Wertung 4 % |
| Bollwerk | 0.87 | 87 % | 37 | 893 | -0.32 | -0.31 | -0.17 | -0.16 | 45 (340) | 53 (553) | 50 (131) | 111 | mate 89 %, repetition 5 %, Zuglimit Wertung 2 % |

## champ · Bot strong (Tiefe 3) · 768 Partien · Ø 112 Halbzüge

Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in %, Intervall in Klammern. „Paare vs ohne“: gewonnen/geteilt/verloren (je Eröffnung beide Farben).

| Karte | ohne | Monarch | Kaiserin | **gesamt** | Paare vs ohne |
| --- | ---: | ---: | ---: | ---: | ---: |
| ohne | — | 44 (38–50) | 43 (37–49) | **44 (40–48) ▼** | — |
| Monarch | 56 (50–62) | — | 46 (40–52) | **51 (47–55)** | 28/90/10 |
| Kaiserin | 57 (51–63) | 54 (48–60) | — | **55 (51–60) ▲** | 47/57/24 |

Warum: Einsatz und Wirkung (Bewertung und Material in Bauern aus Sicht der Karte, 4 Halbzüge nach dem ersten Einsatz; Ergebnis nach Einsatzzeitpunkt: früh = bis Halbzug 30, spät = danach, nie; Zahl in Klammern = Partien).

Δ roh ist beschreibend und selektionsverzerrt (Fähigkeiten werden oft in schlechter Lage eingesetzt, die Bewertung kehrt zur Mitte zurück). „gg. Kontrolle“ zieht das mittlere Δ von Seiten ohne Karte in gleicher Phase und Bewertungslage ab (Zellen mit weniger als 20 Kontrollfenstern entfallen); das ist näher an einer Wirkung, bleibt aber Beobachtung: der Einsatzzeitpunkt wird vom Bot gewählt. Partien mit Ende im Fenster fehlen, und die Bot-Bewertung kennt Held- und Champion-Figuren selbst. „Einsätze“ = Zahl der Einsätze, die in Δ eingehen; Δ-Werte in Klammern haben weniger als 10 Einsätze und sind kaum belastbar (keine Streuung ausgewiesen).

| Karte | Einsatz/Partie | Partien mit Einsatz | Ø erster Einsatz (Halbzug) | Einsätze | Δ Bewertung | Δ Bew. gg. Kontrolle | Δ Material | Δ Mat. gg. Kontrolle | Punkte früh | Punkte spät | Punkte nie | Ø Länge | Endgründe |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| ohne | — | — | — | — | — | — | — | — | — | — | — | 110 | mate 85 %, repetition 9 %, Zuglimit Wertung 3 % |
| Monarch | 2.53 | 84 % | 50 | 430 | -0.73 | -0.71 | -0.68 | -0.66 | 31 (116) | 50 (314) | 84 (82) | 115 | mate 87 %, repetition 5 %, Zuglimit Wertung 5 % |
| Kaiserin | 0.33 | 32 % | 47 | 164 | +0.63 | +0.62 | +1.05 | +1.03 | 46 (55) | 57 (109) | 56 (348) | 110 | mate 86 %, repetition 8 %, Zuglimit Wertung 4 % |

## Gemischter Modus (zufällige Loadouts) · Bot weak · 1200 Partien · Ø 75 Halbzüge

Anzugsvorteil: Weiß 45 (42–48) ▼ Punkte (Siege 522, Niederlagen 643, Remis 35). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %, material 0 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 49 (45–54) (456) | — | 50 (42–58) | 47 (39–55) | 51 (44–58) |
| Wilder Sprung | 49 (44–54) (420) | 50 (42–58) | — | 48 (41–56) | 48 (39–57) |
| Farbwechsler | 50 (45–54) (452) | 53 (45–61) | 52 (44–59) | — | 45 (37–53) |
| Rammbock | 52 (47–56) (444) | 49 (42–56) | 52 (43–61) | 55 (47–63) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 51 (46–55) (454) | — | 50 (42–58) | 47 (39–55) | 54 (46–61) |
| Kundschafter | 48 (43–53) (424) | 50 (42–58) | — | 44 (36–52) | 51 (42–59) |
| Seher | 55 (50–59) ▲ (442) | 53 (45–61) | 56 (48–64) | — | 55 (48–63) |
| Bollwerk | 47 (42–51) (452) | 46 (39–54) | 49 (41–58) | 45 (37–52) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 40 (36–44) ▼ (570) | — | 40 (36–44) ▼ |
| Kaiserin | 60 (56–64) ▲ (570) | 60 (56–64) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 47 (40–54) (186) | 54 (48–61) (220) | 47 (40–54) (206) |
| Wilder Sprung | 52 (45–60) (176) | — | 50 (43–57) (188) | 46 (39–53) (196) |
| Farbwechsler | 53 (46–59) (212) | 48 (41–54) (230) | — | 49 (42–56) (198) |
| Rammbock | 46 (40–53) (202) | 52 (45–59) (172) | 56 (49–62) (214) | — |

## Gemischter Modus (zufällige Loadouts) · Bot strong · 1200 Partien · Ø 114 Halbzüge

Anzugsvorteil: Weiß 50 (47–53) Punkte (Siege 543, Niederlagen 546, Remis 111). Enden: mate 88 %, repetition 6 %, Zuglimit Wertung 3 %, Zuglimit Remis 2 %, material 1 %.

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 52 (47–57) (456) | — | 49 (41–57) | 56 (47–64) | 51 (44–58) |
| Wilder Sprung | 51 (47–56) (420) | 51 (43–59) | — | 49 (42–57) | 55 (46–64) |
| Farbwechsler | 47 (42–52) (452) | 44 (36–53) | 51 (43–58) | — | 46 (38–54) |
| Rammbock | 50 (45–54) (444) | 49 (42–56) | 45 (36–54) | 54 (46–62) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 43 (39–48) ▼ (454) | — | 41 (34–49) ▼ | 43 (35–51) | 45 (37–53) |
| Kundschafter | 50 (45–55) (424) | 59 (51–66) ▲ | — | 46 (38–55) | 44 (36–52) |
| Seher | 49 (44–54) (442) | 57 (49–65) | 54 (45–62) | — | 37 (30–45) ▼ |
| Bollwerk | 58 (53–63) ▲ (452) | 55 (47–63) | 56 (48–64) | 63 (55–70) ▲ | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 48 (44–52) (570) | — | 48 (44–52) |
| Kaiserin | 52 (48–56) (570) | 52 (48–56) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 51 (43–58) (186) | 49 (42–55) (220) | 55 (48–62) (206) |
| Wilder Sprung | 47 (40–55) (176) | — | 47 (40–54) (188) | 58 (51–65) ▲ (196) |
| Farbwechsler | 42 (36–49) ▼ (212) | 47 (41–54) (230) | — | 55 (48–62) (198) |
| Rammbock | 46 (39–52) (202) | 53 (45–60) (172) | 51 (45–58) (214) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot weak · 1200 Partien · Ø 74 Halbzüge

Anzugsvorteil: Weiß 48 (45–51) Punkte (Siege 558, Niederlagen 607, Remis 35). Enden: mate 96 %, repetition 3 %, Zuglimit Wertung 1 %, Zuglimit Remis 0 %.

Getrennt: Weiß 48 (45–51), erster Draft-Platz 49 (46–52) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 47 (43–51), als Schwarz 51 (47–55).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 47 (42–52) (392) | — | 42 (34–51) | 50 (42–58) | 48 (39–56) |
| Wilder Sprung | 52 (47–57) (412) | 58 (49–66) | — | 50 (42–58) | 49 (40–57) |
| Farbwechsler | 51 (46–56) (408) | 50 (42–58) | 50 (42–58) | — | 53 (45–61) |
| Rammbock | 50 (45–55) (404) | 52 (44–61) | 51 (43–60) | 47 (39–55) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–51) (432) | — | 40 (32–48) ▼ | 51 (43–59) | 47 (39–55) |
| Kundschafter | 56 (51–61) ▲ (416) | 60 (52–68) ▲ | — | 51 (43–59) | 57 (48–66) |
| Seher | 49 (44–54) (412) | 49 (41–57) | 49 (41–57) | — | 50 (40–59) |
| Bollwerk | 49 (44–54) (372) | 53 (45–61) | 43 (34–52) | 50 (41–60) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 42 (37–48) ▼ (342) | — | 42 (37–48) ▼ |
| Kaiserin | 58 (52–63) ▲ (342) | 58 (52–63) ▲ | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 54 (47–60) (202) | 44 (36–51) (172) | 44 (37–52) (166) |
| Wilder Sprung | 48 (41–55) (218) | — | 51 (44–57) (220) | 56 (49–63) (174) |
| Farbwechsler | 48 (41–54) (206) | 56 (50–63) (230) | — | 47 (40–54) (184) |
| Rammbock | 46 (40–53) (208) | 52 (44–59) (184) | 52 (46–59) (236) | — |

## Draft-Näherung (Draft-Regeln, zufällige Bans und Picks) · Bot strong · 1200 Partien · Ø 114 Halbzüge

Anzugsvorteil: Weiß 52 (49–55) Punkte (Siege 579, Niederlagen 527, Remis 94). Enden: mate 89 %, repetition 5 %, Zuglimit Wertung 3 %, Zuglimit Remis 2 %, material 1 %.

Getrennt: Weiß 52 (49–55), erster Draft-Platz 51 (49–54) Punkte. Je Zelle aus Sicht des ersten Draft-Platzes: als Weiß 54 (49–57), als Schwarz 49 (45–53).

Lesehilfe: Selbstduelle (gleiche Karte auf beiden Seiten) sind ausgeschlossen, die Diagonale bleibt leer. Die Seiten eines Paars (gleiche Eröffnung und Loadouts, Farben getauscht) sind korreliert, die Intervalle daher eher zu eng. Bei sehr vielen Zellen sind einzelne ▲/▼ allein durch Zufall zu erwarten; nur Zellen mit großem n und deutlichem Abstand zu 50 % ernst nehmen.

### evo: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Veteran | Wilder Sprung | Farbwechsler | Rammbock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Veteran | 51 (46–56) (392) | — | 53 (45–61) | 53 (44–61) | 48 (39–56) |
| Wilder Sprung | 54 (49–59) (412) | 47 (39–55) | — | 57 (48–65) | 59 (50–66) ▲ |
| Farbwechsler | 44 (39–49) ▼ (408) | 47 (39–56) | 43 (35–52) | — | 42 (34–50) |
| Rammbock | 51 (46–55) (404) | 52 (44–61) | 41 (34–50) ▼ | 58 (50–66) | — |

### hero: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: | ---: |
| Schildträger | 46 (41–51) (432) | — | 44 (36–52) | 48 (40–56) | 46 (38–55) |
| Kundschafter | 53 (48–58) (416) | 56 (48–64) | — | 50 (42–57) | 54 (45–63) |
| Seher | 51 (46–56) (412) | 52 (44–60) | 50 (43–58) | — | 51 (42–60) |
| Bollwerk | 50 (45–55) (372) | 54 (45–62) | 46 (37–55) | 49 (40–58) | — |

### champ: eigene Karte (Zeile) gegen Karte des Gegners im selben Slot (Spalte)

| Karte | gesamt (Partien) | Monarch | Kaiserin |
| --- | ---: | ---: | ---: |
| Monarch | 50 (45–55) (342) | — | 50 (45–55) |
| Kaiserin | 50 (45–55) (342) | 50 (45–55) | — |

### Eigene Kombination Evolution (Zeile) × Held (Spalte)

| Evolution | Schildträger | Kundschafter | Seher | Bollwerk |
| --- | ---: | ---: | ---: | ---: |
| Veteran | — | 57 (50–63) (202) | 46 (39–53) (172) | 49 (42–57) (166) |
| Wilder Sprung | 49 (42–55) (218) | — | 53 (47–60) (220) | 57 (49–64) (174) |
| Farbwechsler | 46 (40–53) (206) | 48 (42–54) (230) | — | 43 (37–51) (184) |
| Rammbock | 47 (40–54) (208) | 52 (45–60) (184) | 52 (46–58) (236) | — |

