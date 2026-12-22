# Bauplan Phase 4 (Stil B, Gate C erteilt)

Quellen: `design/IA.md` (Entscheidungen), `design/explore/prototyp-b.html` und `stil-b.html` (Optik, Maße, Tokens), `design/explore/shots/prototyp-*`, `docs/PROMPT-AUSBAU.md` Phase 4 (Fertig-Kriterien). Der Prototyp ist Maßstab für Optik, nicht Code: Werte und Texte kommen aus `src/`, Kartentexte aus `chess.ts`.

## Grundregeln für jeden Schritt
- Jeder Schritt ist ein eigener, einzeln live gehender Commit-Block auf `main`, danach funktioniert die ganze App (kein halber Umbau, keine toten Links, keine Platzhaltertexte). Vorher `git pull`.
- Prüfbefehle vor dem Push, jeweils mit Ausgabe: `npx tsc --noEmit -p .`, `npm test` (bei Abbruch jede Testdatei einzeln), `npm run build`.
- Browser (`npx vite preview`), je Schritt Screenshot bei 1440×900 und 375×812, Online-Ablauf mit zwei Tabs `?net=local`, `onlineEnabled` an und aus. Kein horizontales Scrollen (auch 360 px). `prefers-reduced-motion` geprüft.
- Alle neuen Texte in `src/lib/i18n.ts` (DE und EN, korrekte Umlaute), `tests/i18n.test.ts` bleibt grün. Keine Zahlenstände in Kommentaren oder Doku.
- Netz bleibt fremd: Karten nur über `sanitizeLoadout()`/`play()`. `chess.ts` wird nicht angefasst (keine Regel- oder Kartenänderung).
- Am Ende jedes Schritts in `design/STATE.md` abhaken.

## Schritt 1: Tokens und Schriften Stil B global
Ziel: gesamte App im Stil B (Farben, Schriften, Radien, Bewegung), ohne Layoutänderung.
- Dateien: `src/app.css` (Tokens aus `:root` des Prototyps: `--table --panel --panel-2 --line --ink --muted --evo --hero --champ --ok --ease --display --ui --mono`; bestehende Variablen bleiben als Alias, damit nichts bricht; Brett-Themes `data-board` unverändert), `package.json`, `src/sw.js` (Cache-Liste prüfen).
- Schriften selbst hosten (kein Google-CDN wie im Prototyp, wegen Offline/PWA, Datenschutz, späterer CSP): `@fontsource/young-serif`, `@fontsource-variable/schibsted-grotesk`, `@fontsource-variable/jetbrains-mono` (alle OFL, in Gate A erlaubt), nur latin-Schnitte. Alte Pakete (IBM Plex Sans, Source Serif 4) entfernen, wenn nichts mehr auf sie verweist (`grep`).
- Akzeptanz: Überschriften Young Serif, Fließtext Schibsted Grotesk, Zahlen/Uhr JetBrains Mono (`tnum`); alle Bildschirme lesbar, Kontrast Text/Hintergrund ≥ 4,5:1 (Gold auf Dunkelviolett gemessen); Bundle-Zuwachs der Schriften notiert, keine Anfrage an fonts.googleapis.com (Network-Tab).
- Browser: Start, Bot-Setup, Partie, Rätsel, Kampagne, Rangliste, Regeln-Drawer je 1440×900 und 375×812.

