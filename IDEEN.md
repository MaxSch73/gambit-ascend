# Ideen

## Von chess.com abgeschaut

Quellen: Hilfeartikel auf support.chess.com („How do I start a game“, „Pre-moves“, „Captured pieces and material count“) und allgemeine Kenntnis der Oberfläche. Die Spielseiten selbst rendern per JavaScript und ließen sich nicht auslesen; die Angaben zum Ergebnis-Dialog sind deshalb nicht am Original nachgeprüft.

Umgesetzt:
1. **Ergebnis-Dialog mit klarer Hauptaktion.** Ergebnis + Grund, großer Knopf „Neue Partie“ mit denselben Einstellungen (Format, Bedenkzeit, Gegner, Farbe; die Einstellungen stehen klein darunter, wie „Neue 10 min“), daneben Revanche mit getauschten Farben, „Partie ansehen“, Hauptmenü, ×/Esc schließt, das Brett bleibt sichtbar.
2. **Spielstart mit wenigen Klicks.** Nach der Partie braucht die nächste genau einen Klick, ohne Umweg über das Setup. Auch nach dem Schließen des Dialogs steht „Neue Partie“ in der Steuerleiste.
3. **„Partie ansehen“ wie Game Review.** Springt zum ersten Schlüsselmoment (sonst zum Anfang); weiter mit den Pfeiltasten.
4. Schon vorher da: Pfeile/Markierungen per Rechtsklick, Pfeiltasten für den Zugverlauf, Materialvorteil „+N“ in der Spielerleiste.

5. **Prämoves** (umgesetzt, siehe `STAND.md`).
8. **Fokus-Modus** (umgesetzt: Einstellung und Taste F).

Noch offen (Ideen):
6. **Zuletzt gespielte Bedenkzeit und Modus merken.** Startseite bietet direkt „Wieder spielen: Spiegel · 5 min · Bot 2“ an, ohne Setup-Bildschirm.
7. **Einstellungen-Zahnrad am Brett.** Zugpunkte an/aus, Auto-Dame, Animationen, Klänge an einer Stelle statt verstreut.

## Priorisierte Liste (Review)

Ursprünglich nur ein Vorschlag; was inzwischen gebaut ist, steht in der Spalte „Stand“ (Details in `STAND.md`). Vorrang haben weiter Stabilität, Balance und Rätsel. Ziel ist mehr Spannung ohne Chaos: wenige neue Regeln, eher mehr Gründe zum Wiederkommen und bessere Lernhilfen.

Bewertung: **Nutzen** (für Spieler), **Aufwand** (S = Stunden, M = 1–2 Tage, L = länger), **Risiko** (für Balance und Komplexität der Regeln).

### Tabelle

