# Inspo: Gambit Ascend (Startseite und Partie-Bildschirm)

Datum: 2026-12-02
Seitentyp: Web-App (Typ 12) mit Spiel-Landing (Typ 10/Produkt). Hauptaufgabe: in zwei Klicks gegen den Bot spielen.
Anfrage: Redesign „spürbar moderner“, Ton bleibt dunkler Holztisch, Serif-Überschriften, Kartenfarben (STATE.md).
Bewegungsstufe: lebendig
Identität: bestehende (Kartenfarben Gelb/Blau/Rot, Serif-Titel, Begriffe Evolution/Held/Champion), siehe `bestand/audit.md`
Kandidaten: 28 gesichtet, Liste in `kandidaten.md` (Awwwards-MCP, minimal.gallery, siteinspire, recent.design, Praxis)
Einschränkungen: Awwwards-MCP nach dem ersten Treffer mit HTTP 403 blockiert; lichess.org (Cloudflare) nicht analysierbar; Galerien liefern kaum Spiele mit Spielbildschirm. Motion nur für Stripe Press und Grail gemessen. Schrift-Lizenzen stammen aus Gedächtnis, nicht aus Herstellerseiten geprüft: vor Einsatz prüfen.

## 1. Kurzfazit
Stark ist aktuell: Produkt als räumliches Objekt (Stripe Press, Grail), wenige große Serif-Titel mit Mono-Beschriftung, ein klarer Hauptknopf (Don't Look Up, Chess.com). Ausgelutscht sind Neon auf Schwarz, Pastell-Waitlist-Heros und Hell-Weiß-Gerätebilder in Reihe. Fast keiner zeigt ein Spiel mit Kartenmechanik als Bedienelement: Balatro und Marvel Snap tun es über Schräglage und Überlappung, Schachseiten (Chess.com) gar nicht. Genau dort liegt die Chance von Gambit Ascend. Der Bestand hat Holzton nur im Brett und Karten als Textlisten (siehe Audit). Empfohlen wird Richtung A: die Karten werden zu greifbaren Objekten mit Tiefe auf einem Tisch, die Startseite stellt „Gegen den Bot“ klar vor die übrigen Modi.

## 2. Referenzen
Screenshots: `shots/<slug>-storyboard.jpg` und `-mobile-hero.jpg`.

| # | Seite | URL | Quelle | Warum relevant |
|---|---|---|---|---|
| 1 | Stripe Press | https://press.stripe.com/ | siteinspire, recent.design | Objekte mit Material, Serif plus Mono, Regal als Sammlung |
| 2 | Grail | https://grail-app.com/ | Awwwards SOTD | Karten schweben, Serif Light auf Schwarz, gemessene Easing-Werte |
| 3 | Huxley Saga | https://www.huxleysaga.com/ | Awwwards SOTD | Dunkle Atmosphäre, Figurenleiste, gestufter Texteintritt |
| 4 | Don't Look Up | https://www.dontlookup.app/ | Awwwards SOTD | Browser-Spiel: ein Start, ein Tutorial |
| 5 | Offsuit Games | https://offsuit.app/ | minimal.gallery | Kartenspiel-Symbolfamilie, ruhige Kacheln |
| 6 | Boring Dice | https://boringdice.app/ | minimal.gallery | Große Spielobjekte, ein CTA (Gegenbeispiel Creme/Orange) |
| 7 | Denmu | https://denmu.com/ | minimal.gallery | Versetztes Raster, dunkel |
| 8 | Family | https://family.co/ | recent.design | Charakterfiguren (Vorbild für Bot-Porträts) |
| 9 | Marvel Snap | https://www.marvelsnap.com/ | Praxis | Karten schräg überlappend |
| 10 | Mega Crit | https://www.megacrit.com/ | Praxis | Eigener Charakter, Abrisskanten, Chips |
| 11 | Chess.com (Anker) | https://www.chess.com/ | Praxis | Marktführer: Bots mit Gesicht, Hauptaktion sofort; Gegenbeispiel bei Material (flachgrau) |
| 12 | Balatro (Anker) | https://www.playbalatro.com/ | Praxis | Kartengefühl; Gegenbeispiel bei Retro-Effekten |

## 3. Muster
| Dimension | Häufig | Herausragend (bei #) | Für dieses Projekt |
|---|---|---|---|
| Layout/Grid | zentrierte Bühne, Kachelraster | versetztes Raster (#7), Regal im Raum (#1) | Startseite: eine große Bühne mit Bot-Wahl vorn, Rest als ruhige zweite Reihe |
| Hero | Slogan plus 2 Buttons | ein Start, ein Tutorial (#4); Karten als Objekt (#2, #9) | Hero zeigt echte Karten (Evolution/Held/Champion) schräg gefächert, ein Hauptknopf |
| Navigation | schmale Kopfleiste | linke Leiste (#11) | Kopfleiste auf Mobil kürzen (Audit) |
| Typografie | Grotesk, Versalien | Serif plus Mono (#1), Serif Light (#2) | Serif für Titel, Mono nur für Zahlen (Elo, Ladung) |
| Farbe | Schwarz plus ein Akzent | Material statt Fläche (#1) | Walnuss-Töne mit Tiefe; Kartenfarben Gelb/Blau/Rot als einzige Akzente |
| Bildsprache | Renderings, Illustration | Objekte mit Schatten (#1, #5) | Karten und Figuren als Objekte, Bot-Porträts (#8, #11) vorhanden (BotPortrait) |
| Motion | Lenis, Scroll-Reveal | Objekt kippt (#1), Easing 0.22/1/0.36/1 (#2) | siehe `motion.md` |
| Interaktion | Hover-Anheben | Figurenleiste (#3) | Karte wählen, kippen, aufdecken |
| Content-Struktur | Hero, Features, Footer | Spiel sofort (#4) | Hauptmodus zuerst, Rätsel/Kampagne darunter |
| Wichtigste Aktion | Download/Join | Start (#4), Play (#11) | „Gegen den Computer“ ohne Umweg |
| Mobile | gestapelt | – | Brett volle Breite, Karten als Chips unterm Brett (Phase-4-Ziel) |
| Performance | WebGL auf Hero | – | kein WebGL nötig: CSS-3D und Transform reichen |
| Slop-Gefahr | Neon, Glas, Verlaufstext | – | Holzmaserung als Textur-Kitsch vermeiden, Farbe nicht über Kartenfarben hinaus ausweiten |

## 4. Technik
| Effekt | Umsetzung | Gesehen bei | Aufwand | Performance-Risiko |
|---|---|---|---|---|
| Karte kippt in der Tiefe | CSS `perspective` plus `transform: rotateX/Y`, Easing `cubic-bezier(0.22, 1, 0.36, 1)` | #1, #2 | gering | gering |
| Gestaffelter Brettstart | CSS `animation-delay` pro Reihe, Svelte-Transition | #3 | gering | gering |
| Scroll-Auftritt Startseite | CSS Scroll-driven Animations (`animation-timeline: view()`), Rückfall: Endzustand | #1, #3 | mittel | gering |
| Weiches Scrollen | Lenis | #2, #3 | gering (Dependency) | gering; für diese App nicht nötig, natives Scrollen reicht |
| Seitenübergang | View Transitions API (Hash-Router) | #3, #12 | mittel | gering; Firefox/Safari je nach Version, als Zugabe |
| 3D-Objekte | Three.js/WebGL | #1, #7 | hoch | mittel bis hoch; nicht empfohlen |
| Karten-Artwork | Eigene SVG-Symbole pro Karte (Familie wie #5) | #5 | mittel (viele Karten) | gering |
| Partikel/Scanlines | Canvas/CSS | #12 | gering | nicht übernehmen |

## 5. Schriften
Lizenzangaben nicht auf den Herstellerseiten geprüft, sondern aus dem Gedächtnis; bitte vor Einsatz prüfen.

| Schrift | Gesehen bei | Lizenz laut Hersteller (ungeprüft) | Freie Alternative |
|---|---|---|---|
| Cardinal Fruit | #1 | kommerziell | Fraunces (OFL), Newsreader (OFL) |
| PP Pangaia | #2 | Pangram Pangram: Testversion frei, kommerziell kostenpflichtig | Fraunces, Cormorant Garamond (OFL) |
| Switzer | #2 | Indian Type Foundry, freie Nutzung nach deren Lizenz | Instrument Sans, Geist (OFL) |
| NB Architekt | #3 | kommerziell | JetBrains Mono, Martian Mono (OFL) |
| Suisse Mono | #1 | kommerziell | JetBrains Mono (OFL) |
| Plus Jakarta Sans | #5 | OFL | selbst |
| Bricolage Grotesque | #6 | OFL | selbst |
| m6x11 | #12 | frei für Spiele des Autors, sonst prüfen | nicht übernehmen |
Hinweis: Die App lädt bereits eine Serif (Titel) und eine Mono/Sans; welche, ist in `src` nicht geprüft.

## 6. Übernehmen / Vermeiden
Übernehmen:
- Karte als Objekt mit Tiefe, Schatten und Kipp-Reaktion (#1, #2); Easing und Dauer 500 bis 620 ms (#2).
- Karten schräg überlappend gefächert (#9, #12) als Hero und Loadout-Anzeige.
- Serif für Titel, Mono nur für Zahlen (#1).
- Ein Hauptknopf zuerst, Rest zweite Reihe (#4, #11).
- Bots als Gesichter mit Name und Elo (#8, #11).
- Figurenleiste für Held/Champion-Wahl (#3).
Vermeiden:
- Neon, Pastell-Waitlist-Heros, Creme plus Orange, hell-weiße Gerätereihen (#6, #8 sind Gegenbeispiele für den Ton).
- CRT und Pixel (#12): Retro statt Holztisch.
- Reines Schwarz ohne Material (#5); Flachgrau (#11).
- WebGL als Voraussetzung (#1): Aufwand und Risiko ohne Gewinn.
- Geringer Kontrast bei Mono-Texten im Dunkeln (#3).

## 7. Design-Richtungen

### Richtung A: Spieltisch (empfohlen)
- Stimmung: ruhig, warm, greifbar; Tisch mit Licht von oben, Karten als Objekte.
- Schriften: Fraunces (Titel), Instrument Sans (UI), JetBrains Mono (Ziffern).
- Farben: Tischbraun oklch(0.20 0.02 55), Brett Walnuss/Ahorn, Text oklch(0.93 0.02 85); Karten Gelb #e8b84a, Blau #7a9cf5, Rot #e0607a (an Bestand angelehnt, Hex aus Screenshot geschätzt, nicht gemessen).
- Layout-Prinzip: Brett im Zentrum, Karten als Fächer unterhalb (Mobil) bzw. seitlich (Desktop), Spielerleisten am Brett.
- Signature-Moment: Karte wählen kippt sie in die Tiefe und sie hebt die betroffene Figur hervor; Bezug zum Thema, weil Karten die Regeln ändern.
- Tech-Rezept: CSS-3D, Scroll-driven Animations, Easing (0.22,1,0.36,1); Aufwand mittel.
- Was bleibt: Kartenfarben, Serif-Titel, Bots.
- Slop-Gefahr: Holztextur als Kitsch; vermeiden durch Material nur im Licht und in Kanten, nicht als Bild.
- Größtes Risiko: Karten brauchen eigenes Artwork/Symbole; ohne Symbole bleibt es Text im Rahmen.

### Richtung B: Kartenfächer-Arena
- Stimmung: kräftig, spielerisch, Marvel-Snap-/Balatro-Energie ohne Retro-Effekte.
- Schriften: eine kräftige Display-Serif oder Slab für Titel, Sans für UI.
- Farben: tiefes Violett-Braun, Gold, Karten in starken Farben.
- Layout-Prinzip: Karten überlappend schräg, groß; Brett kleiner, Karten sind Hauptbühne.
- Signature-Moment: Kartenfächer öffnet sich beim Start der Partie.
- Tech-Rezept: CSS-Transform, Staffel, Partikel nur bei Fähigkeit; Aufwand mittel.
- Slop-Gefahr: Neon-Spielekitsch. Größtes Risiko: Brett leidet unter großen Karten, Schach ist zuerst Schach.

### Richtung C: Lesetisch (gegen den Trend)
- Stimmung: hell, Tinte und Papier wie ein Schachbuch, Rot als Signal (Don't Look Up #4, Stripe Press #1).
- Schriften: Newsreader, Mono für Notation.
- Farben: Papier oklch(0.96 0.01 90), Tinte, Karten als Stempelfarben.
- Layout-Prinzip: Buch-Spalten, Brett als Diagramm im Text.
- Signature-Moment: Züge erscheinen als Notation, die sich „schreibt“.
- Slop-Gefahr: Beige-Papierton ohne Grund (Cluster). Größtes Risiko: widerspricht dem Ton „dunkler Holztisch“; nur als bewusster Gegenentwurf.

### Empfehlung
Richtung A. Sie hält den Ton (Holztisch, Serif, Kartenfarben), macht die Karten zum greifbaren Alleinstellungsmerkmal und braucht kein WebGL. B und C dienen in Phase 2 als Gegenpole zur Einordnung.

## 8. Inhaltsplan
| Bereich | Inhalt aus Bestand | Änderung | Fehlt noch |
|---|---|---|---|
| Startseite | Titel, Modi, Name, Fortschritt Rätsel/Kampagne | „Gegen den Computer“ als Hauptfläche, übrige Modi als zweite Reihe; Kopfleiste Mobil kürzen | Kartensymbole/Artwork für Hero |
| Bot-Wahl | sechs Bots mit Elo | Namen nicht kappen, Porträts größer | – |
| Partie | Brett, Karten (Gegner/Spieler), Zugliste | Karten als Chips mit Aufklappen statt Volltext doppelt; Mobil Ergebnisfenster darf Brett nicht verdecken | Kartensymbole |
| Ergebnis | Fenster mit Statistik | gestaffelter Auftritt, auf Mobil unter dem Brett | – |

## 9. Nächster Schritt
Phase 2: drei Stilvarianten bauen: A (Spieltisch), B (Kartenfächer), C (Lesetisch als Gegenpol oder, falls Gate A ihn streicht, A in zwei Dichten). Jede mit Startseite und Partie-Bildschirm.

## Anhang
Einzelanalysen: `sites/analysen.md`; Bewegung: `motion.md`; Bestand: `bestand/audit.md`; Screenshots: `shots/`, `bestand/app/`.
