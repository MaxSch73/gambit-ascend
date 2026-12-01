# Ideen

## Von chess.com abgeschaut

Quellen: Hilfeartikel auf support.chess.com („How do I start a game“, „Pre-moves“, „Captured pieces and material count“) und allgemeine Kenntnis der Oberfläche. Die Spielseiten selbst rendern per JavaScript und ließen sich nicht auslesen; die Angaben zum Ergebnis-Dialog sind deshalb nicht am Original nachgeprüft.

Umgesetzt:
1. **Ergebnis-Dialog mit klarer Hauptaktion.** Ergebnis + Grund, großer Knopf „Neue Partie“ mit denselben Einstellungen (Format, Bedenkzeit, Gegner, Farbe; die Einstellungen stehen klein darunter, wie „Neue 10 min“), daneben Revanche mit getauschten Farben, „Partie ansehen“, Hauptmenü, ×/Esc schließt, das Brett bleibt sichtbar.
2. **Spielstart mit wenigen Klicks.** Nach der Partie braucht die nächste genau einen Klick, ohne Umweg über das Setup. Auch nach dem Schließen des Dialogs steht „Neue Partie“ in der Steuerleiste.
3. **„Partie ansehen“ wie Game Review.** Springt zum ersten Schlüsselmoment (sonst zum Anfang); weiter mit den Pfeiltasten.
4. Schon vorher da: Pfeile/Markierungen per Rechtsklick, Pfeiltasten für den Zugverlauf, Materialvorteil „+N“ in der Spielerleiste.

Noch offen (Ideen):
5. **Prämoves.** Zug schon während der Gegner nachdenkt vormerken (rot markiert, Rechtsklick hebt auf). Lohnt sich vor allem mit Bedenkzeit; braucht Klärung, wie Fähigkeiten vorgemerkt werden.
6. **Zuletzt gespielte Bedenkzeit und Modus merken.** Startseite bietet direkt „Wieder spielen: Spiegel · 5 min · Bot 2“ an, ohne Setup-Bildschirm.
7. **Einstellungen-Zahnrad am Brett.** Zugpunkte an/aus, Auto-Dame, Animationen, Klänge an einer Stelle statt verstreut.
8. **Fokus-Modus.** Alles außer Brett, Uhren und Zugliste ausblenden.