| # | Idee | Nutzen | Aufwand | Risiko | Stand | Warum |
|---|------|--------|---------|--------|-------|-------|
| 1 | **Geführtes Tutorial (erste Partie)** | hoch | M | niedrig | umgesetzt | Neue Spieler müssen heute alle Karten auf einmal verstehen. Fünf kurze Schritte (Evolution laden, Held zünden, Champion-Abklingzeit, „keine Fähigkeit setzt matt“) vor der ersten Partie senken die Einstiegshürde. Die Bausteine gibt es schon: `createPosition`, Rätsel-Ansicht, Kartendiagramme. |
| 2 | **Tagesrätsel** | hoch | S–M | niedrig | umgesetzt | Ein Rätsel pro Tag, aus dem Datum deterministisch gewählt (ohne Server), mit Serie („5 Tage am Stück“). Lichess zeigt täglich ein Rätsel auf der Startseite, das bringt Leute täglich zurück. Braucht mehr Rätsel als heute in `src/lib/puzzles.ts`, passt also gut nach der laufenden Rätsel-Arbeit. |
| 3 | **Lokale Wertung gegen den Bot** | mittel–hoch | M | niedrig | umgesetzt | Glicko-2 oder einfaches Elo pro Gerät (`localStorage`), die Bot-Stufen bekommen feste Zahlen. Gibt Fortschritt ohne Server und hilft beim Wählen der Bot-Stufe. Online-Wertung wäre ohne Server fälschbar, also bewusst nur lokal. |
| 4 | **Uhr startet erst nach dem ersten Zug + mehr Bedenkzeiten** | mittel | S | niedrig | umgesetzt (ohne Fernschach) | Heute läuft die weiße Uhr sofort. Auf Schachplattformen ist das üblich anders, und wer noch die Karten liest, verliert sonst Zeit. Dazu 3+2 (schnell) und 30+0 bzw. eine Fernschach-Variante („1 Zug pro Tag“) über den gespeicherten Partiestand. |
| 5 | **Karten-Steckbrief nach der Partie** | mittel | S–M | niedrig | umgesetzt | Nach Partieende zeigen: welche Karte wann ausgelöst wurde, wie oft Evolutionen voll waren, Champion-Einsätze. Die Schlüsselmoment-Analyse existiert schon; das wäre eine kleine Erweiterung, die Lernen und Balance-Feedback aus echten Partien liefert (in `STAND.md` als offen genannt). |
| 6 | **Rätsel-Sprint** | mittel | M | niedrig | umgesetzt (Puzzle Rush) | Möglichst viele kurze Kartenrätsel in 3 Minuten, wie „Puzzle Storm“ auf Lichess. Ohne Wertung, mit Bestmarke. Braucht einen größeren Rätselpool, eventuell halb automatisch aus Bot-Partien gewonnen. |
| 7 | **Zuschauermodus per Link** | mittel | M–L | niedrig | umgesetzt (`#watch=`) | Dritte treten dem Raum lesend bei und sehen die Züge. Der Sitznachweis (`resume`) ist schon da, Zuschauer bekämen nur `act`-Echos. Risiko liegt im Netz-Code (mehr Peers), nicht in den Regeln. |
| 8 | **Zufallsaufstellung (Chess960) als Option** | mittel | S–M | mittel | umgesetzt | Gegen auswendig gelernte Eröffnungen, passt zum Thema „jede Partie anders“. Wechselwirkung mit Rochade, Kundschafter und Monarch muss getestet werden, deshalb mittleres Risiko. |
| 9 | **Erfolge / Abzeichen** | niedrig–mittel | S | niedrig | umgesetzt | „Mit dem Rammbock matt gesetzt“, „Seher auf die Dame“. Lädt dazu ein, alle Karten auszuprobieren; rein lokal. |
| 10 | **Neue Karten** | hoch | L | hoch | offen | Erst wenn die bestehenden Karten stabil balanciert sind. Kartenspiele wie Knightmare Chess zeigen, wie schnell freie Regeländerungen ins Chaos kippen; Gambit Ascend ist gerade deshalb lesbar, weil jede Karte an genau eine Figurenart gebunden ist. Diese Regel beibehalten. |

### Bewusst nicht empfohlen
- **Zufallsereignisse während der Partie** (wie in Roguelikes, z. B. Shotgun King oder Rogue Gambit): passt nicht zur deterministischen Logik in `chess.ts` und macht Partien weniger planbar.
- **Kartendecks mit Ziehen**: mehr Glück, mehr Text, schwerer zu balancieren.
- **Globale Online-Rangliste**: braucht Server und Schutz gegen Betrug; lohnt erst bei echter Spielerbasis.

### Quellen
- [Lichess: Puzzle Storm](https://lichess.org/page/storm), [Lichess-Rätsel (Doku-Spiegel)](https://mintlify.com/lichess-org/lila/features/puzzles)
- [Knightmare Chess](https://wikipedia.com/wiki/Knightmare_Chess), [Rogue Chess (Solarian Games)](https://solariangames.com/?p=223)
- [Shotgun King (PC Gamer)](https://www.pcgamer.com/indie-roguelike-shotgun-king-takes-chess-and-adds-hot-lead-and-a-grudge)
- [Liste von Schachvarianten](https://www.wikipedia.com/wiki/Duck_Chess)
