# Informationsarchitektur, Navigation, Einführung (Stil B)

Status: Entscheidungen von Max am 2. Dezember 2026 eingetragen (siehe "Entschieden"), Gate B und C erteilt, Bau läuft nach `design/PLAN-BAU.md`. Keine neuen Spielmodi außer dem Grundkurs (neuer Inhalt unter Lernen), sonst Umordnung bestehender Bildschirme plus zwei Übersichtsseiten und ein Erststart-Ablauf.

## Herleitung
Die drei Jurys waren uneins (Kopfleiste, Seitenleiste und Hub-Landings je einmal vorn). Basis ist deshalb das Konzept mit der höchsten Gesamtpunktzahl: schlanke Kopfleiste mit vier Gruppen plus Mobil-Tab-Leiste, `#learn` mit zentralem Fortschritts-Selektor, Einstellungen mit beschrifteten Feldern. Übernommen aus den anderen: Gruppenköpfe sind Links auf Landing-Seiten, Einführungs-Hub mit n/4 und Überspringen, nur drei Antworten bei der Spielstärke, Einladungslinks überspringen alles, "Empfohlen" statt Sperren. Weggelassen: Seitenleiste, Schnellstart-Raster (doppelt das Menü), geneigte Fächer als Landing-Seiten, eigenes großes Profil-Objekt.

## Sitemap

- Spielen (Landing = Startseite, Route leer)
  - Gegen Bot: `#bot` bzw. Startseite
  - Zu zweit lokal: `#local`
  - Online, Raum erstellen: Aktion `openRoom`, danach `#room=<code>`
  - Mit Code beitreten: beschriftetes Feld "Raumcode" im Menü (ersetzt die unbeschriftete Kachel)
  - Gewertet: `#ranked` (nur `onlineEnabled`)
- Rätsel (Landing = `#puzzles`)
  - Alle (x/20): `#puzzles`
  - Tagesrätsel mit Serie: `#puzzles/daily`
  - Rush: `#puzzles/rush`
- Lernen (Landing = neu `#learn`, Lernpfad)
  1. Kartenkurs, eine Aufgabe je Karte: `#puzzles/tutorial` (Route bleibt, nur Einstieg zieht um)
  2. Kampagne (x/8): `#campaign`
  3. Rätsel: Verweis auf Gruppe Rätsel
  - Regeln: öffnet vorhandenen `RulesDrawer` (Kartentexte aus `i18n.ts`, Werte aus `chess.ts`, kein neues Lexikon)
  - Einführung wiederholen: setzt die Einführung zurück
- Rangliste: `#leaderboard` (nur `onlineEnabled`, sonst Eintrag ganz weg)
- Rechts in der Kopfleiste: Ton, Einstellungen (`#settings`), Regeln "?", Konto (nur `onlineEnabled`)
- Fußzeile: Impressum, Datenschutz, P2P-Hinweis

Nicht aufgenommen: Watch, News, Social, Replay/Analyse-Eintrag (keine Inhalte bzw. keine Datenquelle ohne Partie oder Link). `#replay=` bleibt als reiner Link.

## Routen
Bestehende Routen bleiben unverändert, alte Links und Lesezeichen funktionieren weiter. Neu: `#learn`, `#settings`. Änderungen in `src/lib/route.ts` und am `Screen`-Typ, Router-Tests ergänzen (Zurück-Schleifen, `#play` ohne Partie fällt auf Start, `#settings`, `#learn`). Zurück im Browser geht immer eine Ebene hoch, nie in eine Schleife. Mitten in einer Partie gilt weiter die vorhandene Rückfrage.

## Desktop und Mobil

Desktop (ab ca. 900 px): eine Kopfzeile: Logo | Spielen | Rätsel | Lernen | Rangliste | ... | Ton | Einstellungen | Regeln | Konto.
- Gruppen sind Buttons mit `aria-expanded`, öffnen per Klick (nicht nur Hover), Esc schließt, Pfeiltasten, Fokus-Rückgabe. Der Gruppenname selbst führt zur Landing. Nur eine Ebene tief.
- Aktive Gruppe mit `aria-current="page"`, `nav`-Landmark.
- Unterseiten zeigen Brotkrume und Zurück-Link ("Rätsel › Tagesrätsel").
- Einstellungen: Ton, Brett-Theme, Figurensatz, Sprache als beschriftete Auswahlfelder statt vier zyklierender Knöpfe.

