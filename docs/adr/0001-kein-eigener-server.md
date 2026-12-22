# Kein eigener Server: GitHub Pages, P2P, Supabase und Cloudflare TURN

Gambit Ascend ist ein Hobbyprojekt, das nichts kosten und keine Wartung eines Rechners verlangen darf. Deshalb gibt es keinen eigenen Server: Die Seite liegt auf GitHub Pages, Partien ohne Konto laufen P2P über WebRTC, Konten, gewertete Partien und Zähler über Supabase (Free-Plan, Edge Functions, pg_cron), und für Verbindungen hinter strengen NATs kommt Cloudflare TURN dazu, dessen kurzlebige Zugangsdaten eine Supabase Edge Function ausgibt. Cloudflare verlangt dafür eine hinterlegte Zahlungsart und kennt keine harte Kostengrenze; der Maintainer nimmt das in Kauf, weil die Function selbst weit unter dem Freikontingent sperrt und im Zweifel nichts ausgibt (Grenzen in `supabase/schema.sql`, Block „TURN“).

## Considered Options

- **Gratis-VM (z. B. Oracle Always Free)**: verworfen, verlangt Kreditkarte ohne eine solche Sperre, Betriebssystem-Updates und Absicherung in eigener Verantwortung.
- **Alles über Supabase Realtime statt P2P**: verworfen, verbraucht das Gratis-Kontingent und verlangt für jede Partie ein Konto oder anonyme Sitzungen.

## Consequences

- Der Free-Plan pausiert ein Supabase-Projekt bei zu wenig Datenbank-Aktivität; die minütlichen pg_cron-Jobs halten es aktiv.
- Was ein Server sonst übernehmen würde (Spielstand speichern, Ergebnisse prüfen), geht nur für angemeldete Spieler oder bleibt beim Client.
