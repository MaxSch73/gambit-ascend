# STATE: Gambit Ascend, Phase 4 gebaut

Modus: Eigenes Projekt
Eingabe: dieses Repo (Svelte 5 + Vite), live auf GitHub Pages
Zweck: privat
Ziel der Seite: Neue Spieler spielen ohne Anleitung in zwei Klicks gegen den Bot; Partie mit Spielerleisten am Brett und Karten als Chips; mobil Brett volle Breite. Fertig-Kriterien in docs/PROMPT-AUSBAU.md, Phase 4.
Endpunkt: ganze App (Startseite, Partie, Aufteilung App.svelte, Hash-Router)
Bewegung: lebendig
Stilvarianten: 3
Mut: spürbar moderner (Ton bleibt: dunkler Holztisch, Serif-Überschriften, Kartenfarben)
Umfang: Startseite, Partie-Bildschirm; übrige Bildschirme übernehmen die Tokens
Geräte-Priorität: Mobil und Desktop gleich (375×812, 1440×900)
Sprachen: Deutsch und Englisch (i18n.ts)
Vorgaben: Stack bleibt; keine neuen Abhängigkeiten ohne Grund; Texte aus i18n.ts; keine Käufe/Packs
Arbeitsweise beim Bauen: inline mit Abschluss-Review

## Phasen
- [x] 0 Intake (2026-12-02)
- [x] 1 Recherche (Bestand / Kontext / Inspiration)
- [x] Gate A (2026-12-02)
- [x] 2 Stile (2026-12-02): design/explore/stil-a.html (Spieltisch), stil-b.html (Kartenfächer-Arena), stil-c.html (Lesetisch), index.html (Vergleich), Screenshots in design/explore/shots/
- [x] Gate B – gewählt: B (Kartenfächer-Arena). Begründung: Nutzerwahl 2. Dezember 2026, mit gruppierter Navigation und Onboarding (design/IA.md)
- [x] 3 Prototyp (2026-12-02): design/explore/prototyp-b.html, Screenshots design/explore/shots/prototyp-*. Freigegebene Version: prototyp-b.html, Stand Gate C
- [x] Gate C erteilt (2026-12-02): Stil B, Prototyp prototyp-b.html, Entscheidungen 1 bis 7 in design/IA.md
- [x] 4 Bauen (2026-12-02): Plan design/PLAN-BAU.md, alle Schritte live (siehe git log)
- [ ] Gate D offen: Lighthouse misst der Nutzer selbst
- [ ] 5 QA

## Entscheidungen
- 2026-12-02 – Bewegung lebendig, Mut spürbar moderner – Antwort des Nutzers im Intake

- 2026-12-02 – Gate A: Varianten Spieltisch, Kartenfächer-Arena, Lesetisch; neue OFL-Schriften erlaubt, Bestand (IBM Plex Sans, Source Serif 4) als Maßstab; Stack bleibt Svelte – Antwort des Nutzers

- 2026-12-02 – Gate C erteilt (Stil B, prototyp-b.html); Bot-Partie mit Standardauswahl, Kampagne nur unter Lernen, Einstellungen Dropdown/Seite, Bot-Zuordnung wie vorgeschlagen, Online-Zwischenseite, Grundkurs wird gebaut, Gruppenfarben dezent – Antwort des Nutzers (Details design/IA.md)

## Offene Fragen

## Nächster Schritt
Gate D (Lighthouse durch den Nutzer), danach Phase 5 QA.
