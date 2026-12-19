> Historisch (2. Dezember 2026), abgearbeitet. Die Arbeitsregeln darin gelten nicht mehr: aktuell ist `CLAUDE.md`, offene Arbeit steht in den GitHub Issues.

# Prompt: Gambit Ascend zur hochwertigen Schachseite ausbauen

Diesen Text als Ganzes in eine neue Claude-Code-Session im Repo kopieren. Er setzt voraus, dass `docs/AUDIT.md` im Repo liegt.

---

Du arbeitest an Gambit Ascend, einer Schachvariante mit Evolutionen, Helden und Champions (Vite, TypeScript, Svelte 5, Supabase, trystero, Deploy auf GitHub Pages bei jedem Push auf `main`).

Ziel: eine Schachseite, die sich so hochwertig anfühlt wie lichess oder chess.com, aber eine eigene Identität hat. Kein KI-Look, keine generischen Verläufe, keine Emojis als Gestaltungsmittel, keine Animation ohne Zweck. Jede Bewegung erklärt, was im Spiel passiert.

## Vor dem Start
1. `git pull`, dann `CLAUDE.md`, `HANDOFF.md`, `STAND.md` und `docs/AUDIT.md` lesen. `docs/AUDIT.md` ist die Befundliste, auf die sich die IDs unten beziehen (S1 usw.).
2. Regeln aus `CLAUDE.md` gelten ohne Ausnahme: direkt auf `main`, jeder Push geht live, vor jedem Push `npx tsc --noEmit -p .`, `npm test`, `npm run build`. Schlägt eine Testdatei in der `&&`-Kette fehl, jede Testdatei einzeln laufen lassen.
3. Referenzen liegen lokal: `lichessrepos/chessground` (Animation, Drag, Premove), `lichessrepos/lila/ui/botPlay` (Bots mit Persönlichkeit), `lichessrepos/lila/modules/rating` (Glicko-2), `Stockfish/src/search.cpp` (Suchtechniken). Ideen übernehmen, keinen Code kopieren, keine Lizenzen verletzen. chess.com darfst du im Browser ansehen, nicht nachbauen (keine Namen, Grafiken, Texte von dort).
4. Regeländerungen an Karten (Werte, Texte, neue Karten) entscheidet der Nutzer. Schlage sie mit Simulationsdaten vor, setze sie erst nach seinem OK um.

## Arbeitsweise
- Pro Phase: `superpowers:brainstorming` für offene Gestaltungsfragen, dann `superpowers:writing-plans`, Umsetzung in kleinen Commits, die einzeln live gehen können. Nie einen halbfertigen Zustand pushen.
- Engine- und Bot-Änderungen mit `superpowers:test-driven-development`.
- Jede sichtbare Änderung im Browser prüfen (`npx vite preview`), Desktop 1440×900 und Mobil 375×812, Online-Ablauf mit zwei Tabs `?net=local`. Screenshot als Nachweis.
- Vor „fertig“ einer Phase: `superpowers:verification-before-completion`, danach `code-review`. Nach Phase 2 zusätzlich `security-review`.
- Keine neuen Abhängigkeiten ohne Begründung. Was CSS, Web Animations API oder ein paar Zeilen TypeScript leisten, braucht keine Bibliothek.
- Am Ende jeder Phase `HANDOFF.md` und `STAND.md` aktualisieren (ohne Zahlen, die veralten).

