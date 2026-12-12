# Audit Gambit Ascend

Stand: Commit `aa0c3ff`, live-Seite https://maxsch73.github.io/gambit-ascend/ am 2. Dezember 2026 durchgespielt (Desktop 1440×900 und Mobil 375×812). Was hier steht, ist eine Momentaufnahme. Bei Widerspruch gilt der Code.

Kurzfassung: Das Fundament ist ungewöhnlich solide. Die Regel-Engine ist deterministisch und getestet, alle Netzeingaben laufen über `play()`, das Commit-Reveal-Protokoll ist sauber. Was fehlt, ist das, was eine Schachseite sich „geil“ anfühlen lässt: Bewegung, Rückmeldung, ein klarer Einstieg und ein Bot mit Charakter. Dazu kommen einige echte Lücken bei den gewerteten Partien.

---

## 1. Spielgefühl und Animationen (größte Lücke)

| Befund | Wo | Folge |
|---|---|---|
| Einzige Figurenanimation ist ein CSS-`transform` mit 140 ms (`.pc` in `src/Board.svelte`). Geschlagene Figuren verschwinden sofort, es gibt keine Schlag-, Schach- oder Matt-Rückmeldung. | `Board.svelte` | Züge wirken wie Teleports, vor allem beim Bot-Zug. |
| Fähigkeiten (Schild, Versteinern, Tausch, Gleiten, Kaiserinnen-Sprung) haben keine eigene Animation, nur einen Fade (`fx-in`). Gerade sie machen die Variante aus. | `Board.svelte`, `PieceView.svelte` | Der Kern des Spiels ist visuell der langweiligste Teil. |
| Evolution: Ladung steht als Text „Ladung 0/3“ in der Kartenleiste, nicht an der Figur. Das Freischalten hat nur einen Ring-Fade (`evo-in`). | `CardRail.svelte`, `PieceView.svelte` | Der Spannungsbogen „gleich evolviert sie“ (aus `Konzept.md`) kommt auf dem Brett nicht an. |
| Bot zieht nach fester Rechenzeit ohne sichtbares Nachdenken auf dem Brett; `botThinking` existiert, wird aber nur als Status gezeigt. | `App.svelte`, `Game.svelte` | Bot fühlt sich wie ein Automat an, nicht wie ein Gegner. |
| `prefers-reduced-motion` wird respektiert. | | Gut, beibehalten. |

Vorbild: `lichessrepos/chessground/src/anim.ts` (Interpolation aller bewegten Figuren mit kubischem Easing, geschlagene Figuren blenden aus) und `explosion.ts`. Das Prinzip ist übertragbar, ohne chessground selbst einzubauen.

## 2. UI/UX

**Startseite**
- Elf gleichgewichtige Kacheln (Zu zweit, Computer, Online, Rätsel, Gewertet, Rangliste, Kampagne, Tutorial, Tagesrätsel, Puzzle Rush, Beitreten). Es gibt keine Hauptaktion. chess.com und lichess haben einen großen „Spielen“-Knopf plus Schnellwahl der Bedenkzeit.
- Kein Brett, keine Figur, keine Bewegung auf der Startseite. Die Variante wird nur in einem Satz erklärt, nicht gezeigt.
- „Dein Name“ als freies Feld auf der Startseite, auch wenn man nur gegen den Bot spielen will.

**Partie (Desktop)**
- Linke Kartenleiste zeigt in der Spiegelpartie dieselben drei Karten zweimal als Textblöcke, beide abgeschnitten mit Scrollbalken.
- Spielerleisten: Gegner oben rechts, man selbst unten rechts, weit weg vom Brett. Üblich sind Leisten direkt über und unter dem Brett (Name, Uhr, geschlagene Figuren).
- Zugliste in eigener Langnotation mit deutschen Buchstaben (`e2-e4`, `Sb8-c6`). Kein SAN, keine Figurinen, kein Eröffnungsname, keine geschlagenen Figuren als Icons.
- Keine Bewertungsleiste, keine Analyse nach der Partie außer Schlüsselmomenten.

**Partie (Mobil, 375 px)**
- Logo bricht in zwei Zeilen um, Kopfzeile ist gedrängt.
- Brett nutzt die Breite nicht ganz (rechts ca. 10 % Rand).
- Fähigkeiten-Karten liegen unter dem sichtbaren Bereich. Wer einen Helden einsetzen will, muss scrollen.

**Navigation**
- Bildschirme hängen an einer String-Variable `screen` in `App.svelte`, die URL ändert sich nicht. Der Zurück-Knopf des Browsers verlässt die Seite, Bildschirme lassen sich nicht verlinken. (Behoben: Hash-Router, siehe `src/lib/route.ts` und `STAND.md`.)

