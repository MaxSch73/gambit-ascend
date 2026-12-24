---
name: Gambit Ascend
description: Schach mit Evolutionen, Helden und Champions
colors:
  table: "#dde6e4"
  panel: "#f4f8f6"
  panel-2: "#c9d8d6"
  line: "#7d8ea5"
  ink: "#14264a"
  ink-2: "#2a3c60"
  muted: "#435370"
  on-ink: "#fff6e3"
  pick: "#ffc93c"
  go: "#8e2344"
  go-edge: "#4a1029"
  on-go: "#fff6e3"
  card-evo: "#b55200"
  card-hero: "#1f55dd"
  card-champ: "#c41d40"
  evo-ink: "#8a3d00"
  hero-ink: "#1a47bd"
  champ-ink: "#a8173a"
  danger: "#d8432f"
  danger-ink: "#8f1d10"
  ok: "#165a39"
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
    backgroundColor: "{colors.go}"
    textColor: "{colors.on-go}"
    rounded: "0"
    padding: "0 28px"
  button-ghost:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.s}"
    padding: "0 20px"
  card-evo:
    backgroundColor: "{colors.card-evo}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.m}"
  card-hero:
    backgroundColor: "{colors.card-hero}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.m}"
  card-champ:
    backgroundColor: "{colors.card-champ}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.m}"
  card-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.s}"
---

# Design System: Gambit Ascend

Quelle der Werte ist `src/app.css` (`:root`). Weicht diese Datei davon ab, gilt der Code.

## Overview

**Creative North Star: „Stich und Farbe“**

Schach ist der Kupferstich, die Karten bringen die Farbe. Grund ist helles Papier, Schrift und Linien sind Tinte. Farbig wird nur, was gewählt, bereit oder gespielt ist: **Der Stich ist die Ruhe, Farbe ist die Entscheidung.** Der Stich spricht Schachspieler an, die farbigen Karten und Figuren Kartenspieler.

Die Haptik ist greifbar: Der Hauptknopf ist ein Steinblock aus dem Turm des Aufstiegs und gibt beim Drücken nach, gewählte Karten liegen mit hartem Schatten auf dem Papier. Bewegung ist kurz und weich, nie verspielt um ihrer selbst willen.

Gambit Ascend sieht nie aus wie ein Casino oder Gacha-Spiel (kein Neon, keine Lootbox-Effekte, keine Belohnungs-Explosionen) und nie wie ein steriles Schach-Portal in Grau und Weiß.

**Key Characteristics:**
- Papier und Tinte als Grund; Farbe für Auswahl, Hauptaktion und die drei Kartenarten.
- Serifenschrift für Überschriften und Kartennamen, Grotesk für alles Bedienbare, Mono nur für Zahlen und Notation.
- Steinblock-Knöpfe, vollfarbige Karten, kurze weiche Übergänge.

## Colors

### Entscheidung
- **Gewählt** (`--pick`): die gewählte Option, der empfohlene nächste Schritt, das offene Menü. Immer mit Rand in `--ink`, Schrift bleibt Tinte.
- **Hauptaktion** (`--go`, Kante `--go-edge`, Schrift `--on-go`): der eine Hauptknopf. In kleiner Fläche auch das Logo, die aktuelle Seite in der Tab-Leiste, der aktuelle Schritt in Kursen, Häkchen und Leben im Rush.

### Karten
- **Evolution** (`--card-evo`), **Held** (`--card-hero`), **Champion** (`--card-champ`): volle Fläche mit Schrift `--on-ink`, dazu Rahmen und 12 % Tönung ruhender Kartenkästen.
- **`--evo-ink`, `--hero-ink`, `--champ-ink`:** dieselben Farben als Schrift und Icon auf Papier.
- **`--evo`, `--hero`, `--champ`** (samt `-hi`/`-lo`): nur auf dem Brett und in den Kartendiagrammen.