## Schritt 2: Navigation und neue Routen
Ziel: Kopf-Navigation (Desktop), Tab-Leiste (Mobil), Routen `#learn`, `#settings`, `#online`. Inhalt der neuen Seiten schlicht, aber vollständig (Seiten in Schritt 6 ausgebaut).
- Dateien: `src/lib/route.ts` (`PAGES` um `learn`, `settings`, `online`; `MenuPage` erweitern), `src/lib/session.svelte.ts` (`Screen` um `'learn' | 'settings' | 'online'`), `src/App.svelte` (`MENU_PAGES`, Rendern, `showRoute`), `src/screens/Header.svelte` (Umbau), neu `src/screens/TabBar.svelte`, `Online.svelte` (Zwischenseite), `Settings.svelte`, `Learn.svelte` (vorläufig: Liste Kartenkurs, Kampagne, Rätsel mit Status), `src/screens/Home.svelte` (Pillen-Reihe raus, Eintrag "Online" geht nach `#online`; Kampagnen-Kachel entfällt), `tests/route.test.ts`.
- Header: Logo | Spielen | Rätsel | Lernen | Rangliste (nur `onlineEnabled`) | ... | Ton | Einstellungen (Dropdown) | Regeln | Konto (nur `onlineEnabled`). Gruppen als Buttons mit `aria-expanded`, Klick öffnet, Esc schließt, Pfeiltasten, Fokus-Rückgabe, `nav`-Landmark, `aria-current="page"`, Gruppenfarbe als dezenter Strich. Mobil: oben Logo und Konto, unten Tab-Leiste (Link-Liste in `nav`, ≥ 44 px, Safe-Area): Spielen, Rätsel, Lernen, Mehr (Mehr = Rangliste, Einstellungen, Regeln, Konto, Impressum, Datenschutz). In Partie, Lobby, Abwechselnd wählen, Kartenwahl, Übergabe Kopf-Menü und Tab-Leiste ausgeblendet (wie heute für den Status).
- `#online`: "Raum erstellen" ruft erst beim Klick `openRoom(newRoomCode(), true)`; "Code eingeben" = beschriftetes Feld, `parseRoom`, `openRoom(code, false)`; Fehlerzeile bei ungültigem Code. Nur Menüpunkt "Online" der Navigation führt dorthin, `#room=` unverändert.
- Einstellungen: Ton, Brett-Theme, Figurensatz, Sprache als beschriftete Auswahlfelder (bestehende `prefs`-Setter), Bewegung/Vibration/Figurinen/Kartentext als Schalter. Desktop Dropdown, Mobil Seite `#settings`, gleiche Komponente.
- Akzeptanz: Zurück im Browser geht eine Ebene hoch, nie in eine Schleife; `#play` ohne Partie fällt auf Start; alte Links (`#bot`, `#puzzles/daily` usw.) funktionieren; mitten in der Partie gilt die vorhandene Rückfrage. Router-Tests ergänzt (`#learn`, `#settings`, `#online`, Rundlauf parse/format). Tastatur komplett bedienbar. Ohne `onlineEnabled` keine Lücke, kein totes Ziel.
- Browser: Menü offen/zu, Tab-Leiste, `#online` mit zwei Tabs `?net=local` (Raum erstellen im Tab 1, Code eingeben im Tab 2).

