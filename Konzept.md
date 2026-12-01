# Gambit Ascend – Evolutionen, Helden, Champions

> Das ist das ursprüngliche Ideenpapier. Was tatsächlich gilt, steht im Spiel unter „Regeln“ und in `src/core/chess.ts`. Abweichungen im Prototyp: Helden sind alle einmal pro Partie einsetzbar (auch der Seher), ein Punktebudget gibt es noch nicht, und beide wählen ihr Loadout gleichzeitig und verdeckt statt im Draft.

Idee: normales Schach, aber vor der Partie belegst du **Slots** mit Upgrades für einzelne Figuren, ähnlich wie Evo-/Helden-Slots in Clash Royale.

## Gibt es das schon?

Teilweise, aber nicht in dieser Form:

| Spiel | Was es macht | Unterschied zur Idee |
|---|---|---|
| [Spell Chess](https://www.chess.com/terms/spell-chess) (Chess.com × Supercell) | Zaubersprüche (Freeze, Jump) für beide Seiten | Zauber gehören dem Spieler, nicht den Figuren. Keine Evos, kein Loadout |
| [Ohm's Chess](https://www.chessvariants.org/rules/ohmschess) | Jede Figur ist ein Dota-Held mit einer Fähigkeit, die man einmal pro Partie nutzen kann | Am nächsten dran, aber fest vorgegeben. Keine Wahl, keine Slots |
| [Upgrade Chess](https://chessvariants.org/rules/upgrade-chess) | Figuren steigen durch Schlagen im Level auf | Nur Level, keine Wahl vor der Partie |
| [Chess Evolved](https://keeganb3.itch.io/chess-evolved), [Evolution Chess](https://sk004.itch.io/evolutionchess) | Figuren entwickeln sich und bekommen Fähigkeiten | Indie-Spiel, zufällig bzw. mit eingestellten Servern |
| Roguelikes (Shotgun King, Pawnbarian, Rogue Gambit, Prismarch …) | Figuren mit Fähigkeiten, Deckbuilding | Einzelspieler-Runs, kein faires PvP |

**Die Lücke:** kompetitives 1-gegen-1-Schach auf dem normalen Brett, bei dem man vor der Partie ein kleines Loadout wählt (Evo, Held, Champion), das beide sehen und das gebalanced ist. Das habe ich so nicht gefunden.

## Kernregeln (Vorschlag)

**3 Slots**, wie das Deck in Clash Royale:

1. **Evo-Slot:** passives Upgrade für *eine* Figurenart (z. B. „Evo-Springer“). Es schaltet sich erst frei, wenn die Figur *gespielt* wird. Damit ist die Idee „öfter spielen“ direkt eingebaut.
2. **Helden-Slot:** eine *bestimmte* Figur (z. B. Springer g1) bekommt eine aktive Fähigkeit. Die Fähigkeit **ersetzt deinen Zug**, einmal pro Partie oder mit Abklingzeit.
3. **Champion-Slot:** nur König oder Dame. Starke Fähigkeit mit Abklingzeit, aber die Figur wird angreifbar (siehe unten).

Variante „Light“ mit 2 Slots: 1 Evo + 1 Held/Champion. Zum Einstieg besser.

**Wichtig für die Balance**
- **Punktebudget:** Jedes Upgrade kostet Punkte (Bauer billig, Dame teuer), z. B. 10 Punkte für alle Slots.
- **Offen statt geheim:** Beide sehen die Loadouts vor dem ersten Zug. Optional kann das Loadout verdeckt bleiben und wird erst aufgedeckt, wenn es zum ersten Mal ausgelöst wird. Das bringt Bluff ins Spiel, macht es aber schwerer zu balancieren.
- **Keine Fähigkeit darf direkt Matt setzen oder aus dem Schach befreien** (Ausnahme: der König-Champion, der genau dafür Punkte kostet).
- **Spiegel-Draft gegen den Anzugsvorteil von Weiß:** Weiß wählt zuerst, Schwarz sieht die Wahl und kontert. Optional mit einem Ban pro Spieler.

## „Öfter spielen“ = Evolution aufladen

Wie in Clash Royale, wo eine Evo erst nach X Zyklen erscheint:
- Ein **Evo-Zähler** pro Figur steigt bei jedem Zug dieser Figur um 1.
- Bei Erreichen der Schwelle (z. B. Bauer 2 Züge, Springer/Läufer 3, Turm 4) **evolviert** die Figur. Sie bekommt dann einen sichtbaren Marker, ein Ring auf dem Brett reicht.
- Schlägt die Figur etwas, gibt das +1 extra.

Spannend daran: Man muss eine Figur aktiv einsetzen, und der Gegner sieht, wann die Evo kommt, und kann reagieren. Genau dieses „Die Evo kommt gleich, also muss ich jetzt handeln“ macht Clash Royale aus.

## Karten-Ideen

### Evolutionen (passiv, nach Aufladen)
| Figur | Kosten | Schwelle | Effekt |
|---|---|---|---|
| **Evo-Bauer „Veteran“** | 2 | 2 Züge | darf zusätzlich 1 Feld seitwärts ziehen (ohne zu schlagen) |
| **Evo-Springer „Wilder Sprung“** | 3 | 3 Züge | darf alternativ 3+1 statt 2+1 springen („Kamel“-Zug) |
| **Evo-Läufer „Farbwechsler“** | 3 | 3 Züge | darf zusätzlich 1 Feld gerade ziehen und so die Feldfarbe wechseln |
| **Evo-Turm „Rammbock“** | 4 | 4 Züge | darf über *eine* eigene Figur hinwegziehen |
| **Evo-Dame** | – | – | absichtlich nicht vorgesehen, weil zu stark. Höchstens als Event-Modus |

### Helden (aktive Fähigkeit, ersetzt deinen Zug)
| Held | Kosten | Fähigkeit |
|---|---|---|
| **Bauer „Schildträger“** | 2 | 1×: Die Figuren links und rechts von ihm können im nächsten gegnerischen Zug nicht geschlagen werden |
| **Springer „Kundschafter“** | 3 | 1×: Tausch des Platzes mit einer eigenen Figur in Springer-Reichweite |
| **Läufer „Seher“** | 3 | Abklingzeit 6 Züge: Er friert eine gegnerische Figur auf seiner Diagonale für 1 Zug ein (ähnlich wie Freeze in Spell Chess, aber an die Figur gebunden) |
| **Turm „Bollwerk“** | 3 | 1×: Er wird für 2 Züge unschlagbar, darf in dieser Zeit aber auch nicht ziehen |

### Champions (nur König/Dame, Abklingzeit)
| Champion | Kosten | Fähigkeit | Nachteil |
|---|---|---|---|
| **König „Monarch“** | 5 | Abklingzeit 8: Er teleportiert sich auf ein beliebiges freies Feld im Abstand von 2, auch aus dem Schach heraus | Rochade ist nicht erlaubt |
| **Dame „Kaiserin“** | 6 | Abklingzeit 6: Sie zieht diesen Zug zusätzlich wie ein Springer | Während der Abklingzeit darf sie nur wie ein König ziehen |

Die Champion-Nachteile sind bewusst eingebaut. In Clash Royale sind Champions ebenfalls stark, haben aber klare Schwächen.

## Was ich bewusst NICHT übernehmen würde

- **Kartenlevel und Pay-to-win:** In Clash Royale hat derjenige mit höherem Level einfach mehr Werte. Im Schach würde das alles kaputt machen. Upgrades sollten freigeschaltet und kosmetisch sein, aber in gewerteten Partien immer gleich stark.
- **Echtzeit und Elixier:** Schach lebt von Zug um Zug. Die Abklingzeit in Zügen ist das „Elixier“ dieses Spiels.
- **Zu viele Fähigkeiten auf einmal:** Mehr als 3 Slots machen das Spiel unberechenbar. Dann wird es ein Kartenspiel mit Brett und kein Schach mehr.

## Meta-Progression (optional, für eine App)
- **Meisterschaften** wie in Clash Royale: Wer oft mit dem Evo-Springer spielt, schaltet Skins, Titel und Animationen frei.
- **Saisonale Rotation:** Pro Saison sind z. B. 4 Evos und 4 Helden im gewerteten Modus erlaubt. Das hält die Meta frisch.
- **Gewertete Partien weiterhin auch klassisch.** Gambit Ascend wäre ein eigener Modus.

## Offene Risiken
- **Balance:** Schach ist extrem empfindlich, schon ein zusätzliches Feld Bewegung kann eine Eröffnung zerstören. Deshalb Partien testen und mitzählen, wie oft welches Loadout gewinnt.
- **Engine und Analyse:** Stockfish kennt diese Regeln nicht. Fairy-Stockfish unterstützt eigene Varianten, aber keine Fähigkeiten mit Abklingzeit. Dafür bräuchte man einen eigenen Bot.
- **Lesbarkeit:** Der Gegner muss auf einen Blick sehen, was aufgeladen ist und was bald kommt.

## Nächste Schritte
1. **Am echten Brett testen:** Marker (Münzen) für die Evo-Zähler verwenden und die Karten auf Zettel schreiben. 5–10 Partien mit dem 2-Slot-Modus spielen.
2. Starke und schwache Karten notieren und die Kosten anpassen.
3. Erst dann einen Web-Prototyp bauen (z. B. Brett-UI mit chess.js plus eigener Regelschicht für die Fähigkeiten).
