# Gambit Ascend

Schach mit Karten, die einzelnen Figurenarten Fähigkeiten geben. Dieses Glossar legt fest, welches Wort für welche Sache gilt, in Oberfläche, Issues und Gesprächen.

## Karten

**Karte**:
Eine Fähigkeit, die an genau eine Figurenart gebunden ist. Es gibt drei Arten: Evolution, Held, Champion.
_Avoid_: Fähigkeitskarte, Power-up

**Evolution**:
Karte, die eine Figur durch Ladung dauerhaft verwandelt.
_Avoid_: Evo (nur im Code)

**Held**:
Karte mit einer Fähigkeit, die der Spieler aktiv einsetzt.

**Champion**:
Karte für König oder Dame, frühestens ab einem festen Zug einsetzbar.

**Ladung**:
Fortschritt einer Figur bis zu ihrer Evolution.
_Avoid_: Kampfladung, Aufladung

**Karten** (eines Spielers):
Die eine Evolution, der eine Held und der eine Champion, mit denen ein Spieler in die Partie geht.
_Avoid_: Loadout, Deck, Hand

**Kurzsatz**:
Ein Satz je Karte, der sagt, was sie bringt; steht immer über der vollen Regel. Zahlen darin kommen aus denselben Kartenwerten wie die Spiellogik. Im Code `gist`.
_Avoid_: Zusammenfassung, Tagline
_Nicht zu verwechseln mit_: Hinweis (erscheint nur einmal, wenn eine Karte erstmals einsetzbar ist)

**Hinweis**:
Hervorgehobener Kasten „Jetzt einsetzbar“ an einer eigenen Karte, sobald sie in einer Partie zum ersten Mal einsetzbar ist; er bleibt, bis der Spieler diese Kartenart einmal eingesetzt hat, danach erscheint er auf dem Gerät nicht mehr, bis der Spieler die Hinweise in den Einstellungen zurücksetzt. Wo keine Kartenspalte zu sehen ist (Handy), steht er während des eigenen Zugs als Zeile statt der Statuszeile. Im Code `hintDue`, gespeichert unter `HINTS_KEY`.
_Avoid_: Tooltip
_Nicht zu verwechseln mit_: Kurzsatz (steht immer auf der Karte); dem Grund, warum eine Karte gerade nicht geht (Tooltip am Kartenstatus)

## Formate

**Spiegelpartie**:
Beide Spieler spielen dieselben, ausgewürfelten Karten.
_Avoid_: Mirror

**Abwechselnd wählen**:
Die Spieler sperren und wählen Karten abwechselnd, sichtbar füreinander.
_Avoid_: Draft

**Freie Wahl**:
Jeder Spieler wählt seine Karten verdeckt.
_Avoid_: Free pick, Custom

## Online

**Raum**:
Verbindung zweier Spieler (plus Zuschauer) für eine Partie ohne Konto, betreten per Raum-Code oder Einladungslink.
_Avoid_: Lobby (ist nur der Bildschirm vor dem Start), Room

**Gewertete Partie**:
Partie zwischen zwei angemeldeten Spielern, die die Online-Wertung ändert.
_Avoid_: Ranked, Ranglistenpartie

**Zugprotokoll**:
Die signierten Züge, Remis-Zustimmungen und -Ablehnungen und Schritte beim Abwechselnd-Wählen einer gewerteten Partie, die beide Seiten beim Server einreichen. Im Code `rankedLog`.
_Avoid_: Records

**Partie-Sitzung**:
Die laufende Partie auf einem Gerät mit Uhr, Remis-Angebot und Ergebnis; jede Aktion (eigener Zug, Zug des Gegners, nachgeholte Züge, Zeitablauf) läuft hier gleich ab, auch in lokalen und Bot-Partien. Im Code `match.ts`.
_Avoid_: Spielzustand, Session

**Übergabe-Link**:
Link, mit dem ein Spieler seine laufende Partie ohne Konto auf einem anderen Gerät fortsetzt.
_Avoid_: Fortsetzungslink, Resume-Link

## Partie

**Gesicherte Partie**:
Die eine laufende lokale, Bot- oder Kampagnen-Partie, die das Gerät nach jedem Zug festhält und die sich nach Neuladen auf der Startseite fortsetzen lässt. Ihre Uhr steht, solange die App zu ist.
_Avoid_: Spielstand, Savegame
_Nicht zu verwechseln mit_: Übergabe-Link (Online-Partie auf ein anderes Gerät mitnehmen)

**Partieanalyse**:
Die nachträgliche Zug-für-Zug-Bewertung einer gespielten Partie mit Stellungsbewertung, Fehlermarkierungen, Schlüsselmomenten und besserer Alternative.
_Avoid_: Auswertung, Review

## Wertung

**Online-Wertung**:
Spielstärke eines angemeldeten Spielers aus gewerteten Partien.
_Avoid_: Elo, Rating, Ranking

**Bot-Wertung**:
Spielstärke aus Partien gegen Bots, nur auf dem eigenen Gerät. Die erste Partie auf dem Gerät zählt nicht.
_Avoid_: Bot-Elo, Elo

**Bot-Stärke**:
Feste Zahl je Bot auf derselben Skala wie die Bot-Wertung, in der Oberfläche ohne Einheit und immer mit der Stufe davor („Einsteiger · 200“). Die Skala ist eigen und mit fremden Wertungen nicht vergleichbar; das sagt die Bot-Wahl mit „Eigene Skala, nicht vergleichbar“.
_Avoid_: Elo

**Vorläufige Wertung**:
Wertung, die noch zu unsicher ist; erscheint in knappen Anzeigen mit „?“, wo Platz ist ausgeschrieben als „vorläufig“, und nicht in der Rangliste.

## Lernen

**Lernen**:
Der Bereich mit Grundkurs, Kartenkurs, Kampagne, Rätseln und Erfolgen.

**Grundkurs**:
Aufgaben zu den normalen Schachregeln.
_Avoid_: Basics

**Kartenkurs**:
Geführte Erklärung jeder Karte mit Diagramm und passendem Rätsel.
_Avoid_: Tutorial

**Einführung**:
Startseite für Neue: der Aufstieg mit „Erste Partie“; wiederkehrend ist man ab der ersten begonnenen Partie (`src/lib/onboarding.ts`).
_Avoid_: Onboarding

**Aufstieg**:
Drei Runden auf einem Turm, je eine mit Champion, Held und Evolution; jede gespielte Karte wird ein Stockwerk. Startseite für Neue, für alle anderen über einen Link erreichbar. Im Code `ascent`.
_Avoid_: Tutorial
_Nicht zu verwechseln mit_: Kartenkurs und Grundkurs (Übungen zum Lernen)

**Erfolg**:
Einmalige Auszeichnung für eine Leistung, nur auf dem eigenen Gerät gespeichert.

**Belohnung**:
Figurensatz oder Brett, das ein bestimmter Erfolg freischaltet; ändert nur das Aussehen, nie das Spiel.
_Avoid_: Kosmetik, Skin