Mobil (unter ca. 900 px): oben nur Logo und Konto. Unten feste Tab-Leiste als Link-Liste in `nav` (nicht `role=tab`): Spielen, Rätsel, Lernen, Mehr. Touch-Ziele mindestens 44 px, Safe-Area beachten.
- Jede Landing ist eine einspaltige Liste großer Zeilen (Titel, Einzeiler, Status), keine Dropdowns.
- "Mehr" = Seite mit Rangliste, Einstellungen, Regeln, Konto, Impressum, Datenschutz.
- Bot-Raster 3x2 bleibt. Kein horizontales Scrollen, Hero-Fächer nur dekorativ mit `overflow-x: clip`, Prüfung bei 360 px.
- In Partie, Lobby, Abwechselnd wählen, Kartenwahl und Übergabe sind Kopf-Menü und Tab-Leiste ausgeblendet (Brett hat Vorrang).

Ohne `onlineEnabled`: Gewertet, Rangliste, Konto entfallen ohne Lücke und ohne totes Ziel. Spielen enthält immer Bot und Lokal, Mehr enthält immer Einstellungen, Regeln, Rechtliches.

## Startseite

Gemeinsam: Fächer, H1, Bot-Kacheln (3x2), Namensfeld, goldener "Partie starten". Pillen-Reihe entfällt. Fußzeile bleibt.

Neu (kein Eintrag `s27:onboarding`, keine `#room`/`#replay`-Route): über dem Bot-Raster der Hub "Neu hier? In vier Schritten startklar" mit Fortschritt als Text (z. B. "0 von 4"), Knopf "Los geht's" und immer sichtbarem "Überspringen". Bot-Raster bleibt voll bedienbar, nichts ist blockiert.

Abgebrochene Einführung: Hub kompakt mit "Weiter bei Schritt n".

Wiederkehrend: Hub weg. Zuletzt gewählter Bot und Name vorgewählt. Eine Zeile "Weiterspielen" mit höchstens drei Kurzkarten, nur aus vorhandenen Daten: Tagesrätsel (wenn heute offen, mit Serie), nächstes Kampagnenkapitel, Revanche gegen den zuletzt gespielten Bot. Gibt es nichts, entfällt die Zeile.

Einladungslinks (`#room=`, `#replay=`) überspringen die Einführung komplett, Gäste landen sofort in der Lobby.

Ziel bleibt: frischer Browser, Bot klicken, "Partie starten" = zwei Klicks.

## Einführung

Alle Schritte überspringbar, in beliebiger Reihenfolge, Leiste füllt sich nach tatsächlichem Fortschritt. Nichts wird gesperrt, keine Freischaltungen (online brauchen beide Spieler denselben Kartenbestand).

1. Spielstärke, ein Klick, optional, nur drei Antworten: "Schach ist neu für mich" / "Ich kenne die Regeln" / "Ich spiele regelmäßig". Wirkt nur als Vorauswahl von Bot und Kartenkurs-Empfehlung. Keine Wertung. Zuordnung (Vorschlag, Max legt fest): neu = Pip, Regeln = Ludo, regelmäßig = Kasimir oder Nova; Kartenkurs bei den ersten beiden "Empfohlen", sonst "optional".
2. Kartenkurs (`#puzzles/tutorial`): Fortschritt je Aufgabe aus dem bestehenden Kartenkurs-Stand, Wiedereinstieg an der nächsten offenen. Erledigt bei allen gelösten oder "Überspringen".
3. Erste Bot-Partie: Bot vorgewählt, normale Partie, der vorhandene Hinweiskasten erklärt die erste Fähigkeit. Karten über vorbelegte Standardauswahl (`Pick`, änderbar), immer über `sanitizeLoadout()`. Erledigt, wenn die Partie endet oder aufgegeben wird (Sieg, Niederlage, Remis gleich).
4. Kampagne: Knopf "Kampagne, Kapitel 1" nach `#campaign`. Erledigt, wenn Kapitel 1 gestartet wurde. Danach schließt der Hub mit "Fertig. Rätsel und Online findest du in den Menügruppen."

"Überspringen" setzt `skipped`, Hub klappt zu. "Einführung wiederholen" unter Lernen setzt zurück.

Lernen-Seite: Liste Kartenkurs, Kampagne, Rätsel mit Status je Zeile (n/N, x/8, x/20), nächster offener Punkt hervorgehoben mit Badge "Empfohlen" / "Nächster Schritt", aber alles direkt anwählbar. Ein zentraler Selektor liest Kartenkurs-, Kampagnen- und Rätselstand und speist Menü-Badges, Lernen-Seite und Weiterspielen-Zeile, damit es genau eine Zählweise gibt.

## Speicherschlüssel (Stil s27:*)

Vor dem Bau prüfen, wie Rätsel, Kampagne und Kartenkurs heute speichern, und deren Muster übernehmen. Bestehende Stände werden nur gelesen, nicht dupliziert. Neu, alles geräte-lokal in localStorage:

