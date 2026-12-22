# Kein eigener Server: GitHub Pages, P2P und Supabase, Cloudflare TURN geplant

Gambit Ascend ist ein Hobbyprojekt, das nichts kosten und keine Wartung eines Rechners verlangen darf. Deshalb gibt es keinen eigenen Server: Die Seite liegt auf GitHub Pages, Partien ohne Konto laufen P2P über WebRTC, Konten, gewertete Partien und Zähler über Supabase (Free-Plan, Edge Functions, pg_cron).

## TURN: geplant, noch nicht in Betrieb

Für Verbindungen hinter strengen NATs soll Cloudflare TURN dazukommen, dessen kurzlebige Zugangsdaten eine Supabase Edge Function ausgibt ([#6](https://github.com/MaxSch73/gambit-ascend/issues/6)). Der Code dafür ist vorbereitet (`src/lib/turn.ts`, `supabase/functions/turn`, Block „TURN“ in `supabase/schema.sql`), live gibt es noch keine Weiterleitung: Scheitert die Direktverbindung, erklärt das die Seite und bietet eine Partie gegen den Bot an. Inbetriebnahme: `docs/ONLINE.md`, „Weiterleitung“.

Cloudflare verlangt dafür eine hinterlegte Zahlungsart und kennt keine harte Kostengrenze. Das wird nur in Kauf genommen, weil die Function selbst weit unter dem Freikontingent sperrt und im Zweifel nichts ausgibt (Grenzen im selben Schema-Block).

## Considered Options

- **Gratis-VM (z. B. Oracle Always Free)**: verworfen, verlangt Kreditkarte ohne eine solche Sperre, Betriebssystem-Updates und Absicherung in eigener Verantwortung.
- **Alles über Supabase Realtime statt P2P**: verworfen, verbraucht das Gratis-Kontingent und verlangt für jede Partie ein Konto oder anonyme Sitzungen.

## Consequences

- Der Free-Plan pausiert ein Supabase-Projekt bei zu wenig Datenbank-Aktivität; die minütlichen pg_cron-Jobs halten es aktiv.
- Was ein Server sonst übernehmen würde (Partien speichern, Ergebnisse prüfen), geht nur für angemeldete Spieler oder bleibt beim Client.