### Papier und Tinte
- **Papier** (`--table`): Seitengrund. **Blatt** (`--panel`) und **Schatten** (`--panel-2`): Panels, Hover. Jedes Brett-Theme tönt diese drei und `--line` leicht um.
- **Linie** (`--line`): ruhige Rahmen und Trennlinien.
- **Tinte** (`--ink`), `--ink-2`, `--muted`: Text in drei Stufen. Schrift auf Tinte: `--on-ink`.
- **Seiten** (`--side-w`, `--side-b`): Weiß und Schwarz als Punkte und in der Bewertung, unabhängig von der Schriftfarbe.
- **Kachel** (`--tile`): Grund hinter Figurensymbolen.

### Dunkle Darstellung
Derselbe Stich auf dunklem Papier: tiefes Tintenblau als Grund, warme helle Tinte für Schrift und Linie. Kein reines Schwarz, kein Neon, kein Leuchten. „Darstellung“ in den Einstellungen wählt Automatisch (folgt dem Gerät), Hell oder Dunkel; `public/theme.js` setzt `html[data-scheme]` vor dem ersten Zeichnen, die Werte stehen im Block `html[data-scheme='dark']` in `src/app.css`.

- **Papier und Tinte:** `--table`, `--panel`, `--panel-2` sind dunkel und je Brett-Theme getönt, `--ink` und seine Stufen hell. Mechanik-Schrift (`--evo-ink` usw.) wird heller.
- **Bleibt gleich:** vollfarbige Karten, Auswahlgelb und die Felder des Bretts. Der Hauptknopf ist eine Spur heller, damit er sich vom Grund abhebt.
- **Schrift auf Gewähltem** ist auch dunkel die dunkle Tinte: Jede Fläche in `--pick` steht in der Liste „Schrift auf Gewähltem“ in `src/app.css`.
- **Zwei Zwecke, zwei Tokens:** Kupferrot als Schrift ist `--go-ink`, Schrift auf einer Fläche in `--ink` ist `--on-solid`.
- **Harte Schatten:** `--drop` steht in `--line` (helle Tinte sähe nach Leuchten aus, Schwarz verschwände), `--block` bekommt eine hellere Kante.
- **Zeichnung:** Aufstieg und Wartetreppe stechen auf Nachtpapier; die Tinte bleibt dunkler als das Papier, damit schwarze Figuren schwarz bleiben (`paintArt` in `src/lib/iso.ts`). Die Farbwelten bleiben hell.

### Named Rules
**Die Mechanik-Regel.** Orange, Blau und Rot stehen für Evolution, Held und Champion. Orange als Schrift (`--evo-ink`) steht zusätzlich für Erreichtes und für Links auf den Rechtsseiten. Neue Farben bekommen ein Token in `src/app.css`, keine Hex-Werte in Komponenten.

**Die Kontrast-Regel.** Jede Schriftfarbe erreicht hell und dunkel mindestens 4,5:1 auf `--table`, `--panel` und `--panel-2` in allen Brett-Themes, ebenso die Schrift auf Karten, Auswahl und Hauptknopf. `tests/tokens.test.ts` rechnet nach.

**Die Token-Regel.** Farben, Dauern und Radien stehen als Token in `src/app.css`; Komponenten schreiben keine Hex-/rgb()-Werte, keine festen Millisekunden und keine festen Radien. Flächen mit Deckkraft nutzen die Farbanteile: `rgb(var(--hero-rgb) / .12)` (alle `*-rgb` in `:root`). Zeichenfarben auf dem Brett: `--draw-*`; Marken der Analyse: `--mark-*`. Ausnahmen: die Töne der Bots (`src/lib/bots.ts`, Daten je Bot) und die Zeichnung von Aufstieg und Wartetreppe (siehe dort). `public/404.html` und `public/theme.js` laden keine Stile und wiederholen die Farben.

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

**Ausnahmen:** Brettkoordinaten und das Fähigkeits-Badge auf dem Brett skalieren mit der Feldgröße (`cqw`), nicht mit der Schrift-Skala, und sind mindestens 11px groß (`.coord` in `src/Board.svelte`, `.b .n` in `src/lib/PieceView.svelte`). `tests/fontScale.test.ts` prüft die Skala und führt alle Ausnahmen mit Grund.

