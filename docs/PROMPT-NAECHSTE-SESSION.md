# Prompt: nächste Session (Stand 2. Dezember 2026)

Diesen Text als Ganzes in eine neue Claude-Code-Session im Repo geben. Alle Entscheidungen unten hat der Nutzer getroffen; nicht noch einmal nachfragen, sondern umsetzen. Nur wo „Annahme“ steht, darf er widersprechen.

## Vor dem Start
1. `git pull`, dann [CLAUDE.md](../CLAUDE.md), [HANDOFF.md](../HANDOFF.md), [STAND.md](../STAND.md) lesen.
2. Regeln aus CLAUDE.md gelten: direkt auf `main`, jeder Push geht live. Vor jedem Push `npx tsc --noEmit -p .`, jede `tests/*.test.ts` **einzeln**, `npm run build`, `npm run smoke`.
3. Nach jeder Änderung an `src/core/chess.ts`, `src/core/ranked.ts` oder `src/lib/clock.ts` muss die Edge Function neu deployt werden. Das darf nur der Nutzer auslösen (der Auto-Mode-Classifier blockiert es): am Ende ausdrücklich sagen „Bitte `! npm run fn:deploy -- --yes` ausführen“.
4. Ultracode/Workflows sind erwünscht; der Nutzer hat keine Token-Grenzen. Pro Aufgabe: bauen, adversarial prüfen, nachbessern. Code-Stränge, die parallel laufen, in Worktrees, am Ende per cherry-pick auf `main`.

## Bekannte Stolpersteine aus der letzten Session
- `.env` nie lesen oder ausgeben (Classifier blockiert). Der Simulator lädt sie selbst über `node --env-file-if-exists=.env` (`npm run sim`).
- Löschen von Worktrees/Branches wurde vom Classifier blockiert. Nicht umgehen. `npx lighthouse` ist inzwischen installiert und läuft.
- Lighthouse legt seine HTML-Berichte im Projektordner ab (`maxsch73.github.io-gambit-ascend_*.report.html`): nie committen; besser mit `--output-path` in den Scratchpad schreiben.
- Playwright-Skripte müssen im Projekt liegen (z. B. `.claude/…mjs`, nicht committen), sonst findet Node `playwright` nicht.
- `npx vite preview` dient unter `http://localhost:<port>/` (Basis `./`), nicht unter `/gambit-ascend/`.
- Der Service Worker liefert nach einem neuen Build zunächst die alte Version (abmelden oder „Neu laden“).
- Großer Balance-Lauf (256 Partien je Paarung, weak+strong, alle Slots, `--mixed=both --mixed-games=1200`) dauert auf diesem Rechner gut 30 Minuten.

## Aufgaben in dieser Reihenfolge

### 1. `design/` committen
Den Ordner `design/` (Recherche, IA.md, PLAN-BAU.md, STATE.md, Prototypen, Screenshots) committen. Vorher ansehen, ob große Binärdateien oder fremde Inhalte (z. B. heruntergeladene Seiten unter `design/research/sites`) dabei sind: Screenshots unserer eigenen Seite sind ok; fremde Seiten-Dumps oder Dateien über einigen MB nicht committen, sondern in `.gitignore` aufnehmen und das im Bericht nennen. In `design/STATE.md` Phase 4 als gebaut eintragen (Gate D offen: Lighthouse misst der Nutzer selbst).

### 2. `svelte-check`-Fehler beheben
`npx svelte-check --threshold error` meldet Fehler, fast alle „possibly null“ in `src/screens/Play.svelte`, dazu je einer in `src/Analysis.svelte` und `src/screens/Draft.svelte`. Alle beheben, ohne Verhalten zu ändern (echte Null-Prüfungen bzw. sauberes Narrowing, keine `!`-Flut ohne Grund). Danach `svelte-check` als Prüfbefehl in CLAUDE.md aufnehmen und, wenn schnell genug, als Schritt in `.github/workflows/deploy.yml`.