## Schritt 3: Startseite neu und wiederkehrend, Schnellstart, Standardauswahl
Ziel: frischer Browser, Bot klicken, "Partie starten" = zwei Klicks.
- Dateien: `src/screens/Home.svelte` (Umbau), neu `src/lib/store.ts`-Äquivalent nur falls nötig: `lastBot` und Name über `src/lib/storage.ts` (`readText/writeText`), `src/lib/session.svelte.ts` (`botId` aus `s27:lastBot`, gegen `BOTS` validiert), `src/App.svelte` (`s27:lastBot` schreiben), `src/lib/play.svelte.ts` (neue `quickStartBot()`), `src/Picker.svelte` (für "Ändern" wiederverwenden), `src/screens/BotSetup.svelte` bleibt als "Weitere Optionen" (`#bot`: Farbe, Format, Bedenkzeit).
- Verhalten: Hero-Fächer (dekorativ, `overflow-x: clip`), H1, Bot-Raster 3×2 (`BotPortrait`), Namensfeld, goldener "Partie starten". Karten-Zeile "Deine Karten (Standardauswahl)" mit "Ändern" (klappt `Picker` inline auf, schreibt `app.loadout`). Schnellstart = `botFormat 'free'` mit `sanitizeLoadout(app.loadout)` und `rollMirrorLoadout` für den Bot, Farbe Weiß, ohne Bedenkzeit; Start geht nicht mehr über `BotSetup`. Offen zu prüfen beim Bau: Der heutige Bot-Standard ist `mirror` (Spiegelpartie, `app.mirrorLoadout`), Schnellstart soll laut Entscheidung 1 die Standardauswahl nutzen. Wenn die Prüfung etwas anderes zeigt, hier korrigieren, nicht stillschweigend abweichen.
- Wiederkehrend (Flag `s27:onboarding` mit `done`/`skipped`, vor Schritt 4 reicht "hat `s27:name` oder gespielte Partie/Rätsel"): zuletzt gewählter Bot und Name vorgewählt; Zeile "Weiterspielen" mit höchstens drei Kurzkarten (Tagesrätsel wenn heute offen mit Serie, nächstes Kampagnenkapitel, Revanche gegen zuletzt gespielten Bot), nur aus vorhandenen Daten, gibt es nichts, entfällt die Zeile. Lesen über den Fortschritts-Selektor (Schritt 6 liefert die endgültige Fassung; hier eine kleine `src/lib/progress.ts` mit `tutorialDone()`, `puzzlesDone()`, `campaignDone()`, `dailyOpen()`, die Schritt 6 erweitert, nicht ersetzt).
- Akzeptanz: Zwei-Klick-Test im frischen Profil (Privatfenster, leerer Speicher) gemessen und im Screenshot belegt; Einladungslinks (`#room=`, `#replay=`) umgehen die Startseite wie bisher; `lastBot` mit ungültigem Wert fällt auf Standard; Datenschutztext erwähnt lokale Speicherung (sonst ergänzen).
- Browser: neu und wiederkehrend, Karten ändern, 360 px ohne horizontales Scrollen.

## Schritt 4: Einführungs-Hub, Stärkefrage, Speicherschlüssel
- Dateien: neu `src/lib/onboarding.svelte.ts` (Zustand, Lesen/Schreiben, Validierung), `src/screens/OnboardingHub.svelte` (in `Home.svelte` eingebunden), `src/screens/Learn.svelte` ("Einführung wiederholen"), `src/lib/play.svelte.ts` (`finishGame` meldet Schritt "game"), `src/screens/Campaign.svelte` bzw. `startCampaign` (Kapitel 1 gestartet = Schritt "campaign"), Tests `tests/features.test.ts` oder neu `tests/onboarding.test.ts` (node:assert, ohne Framework).
- Speicher `s27:onboarding` = `{ v:1, level: "neu"|"regeln"|"erfahren"|null, steps: { basics, tutorial, game, campaign }, skipped, done }`. Der Grundkurs bekommt einen eigenen Schritt (`basics`), Hub zeigt dann "n von 5"; Schlüssel `v` bleibt 1, da vor dem ersten Release. Parse-Fehler, falsche Version, gesperrter Speicher = "neu", alles läuft ohne Flag. Werte sind fremde Eingaben und werden validiert (Muster `sanitizeProgress`). `s27:lastBot`, `s27:name` (existiert schon, nicht duplizieren).
- Hub: "Neu hier? In ein paar Schritten startklar", Fortschritt als Text ("0 von 5"), "Los geht's", immer sichtbares "Überspringen"; Bot-Raster bleibt voll bedienbar, nichts gesperrt. Abgebrochen: kompakt mit "Weiter bei Schritt n". Fertig: "Fertig. Rätsel und Online findest du in den Menügruppen." Schritte: 1 Spielstärke (drei Antworten, wirkt nur als Vorauswahl: neu = Pip, Regeln = Ludo, regelmäßig = Kasimir oder Nova; Empfehlungen: neu = Grundkurs und Kartenkurs, Regeln = Kartenkurs, regelmäßig = optional), 2 Grundkurs (nur sichtbar/empfohlen bei "neu", sonst überspringbar), 3 Kartenkurs, 4 erste Bot-Partie (erledigt, wenn die Partie endet oder aufgegeben wird), 5 Kampagne Kapitel 1.
- Akzeptanz: Reihenfolge frei; Neuladen mitten drin stellt den Stand wieder her; kaputter oder fremder Speicherwert crasht nicht; `#room=`/`#replay=` überspringen alles; "Einführung wiederholen" setzt zurück.
- Browser: frisches Profil durchspielen, Hub kompakt nach Abbruch, Privatmodus (Speicher gesperrt).

