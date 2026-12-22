# Befundregister Oberfläche (Audit und Kritik)

Stand 13.12.2026. Geprüft: alle Bildschirme aus `src/screens/` samt Partie (`src/Game.svelte`), Rätsel (`src/PuzzleView.svelte`), Draft, Auswahl, Ergebnisdialog, Lobby und Zuschauen, je bei 375×812 (Touch) und 1440×900. Werkzeuge: `impeccable detect` (Quelltext und URL), ein Playwright-Scan (Überlauf, Zielgrößen, Namen im Accessibility-Baum, Textkontrast, Überschriften) und Sichtprüfung der Screenshots. Nicht geprüft: `Stats.svelte` (nur für Admins sichtbar, braucht ein Admin-Konto) und die Warteschlange mit Konto (nur Code gelesen).

Ältere Berichte liegen in `.impeccable/audit/` und `.impeccable/critique/` (nicht im Repo). Was dort noch offen war, steht unten mit der alten Nummer (z. B. „Home F12“).

Status: **behoben** (mit Ort der Änderung) oder **abgelehnt** (mit Begründung). Offenes steht am Ende des jeweiligen Abschnitts; ein neuer Befund kommt mit Nummer hierher.

## Technisches Audit

| # | P | Befund | Status |
|---|---|---|---|
| A1 | P2 | Kampagne: Texte gesperrter Kapitel haben 3,3:1 Kontrast (WCAG 1.4.3). | **behoben**: gedämpft über `--muted` statt Deckkraft (`Campaign.svelte`), jetzt über 7:1. |
| A2 | P2 | Partie und Rätsel nutzen eine eigene eckige Knopffamilie mit 30–36 px Höhe; auf dem Handy unter 44 px (Kritik F4/F10, Architektur-Kandidat 4). | **behoben**: `.btn` in `Game.svelte`/`PuzzleView.svelte` als Pille wie `.btn-ghost`, Hauptaktion in Kartengold wie `.btn-primary`, 44 px auf Touch (außer sehr flachem Querformat). |
| A3 | P2 | Radiogruppen (`role="radio"`) ohne Pfeiltasten und mit einem Tab-Stopp je Knopf: Startseite, Lobby, Ranked, Bot, Zu zweit, Startstellung, Kartenwahl (Home F6, Architektur-Kandidat 3). | **behoben**: `src/lib/roving.ts`, einmal in `App.svelte` installiert, gilt für jede `radiogroup`/`tablist` (auch Kartenwahl und Draft-Reiter). Test `tests/roving.test.ts`. |
| A4 | P2 | Ranked: Suchstatus wird nicht angesagt, der Suchknopf ist Status und Abbruch zugleich und ändert jede Sekunde seinen Namen. | **behoben**: eigene Statuszeile mit `role="status"` (Sekunden nicht angesagt), getrennter Knopf „Abbrechen“ (`Queue.svelte`). |
| A5 | P2 | Ranked: Fehler der Warteschlange erscheinen als rohe technische Meldung (`e.message`). | **behoben**: `app.queueErr` ist ein Textschlüssel aus `accountErrorKey` (`ranked.svelte.ts`), nie die Rohmeldung. |
| A6 | P3 | „Online-Wertung 1500“ bzw. „Deine Bot-Wertung“ stehen ganz in Mono und brechen mitten im Label um. | **behoben**: Wertung in eigener Zeile, Mono nur um die Zahl (`BotSetup.svelte`, `Queue.svelte`). |
| A7 | P3 | Kleine Ziele auf Touch: „Ändern“ 40 px, Rechtslinks 32 px, Logo 39 px, Kopf-Symbolknöpfe 30 px breit, Linkfelder der Lobby 36 px. | **behoben** für „Ändern“, Rechtslinks, Logo, Linkfelder der Lobby, Einstellungs-Pillen (44 px auf Touch). **Abgelehnt** für die Kopf-Symbolknöpfe unter 420 px (30×44): sie erfüllen WCAG 2.5.8 über den Abstand, breiter schneidet „Regeln“ bei 375 px wieder ab (früherer P1). Checkboxen der Einstellungen: die ganze Zeile ist das Label und damit das Ziel. |
| A8 | P3 | Schriftgrößen neben der Skala aus DESIGN.md (14, 14,5, 15, 17, 20, 22, 26 px; Detektor: 120 Hinweise). | **teils behoben**: 14 px als Stufe „Small“ in DESIGN.md (war mit 49 Stellen faktisch die Nebentext-Stufe), Überschriften auf die Skala (Ergebnis, Lernen, Rush, Rechtsseiten). **Abgelehnt** für 13,5/14,5/15 px in dichten Kartentexten und Brett-Chips sowie die Schließen-Zeichen (×) mit 22/26 px und das Logo: Angleichen verschiebt Umbrüche in vielen Bildschirmen ohne Nutzen für Lesbarkeit; das ×-Zeichen ist ein Symbol, kein Text. H1 mobil bleibt 22 px, damit Bot, Zeit und Start ohne Scrollen sichtbar sind (Smoke-Test). |
| A9 | P3 | Radien 2–4 px an Brett-Abzeichen, Badges und Tastenkappen neben der Radius-Skala. | **abgelehnt**: 2–4 px an Abzeichen von 10–16 px Größe und Tastenkappen; `--r-s` (6 px) würde sie zu Kreisen machen. |
| A10 | – | Detektor-Warnungen `design-system-font` (Ersatzschriften mit Maßanpassung in `app.css`) und `dark-glow` (Fokusringe). | **abgelehnt (Fehlalarm)**: Die Ersatzschriften sind die maßgleichen Fallbacks der drei DESIGN.md-Schriften; `dark-glow` kommt von Fokusringen. |
| A11 | – | Detektor-Hinweis `design-system-color`: Schwarz mit Deckkraft (`rgb(0 0 0 / .5–.55)`) als Schatten der schwebenden Ergebniskarte (`Play.svelte`), des Bottom-Sheets und als Abdunklung hinter Seitenleisten. | **abgelehnt**: Abdunklung und Schlagschatten schwebender Ebenen sind keine Palettenfarbe; DESIGN.md erlaubt den weichen Schatten für Aufklappendes, die Ergebniskarte schwebt wie ein Menü über dem Brett. Nachprüfung 13.12.2026 nach dem Architektur-Umbau: `impeccable detect` auf `Play.svelte` und `Game.svelte` ohne Anti-Patterns, übrige Hinweise sind A8/A9. |