### 3. Balance (Entscheidung des Nutzers: alle Vorschläge aus Abschnitt 9 von [docs/balance/2026-12-02-bericht-2.md](balance/2026-12-02-bericht-2.md) gelten)
- Zweiter großer Lauf mit anderem Seed, z. B. `npm run sim -- --games=256 --strengths=weak,strong --slots=evo,hero,champ --mixed=both --mixed-games=1200 --db --seed=2 --out=<datei>`, und eine Gegenprobe mit `--hold` (mindestens Slots hero und champ).
- **Schildträger**: Bleibt er beim starken Bot in beiden neuen Läufen signifikant unter 50 % (▼), die Abschwächung zurücknehmen: Nachbarn wieder 2 gegnerische Züge geschützt (wie er selbst). Das ist vom Nutzer freigegeben. Sonst unverändert lassen.
- **Seher, Kundschafter, Farbwechsler, Wilder Sprung, Rammbock, Veteran, Bollwerk**: keine Änderung.
- **Monarch**: nicht aufwerten. Erst prüfen, ob der Bot ihn sinnvoll einsetzt (er wird oft aus dem Schach heraus genutzt, Δ deutlich negativ). Findet sich ein Bewertungsfehler im Bot, ihn beheben (ohne künstliche Boni), dann neu messen. Kartenwerte des Monarchen nur mit erneutem OK des Nutzers ändern.
- **Kaiserin**: Abzug `EMPRESS_LOCK` bleibt (A/B ohne Abzug brachte mehr Einsätze, aber keine Punkte).
- Ergebnis als neuer datierter Bericht `docs/balance/<datum>-bericht-3.md` (Momentaufnahme-Hinweis oben wie in den vorhandenen Berichten), Kurzfassung an den Nutzer. Ändern sich Karten: Texte DE/EN, Rätsel (`tests/puzzles.test.ts`, Rush-Rätsel neu prüfen wie in Commit `ab6bb08`), STAND.md-Abschnitt Balance, dann Deploy-Hinweis an den Nutzer.
- Echte Daten: `card_winrates()` ist leer, bis gewertete Partien laufen. Der Nutzer hat das neue Schema eingespielt; Test mit zwei Konten und Google-Login macht er später selbst.

### 4. Kleinkram aus HANDOFF
- **Analyse ohne Worker**: Läuft die Analyse im Haupt-Thread (kein Worker), blockiert sie die Seite einige Sekunden. In Häppchen rechnen (z. B. pro Halbzug `await` auf `setTimeout`/`scheduler.yield`) und abbrechbar machen.
- **Kartenleiste/Karten-Chips** mit größerer Schrift im breiten Layout (1920 px und mehr) und online mit zwei Tabs `?net=local` im Browser prüfen, Mängel beheben, Screenshots.
- **Klänge**: Lautstärken und Hüllkurven in `src/lib/sound.ts` angleichen (kein Ton deutlich lauter als die anderen, kein Knacken), per Messung der erzeugten Pegel (OfflineAudioContext) statt nach Gehör. Ergebnis kurz in STAND.md.
- **Animationen**: In Chrome mit 4× CPU-Drosselung (Playwright + CDP `Emulation.setCPUThrottlingRate`) Bot-Partie mit Fähigkeiten aufnehmen, Bildrate messen; unter 60 fps die teuersten Stellen beheben (nur `transform`/`opacity`, keine Layout-Animationen).

- **Layout-Sprung beim Laden (Lighthouse, 2. Dezember 2026)**: Lighthouse mobil auf der Startseite: Performance 87, Accessibility/Best Practices/SEO je 100 (auch `#learn` Desktop: Accessibility 100). Einziger echter Mangel: Cumulative Layout Shift 0,206 (Ziel < 0,1). Ursache laut Lighthouse: Beim Nachladen der Webschriften (Schibsted Grotesk, Young Serif, JetBrains Mono, `.woff2` aus `assets/`) verschiebt sich die Bot-Auswahl `section.home > div.bots`. Beheben z. B. mit `<link rel="preload" as="font" crossorigin>` für die drei Schriften (Pfade mit Hash über das Vite-Plugin bzw. `?url`-Import) und an die Maße angepassten Ersatzschriften (`@font-face` mit `size-adjust`/`ascent-override` auf einer lokalen Systemschrift). Danach Lighthouse erneut (`npx lighthouse <url>` läuft inzwischen, der Nutzer hat es freigegeben), CLS < 0,1 belegen. Nebenbei prüfen, ob sich unbenutztes JS (Lighthouse schätzt rund 100 KiB) durch Nachladen per `import()` sinnvoll verkleinern lässt; nur wenn es ohne Umbau geht.