- `s27:onboarding` = `{ v:1, level: "neu"|"regeln"|"erfahren"|null, steps: { tutorial, game, campaign }, skipped, done }`
- `s27:lastBot` = Bot-ID (beim Lesen gegen die Bot-Liste prüfen, sonst Standard)
- `s27:name` = zuletzt eingegebener Name (falls nicht schon vorhanden, vorher prüfen)

Regeln: Parse-Fehler, falsche Version oder gesperrter Speicher (Privatmodus) = "neu", alles läuft ohne Flag weiter. Gespeicherte Werte sind fremde Eingaben und werden validiert. Kein Konto-Sync in dieser Phase. Datenschutztext prüfen, ob lokale Speicherung erwähnt ist, sonst ergänzen. Alle neuen Labels DE und EN mit korrekten Umlauten.

## Baureihenfolge (einzeln auslieferbar)
1. `STATE.md` Gate B eintragen. 2. Router und `Screen`-Typ (`#learn`, `#settings`) plus Tests. 3. Kopfleiste mit Gruppen und Mobil-Tab-Leiste, Pillen raus, Raumcode-Feld ins Spielen-Menü. 4. `#settings`. 5. `#learn` mit Fortschritts-Selektor, Kartenkurs-Einstieg dorthin. 6. Startseite wiederkehrend (lastBot, Weiterspielen). 7. Einführungs-Hub. 8. Prüfen: `npx tsc --noEmit -p .`, `npm test`, `npm run build`, Browser mit zwei Tabs `?net=local`, Lighthouse (Ziel Accessibility ≥ 95), 360 px, Kontrast Gold auf Dunkelviolett, `prefers-reduced-motion`, `onlineEnabled` an und aus. Messen, nicht schätzen.

## Entschieden (Max, 2. Dezember 2026)
1. Bot-Partie: vorbelegte Standardauswahl der Karten (`app.loadout`, immer über `sanitizeLoadout()`), auf der Startseite als Zeile "Deine Karten (Standardauswahl)" mit "Ändern". Zwei Klicks bis zur Partie. Kein eigener Kartenwahl-Schritt.
2. Kampagne nur unter Lernen (`#campaign` bleibt als Route, Einstieg nur aus `#learn`, Einführungs-Schritt 4 und Weiterspielen-Zeile). Der Kampagnen-Eintrag auf der Startseite entfällt.
3. Einstellungen: Desktop als Dropdown im Header, Mobil als Seite `#settings` (unter "Mehr"). `#settings` ist auch auf Desktop direkt aufrufbar und zeigt dieselben Felder.
4. Zuordnung Spielstärke zu Bot wie vorgeschlagen: neu = Pip, Regeln = Ludo, regelmäßig = Kasimir oder Nova. Kartenkurs bei den ersten beiden "Empfohlen", sonst "optional". Bei "neu" zusätzlich der Grundkurs "Empfohlen".
5. Online: Zwischenseite `#online` mit "Raum erstellen" (legt erst dann den Raum an, danach `#room=<code>`) und "Code eingeben" (beschriftetes Feld "Raumcode", `parseRoom`). Der Menüeintrag "Online" legt keinen Raum mehr an, damit keine verwaisten Räume entstehen. Einladungslinks `#room=` bleiben unverändert.
6. Grundlagenkurs für Totalanfänger wird gebaut, unter Lernen (Reihenfolge: Grundkurs, Kartenkurs, Kampagne, Rätsel). In der Einführung bei "Schach ist neu für mich" empfohlen, nie gesperrt. Inhalt und Schnittstelle: `design/PLAN-BAU.md`, Abschnitt Grundkurs. Das ersetzt die frühere Annahme "kein Kurs jetzt".
7. Gruppenfarben (Gold, Rot, Blau) als dezente Akzente: gewünscht (Strich unter aktivem Gruppennamen, Markierung der Landing-Zeilen). Nie alleiniger Informationsträger (Kontrast, Farbenblindheit), aktiver Zustand zusätzlich per `aria-current` und Unterstreichung.

Folgen für die Abschnitte oben: Sitemap "Spielen > Online" öffnet `#online` statt sofort einen Raum; Sitemap "Lernen" bekommt als erste Zeile den Grundkurs; Einführungs-Schritt 3 nutzt die Standardauswahl; neue Routen `#learn`, `#settings`, `#online`.

## Quellenlage
chess.com- und lichess-Labels stammen aus Such- und Drittquellen, sie sind Muster, keine Vorlage. `stil-b.html` wurde nur über Screenshots gelesen: Spezifikation vor dem Bau gegen das HTML abgleichen.