## Kritik (UX)

| # | P | Befund | Status |
|---|---|---|---|
| K1 | P2 | Startseite: zweite Zeile der H1 beginnt mit Komma („, Helden“), Desktop und Handy (Home F3). | **behoben**: Satzzeichen mit dem Wort in `nowrap` (`Home.svelte`). |
| K2 | P2 | Startseite: zwei goldene Hauptknöpfe, „Partie starten“ und „Los geht's“ der Einführung (Home F2). | **behoben**: Einführung nutzt `.btn-ghost`. |
| K3 | P2 | Einführung: „Los geht's“ setzt bei Schritt 1 nur den Fokus auf die Auswahl darunter (Home F16). | **behoben**: „Weiter“ erscheint erst ab Schritt 2; bei Schritt 1 stehen die Antworten direkt da. |
| K4 | P2 | Gegen den Computer: Untertitel endet ohne Punkt und klebt an „Deine Bot-Wertung: 1200?“; das Fragezeichen (vorläufig) ist nicht erklärt. | **behoben**: Satz und Wertung getrennt, vorläufige Wertung mit Klartext „(vorläufig, nach wenigen Partien)“. |
| K5 | P2 | Draft: Trennpunkt nach dem Namen bleibt am Zeilenende stehen („Weiß ·“), wenn die Aufforderung umbricht. | **behoben**: Doppelpunkt am Namen statt freistehendem Trennpunkt (`DraftBoard.svelte`). |
| K6 | P2 | Lobby mobil: klebende Aktionsleiste mit drei Knöpfen ist rund 150 px hoch und verdeckt die Einstellungen. | **behoben**: mobil enthält die Leiste nur das Startpaar, „Verlassen“ steht darunter (`Lobby.svelte`). |
| K7 | P2 | Ergebnisdialog: zwei Feedback-Knöpfe („Feedback geben“, „Feedback per E-Mail“) neben vier Aktionen. | **behoben**: Feedback als eine ruhige Textzeile mit zwei Links (`FeedbackLink.svelte`). |
| K8 | P3 | Ergebnisdialog mobil: Kartentabelle bricht „Bollwerk: nicht genutzt“ auf drei Zeilen um. | **behoben**: Tabelle ohne Mono-Schrift, nur Ziffern tabellarisch; „Bollwerk: nicht genutzt“ passt in zwei Zeilen. |
| K9 | P3 | „1 Ladungen“ in Kartenwahl und Draft (Home F23). | **behoben**: Singular in `evoMetaText`/`evoProgressText`, Test in `tests/i18n.test.ts`. |
| K10 | P3 | Startknopf pulsiert nach dem Auftritt zweimal (Home F21). | **behoben**: Puls entfernt. |
| K11 | P3 | „Weitere Optionen: Farbe, Format, Bedenkzeit“ nennt die Bedenkzeit, die direkt darüber schon wählbar ist (Home F12). | **behoben**: „Farbe, Format, Startstellung“. |
| K12 | P3 | Bot-Wahl der Startseite zeigt die Zahl ohne „Elo“ (Home F9). | **behoben**: „200 Elo“. |
| K13 | P3 | Rechtszeile mobil: „· Impressum“ steht allein in der Zeile (Home F20). | **behoben**: beide Links in einem `nowrap`. |
| K14 | P3 | Seiten mit Tab-Leiste, deren klebende Aktionsleiste nur „Zurück“ enthält (Kampagne, Online, Rangliste, Ranked ohne Konto): doppelte Navigation, kostet auf dem Handy 60 px. | **behoben**: Aktionsleiste mit nur einem Knopf klebt nicht mehr (`app.css`, `.page-actions:has(> :only-child)`). |
| K15 | P3 | Draft: Spielerzeilen nennen die Farbe zweimal („Weiß … Weiß“). | **abgelehnt**: Links steht der Spielername, rechts die Farbe. Lokal heißen die Spieler nach ihrer Farbe, online stehen dort echte Namen; eine Sonderregel für den lokalen Fall lohnt nicht. |
| K16 | P2 | Revanche-Kachel startet dasselbe wie „Partie starten“, wenn der letzte Bot schon gewählt ist (Home F5). | **abgelehnt**: Die Kachel setzt den zuletzt gespielten Bot und startet; sie ist eine Abkürzung für Wiederkehrende, die inzwischen einen anderen Bot gewählt haben. Doppelt ist sie nur im Sonderfall „gleicher Bot schon gewählt“. |
| K17 | P2 | Fokusring und Auswahl beide in Gold (Home F7). | **abgelehnt**: Fokus ist ein Ring mit Abstand in `--evo-hi`, Auswahl ein Rand in `--evo`; verschiedene Form. Mit der Roving-Tastatur fallen Fokus und Auswahl in Radiogruppen ohnehin zusammen (wie bei nativen Radios). |
| K18 | P3 | Einführungsschritte mobil nicht antippbar (Home F17). | **abgelehnt**: Die Schritte zeigen Fortschritt, „Weiter“ führt immer zum nächsten offenen Schritt; alle Ziele sind zusätzlich unter Lernen verlinkt. |
| K19 | P2 | Einführung dominiert das Erstbild, Niveauwahl setzt den Bot (Home F18/F24). | **abgelehnt**: Produktentscheidung. Die Einführung erscheint nur bis zum Überspringen bzw. Abschluss, auf dem Handy unter dem Start; die Niveauwahl ist eine sichtbare Vorauswahl des Bots (Kommentar in `OnboardingHub.svelte`). |
| K20 | P3 | Weiterspielen-Kacheln nennen Status statt Aktion (Home F19). | **abgelehnt**: „Tagesrätsel – Heute noch offen“ und „Revanche – Gegen Kasimir“ sind als Kachel eindeutig antippbar; längere Aktionstexte sprengen die Kacheln auf dem Handy. |
| K21 | P3 | H1 für Wiederkehrende unverändert (Home F22). | **abgelehnt**: Die H1 ist die Markenaussage und erklärt die Variante auch Wiederkehrenden in einer Zeile. |
| K22 | P3 | Lobby im Testmodus: „· Testmodus im selben Browser“ hängt am Hinweis. | **abgelehnt**: erscheint nur mit `?net=local` (Entwicklung und Smoke-Test), nie auf der echten Seite. |

