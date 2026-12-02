# Einzelanalysen (knapp, nach analysis-checklist)

Alle Aussagen aus Storyboard (`shots/<slug>-storyboard.jpg`) und `sites/<slug>.detect.json`. Nicht Beobachtetes ist markiert. Lizenz- und Schriftnamen stammen aus detect.json.

## 1 Stripe Press, https://press.stripe.com/ (siteinspire, recent.design), Produkt/Editorial
- Eindruck: matter Papierton, Bücher als schwebende 3D-Objekte über Gemälden. Sofort klar: Produkte haben Material.
- Layout: Vollbreite Bühne, oben Titel-Laufband, unten Mono-Zeilen (Open Book, View Details), Katalog als Regal.
- Schrift: Cardinal Fruit (Serif mit Kursiv) und Suisse/Suisse Mono. Farbe: #e8e7e0, schwarz, Farbe nur aus den Bildern.
- Motion: Three.js, 9 CSS-Scroll-Timelines, 66 Keyframes, Barba.js. Sinnvoll, weil das Objekt das Produkt ist. Technik: Next.js.
- Übernehmen: Objekt statt Kachel; Serif plus Mono. Vermeiden: heller Papierton, WebGL als Pflicht.

## 2 Grail, https://grail-app.com/ (Awwwards SOTD), App-Landing
- Eindruck: Karten schweben im schwarzen Raum, Serif Light; Wechsel Rosa zu Schwarz beim Scrollen.
- Schrift: PP Pangaia Light, Switzer variabel. Farbe: Schwarz/Weiß plus Pastell aus den Karten.
- Motion: Lenis, WebGL, Easing (0.22,1,0.36,1), 500 bis 620 ms, buchstabenweise Headline. Kein GSAP gemessen.
- Zweck: Waitlist, kein Spiel. Übernehmen: Easing, Karten als Raumobjekte, Serif Light auf Dunkel. Vermeiden: Pastell, Waitlist-Hero.

## 3 Huxley Saga, https://www.huxleysaga.com/ (Awwwards SOTD), Franchise
- Eindruck: filmisch, dunkel, Riesenlogo, Sand- und Rosttöne.
- Schrift: NB Architekt (Light/Regular). Motion: Lenis, Three.js, Scroll-driven Animations, View Transitions. Technik: Nuxt.
- Figurenleiste mit Wechselanzeige. Kontrast kleiner Mono-Texte im Dunkeln schwach.
- Übernehmen: Figurenleiste, kleine Mono-UI-Texte. Vermeiden: schwere Hero-Bühne, geringer Kontrast.

## 4 Don't Look Up, https://www.dontlookup.app/ (Awwwards SOTD), Browser-Spiel
- Eindruck: Papier #f4f3ef, Tinte #14140f, Rot #c0342a; nur Start und Tutorial.
- Schrift: Marsipan, Luckiest Guy, Nunito. Motion: Three.js.
- Übernehmen: ein Start, ein Tutorial. Vermeiden: Comic-Schrift.

## 5 Offsuit Games, https://offsuit.app/ (minimal.gallery), App-Studio
- Eindruck: riesiger Name, reines Schwarz, Spiele als Kacheln mit weich gerenderten Symbolen (Krone, Kartenfarben).
- Schrift: Plus Jakarta Sans. Hover-Regeln 13 (Werte nicht erhoben). Technik: Next.js, Tailwind (vermutlich).
- Übernehmen: eigene Symbolfamilie pro Kartenart. Vermeiden: reines Schwarz, Kacheln als einzige Struktur.

## 6 Boring Dice, https://boringdice.app/ (minimal.gallery), App
- Eindruck: warmes Weiß, Orange #ed5724, Gerät mit Würfeln. Schrift: Bricolage Grotesque, Inter. Next.js.
- Übernehmen: große Spielobjekte, ein CTA. Vermeiden: Creme plus Orange (Kategorie-Cluster).

## 7 Denmu, https://denmu.com/ (minimal.gallery), Studio
- Eindruck: Schwarz, sichtbares Spaltenraster, Bilder versetzt auf dem Raster. Helvetica Now Display. Framer; Scroll-driven Animations, View Transitions.
- Übernehmen: versetztes Raster für ein Kartenarchiv. Vermeiden: Versalien-Absätze, schwacher Kontrast.

## 8 Family, https://family.co/ (recent.design), App
- Eindruck: hell, Maskottchen, Gerätebilder. Schrift: Family, LFE Sans, Inter. Next.js.
- Übernehmen: Charakterfiguren (passt zu den Bots mit Porträt). Vermeiden: Feature-Reihen auf Weiß.

## 9 Marvel Snap, https://www.marvelsnap.com/ (Praxis), Kartenspiel
- Eindruck: Violett und Gold, Karten schräg überlappend als Fächer, kursive Versalien. WordPress.
- Übernehmen: Karten schräg und überlappend. Vermeiden: Marketingfläche ohne Spielbildschirm.

## 10 Mega Crit (Slay the Spire II), https://www.megacrit.com/ (Praxis), Studio
- Eindruck: handgezeichnete Abrisskanten, Teal und Creme, Kapselchips. Sehr eigenständig.
- Übernehmen: Chips und Kanten als Charakter. Vermeiden: Verspieltheit (Gambit ist ernster).

## 11 Chess.com, https://www.chess.com/ (Praxis-Anker), Spielplattform
- Eindruck: dunkle Seitenleiste, grünes Brett, Hauptaktion sofort, Bots mit Gesicht, Name und Elo.
- Übernehmen: Bots als Gesichter; Hauptaktion zuerst. Vermeiden: Flachgrau ohne Material.

## 12 Balatro, https://www.playbalatro.com/ (Praxis-Anker), Kartenspiel
- Eindruck: schräge Karten, CRT-Streifen, Pixelschrift m6x11. Astro; Scroll-driven Animations, View Transitions.
- Übernehmen: Schräglage und Überlappung. Vermeiden: CRT und Pixel (Retro statt Holztisch).

## Blockiert
Lichess: Cloudflare-Prüfung (`shots/lichess-org-storyboard.jpg`), nicht analysiert und nicht umgangen.