## Phase 1: Spielgefühl und Animationen
Ziel: Jede Aktion auf dem Brett ist ohne Lesen verständlich.
- Bewegungssystem nach dem Prinzip von `chessground/src/anim.ts`: alle Figuren, die sich zwischen zwei Zuständen bewegen, werden interpoliert (auch Rochade, en passant, Kundschafter-Tausch, Zurückspulen in der Zugliste). Geschlagene Figuren blenden kurz aus statt zu verschwinden. Figuren-IDs aus `State` als Schlüssel nutzen.
- Bewegungs-Tokens zentral in `src/app.css` (Dauer kurz/mittel/lang, zwei Easings). Normale Züge 150–220 ms, Fähigkeiten bis 450 ms, nichts länger.
- Eigene Animation pro Karte, aus den Kartenfarben `--evo`, `--hero`, `--champ` abgeleitet: Schildträger (Schild über den drei Figuren, solange aktiv), Bollwerk, Seher (Figur versteinert sichtbar, Restzüge als Zähler), Kundschafter (Tausch im Bogen), Monarch (Gleiten mit Spur), Kaiserin (Sprung im Bogen, danach sichtbar als „König-Modus“ bis zum Ende der Einschränkung).
- Evolution: Ladungsanzeige direkt an der Figur (kleine Segmente), beim Freischalten ein kurzer, deutlicher Moment. Der Gegner muss sehen, dass eine Evolution kurz bevorsteht.
- Schach: König-Feld pulsiert einmal. Matt: kurze Sequenz, dann Ergebnisdialog.
- Bot-Zug: sichtbares Nachdenken an der Gegnerleiste, Denkzeit menschlich gestreut (kurz bei erzwungenen Zügen, länger in kritischen Stellungen), danach animierter Zug.
- Töne pro Ereignis in `src/lib/sound.ts` abstimmen, auf Mobil zusätzlich `navigator.vibrate` bei Schlag und Schach (abschaltbar).
- `prefers-reduced-motion` und die vorhandene `no-motion`-Einstellung schalten alles auf sofortige Zustandswechsel.
- Skills: `frontend-design`, Awwwards-MCP (`search_motion`, `get_motion_dna`) für Referenzen, `impeccable` für Polish.
- Fertig, wenn: jede Aktionsart eine Animation hat, keine Animation Eingaben blockiert (Prämoves bleiben möglich), 60 fps auf einem Mittelklasse-Handy (Chrome DevTools, 4× CPU-Drosselung), Tests grün.

## Phase 2: Sicherheit und gewertete Partien
Befunde S1 bis S10 aus `docs/AUDIT.md`, in dieser Reihenfolge:
1. S2 Geister in der Warteschlange (`last_seen`, Ablauf, `pagehide`).
2. S3 `pg_cron` für `finalize_stale()`.
3. S1 Ergebnis serverseitig prüfen: Züge mitschreiben, Edge Function spielt sie mit derselben `src/core/chess.ts` nach und setzt das Ergebnis. Danach S4 und S5.
4. S6 `.env` aus dem Repo, Werte als GitHub-Actions-Variablen, `.env.example`.
5. S7 CSP als Meta-Tag, S8 Namen eindeutig, S9 Captcha.
6. S10 Impressum und Datenschutzerklärung als eigene Seiten. Die Inhalte (Name, Anschrift) liefert der Nutzer, frag ihn danach, erfinde nichts.
- Schemaänderungen idempotent in `supabase/schema.sql`, Ablauf in `docs/ONLINE.md` beschreiben. Den SQL-Editor bedient der Nutzer.
- Fertig, wenn: ein Verlierer die Wertung nicht mehr verhindern kann (Test mit zwei Konten), ein geschlossener Tab nach spätestens 30 s aus der Suche fällt, `security-review` ohne offene hohe Befunde.

## Phase 3: Bot mit Charakter und mehr Stärke
- Engine schneller machen, ohne Regeln zu ändern: Zobrist-Hash statt String-Schlüssel, Transpositionstabelle, Make/Unmake im Suchpfad, danach Null-Move-Pruning und Late-Move-Reductions. `play()` bleibt der einzige Weg für Netzeingaben. Jede Optimierung mit Perft-artigem Test absichern (gleiche Zuganzahl wie vorher auf einem festen Stellungsset).
- Ergebnisgründe in der Engine als Codes statt deutscher Texte (Protokollversion erhöhen, weil sich der Regel-Fingerabdruck ändert).
- 5–7 Bots mit Name, Porträt (eigene Illustration oder abstrakt, keine echten Personen), Elo-Schätzung, Stil über Suchparameter und Bewertungsgewichte (z. B. Fähigkeiten früh oder spät, Angriff oder Sicherheit), kurze Sprüche über das vorhandene Emote-System. Vorbild `lila/ui/botPlay`.
- Bot-Heuristik für den Kundschafter, damit die Simulation ihn überhaupt bewertet.
- Elo der Bots per `npm run sim` gegeneinander kalibrieren.
- Fertig, wenn: „Meister“ mindestens 2 Halbzüge tiefer rechnet als vorher bei gleicher Zeit, die Bots in der Simulation in der erwarteten Reihenfolge abschneiden, Tests grün.