## Fehlersuche (diagnosing-bugs)

Keine offenen Fehler in Issues oder Übergabe-Notizen. Gesucht wurde mit Fuzz-Schleifen über die reinen Module: 400 Zufallspartien mit Zufalls-Loadouts und Chess960 (jede legale Aktion spielbar, auch nach JSON-Rundlauf; Notation je Stellung eindeutig; Replay-Link und `replayStates` ergeben dieselbe Partie), Router-Rundlauf mit 3000 Zufallsadressen, 3000 verfälschte Replay-Links (nie eine Ausnahme), `sanitizeLoadout` mit fremden Werten. Dazu Konsole aller Bildschirme im Scan oben (keine Fehler).

| # | Fehler | Ursache | Regressionstest |
|---|---|---|---|
| F1 | Seitenschritt des Veteranen hatte dieselbe Notation wie ein anderer Bauernzug auf dasselbe Feld („c5“ für b5-c5, d5-c5 und c4-c5), auf das En-passant-Feld wurde er als Schlag („dxe6“) notiert. Betraf Zugliste und PGN-Export. | `moveSan` in `src/lib/san.ts` kannte den Seitenschritt nicht und prüfte für En passant nur den Linienwechsel. Jetzt `b5-c5` (docs/PGN.md). | `tests/analysis.test.ts`, „SAN: Veteran-Seitenschritt …“ |
| F2 | Eine Sperre beim Abwechselnd-Wählen mit fremdem Slot (z. B. `"x"`) vom Gegner wurde angenommen und verbrauchte den Schritt. | `isValidSlotKind` in `src/lib/modes.ts` prüfte den Slot nicht, alles außer `champ` galt als Figuren-Slot; `room.ts` reichte den Slot vom Netz durch. | `tests/features.test.ts` „Sperre mit fremdem Slot …“, `tests/room.test.ts` „Sperre mit fremdem Slot vom Gegner …“ |
| F3 | Kam der Zug des Gegners erst nach Ablauf seiner Zeit an, übernahm der Empfänger den Zug, hielt die Uhr an und beendete die Partie nicht: Sie hing mit stehender Uhr. | `onRemoteAct` in `room.ts` behandelte `flagged` aus `clockAdvanceMove` nicht (anders als `onact`); der Takt prüft eine stehende Uhr nicht mehr. Jetzt gemeinsam über `timedAction`: Partie auf Zeit, Flagge an den Gegner. | `tests/room.test.ts` „Uhr: Zug des Gegners nach Ablauf seiner Zeit …“, `tests/features.test.ts` „timedAction …“ |
| F4 | Die Taktik-Bewertung des Bots zählte einen evolvierten Läufer (Farbwechsler) als Angreifer und Verteidiger seiner geraden Nachbarfelder, obwohl er dorthin nur auf leere Felder zieht und nie schlägt. | `pieceAttacksSquare` in `src/lib/bot.ts` war eine eigene Kopie der Angriffsregel aus `chess.ts`. Jetzt nutzt der Bot `covers` aus `chess.ts` (Architektur-Kandidat 12); die Taktik-Bewertung ist inzwischen entfernt. | `tests/engine.test.ts` „Evo-Läufer (Farbwechsler) …“ |
| F5 | Holte ein Gerät nach dem Wiederverbinden Züge des Gegners nach (`catchup`), lief danach weiter die Uhr des Gegners statt der eigenen; die eigene Zeit stand still. | `onCatchup` in `room.ts` übernahm die Züge ohne Uhr, anders als `onact` und `onRemoteAct`. Jetzt läuft jeder nachgeholte Zug in der Partie-Sitzung (`src/lib/match.ts`) wie ein Zug des Gegners (Architektur-Kandidat 11). | `tests/room.test.ts` „Uhr nach dem Nachholen …“ |

