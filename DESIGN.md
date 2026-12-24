---
name: Gambit Ascend
description: Schach mit Evolutionen, Helden und Champions
colors:
  table: "#170f1c"
  panel: "#241829"
  panel-2: "#2f2036"
  line: "#46314f"
  ink: "#f6ecdc"
  ink-2: "#e2d8c7"
  muted: "#bdacc0"
  evo: "#e8b84a"
  evo-hi: "#f4c860"
  evo-edge: "#8f6a14"
  on-evo: "#231606"
  hero: "#2f6bd8"
  hero-hi: "#9dbdf6"
  champ: "#b22a40"
  champ-hi: "#ee7183"
  on-mech: "#ffffff"
  danger: "#d8432f"
  danger-ink: "#f7c3ba"
  ok: "#8fd19e"
  tile: "#e2d5bb"
typography:
  display:
    fontFamily: "Young Serif, Young Serif Fallback, Georgia, serif"
    fontSize: "clamp(1.75rem, 3vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  ascent-display:
    fontFamily: "Dela Gothic One, Young Serif, Young Serif Fallback, Georgia, serif"
    fontSize: "clamp(2rem, 0.8rem + 3.2vw, 4.4rem)"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Young Serif, Young Serif Fallback, Georgia, serif"
    fontSize: "26px"
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: "Young Serif, Young Serif Fallback, Georgia, serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "Schibsted Grotesk Variable, Schibsted Grotesk Fallback, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Schibsted Grotesk Variable, Schibsted Grotesk Fallback, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Schibsted Grotesk Variable, Schibsted Grotesk Fallback, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  data:
    fontFamily: "JetBrains Mono Variable, JetBrains Mono Fallback, Courier New, monospace"
    fontSize: "13px"
    fontWeight: 500
    fontFeature: "tnum"
rounded:
  xs: "3px"
  s: "6px"
  m: "12px"
  l: "16px"
  pill: "99px"
components:
  button-primary:
    backgroundColor: "{colors.evo}"
    textColor: "{colors.on-evo}"
    rounded: "{rounded.pill}"
    padding: "15px 40px"
  button-ghost:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.s}"
    padding: "10px 16px"
  chip-evo:
    backgroundColor: "{colors.evo}"
    textColor: "{colors.on-evo}"
    rounded: "{rounded.pill}"
  chip-hero:
    backgroundColor: "{colors.hero}"
    textColor: "{colors.on-mech}"
    rounded: "{rounded.pill}"
  chip-champ:
    backgroundColor: "{colors.champ}"
    textColor: "{colors.on-mech}"
    rounded: "{rounded.pill}"
  card-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.s}"
---

# Design System: Gambit Ascend

Quelle der Werte ist `src/app.css` (`:root`). Weicht diese Datei davon ab, gilt der Code.

## Overview

**Creative North Star: „Der Spieltisch am Abend“**

Ein warmer, dunkler Tisch, auf dem Brett und Karten liegen. Die Fläche ist ruhig und dunkelviolett, Text ist warmes Elfenbein, und Farbe kommt fast nur von den Karten: Gold für Evolutionen, Blau für Helden, Rot für Champions. Das Brett bleibt der hellste und wichtigste Gegenstand im Raum.

Die Haptik ist greifbar und verspielt: Der Hauptknopf sitzt mit hartem Schatten wie ein echter Knopf auf dem Tisch und gibt beim Drücken nach, Karten liegen gefächert und heben sich beim Hover. Bewegung ist kurz und weich, nie verspielt um ihrer selbst willen.

Gambit Ascend sieht nie aus wie ein Casino oder Gacha-Spiel (kein Neon, keine Lootbox-Effekte, keine Belohnungs-Explosionen), nie wie ein steriles Schach-Portal in Grau und Weiß und nie wie ein Kinderspiel (keine Comic-Optik, keine Bonbonfarben). Die eine gewollte Ausnahme sind Aufstieg und Wartetreppe, siehe dort.

**Key Characteristics:**
- Dunkler, warmer Tisch; Farbe gehört den drei Kartenarten.
- Serifenschrift für Überschriften und Kartennamen, Grotesk für alles Bedienbare, Mono nur für Zahlen und Notation.
- Greifbare Knöpfe, gefächerte Karten, kurze weiche Übergänge.

## Colors

Dunkelviolette Flächen in drei Stufen, Elfenbein als Schrift, drei Mechanik-Farben mit je heller und dunkler Variante.