## Schritt 5: Partie-Layout
Ziel: Spielerleisten am Brett, Karten als Chips, Bottom-Sheet mobil, Spiegelpartie jede Karte einmal.
- Dateien: `src/Game.svelte` (Layout, 28 KB, nur Anordnung ändern, Logik nicht), `src/PlayerStrip.svelte` (Porträt via `BotPortrait`, Name, Wertung, geschlagene Figuren, Materialvorteil, Uhr, "Du bist am Zug"/Nachdenken), `src/CardRail.svelte` (Chips mit Ladung und Bereitschaft statt großer Kartenreihe; Details bei Hover/Fokus, mobil Bottom-Sheet), `src/screens/Play.svelte`, `src/app.css`/Tokens, ggf. neu `src/lib/BottomSheet.svelte`.
- Chips: Farbe je Slot (`--evo/--hero/--champ`), Ladung als Segmente, Bereitschaft als Zustand (Text plus Form, nicht nur Farbe). Spiegelpartie (`format==='mirror'`): beide Seiten haben dieselben Karten, also jede Karte nur einmal zeigen (ein Chip-Satz mit Hinweis "beide Seiten"); sonst je Seite eigener Satz. Fähigkeiten (Held, Champion) ohne Scrollen erreichbar, Brett mobil volle Breite, Kopfzeile einzeilig. Bestehende Funktionen bleiben: Premove, Rückblick, Analyse, Emotes, Remis-Angebot, Verlassen-Rückfrage, `spot`-Hervorhebung.
- Bottom-Sheet: Fokusfalle, Esc, `aria-modal`, Tastatur; schließt per Tippen außerhalb. Hover-Details nur Zusatz, nie einziger Zugang.
- Akzeptanz: Spielerleisten direkt über und unter dem Brett (auch gedreht), Brett 375 px ohne Scrollen bis zur Fähigkeit; Tests (`tests/ui.test.ts` für Hilfsfunktionen) grün; Bot-, Lokal-, Online- (zwei Tabs), Replay- und Rätselpartie visuell unversehrt, `no-motion` und `prefers-reduced-motion` ohne Animation.
- Browser: Bot-Partie bis zur ersten Fähigkeit und bis zum Ergebnis, Spiegel- und freie Partie, Gegnerkarte antippen (Sheet), Uhr, 1440×900 und 375×812.