### Zweite Runde (13.12.2026)

Fuzz-Schleifen über die übrigen Module, jede vorher mit einem absichtlich eingebauten Fehler geprüft, ob sie rot werden kann:

- Draft: 3000 Zufallsfolgen aus Bans und Picks, auch ungültige Felder und Karten. Jeder Draft endet; keine gebannte Karte, nie Evolution und Held auf derselben Figur, jeder Slot genau einmal belegt. Rot bei entfernter Evo-Held-Sperre.
- Uhr: 3000 Zugfolgen aller Bedenkzeiten, gezielt auf die Grenze „Restzeit genau aufgebraucht“, mit fremden Restzeiten (`NaN`, negativ, riesig). Restzeit nie negativ, Flagge nur bei aufgebrauchter Zeit und nur für den Ziehenden, `formatClock` immer gültig. Rot bei verschobener Flaggengrenze.
- Netz-Parser: 400 Zufallspartien je Seed (auch Chess960) im Rundlauf durch `replaySync`, `validateRemoteAct`, `parseMatchRecord`, Übergabe-Link, Zuschauer-Stand, `parseRecord`/`storedAction`/`mergeRecords` und `judge` (Ergebnis wie am Brett). Dazu je Partie 20 verfälschte Fassungen jeder Nachricht: nie eine Ausnahme, was angenommen wird, ist wieder rundlauffähig.
- Raum (`room.ts`): echte Partie zweier Räume, der Gast schickt 60 verfälschte Nachrichten aller Typen. Keine Ausnahme, der Stand des Gastgebers ist immer aus Start und Zügen nachspielbar, kein Remis ohne eigenes Angebot, keine fremde Aufgabe. Rot bei entfernter Prüfung „eigenes Remisangebot offen“.
- Analyse und Gespeichertes: Gewinnchance monoton, Fehlerstufen symmetrisch für beide Farben, Analyse kurzer Zufallspartien (beste Züge legal, Matt = ±10000), ISO-Woche 1999–2040, Besuchszähler, `cleanError` ohne Adressen oder Pfade, Erfolge und Bot-Wertung aus kaputtem Speicher, jedes Rätsel lösbar.