**Fehlende Plattform-Grundlagen**
- Kein Web-App-Manifest, kein Service Worker: Bot, Rätsel und lokale Partien könnten komplett offline laufen.
- Kein Open-Graph-Bild: geteilte Einladungs- und Replay-Links sehen in Messengern leer aus.
- Kein Impressum, keine Datenschutzerklärung, obwohl es Konten, Google-Login, Supabase und WebRTC (IP-Adressen gehen an den Gegner) gibt. In Deutschland und Österreich Pflicht.

## 3. Frontend-Code

| Befund | Wo | Vorschlag |
|---|---|---|
| `App.svelte` ist eine Gott-Komponente mit Bildschirmlogik, Online-Ablauf, Warteschlange, Uhren, Bot und Konto. | `src/App.svelte` | Pro Bildschirm eine Komponente, Online-Ablauf in ein Modul, Hash-Router (`#/play/bot`, `#/puzzles` …) ohne neue Abhängigkeit. (Umgesetzt, Formate siehe `STAND.md`.) |
| Ergebnisgründe sind deutsche Strings aus der Engine (`'Schachmatt'`, `'Weiß gibt auf'`) und werden in `formatResultReason` nachträglich übersetzt. | `chess.ts`, `i18n.ts` | Engine liefert Codes (`'mate'`, `'resign'`), Texte nur in `i18n.ts`. Achtung: ändert den Regel-Fingerabdruck, also Protokollversion mitziehen. |
| 90 KB Rush-Rätsel-Daten und alle Rätsel liegen im Haupt-Bundle (ca. 470 KB JS). | `rushPuzzles.data.ts`, `puzzles.ts` | Per `import()` erst beim Öffnen laden. |
| Eigene SHA-256-Implementierung als Fallback ohne Secure Context. GitHub Pages ist immer HTTPS. | `src/lib/protocol.ts` | Löschen, nur `crypto.subtle`. Für `?net=local` über `http://localhost` gilt localhost ebenfalls als Secure Context. |
| `src/lib/openings.ts` liegt ungetrackt herum. | | Einbauen (Eröffnungsname bis zur ersten Fähigkeit) oder löschen. |
| Keine Browser-Tests. Der Online-Ablauf mit zwei Tabs wird nur von Hand geprüft. | `tests/` | Ein Playwright-Smoke-Test: Bot-Partie starten, zwei Tabs `?net=local` verbinden, je einen Zug spielen. |

## 4. Engine und Bot

**Engine (`src/core/chess.ts`)**: korrekt strukturiert, gut kommentiert, reine Funktionen. Auffällig:
- Jede Stellung erzeugt einen String-Schlüssel für die Wiederholungsprüfung (`positionKey`), jede Fähigkeit eine volle Zustandskopie plus eine Mattprüfung über alle gegnerischen Züge (`isCheckmateAfter`). Das ist korrekt, aber teuer und bremst den Bot.
- Ungenügendes Material nur bei König gegen König (bekannt, steht in `HANDOFF.md`).

**Bot (`src/lib/bot.ts`)**: Negamax mit Alpha-Beta, iterativer Vertiefung, Ruhesuche, Killerzügen. Es fehlen:
- Transpositionstabelle mit Zobrist-Hashing (heute String-Schlüssel `quickNodeKey`),
- Make/Unmake statt Kopieren,
- Null-Move-Pruning und Late-Move-Reductions (siehe `Stockfish/src/search.cpp` als Ideengeber, nicht zum Kopieren).
Maximal Tiefe 5 in 850 ms auf „Meister“. Mit TT und Make/Unmake sind 2–3 Halbzüge mehr realistisch.
- Nur drei Stufen, ohne Namen, ohne Stil. lichess hat mit `lila/ui/botPlay` Bots mit Persönlichkeit.
- Der Bot nutzt den Kundschafter fast nie (bekannt). Das verfälscht die Balance-Simulation für diese Karte.

## 5. Backend und Sicherheit

Was gut ist: RLS auf allen Tabellen, Schreiben nur über `SECURITY DEFINER`-Funktionen mit festem `search_path`, `apply_result` nicht von außen aufrufbar, Eingaben in `join_queue` geprüft, Netz-Aktionen nur über `play()`, gespeicherte Partien werden beim Laden nachgespielt.