## Schritt 6: Lernen-Seite mit Grundkurs, Kartenkurs, Kampagne
- Dateien: `src/screens/Learn.svelte` (Ausbau), `src/lib/progress.ts` (Selektor, siehe unten), `src/lib/basics.ts` (Inhalt, parallel gebaut), `src/PuzzleView.svelte` (Modus `basics`), `src/lib/route.ts` (`PuzzleMode` + `'basics'`), `src/lib/i18n.ts`, `tests/route.test.ts`, `tests/puzzles.test.ts` oder neu `tests/basics.test.ts`.
- Seite: Liste in Pfadreihenfolge: Grundkurs (n/N Aufgaben), Kartenkurs (n/N), Kampagne (x/8, `CHAPTERS`), Rätsel (x/20, Verweis auf die Gruppe Rätsel), darunter "Regeln" (öffnet `RulesDrawer`) und "Einführung wiederholen". Nächster offener Punkt hervorgehoben mit Badge "Empfohlen"/"Nächster Schritt", alles direkt anwählbar. Mobil einspaltige große Zeilen.
- Fortschritts-Selektor (`src/lib/progress.ts`): genau eine Zählweise für Menü-Badges, Lernen-Seite, Weiterspielen-Zeile, Hub. `learnProgress()` liefert `{ basics:{done,total}, tutorial:{done,total}, campaign:{done,total}, puzzles:{done,total}, next: 'basics'|'tutorial'|'campaign'|'puzzles'|null }`. Liest nur bestehende Stände (`s27:puzzles`, `s27:campaign`, `s27:basics`) und dupliziert nichts; Kartenkurs-Liste nicht neu ableiten, sondern die Ableitung aus `PuzzleView` (`tutorialList`) nach `puzzles.ts` verschieben und beide nutzen sie.
- Akzeptanz: Zählungen auf Lernen-Seite, Menü-Badge und Hub stimmen überein (Test auf `learnProgress`); alte Routen (`#puzzles/tutorial`, `#campaign`) funktionieren weiter; Kampagne ist nirgends sonst auf der Startseite verlinkt.
- Browser: frisches Profil, nach einer gelösten Grundkurs-Aufgabe und einem Kapitel Zählung prüfen.

### Grundkurs: Schnittstelle (`src/lib/basics.ts`, parallel gebaut)
Prinzip: keine neue Aufgabenmechanik, sondern dieselbe wie bei Rätseln. Eine Grundkurs-Aufgabe IST ein `Puzzle` (`src/lib/puzzles.ts`: `setup` mit Figuren und `loadout` ohne Karten, `steps[].accept` erlaubte Züge, optional `reply`, `prompt`/`hint`/`success` als `LocalizedText`, `generic: true` blendet die Kartenbox aus).
```ts
import type { LocalizedText, Puzzle } from './puzzles.ts';

export type BasicsId =
  | 'pieces' | 'capture' | 'check' | 'mate' | 'castle' | 'enpassant' | 'promotion' | 'stalemate';

export interface BasicsLesson {
  id: BasicsId;
  title: LocalizedText;
  /** Kurze Erklärung vor den Aufgaben (2 bis 4 Sätze, einfache Sprache, keine Kartentexte). */
  intro: LocalizedText;
  /** Interaktive Aufgaben; ids global eindeutig, Präfix 'b-<lesson>-<n>'. */
  tasks: readonly Puzzle[];
}

export const BASICS: readonly BasicsLesson[];      // Reihenfolge = Kursreihenfolge
export const BASICS_TASKS: readonly Puzzle[];       // flach, für Zählung und Lookup
export const BASICS_KEY = 's27:basics';             // string[] gelöster Aufgaben-ids, beim Lesen gegen BASICS_TASKS validiert
```
Inhalt: Lektion `pieces` (je Figur: Bauer, Turm, Läufer, Springer, Dame, König, eine Aufgabe "ziehe auf das markierte Feld"), `capture`, `check` (Schach erkennen und abwehren), `mate` (Matt in 1), `castle`, `enpassant`, `promotion`, `stalemate` (Patt vermeiden: Zug wählen, der nicht patt setzt). Nur Standardschach, `loadout` leer, keine Karten. Jede Aufgabe hat mindestens einen Eintrag in `accept`; der Gegner-`reply` nur wo nötig.
Einbindung:
- `PuzzleView.svelte` bekommt `mode='basics'` (neben `all|tutorial|daily|rush`, Route `#puzzles/basics`, `MODES` in `route.ts`). Liste = `BASICS_TASKS`; vor der ersten Aufgabe jeder Lektion zeigt die vorhandene Intro-Karte (`intro`-Zustand wie beim Kartenkurs) `lesson.intro`. Gespeichert wird in `BASICS_KEY`, nicht in `s27:puzzles`; dadurch bleiben "x/20 Rätsel", `readPuzzleCount`, `PUZZLE_IDS` und `tests/puzzles.test.ts` unverändert. Dafür wird der Speicherschlüssel in `PuzzleView` je Modus gewählt (`const STORAGE_KEY = mode === 'basics' ? BASICS_KEY : 's27:puzzles'`) und `VALID_IDS` entsprechend.
- Lernen-Seite und Hub lesen `BASICS_TASKS.length` und `BASICS_KEY` nur über `learnProgress()`. Einstieg "Grundkurs" ruft `app.puzzleMode = 'basics'; app.screen = 'puzzles'`.
- Tests (`tests/basics.test.ts`, node:assert): ids eindeutig und ohne Überschneidung mit `PUZZLES`; jede Aufgabe: `buildPuzzleState(setup)` ok, jeder `accept`-Zug ist in `legalActions` enthalten, `reply` legal nach dem akzeptierten Zug; jede `BasicsId` hat ≥ 1 Aufgabe; DE und EN gefüllt und ohne Ersatzumlaute.
- Bis zur Fertigstellung des Inhalts (vor Schritt 6 nicht nötig): Schritt 6 wird nicht ausgeliefert, solange `basics.ts` nicht alle acht Lektionen enthält (kein halber Kurs live).