Ergebnis: kein neuer Fehler aus den Fuzz-Schleifen. F2 und F3 kamen danach beim Architektur-Umbau heraus (docs/ARCHITEKTUR-KANDIDATEN.md, Kandidaten 6 und 7): F2 deckt die Fuzz-Schleife nicht ab, weil sie nur gültige Slots würfelte; F3 braucht eine Uhr im Raum, die der Raum-Fuzz nicht hatte.

Bewusst kein Fehler: `flag` nimmt eine Zeitüberschreitung auch für die Seite an, deren Uhr gerade ruht, solange ihr weniger als die P2P-Toleranz (4 s) bleibt. Das hält beide Geräte im Wettlauf zwischen letztem Zug und Flagge einig; ohne die Toleranz sähe eine Seite Zeitverlust, die andere eine laufende Partie.

## Audit 16.12.2026 (Technik, Registrierung, Fähigkeiten, Kartenkurs)

Ausgangslage: `tsc` (beide Konfigurationen), `svelte-check` und `npm test` grün, Build ok. Danach Code gelesen (Konto, Warteschlange, Partie, Rätsel) und im Browser bei 1440×900, 375×812 und 360×640 geprüft.

### Fehler

| # | Fehler | Ursache | Regressionstest |
|---|---|---|---|
| F6 | Gewertete Partie konnte ungewertet enden: dauerte das Laden der Partie länger als ein Takt der Warteschlange (2 s), lief `enterRanked` für dieselbe Partie ein zweites Mal und registrierte einen zweiten Signaturschlüssel. `register_key` behält per `coalesce` den ersten, die Züge waren dann mit dem falschen Schlüssel signiert. | `poll_queue` liefert bis zu 2 Minuten dieselbe Partie-ID, `enterRanked`/`continueRanked` hatten keine Sperre gegen Wiedereintritt. Jetzt über `singleFlight` (`src/lib/singleFlight.ts`) je Partie-ID genau ein Ablauf. | `tests/singleFlight.test.ts` |
| F7 | Englische Oberfläche nannte den Kartenkurs „Kartenkurs“. | Fehlende Übersetzung in `i18n.ts`. Jetzt „Card course“; neuer Test: jeder EN-Text unterscheidet sich vom DE-Text (Ausnahmen nur für Marke, Zahlen und gleiche Wörter). | `tests/i18n.test.ts` |
| F8 | Registrieren: Feldfehler (Name zu kurz, Passwort zu kurz, E-Mail ungültig) kamen erst als Serverfehler nach dem Absenden, ohne Bezug zum Feld; „Passwort vergessen“ war ohne E-Mail stumm gesperrt; Bestätigungsmail konnte nicht erneut geschickt werden. | Keine Prüfung im Client. Jetzt `checkAccountForm` (`src/lib/accountForm.ts`) mit Meldung am Feld, `resendConfirm` in `account.svelte.ts`. | `tests/accountForm.test.ts` |