| # | Schwere | Befund | Vorschlag |
|---|---|---|---|
| S1 | hoch | **Verlierer kann Wertung verhindern.** `report_result` wertet nur bei übereinstimmenden Meldungen. Wer verliert, meldet einfach das Gegenteil, die Partie wird `disputed`, niemand verliert Elo. | Züge serverseitig mitschreiben (Supabase Realtime oder RPC pro Zug) und das Ergebnis mit derselben `chess.ts` in einer Edge Function nachrechnen. Die Engine ist deterministisch, das ist der große Vorteil dieses Projekts. Bis dahin: Streitfälle zählen gegen den, der öfter widerspricht. |
| S2 | hoch | **Geister in der Warteschlange.** Wer den Tab während der Suche schließt, bleibt in `queue` (kein `pagehide`, kein Ablauf). Der Nächste bekommt einen Gegner, der nie erscheint. | `last_seen` in `queue`, `poll_queue` aktualisiert es, `join_queue` ignoriert Einträge älter als 20 s. Zusätzlich `leaveQueue` per `pagehide`/`sendBeacon`. |
| S3 | mittel | `finalize_stale()` läuft nur, wenn jemand `join_queue` aufruft. Bei wenig Betrieb hängen Partien tagelang. | `pg_cron` jede Minute. |
| S4 | mittel | `card_winrates()` rechnet mit Loadouts, die der Client meldet. Wer will, vergiftet die Balance-Statistik. | Loadout in SQL auf erlaubte Schlüssel und Buchstaben prüfen, besser: aus dem serverseitigen Zugprotokoll ableiten (S1). |
| S5 | mittel | Elo-Farming mit zwei eigenen Konten ist trivial (beide melden dasselbe). | Folgt aus S1 teilweise. Zusätzlich: gleiche Paarung höchstens n-mal pro Tag werten. |
| S6 | mittel | **Erledigt (Dezember 2026):** `.env` nicht mehr im Repo, Werte als GitHub-Actions-Variablen. Früher: `.env` ist eingecheckt. Heute stehen dort nur öffentliche `VITE_`-Werte, aber das Muster lädt ein, irgendwann einen Service-Key dazuzuschreiben. | Werte als GitHub-Actions-Variablen, `.env*` in `.gitignore`, `.env.example` einchecken. |
| S7 | niedrig | Keine Content-Security-Policy. GitHub Pages kann keine Header setzen, ein `<meta http-equiv>` geht trotzdem. | CSP mit `connect-src` für Supabase und die Nostr-Relays von trystero. |
| S8 | niedrig | Spielernamen ohne Filter und ohne Eindeutigkeit auf der Rangliste. | Eindeutiger Index (case-insensitive), kurze Sperrliste. |
| S9 | niedrig | Kein Captcha bei der Registrierung. | Supabase unterstützt Turnstile/hCaptcha direkt. |
| S10 | Recht | Kein Impressum, keine Datenschutzerklärung (siehe 2). | Seite plus Link im Footer, Hinweis auf WebRTC/IP vor dem ersten Online-Spiel. |

Rating: Elo mit K 40/20. lichess nutzt Glicko-2 (`lila/modules/rating`), das bei wenigen Partien schneller konvergiert und Unsicherheit anzeigt. Lohnt sich, sobald S1 steht.

## 6. Balance

Methode ist gut: `npm run sim` mit Konfidenzintervallen, wöchentliche Action, echte Gewinnraten über `card_winrates()`. Grenzen:
- 32 Partien pro Paarung ergeben etwa ±13 Prozentpunkte. Für Feinabstimmung zu grob. Mit schnellerem Bot (Abschnitt 4) sind 200+ Partien pro Paarung drin.
- Die Simulation misst Bot-Stärke mit der Karte, nicht Spielerspaß. Karten, die der Bot nicht versteht (Kundschafter), fallen durchs Raster.

Hypothesen zum Testen, keine Entscheidungen (Regeländerungen entscheidet der Nutzer):
1. **Kundschafter** umbauen, damit er auch für Menschen einen klaren Zweck hat, z. B. Tausch mit jeder eigenen Figur außer König in Springerreichweite, oder Tausch erlaubt auch mit Bauern (Rettung eines angegriffenen Bauern). Vorher Bot-Heuristik nachziehen.
2. **Anzugsvorteil im Draft-Format** messen: Gewinnrate Weiß getrennt pro Format ausgeben.
3. **Punktebudget** aus `Konzept.md` (nie gebaut) als Option für „Freie Wahl“, damit starke Kombinationen etwas kosten.
4. **Champion-Zeitpunkt** (`CHAMP_FIRST_PLY = 16`) gegen 12 und 20 simulieren.

## 7. Features, priorisiert