## Layout

Menü- und Einrichtungsseiten stehen mittig in einer begrenzten Spalte (`.page`, `.page.wide` in `src/app.css`; einzelne Bildschirme setzen eigene Breiten). Kopfzeile 56px, auf schmalen Schirmen dazu eine Tab-Leiste unten (`src/screens/TabBar.svelte`), die in Partie, Lobby und Auswahl ausgeblendet ist, auf Rätselseiten auch im niedrigen Querformat.

Die Partie richtet sich nach Breite, Höhe und Ausrichtung; die Grenzen stehen im Stil von `src/Game.svelte`:

- **Breiter Desktop, quer:** drei Spalten (eigene Karten, Brett, Zugliste und Menü). Im Fokus-Modus zwei.
- **Schmaleres Querformat:** zwei Spalten, Brett links, alles andere in der Seitenspalte; bei sehr flachem Fenster stehen dort auch die Spielerleisten.
- **Hochformat und schmal:** eine Spalte, auf dem Handy mit dem Brett in voller Breite.

Mit Finger-Bedienung (`pointer: coarse`) sind Bedienelemente in jeder Breite mindestens 44px hoch (Brettfelder und die dicht liegenden Punkte der Bewertungskurve mindestens 24px), Kopfzeile und Menügruppen auch mit Maus; auf schmalen Schirmen gilt das außerhalb der Partie auch ohne Touch (`src/app.css`).

## Elevation & Depth

Tiefe ist gezeichnet, nicht weich: harte Schatten in Tinte (dunkel: in `--line`) ohne Unschärfe (`--drop` unter Gewähltem, Menüs und Dialogen) und der gestapelte Steinblock (`--block`) unter dem Hauptknopf. Weich ist nur der Schatten unter Brett und Dialogen über dem Brett.

### Named Rules
**Die Knopf-Regel.** Nur die Hauptaktion trägt `--block`. Der Block steht links und unten 6px über, dafür hat der Knopf dort Außenabstand; volle Breite heißt darum `calc(100% - 6px)`. Hover hebt ihn um 1px, Druck schiebt ihn 3px in den Block.

## Shapes

Radien: Hauptknopf eckig (Stein), `--r-xs` (Marken, Tastenkappen, kleine Zähler), `--r-s` (Knöpfe, Felder, Pillen der Auswahl, Kartenkästen), `--r-m` (Karten, Dialoge), `--r-l` (Panels, Gegner-Kacheln), `--r-pill` nur für Statusmarken. Ruhige Rahmen 1–2px in `--line`, Bedienbares und Gewähltes in `--ink`.

## Components

### Buttons
- **Primary:** `--go`, eckig, Steinblock (Knopf-Regel).
- **Ghost / Sekundär:** `--panel` mit Rand in `--ink`, Hover `--panel-2` in `--dur-s`.
- **Focus:** 3px Umriss in `--focus` (`:focus-visible`).
- **Klassen:** `.btn-primary` und `.btn-ghost` in `src/app.css`, dazu das Seitengerüst `.page` (Titel in Display-Größe) und die klebende Aktionsleiste `.page-actions`. Menü- und Einrichtungsseiten nutzen diese Klassen statt eigener Kopien. Für kleine Aktionen im Inhalt (Link kopieren, neu würfeln) gibt es `.btn-ghost.btn-sm` (36px, auf dem Handy und bei Finger-Bedienung 44px).

### Cards / Containers
- **Vollfarbige Karten** (`.full-card` plus `evo`/`hero`/`champ` in `src/app.css`): die eigenen, gewählten oder verteilten Karten. Die Klasse dreht die Papierfarben innen auf Creme, der Inhalt braucht keine eigenen Regeln.
- **Ruhende Kartenkästen** (Kartenleiste, Rätsel): `--panel`, voller Rahmen in der Kartenfarbe und 12 % Tönung. Karten zur Auswahl liegen als Blatt mit `--line`. Keine Streifen an nur einer Seite.
- **Panels:** `--panel`, Radius `--r-s` bis `--r-l`. Keine Karte in einer Karte: Gruppen ohne eigenen Rahmen, die Überschrift gruppiert.