### Primary
- **Kartengold** (`--evo` #e8b84a): Evolutionen, Hauptknopf, Fokusring (`--evo-hi`) und die übrigen Fälle der Mechanik-Regel. Schrift darauf `--on-evo`.

### Secondary
- **Heldenblau** (`--hero` #2f6bd8): alles, was Helden betrifft. Helle Variante `--hero-hi` für Text auf dunklem Grund.

### Tertiary
- **Championsrot** (`--champ` #b22a40): Champions und ihre Nachteile. Helle Variante `--champ-hi` für Text.

### Neutral
- **Abendtisch** (`--table` #170f1c): Seitengrund.
- **Filz** (`--panel` #241829) und **Filz hell** (`--panel-2` #2f2036): Panels, Hover und gewählte Zustände.
- **Kante** (`--line` #46314f): Rahmen und Trennlinien.
- **Elfenbein** (`--ink` #f6ecdc), **Elfenbein gedämpft** (`--ink-2`), **Asche** (`--muted` #bdacc0): Text in drei Stufen.
- **Kachel** (`--tile` #e2d5bb): heller Grund hinter Figurensymbolen in Chips und Spielerleiste.

### Named Rules
**Die Mechanik-Regel.** Gold, Blau und Rot stehen für Evolution, Held und Champion und für nichts anderes. Gold steht zusätzlich für Hauptaktion, Fokus, Auswahl, aktuelle Seite, Erfolg und Fortschritt (Erreichtes, „Gelöst“), das Logo und Links auf den Rechtsseiten. Neue Farben bekommen ein Token in `src/app.css`, keine Hex-Werte in Komponenten.

**Die Hellton-Regel.** Icons und Rahmen der Mechaniken auf `--panel`/`--panel-2` nutzen `--hero-hi` und `--champ-hi` (mindestens 3:1 in allen Brett-Themes); die kräftigen Töne `--hero`/`--champ` nur als Fläche hinter weißer Schrift und auf dem Brett. `tests/tokens.test.ts` rechnet den Kontrast nach.

**Die Token-Regel.** Farben, Dauern und Radien stehen als Token in `src/app.css`; Komponenten schreiben keine Hex-/rgb()-Werte, keine festen Millisekunden und keine festen Radien. Flächen mit Deckkraft nutzen die Farbanteile: `rgb(var(--hero-rgb) / .12)` (`--black-rgb`, `--shade-rgb`, `--paper-rgb`, `--stone-rgb`, `--scrim-rgb`, `--evo-rgb`, `--hero-rgb`, `--champ-rgb`, `--danger-rgb` und weitere in `:root`). Zeichenfarben auf dem Brett: `--draw-green`, `--draw-red`, `--draw-blue`, `--draw-violet`; Marken der Analyse: `--mark-mistake`, `--mark-inaccuracy`. Ausnahmen: die Palette der Bot-Porträts (`src/lib/bots.ts`, Daten je Bot) und die Zeichnung von Aufstieg und Wartetreppe (siehe dort).

**Die Warn-Regel.** Fehler, Zeitnot und Aufgeben nutzen `--danger` für Rahmen und Flächen und `--danger-ink` für Text.

## Typography

**Display Font:** Young Serif (mit maßgleicher Georgia-Ersatzschrift)
**Body Font:** Schibsted Grotesk Variable (mit maßgleicher Arial-Ersatzschrift)
**Label/Mono Font:** JetBrains Mono Variable, nur für Zahlen, Zeiten, Wertungen und Notation

**Character:** Eine freundliche, leicht altmodische Serife gibt Karten und Überschriften Gewicht, die Grotesk hält die Bedienung sachlich.

### Hierarchy
- **Display** (400, clamp(1.75rem, 3vw, 2.5rem), 1.1): Seitentitel und Startseiten-Überschrift.
- **Headline** (400, 26px, 1.2): Abschnitte und Kartennamen.
- **Title** (400, 18px, 1.2): Unterabschnitte, Kartennamen in Listen.
- **Body** (400, 16px, 1.5): Fließtext; Kartentexte 13–14px.
- **Small** (400, 14px, 1.35): Nebentext, Beschreibungen unter Optionen, kleine Knöpfe (`.btn-ghost.btn-sm`), Kartentexte.
- **Label** (600, 12px): Kartenart und Badges (außer dem Fähigkeits-Badge auf dem Brett, siehe Ausnahmen).

### Skala
Schriftgrößen kommen aus den Tokens `--fs-12`, `--fs-13`, `--fs-14`, `--fs-15`, `--fs-16`, `--fs-18`, `--fs-22`, `--fs-26` in `src/app.css` (`:root`). Sie sind in rem angegeben, der Name nennt die Größe in px bei 16 px Basis. Die Wurzel-Schriftgröße steht auf 100 %, so übernimmt die App die Schriftgröße des Browsers. Neue Angaben nehmen die nächste Stufe statt eines px-Werts, nichts liegt unter `--fs-12`. Halbe Pixel runden auf, damit nichts kleiner wird. Größer als die Skala sind nur Display-Angaben, direkt in rem: Seitentitel (meist mit `clamp`), Raumcode der Lobby und die Ergebniszahl im Rush (`3rem`).

**Ausnahmen:** Brettkoordinaten und das Fähigkeits-Badge auf dem Brett skalieren mit der Feldgröße (`cqw`), nicht mit der Schrift-Skala, und sind mindestens 11px groß (`.coord` in `src/Board.svelte`, `.b .n` in `src/lib/PieceView.svelte`). `tests/fontScale.test.ts` prüft die Skala und führt alle Ausnahmen mit Grund (dazu die Glyphe im Bot-Porträt, ein SVG, das mit seiner viewBox skaliert).

## Layout

Menü- und Einrichtungsseiten stehen mittig in einer begrenzten Spalte (`.page`, `.page.wide` in `src/app.css`; einzelne Bildschirme setzen eigene Breiten). Kopfzeile 56px, auf schmalen Schirmen dazu eine Tab-Leiste unten (`src/screens/TabBar.svelte`), die in Partie, Lobby und Auswahl ausgeblendet ist.

Die Partie richtet sich nach Breite, Höhe und Ausrichtung; die Grenzen stehen im Stil von `src/Game.svelte`:

- **Breiter Desktop, quer:** drei Spalten (eigene Karten, Brett, Zugliste und Menü). Im Fokus-Modus zwei.
- **Schmaleres Querformat:** zwei Spalten, Brett links, alles andere in der Seitenspalte; bei sehr flachem Fenster stehen dort auch die Spielerleisten.
- **Hochformat und schmal:** eine Spalte, auf dem Handy mit dem Brett in voller Breite.

Mit Finger-Bedienung (`pointer: coarse`) sind Bedienelemente in jeder Breite mindestens 44px hoch (Brettfelder und die dicht liegenden Punkte der Bewertungskurve mindestens 24px), Kopfzeile und Menügruppen auch mit Maus; auf schmalen Schirmen gilt das außerhalb der Partie auch ohne Touch (`src/app.css`).

## Elevation & Depth

Tiefe entsteht durch Tonstufen (`--table` → `--panel` → `--panel-2`), nicht durch weiche Schatten. Die Ausnahme ist der Hauptknopf mit hartem Schatten ohne Unschärfe nach unten (`box-shadow: 0 4px 0 var(--evo-edge)`), der ihn als drückbaren Gegenstand zeigt; dazu ein weicher Schlagschatten unter Aufklappmenüs.

### Named Rules
**Die Knopf-Regel.** Nur der Hauptknopf einer Seite trägt den harten Schatten. Hover hebt ihn um 2px (Schatten wächst auf 6px), Druck senkt ihn um 3px.

## Shapes

Radien in fünf Stufen: `--r-xs` 3px (Marken, Tastenkappen, kleine Zähler), `--r-s` 6px (Felder, Listen, Kartenkästen), `--r-m` 12px (Karten, Menüzeilen), `--r-l` 16px (Panels, Gegner-Kacheln), `--r-pill` für Knöpfe, Chips und Eingaben. Rahmen 1px in `--line`, gewählte Zustände 2px oder in `--ink`.

## Components

### Buttons
- **Primary:** Kartengold, Pille, harter Schatten, Hover hebt um 2px in `--dur-m`.
- **Ghost / Sekundär:** `--panel` mit Rahmen `--line`, Hover `--panel-2` in `--dur-s`.
- **Focus:** 2px Umriss in `--evo-hi`, Abstand 2px (`:focus-visible`).
- **Klassen:** `.btn-primary` und `.btn-ghost` in `src/app.css`, dazu das Seitengerüst `.page` (Titel in Display-Größe) und die klebende Aktionsleiste `.page-actions`. Menü- und Einrichtungsseiten nutzen diese Klassen statt eigener Kopien. Für kleine Aktionen im Inhalt (Link kopieren, neu würfeln) gibt es `.btn-ghost.btn-sm` (36px, auf dem Handy und bei Finger-Bedienung 44px).

### Chips
- **Kartenchips:** Grund in der Mechanik-Farbe, Schrift `--on-evo` bzw. `--on-mech`, Pille, 12px fett.

### Cards / Containers
- **Kartenkästen** (Kartenleiste, Rätsel, Auswahl): `--panel`, voller 1px-Rahmen in der hellen Kartenfarbe (`--hero-hi`/`--champ-hi`, 60 % mit `--line` gemischt) und 10 % Tönung. Keine Streifen an nur einer Seite.
- **Panels:** `--panel`, Rahmen `--line`, Radius `--r-s` bis `--r-l`. Keine Karte in einer Karte: Gruppen ohne eigenen Rahmen, die Überschrift gruppiert.

### Inputs / Fields
- **Style:** Pille, 2px Rahmen `--line`, Grund `--panel`, 16px Schrift (kein Zoom auf iOS). Fehler: Rahmen `--champ-hi`.

### Navigation
- Kopfzeile mit Logo, Menügruppen (Aufklappmenüs) und Werkzeugen; aktuelle Seite mit goldener Tönung. Auf dem Handy Tab-Leiste unten.

### Gefächerte Karten (Startseite)
Drei Karten in Gold, Blau, Rot, je ±4° gedreht samt Text, überlappend. Hover hebt die Karte um 10px in `--dur-m`. Auf schmalen Schirmen gerade.

### Aufstieg und Wartetreppe
Der Aufstieg (`src/screens/Ascent.svelte`) ist der erste Eindruck für Neue und bricht bewusst mit dem dunklen Tisch: Schach als heller Kupferstich, in den jede Karte Farbe bringt. Der Stich spricht Schachspieler an, die farbige Welt mit Figuren, die Augen haben, Kartenspieler. Die Wartetreppe (`src/lib/Stairs.svelte`) in Lobby und Warteschlange nimmt beide Welten als kleine Animation auf.

- **Farben:** `--art-*` in `src/app.css`, für die Zeichnung gespiegelt in `ART` (`src/lib/iso.ts`). Die übrigen Farben der Zeichnung sind Daten der Zeichenmodule (`THEMES` in `src/lib/ascentScene.ts`, `WALKERS` in `src/lib/stairsScene.ts`), weil Canvas keine Tokens kennt. Die Kartenfarbe bleibt bei der Mechanik: Rot Champion, Blau Held, Gold-Orange Evolution.
- **Schrift:** Young Serif im Stich, Dela Gothic One in der farbigen Welt des Aufstiegs, sonst nirgends. An der Treppe steht das Logo in Young Serif.
- **Bewegung:** nur als Antwort auf eine Handlung, dazu pulsiert das Zielfeld, bis man zieht; der Farbkreis läuft ausnahmsweise über `mask` und `clip-path`. Die Treppe läuft dauernd, steht aber bei reduzierter Bewegung. Canvas-Animationen fragen `isStill()` (`src/lib/prefs.svelte.ts`) selbst ab.
- **Grenze:** Partie, Einrichtung und alle anderen Seiten bleiben beim Spieltisch.

## Do's and Don'ts

### Do:
- **Do** Dauern nur über Token: `--dur-s` (180ms, Farbe), `--dur-m` (240ms, Bewegung), `--dur-l` (420ms, Fähigkeiten), `--dur-xl` (600ms, Seitenauftritt), `--dur-loop` (1100ms, Schleifen), `--dur-hold` (3200ms, Sprechblasen), Kurve `--ease` bzw. `--ease-io`. Alles Anklickbare hat über `:where(...)` in `src/app.css` einen Grundübergang.
- **Do** Animationen nur über `transform` und `opacity`, Auftritte mit `animation-fill-mode: backwards`, damit Hover danach gleitet.
- **Do** reduzierte Bewegung nicht pro Komponente lösen: `prefers-reduced-motion` und die Einstellung „ohne Animationen“ (`html.no-motion`) setzen in `src/app.css` alle Dauern auf 1 ms, die Endzustände bleiben. Nur Zustände, die ohne Animation anders aussehen müssen (z. B. die Denk-Punkte), bekommen eine eigene Regel. `npm run smoke` prüft Startseite und Partie in beiden Modi.
- **Do** Farben über Tokens aus `src/app.css`.

### Don't:
- **Don't** Casino- oder Gacha-Effekte: kein Neon, kein Glitzer, keine Lootbox-Animationen.
- **Don't** graues, steriles Turnier-Portal-Design.
- **Don't** Comic-Optik oder Bonbonfarben außerhalb von Aufstieg und Wartetreppe.
- **Don't** Streifen an nur einer Seite eines abgerundeten Kastens, Karten in Karten, feste Millisekunden in `transition` oder `animation`.
