# Slop-Audit Bestand (anti-slop.md, Abschnitt 4)

Stand: 2026-12-02, `vite preview` auf :4190. Screenshots in `bestand/app/` (Skript: `design/research/explore.py`), Seitenerfassung `bestand/contact-bestand.jpg`.

## Funde mit Beleg
| Kategorie | Fund | Beleg |
|---|---|---|
| Ästhetik | Fast-Schwarz mit Warmbraun-Karten und Serif-Headline: nahe am Cluster „dunkel + Akzent“, aber ohne Neon. Kein Holztisch: der „Holzton“ steckt nur im Brett, die Fläche ist flaches Braunschwarz. | `app/01-start-desktop.png`, `app/03-partie-desktop.png` |
| Gerüst | Startseite ist eine Liste gleich großer Karten (Titel + Untertitel), elf Einstiege gleichrangig; die Hauptaufgabe „gegen den Bot“ ist nicht hervorgehoben. | `app/01-start-desktop-voll.png` |
| Gerüst | Partie: Gegner- und eigene Kartenspalte sind identisch aufgebaut und doppeln einander (je dreimal Kartentext in voller Länge). Karten sind gekappt („Bereit in 8 eigenen Zügen“ abgeschnitten). | `app/03-partie-desktop.png` |
| Oberfläche | Karten sind Textkästen mit farbigem linkem Rand (Evolution/Held/Champion). Das ist funktional als Farbcode, wirkt aber wie die typische Hinweisbox. | `app/03-partie-desktop.png` |
| Oberfläche | Browser-Standard-Rest: Brett in Beige/Braun (Standard-Lichess-Look), Figurensatz „Merida“ ist ein bewusster Schalter, aber kein eigener Look. | `app/03-partie-desktop.png` |
| Oberfläche | Kein Karten-Gefühl: keine Kartenform, kein Seitenverhältnis, kein Tiefenspiel. Evolutionen/Helden/Champions sind das Alleinstellungsmerkmal und sehen aus wie Listeneinträge. | `app/03-partie-*.png` |
| Bewegung | Praktisch keine (Zug, Hover); beim Start der Partie keine Inszenierung, Dialog „Kasimir gewinnt“ erscheint ohne sichtbaren Auftritt. | `app/04-ende-desktop.png` |
| Text | „Schach, aber mit Evolutionen, Helden und Champions.“ ist konkret und trägt den Namenstausch-Test. Texte sonst sachlich, keine Floskeln. | `app/01-start-desktop.png` |
| Erfundene Details | Keine gefunden (Elo, Fortschritt 0/20 stammen aus App-Daten). | – |

## Funktionale Mängel (nicht Slop, aber für das Redesign relevant)
- Mobil: Kopfleiste läuft über, „Anmelden“ ist abgeschnitten, Logo bricht auf zwei Zeilen. `app/01-start-mobil.png`
- Mobil: Brett ist volle Breite, aber das Ergebnis-Fenster verdeckt das Brett zur Hälfte; Kartenlisten stehen erst unterhalb von Aufgeben/Menü. `app/04-ende-mobil.png`, `app/03-partie-mobil.png`
- Mobil: Bot-Namen gekappt („Einstei…“). `app/02-botwahl-mobil.png`
- Mobil: Beim ersten Versuch, „Partie starten“ per echtem Klick zu treffen, fing ein Kartenelement der Spiegelpartie-Box den Klick ab (Playwright meldete „intercepts pointer events“); bei der zweiten Messung lag der Button frei. Nicht eindeutig reproduziert, nachsehen.
- Desktop: Brett ist 790 px breit, rechts Zugliste fast leer („Noch keine Züge“), links 2 × 3 Kartentexte: Platz wird nicht für das Brett genutzt.

## Einordnung
Identität (Kartenfarben Gelb/Blau/Rot, Serif-Überschriften, „Held/Champion“-Begriffe) bleibt. Template-Anteil: Kartenliste als Menü, Hinweisboxen mit Randstreifen. Das Spiel selbst (Karten) hat keine eigene visuelle Form: größte Chance.