## Schritt 7: Feinschliff Accessibility und übrige Bildschirme auf Tokens
- Dateien: restliche `src/screens/*.svelte` (LocalSetup, BotSetup, Lobby, Queue, Leaderboard, Campaign, Abwechselnd wählen, Handoff, Pick), `src/AccountPanel.svelte`, `src/RulesDrawer.svelte`, `src/PuzzleView.svelte`, `src/Analysis.svelte`, `src/app.css`, `index.html` (Landmarks, `lang`, Meta).
- Inhalt: harte Farb- und Radiuswerte durch Tokens ersetzen, Fokusringe sichtbar (gold, ≥ 3:1), Touch-Ziele ≥ 44 px, Formularfelder mit Label, Statuswechsel per `aria-live`, Dialoge mit Fokusfalle, Überschriftenhierarchie, Farbe nie allein.
- Akzeptanz (messen, nicht schätzen): Lighthouse Accessibility ≥ 95 für Start, Lernen, Rätsel, Partie, Einstellungen (Desktop und Mobil-Emulation, Ergebnisse im Screenshot oder Log); Kontrast Gold auf Dunkelviolett ≥ 4,5:1; 360 px ohne horizontales Scrollen; `prefers-reduced-motion`; `onlineEnabled` an und aus; nur Tastatur durchspielen (Start bis Partie).
- Danach: `superpowers:verification-before-completion`, `code-review`, `design/STATE.md` auf "Gate D" setzen, `HANDOFF.md` und `STAND.md` aktualisieren (ohne Zahlen, die veralten).

## Abhängigkeiten und Parallelität
1 → 2 → 3 → 4 → 5 → 6 → 7 in dieser Reihenfolge. Schritt 5 hängt nur an 1 und kann bei Bedarf vor 3 laufen. `basics.ts` ist unabhängig und kann ab sofort entstehen (nur `puzzles.ts`-Typen als Vorbedingung); verbunden wird er in Schritt 6, Hub-Schritt `basics` in Schritt 4 zählt bis dahin `0 von 0` nicht, sondern wird erst eingeblendet, wenn `BASICS_TASKS` existiert (sonst Hub mit vier Schritten, Anzeige folgt `learnProgress()`).

## Risiken
- `Game.svelte` ist groß und eng mit Board/CardRail verzahnt: Schritt 5 nur Anordnung, Logik nicht anfassen, Online- und Replay-Pfad mitprüfen.
- Neue Schriften erhöhen das Startgewicht und den Offline-Cache: Schnitte begrenzen, in Schritt 1 messen.
- Nutzerwunsch "zwei Klicks" und der heutige Bot-Standard `mirror` (Schritt 3) sind noch gegeneinander abzugleichen.