### 5. Neue Features (vom Nutzer gewünscht, je eigener Commit-Strang mit Tests)
1. **Zuschauermodus per Link**: Dritte treten einem Online-Raum lesend bei (eigener Link, z. B. `#watch=<raum>`), sehen Brett, Uhren, Züge und Ergebnis, können nichts senden außer Beitreten. Spieler sehen, dass zugeschaut wird (Zahl). Zuschauer bekommen den Zustand nur über `play()`-geprüfte Züge (Regel aus CLAUDE.md). Zwei Spieler-Tabs plus ein Zuschauer-Tab mit `?net=local` testen; Smoke-Test um einen Zuschauer erweitern.
2. **Chess960 (Zufallsaufstellung) als Option**: Startstellung deterministisch aus einer Nummer (0–959) bzw. aus dem gemeinsamen Seed online. Rochade nach 960-Regeln, Wechselwirkung mit Kundschafter, Monarch (Rochade verloren nach Gleiten) und Evolutionen testen (Perft-Test für einige 960-Stellungen). Annahme: gilt für lokal, Bot und Online-P2P, **nicht** für gewertete Partien (sonst müsste `ranked.ts`/Schema mit); Protokollversion erhöhen. PGN mit `[Variant "Chess960"]`/`[SetUp]`/`[FEN]`. Danach Deploy-Hinweis an den Nutzer, weil `chess.ts` sich ändert.
3. **Erfolge/Abzeichen**: rein lokal (`s27:achievements`), z. B. „Mit dem Rammbock matt gesetzt“, „Seher auf die Dame“, „Grundkurs fertig“, „Jede Karte einmal eingesetzt“, Serien beim Tagesrätsel. Ermittlung als reine Funktion aus Partieverlauf und Fortschritt (testbar), Anzeige im Ergebnis-Dialog (dezenter Hinweis bei Neuem) und als Seite unter „Lernen“ oder „Mehr“. Texte DE/EN in `i18n.ts`, keine Emojis als Gestaltungsmittel.
4. **Fokus-Modus**: Einstellung, die in der Partie alles außer Brett, Uhren/Spielerleisten, Karten-Chips und Zugliste ausblendet (auch Kopfzeile), mit Tastenkürzel und sichtbarem Ausweg. In `#settings` und im Einstellungs-Dropdown.

### 6. Abschluss
- `HANDOFF.md` und `STAND.md` aktualisieren (ohne veraltende Zahlen), `IDEEN.md`: umgesetzte Ideen markieren.
- Bericht an den Nutzer: was live ist, Prüfausgaben, was ungeprüft ist, ob ein Deploy der Edge Function nötig ist.

## Bewusst nicht machen
- **Gamification/Packs/Credits**: bleibt eine Idee (Nutzerentscheidung). Nichts bauen.
- Lighthouse-Barrierefreiheit ist auf Startseite (mobil) und `#learn` (Desktop) mit 100 gemessen; den Partie-Bildschirm misst der Nutzer bei Bedarf selbst in den DevTools. Gewertete Partien mit zwei Konten, Google-Login und Tests auf echten Handys macht er später.
- Alte Worktrees unter `.claude/worktrees/`: dem Nutzer egal, nicht anfassen.
- Keine Zufallsereignisse in der Partie, keine Käufe mit Spielwirkung, keine neuen Abhängigkeiten ohne Begründung.
