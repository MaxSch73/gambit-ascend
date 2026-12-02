# Übergabe an die nächste Session (2. Dezember 2026)

Vor dem Start: `git pull`, dann [CLAUDE.md](CLAUDE.md) (Regeln, Prüfbefehle) und [STAND.md](STAND.md) lesen. Agenten arbeiten direkt auf `main`, jeder Push geht live. Was wann gebaut wurde, steht in `git log`.

## Zuletzt erledigt
- **Ausbau Phase 6 (Plattform)**: PWA mit handgeschriebenem Service Worker (`src/sw.js`, Plugin `sw` in `vite.config.ts`) und Update-Hinweis (`src/lib/UpdateToast.svelte`), festes Link-Vorschaubild (`public/og.png`, `npm run images`), Rätsel per `import()`, Smoke-Test `npm run smoke` auch in `.github/workflows/deploy.yml`. Geprüft: Update-Hinweis und Offline (Bot, Rush) im Browser. Ungeprüft: Installation als App auf echten Handys (iOS nutzt `icon-192.png` als Touch-Icon), Link-Vorschau in Messengern nach dem Deploy. Der Smoke-Test hängt an sichtbaren deutschen Texten („Gegen den Computer“, „Partie starten“, „Online spielen“, „Als Weiß starten“) und am `aria-label` der Brettfelder: wer die umbenennt, passt `scripts/smoke.ts` an. Neue Dateien in `public/` landen automatisch im Offline-Cache.
- **Ausbau Phase 3 (Engine und Bots)**: Suche mit Zobrist-Hash, Transpositionstabelle, Null-Move, LMR und verzögerter Zuglistenerzeugung (`src/lib/bot.ts`), Engine-Vorfilter und `searchStep` (`src/core/chess.ts`), abgesichert durch `tests/perft.test.ts`. Messung der Suchtiefe: `npm run bench`. Ergebnisgründe sind Codes (`ResultReason`), Texte nur in `src/lib/i18n.ts`, Protokollversion 4. Bots mit Charakter in `src/lib/bots.ts` (Porträt `src/lib/BotPortrait.svelte`), Elo per `npm run sim -- --bots`. Kundschafter-Heuristik: niedriger Haltewert plus Wurzelbonus (`scoutBonus`). Nicht umgesetzt: echtes Make/Unmake im Suchpfad, weil Kopieren laut Profil nur wenige Prozent kostet; Legalitätsprüfungen nutzen Make/Unmake schon (`kingSafeAfter`). Edge Function bei Gelegenheit neu deployen (`npm run fn:deploy`), Regeln sind unverändert.
- **Ausbau Phase 2 (Sicherheit)**: S1–S5, S7–S9 aus [docs/AUDIT.md](docs/AUDIT.md) umgesetzt. Gewertete Partien: signierte Züge, Edge Function `supabase/functions/ranked` wertet mit `src/core/ranked.ts`, Ablauf in [docs/ONLINE.md](docs/ONLINE.md). Schema und Function hat der Nutzer eingespielt. Offen: Test mit zwei echten Konten; S6 (`.env` raus, wartet auf GitHub-Variablen `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` vom Nutzer); S10 (Impressum/Datenschutz, wartet auf Name und Anschrift des Nutzers). Nach Änderungen an `chess.ts`, `ranked.ts` oder `clock.ts`: `npm run fn:deploy`.
- **Ausbau Phase 1 (Spielgefühl)** nach [docs/PROMPT-AUSBAU.md](docs/PROMPT-AUSBAU.md): Bewegungssystem in `src/Board.svelte` (Web Animations API, Figuren-ID als Schlüssel), Zustandsanimationen und Restzug-Zähler in `src/lib/PieceView.svelte`, Bewegungs-Tokens in `src/app.css`, Bot-Denkzeit `humanThinkMs` in `src/lib/ui.ts`, Vibration als Einstellung. Ungeprüft: 60 fps mit 4× CPU-Drosselung, Klangabstimmung pro Fähigkeit. Nächster Schritt: Phase 2 (S2, S3, S1 …).
- **Balance**: Simulation `scripts/balance-sim.ts` (`npm run sim`), schnellerer Bot, Kartenwerte angepasst. Methode und Änderungen: Abschnitt „Balance“ in `STAND.md`, Werte in `src/core/chess.ts`.
- **Regelentscheidungen des Nutzers**: Versteinerte Figuren greifen nicht an. Der Kundschafter darf mit versteinerten eigenen Figuren tauschen (steht im Kartentext). Die Kaiserin gilt für alle eigenen Damen. Zeitablauf gegen einen blanken König ist Remis.
- **Uhr**: läuft erst ab dem ersten Zug, mehr Bedenkzeiten (`TIME_CONTROLS` in `src/lib/clock.ts`).
- **UI**: Figuren-Set unabhängig vom Brett-Theme wählbar, Kreise erst beim Loslassen der Maus, größere Kartenleiste und Figuren-Icons, Menü-Knopf in der Partie braucht einen zweiten Klick.
- **Bot**: Fällt der Worker aus (z. B. 404 nach einem Deploy), rechnet der Haupt-Thread (`src/lib/botClient.ts`).
- **Neue Features (2. Dezember 2026)**: Tutorial, Tagesrätsel, Puzzle Rush, Kampagne, Bot-Elo, Karten-Auswertung, Prämoves, Konto/Warteschlange/Rangliste (Supabase), wöchentliche Balance-Simulation. Details in `STAND.md`.

## Offen
- **Gewertete Partien**: Ungetestet mit zwei echten Konten auf zwei Geräten (Anleitung am Ende von [docs/ONLINE.md](docs/ONLINE.md)). Google-Login ist noch nicht eingerichtet (Schritt 5 in [docs/ONLINE.md](docs/ONLINE.md)).
- **Gamification (Credits, Packs)**: nur überlegt, nicht gebaut. Vorschlag: Packs nur mit Optik (Bretter, Figuren-Sets), nie mit Karten, sonst entsteht eine Meta.
- **Kundschafter**: Der Bot setzt ihn jetzt ein (Heuristik in `src/lib/bot.ts`), die Simulation deutet eher auf eine schwache Karte. Vor Kartenänderungen braucht es mehr Partien und das OK des Nutzers.
- **Kartenleiste** mit größerer Schrift: im breiten Layout und online (`?net=local`) noch nicht geprüft.
- **Zeitablauf-Remis**: Nur der blanke König zählt als ungenügendes Material, nicht König plus Läufer oder Springer wie bei FIDE.
- `src/lib/openings.ts` (Eröffnungsnamen aus lichess chess-openings, CC0) liegt untracked im Ordner und ist nirgends eingebunden. Einbauen (Eröffnungsname in der Zugliste) oder löschen, wenn der Nutzer es entscheidet.
- Veralteter Kommentar in `src/core/chess.ts` beim Farbwechsler („kein Schach“): Der Code prüft das nicht.
- Weitere Ideen in [IDEEN.md](IDEEN.md).

## Nicht committen
`.claude/`, `Stockfish/`, `lichessrepos/` (letztere zwei stehen in `.gitignore`).

## Aufräumen
Worktrees unter `.claude/worktrees/` sind alle gemergt oder überholt, auch `happy-archimedes-a033be` (Branch `claude/happy-archimedes-a033be`, Inhalt ist auf `main`).
