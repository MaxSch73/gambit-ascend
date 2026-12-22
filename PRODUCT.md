# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Schachspieler, die die Regeln schon können und Lust auf Varianten haben (das Publikum von r/AnarchyChess und ähnlichen Orten). Sie spielen zu zweit an einem Gerät, gegen den Computer oder online gegen Freunde per Link. Neulinge kommen über Einführung, Grundkurs und Kartenkurs hinein, sind aber nicht die Hauptzielgruppe.

Gespielt wird auf Handy und Desktop gleichermaßen, beides muss voll funktionieren (installierbar als PWA).

## Product Purpose

Normales Schach auf dem normalen Brett, nur dass jeder vor der Partie wenige Karten wählt: eine Evolution (passiv, die Figur sammelt Ladung durch ihre Züge), einen Helden (Fähigkeit einmal pro Partie) und einen Champion (König oder Dame, Fähigkeit mit Abklingzeit und Nachteil). Erfolg heißt: Partien fühlen sich wie Schach an, die Karten bringen neue Ideen, und keine Kartenwahl gewinnt von allein.

## Positioning

Kompetitives, faires 1-gegen-1-Schach mit Karten, die beide Seiten sehen und die ausbalanciert sind. Andere Varianten geben Zauber dem Spieler (Spell Chess), legen Fähigkeiten fest (Ohm's Chess) oder sind Einzelspieler-Runs (Roguelikes). Hintergrund in `Konzept.md`, Balance-Belege in `docs/balance/`.

## Operating Context

- Spielformate: Spiegelpartie (Standard), Abwechselnd wählen (mit Sperre), Freie Wahl (verdeckt), Chess960 als Option. Gewertete Partien und Rangliste sind gebaut, aber pausiert (Schalter: `src/lib/rankedOpen.ts`).
- Online: Link teilen, der andere öffnet ihn; Zuschauer per `#watch=`-Link. Replay-Link und PGN-Export nach der Partie, Analyse mit Wendepunkten.
- Lernen: Grundkurs, Kartenkurs, Kampagne, Rätsel (auch Tagesrätsel und Puzzle Rush), Erfolge.
- Sprachen: Deutsch und Englisch (`src/lib/i18n.ts`).

## Capabilities and Constraints

- Statisch auf GitHub Pages, online P2P über WebRTC; kein eigener Spielserver. Supabase trägt Konten, gewertete Partien und Zähler.
- Spiellogik deterministisch, beide Seiten rechnen dieselbe Partie; Netz-Eingaben werden immer geprüft.
- Kein Zufall während der Partie. Zufall nur vor dem Start (Karten würfeln, Chess960-Aufstellung).
- Keine Käufe mit Spielwirkung, keine Packs oder Credits, keine Werbung. Erfolge und die Tagesrätsel-Serie (`src/lib/achievements.ts`, `src/lib/progress.ts`) sind rein lokal und haben keine Spielwirkung.
- Kartenwerte und Kurzsätze stehen in `src/core/chess.ts`, die vollen Kartenregeln in `src/lib/i18n.ts`; deren Zahlen kommen aus den Kartenwerten.

## Brand Commitments

Name „Gambit Ascend“ (bis Dezember 2026 „Schach 2027“). Kartenbegriffe: Evolution, Held, Champion. Figurensets mit eigener Lizenz (cburnett, merida, chessnut, siehe README).

## Evidence on Hand

Echte Balance-Berichte (`docs/balance/`), Live-Version unter https://maxsch73.github.io/gambit-ascend/. Keine Nutzerstimmen, keine Nutzerzahlen, keine Presse: nichts davon erfinden.

## Product Principles

1. Es bleibt Schach: Karten erweitern Figuren, sie ersetzen keine Regeln.
2. Fair vor spektakulär: beide sehen alles, keine Fähigkeit darf allein entscheiden.
3. Können statt Glück und statt Geld.
4. Sofort spielbar: Link öffnen und los, ohne Konto (außer für gewertete Partien), ohne Installation.

## Accessibility & Inclusion

Bedienbar mit Tastatur und Touch, `prefers-reduced-motion` und eine eigene Einstellung ohne Animationen werden respektiert, Mindestgröße der Bedienelemente 44 px.