## Phase 4: Startseite, Partie-Layout, Mobil
- Mit `inspo` eine Richtung finden, die zum vorhandenen Ton passt (dunkler Holztisch, Serif-Überschriften, Kartenfarben). Drei Varianten zeigen, der Nutzer wählt.
- Startseite: eine Hauptaktion „Spielen“ mit Schnellwahl (zuletzt genutzte Einstellungen, Bedenkzeiten), darunter Tagesrätsel und Kampagnenfortschritt, alles andere in eine ruhige Sekundärnavigation. Eine kleine, sich selbst abspielende Brett-Demo zeigt Evolution, Held und Champion.
- Partie: Spielerleisten direkt über und unter dem Brett (Name, Bot-Porträt, Uhr, geschlagene Figuren, Materialvorteil). Karten als kompakte Chips mit Ladung und Bereitschaft, Details auf Hover bzw. als Bottom-Sheet. In der Spiegelpartie jede Karte nur einmal zeigen.
- Mobil: Brett volle Breite, Fähigkeiten ohne Scrollen erreichbar, Kopfzeile einzeilig.
- `App.svelte` aufteilen: eine Komponente pro Bildschirm, Online-Ablauf in ein eigenes Modul, Hash-Router, damit Zurück-Knopf und Links funktionieren. Vorher `ponytail-audit` laufen lassen, was dabei wegfallen kann.
- Fertig, wenn: neue Spieler ohne Anleitung in zwei Klicks gegen den Bot spielen, Zurück-Knopf überall sinnvoll, Mobil ohne horizontales Scrollen, Lighthouse Accessibility ≥ 95.

## Phase 5: Analyse und Schach-Handwerk
- SAN mit Figurinen (Sprache wählbar), eigene, dokumentierte PGN-Erweiterung für Fähigkeiten.
- Eröffnungsname aus `src/lib/openings.ts`, solange noch keine Fähigkeit eingesetzt wurde.
- Nach der Partie: Bewertungsleiste, Bewertungsgraph (`dataviz`), beste Alternative als Pfeil, Fehler markiert, die vorhandenen Schlüsselmomente integriert. Rechnung im Web Worker.
- Fertig, wenn: eine Partie gegen den Bot sich danach Zug für Zug nachvollziehen lässt.

## Phase 6: Plattform
- PWA: Manifest, Service Worker, Bot/Rätsel/lokale Partien offline. Update-Hinweis statt stiller Aktualisierung mitten in einer Partie.
- OG-Bilder für Einladungs- und Replay-Links.
- Rätsel- und Rush-Daten per `import()` nachladen.
- Playwright-Smoke-Test (Bot-Partie, zwei Tabs online) in `npm test` oder als eigenes Skript in der Deploy-Action.

## Balance (laufend, parallel)
- Nach Phase 3 die Simulation mit deutlich mehr Partien pro Paarung laufen lassen, Ergebnis mit `card_winrates()` aus echten Partien vergleichen.
- Hypothesen aus Abschnitt 6 in `docs/AUDIT.md` als Bericht mit Zahlen vorlegen. Nichts an Kartenwerten ändern ohne OK des Nutzers.

## Was du nicht tust
- Keine Kartenpacks, Lootboxen oder Käufe mit Spielwirkung.
- Keine Zufallsereignisse in der Partie (die Engine bleibt deterministisch).
- Keinen fremden Skill installieren, ohne ihn vorher mit `NVIDIA/SkillSpector` zu prüfen und den Nutzer zu fragen.
- Keine erfundenen Texte für Recht, Impressum oder Preise.