Maßstab: Jede Funktion muss das Variantenschach besser machen. Kein Gacha, keine Lootboxen, keine Kartenpacks mit Spielwirkung (steht schon so in `HANDOFF.md`).

| Prio | Feature | Warum |
|---|---|---|
| 1 | Animationssystem für Züge, Schläge, Schach, Matt und jede Fähigkeit | Größte Lücke, siehe 1. |
| 1 | Bots mit Persönlichkeit: 5–7 benannte Gegner mit Porträt, Elo, Spielstil (z. B. „spart Fähigkeiten auf“, „greift früh an“), menschlicher Denkzeit, kurzen Reaktionen über das vorhandene Emote-System | Macht den Bot zum Gegner. Vorbild `lila/ui/botPlay`. |
| 1 | Startseite mit einer Hauptaktion „Spielen“, Schnellwahl, animierter Brett-Demo der drei Kartentypen | Erster Eindruck. |
| 2 | Partieanalyse: Bewertungsleiste, Bewertungsgraph, beste Züge als Pfeile, Fehler markiert, Schlüsselmomente | Gibt es auf jeder ernsthaften Schachseite. Bot-Engine kann das schon rechnen. |
| 2 | SAN mit Figurinen, Eröffnungsname bis zur ersten Fähigkeit (`openings.ts`), geschlagene Figuren | Schach-Handwerk. |
| 2 | Mobil-Layout: Brett volle Breite, Karten als kompakte Chips direkt am Brett, Details als Bottom-Sheet | Fähigkeiten müssen ohne Scrollen erreichbar sein. |
| 2 | PWA (offline spielbar), OG-Bilder für Einladungen und Replays | Teilen und Wiederkommen. |
| 3 | Zuschauen per Link, Turniere/Arena (wenn Spielerbasis da ist), Saisons der Rangliste | Erst nach S1. |
| 3 | Kosmetik (Bretter, Figurensets) als Belohnung für Kampagne, Serien, Rätsel | Motivation ohne Spielwirkung. |

## 8. Skills und Werkzeuge

**Schon installiert und passend**

| Skill / Werkzeug | Wofür |
|---|---|
| `superpowers:brainstorming` | Vor jedem neuen Feature (Bot-Persönlichkeiten, Animations-Sprache). |
| `superpowers:writing-plans`, `superpowers:subagent-driven-development` | Großen Umbau in Teilaufgaben mit Review dazwischen. |
| `superpowers:test-driven-development` | Engine- und Bot-Änderungen (Zobrist, TT, Regelcodes). |
| `superpowers:verification-before-completion` | Vor jedem Push, weil jeder Push live geht. |
| `inspo` | Gestaltungsrichtung der Startseite neu finden, mit Referenzen. |
| `frontend-design` | Umsetzung der Bildschirme ohne Template-Look. |
| Awwwards-MCP (`search_motion`, `get_motion_dna`) | Referenzen für Bewegung. |
| `dataviz` | Bewertungsgraph, Statistik, Rangliste. |
| `security-review`, `code-review` | Nach S1–S5 und nach dem Umbau von `App.svelte`. |
| `ponytail-audit`, `simplify` | Gegen Aufblähen, z. B. SHA-256-Fallback, Gott-Komponente. |
| `run` / Browser-Pane | Jede sichtbare Änderung im Browser prüfen, Desktop und Mobil. |
| context7 | Aktuelle Doku zu Svelte 5, Supabase, trystero. |

`.impeccable/` zeigt, dass `impeccable` hier schon lief. Für Polish und Animation an bestehenden Bildschirmen passt es weiter.

**Aus der Liste, die du geschickt hast, lohnenswert**

| Repo | Wofür | Hinweis |
|---|---|---|
| `Nutlope/hallmark` | Anti-Slop-Regeln fürs Design | Überschneidet sich mit `frontend-design`. Nur eins von beiden als Leitlinie. |
| `nextlevelbuilder/ui-ux-pro-max-skill` | UX-Prüfliste | Optional. |
| `Donchitos/Claude-Code-Game-Studios` | Game-Feel, Juice, Feedback-Schleifen | Nur einzelne Skills übernehmen, nicht die 49 Agenten. |
| `webapp-testing` (Anthropic) | Playwright-Tests für den Online-Ablauf | Ersetzt Handprüfung mit zwei Tabs. |
| `NVIDIA/SkillSpector` | Fremde Skills vor der Installation prüfen | **Vor** jeder Installation aus der Liste laufen lassen. Skills sind ausführbarer Kontext. |

Nicht nötig: Marketing-, SEO-, Persona- und Token-Spar-Skills aus der Liste. Sie lösen kein Problem dieser Seite.