Kleinkram: totes CSS in `Lobby.svelte` (`.fmt-note b`), `Game.svelte` und `PuzzleView.svelte` (alte Fähigkeitsknöpfe) entfernt.

### Oberfläche

| # | P | Befund | Status |
|---|---|---|---|
| U1 | P1 | Registrierung kaum auffindbar: ohne Konto nur ein kleiner Text „Anmelden“ im Kopf, Panel startet im Anmelden-Modus, Vorteile eines Kontos stehen nirgends. | **behoben**: Kopf und Tab-Leiste zeigen eine Pille „Konto erstellen“ (bzw. „Anmelden“, wenn auf dem Gerät schon ein Konto war, `accountStartMode`). Panel mit Reitern Registrieren/Anmelden, drei Vorteilen, Namensvorschlag aus dem lokalen Namen, Passwort anzeigen, Erfolgsseite „Schau in dein Postfach“ mit „Erneut senden“, Fokusfalle und Escape (`AccountPanel.svelte`). Warteschlange ohne Konto: „Konto erstellen“ als Hauptknopf. |
| U2 | P1 | Fähigkeiten einsetzen stand rechts in der Seitenspalte und sah aus wie eine Infobox; auf dem Handy als kleine Chips unter dem eigenen Namen. | **behoben**: `AbilityBar.svelte` direkt unter dem Brett (Desktop und Handy): Evolution als Ladungsanzeige, Held und Champion als große Knöpfe „Seher einsetzen“. Ein Klick wählt die Figur und startet die Zielwahl; bei mehreren möglichen Figuren werden sie markiert (`deployPlan`/`abilityState` in `cards.ts`). Kartentexte über den Info-Knopf. |
| U3 | P1 | Kartenkurs: Einführung und Aufgabe klein rechts oben, keine Anleitung, was zu tun ist. | **behoben**: Einführung als Karte über dem Brett mit großem „Ausprobieren“, Fortschrittspunkte; danach „Deine Aufgabe“ mit drei nummerierten Schritten, die sich beim Spielen abhaken (`src/lib/coach.ts`), Kartenfiguren am Brett hervorgehoben, dieselbe Fähigkeiten-Leiste wie in der Partie. |

### Offen (nicht in dieser Runde)

- Hauptbundle groß (Größe: `npm run build`); Bildschirme wie Analyse, Statistik und Kampagne ließen sich per `import()` nachladen.
- Einige Abhängigkeiten eine Nebenversion hinter dem Stand (`npm outdated`), `npm audit --omit=dev` ohne Befund.
- `AccountPanel.svelte` ist nur im Browser prüfbar (Supabase nötig); die Logik dahinter steckt in `accountForm.ts` und ist getestet.
- Einsetzen mit mehreren möglichen Figuren (Markieren, dann Figur wählen) ist per Unit-Test und im Browser geprüft, nicht im Smoke-Test.