### Bots
Jeder Bot ist eine Schachfigur (`src/lib/BotPortrait.svelte`): in der Auswahl als Stich, gewählt und in der Partie farbig mit Augen. Dieselben Figuren laufen auf der Wartetreppe.

### Inputs / Fields
- **Style:** Radius `--r-s`, 2px Rahmen, 16px Schrift (kein Zoom auf iOS). Fehler: Rahmen `--danger`.

### Navigation
- Kopfzeile mit Logo, Menügruppen (Aufklappmenüs) und Werkzeugen; aktuelle Seite mit Unterstrich in Tinte. Auf dem Handy Tab-Leiste unten, aktuelle Seite in `--go`.

### Aufstieg und Wartetreppe
Der Aufstieg (`src/screens/Ascent.svelte`) ist der erste Eindruck für Neue und die Quelle des Looks: Schach als heller Kupferstich, in den jede Karte Farbe bringt. Die Wartetreppe (`src/lib/Stairs.svelte`) in Lobby und Warteschlange nimmt beide Welten als kleine Animation auf.

- **Farben:** `--art-*` in `src/app.css`, für die Zeichnung gespiegelt in `ART` (`src/lib/iso.ts`). Die übrigen Farben der Zeichnung sind Daten der Zeichenmodule (`THEMES` in `src/lib/ascentScene.ts`, `BOTS` in `src/lib/bots.ts`), weil Canvas keine Tokens kennt. Die Kartenfarbe bleibt bei der Mechanik: Rot Champion, Blau Held, Orange Evolution.
- **Schrift:** Young Serif im Stich, Dela Gothic One in der farbigen Welt des Aufstiegs, sonst nirgends. An der Treppe steht das Logo in Young Serif.
- **Bewegung:** nur als Antwort auf eine Handlung, dazu pulsiert das Zielfeld, bis man zieht; der Farbkreis läuft ausnahmsweise über `mask` und `clip-path`. Die Treppe läuft dauernd, steht aber bei reduzierter Bewegung. Canvas-Animationen fragen `isStill()` (`src/lib/prefs.svelte.ts`) selbst ab.
- **Grenze:** Farbwelten mit Strahlen gibt es nur hier. Partie und Einrichtung bleiben auf Papier.

## Do's and Don'ts

### Do:
- **Do** Dauern nur über Token: `--dur-s` (180ms, Farbe), `--dur-m` (240ms, Bewegung), `--dur-l` (420ms, Fähigkeiten), `--dur-xl` (600ms, Seitenauftritt), `--dur-loop` (1100ms, Schleifen), `--dur-hold` (3200ms, Sprechblasen), Kurve `--ease` bzw. `--ease-io`. Alles Anklickbare hat über `:where(...)` in `src/app.css` einen Grundübergang.
- **Do** Animationen nur über `transform` und `opacity`, Auftritte mit `animation-fill-mode: backwards`, damit Hover danach gleitet.
- **Do** reduzierte Bewegung nicht pro Komponente lösen: `prefers-reduced-motion` und die Einstellung „ohne Animationen“ (`html.no-motion`) setzen in `src/app.css` alle Dauern auf 1 ms, die Endzustände bleiben. Nur Zustände, die ohne Animation anders aussehen müssen (z. B. die Denk-Punkte), bekommen eine eigene Regel. `npm run smoke` prüft Startseite und Partie in beiden Modi.
- **Do** Farben über Tokens aus `src/app.css`.

### Don't:
- **Don't** Casino- oder Gacha-Effekte: kein Neon, kein Glitzer, keine Lootbox-Animationen.
- **Don't** graues, steriles Turnier-Portal-Design.
- **Don't** Farbe als Schmuck: Was nicht gewählt, bereit oder gespielt ist, bleibt Papier und Tinte.
- **Don't** Streifen an nur einer Seite eines abgerundeten Kastens, Karten in Karten, feste Millisekunden in `transition` oder `animation`.
