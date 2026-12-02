# Bewegung aus Referenzen

Gemessen mit Awwwards-MCP `get_motion_dna` (Stripe Press, Grail) und aus Storyboard-Frames. `analyze_hover_census` auf Offsuit lieferte nur Selektor-Platzhalter ohne Werte (kein Befund). Scroll-Map, Videoaufnahme und Hover-Werte wurden nicht erhoben: Aussagen dazu sind aus dem Storyboard abgeleitet und so markiert.

| Referenz | Stelle | Was bewegt sich, wie | Warum es wirkt |
|---|---|---|---|
| Stripe Press (#1) | Startseite, Hero | Buch als 3D-Objekt (Three.js/WebGL) kippt und dreht sich beim Scrollen über Landschaftsbildern, oben läuft eine Titelreihe (Kursiv/Aufrecht im Wechsel). Gemessen: 9 CSS-Scroll-Timelines, 66 Keyframes, Dauer-Median 1600 ms, Seitenwechsel mit Barba.js. | Das Produkt ist das Objekt mit Gewicht und Material. Übertragbar auf Karten. |
| Stripe Press (#1) | Katalog | Bücher stehen als Regal im Raum (Storyboard-Frame 7); Perspektivwechsel über den Scroll (abgeleitet, nicht gemessen). | Sammlung als räumliche Ordnung statt Raster. Passt zur Kartenwahl. |
| Grail (#2) | Hero | Karten schweben im Raum, leicht geneigt; Hintergrund wechselt beim Scrollen von Rosa zu Schwarz; Headline löst sich buchstabenweise auf (Storyboard 2). Gemessen: Lenis, WebGL, Easing `cubic-bezier(0.22, 1, 0.36, 1)`, Dauern 500 bis 620 ms, 92 Keyframe-Animationen. | Karten sind der Held; kurzes, weiches Ausklingen statt Schwung. Easing und Dauer sind als Token brauchbar. |
| Huxley Saga (#3) | Text und Bilder | Überschriften und Mono-Texte treten gestuft ein (Zeile für Zeile), Bilder öffnen sich vom Rand (Storyboard 3, 5, 7), Figurenleiste unten mit Wechselanzeige. Gemessen nur der Stack: Lenis, Three.js, Scroll-driven Animations, View Transitions. | Gestufter Eintritt gibt Tempo ohne Wackeln. Figurenleiste ist ein Vorbild für Held- und Champion-Wahl. |
| Balatro (#12) | Hero | Karten liegen schräg und überlappend, CRT-Streifen über der Seite, Konfetti-Partikel; Scroll-driven Animations und View Transitions (Werte nicht gemessen). | Kartengefühl durch Schräglage und Überlappung. Von Balatro nur das übernehmen, nicht Scanlines und Partikel. |

## Auswahl für Gambit Ascend
Keine 1:1-Übernahme. Wenige tragende Momente:
1. **Karte als Objekt**: Hover und Auswahl kippen die Karte 6 bis 10 Grad in die Tiefe und heben sie an; easeOutQuint (`0.22, 1, 0.36, 1`), 500 bis 620 ms (Grail-Werte als Startpunkt).
2. **Brettstart**: Brett und Figuren setzen sich gestaffelt ein (Reihen um 40 bis 60 ms versetzt), 600 bis 900 ms gesamt (Huxley-Prinzip).
3. **Fähigkeit auslösen**: Die Karte hebt sich, die betroffene Figur reagiert. Das ist die Bewegung, die nur dieses Spiel hat.

Viele kleine Details: Karten-Hover mit Schatten, Zug-Gleiten, Ladungsanzeige füllt sich, Ergebnisfenster tritt gestaffelt auf. Dauerbewegung (schwebende Karten) nur auf der Startseite, nie auf dem Spielbildschirm. `prefers-reduced-motion`: nur Einblenden ohne Weg.
