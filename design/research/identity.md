# Identität: Gambit Ascend

Datum: 2026-12-02

- Zweck: Schach mit drei Karten pro Seite (Evolution, Held, Champion), gegen Bots, lokal, online per Link oder gewertet.
- Nutzer und Situation: Schachspieler, die etwas Neues probieren wollen, und Freunde, die per Link eingeladen werden; oft am Handy, die erste Partie ohne Anleitung.
- Aufgaben: sofort eine Partie starten (Bot oder Freund), während der Partie Karten im Blick haben und einsetzen, danach Ergebnis und Fortschritt sehen.
- Inhalt und Datenlage: Kartentexte und Werte aus `src/core/chess.ts`, alle Texte aus `src/lib/i18n.ts` (de/en), Bots mit Porträt und Elo aus `src/lib/bots.ts`, Rätsel, Tagesrätsel, Rush, Kampagne mit Kapiteln, Rangliste (mit Konto).
- Ton: ruhig und klar wie ein Brettspiel auf einem Holztisch, kein Casino, kein Gamer-Neon. Du-Form.
- Was die Seite nicht sein darf: kein Free-to-play-Shop-Look (keine Packs, Währungen, Glanzeffekte), kein Lichess-Klon, kein SaaS-Dashboard.
- Was nur sie hat: die drei Kartenfarben (Evolution gold `--evo`, Held blau `--hero`, Champion rot `--champ`) als Bedeutung, Fähigkeiten, die auf dem Brett sichtbar werden, Bots mit Charakter.
- Bestehendes Design: Tokens in `src/app.css` (Tisch-, Panel- und Linienfarben, drei Brettthemen walnut/slate/tournament, IBM Plex Sans + Source Serif 4, Bewegungsdauern und Easings). Bleibt: Kartenfarben mit Bedeutung, Brettthemen, Schriften als Ausgangspunkt. Slop-Audit des Bestands: `bestand/audit.md`.
- Geräte-Priorität: Mobil und Desktop gleich; Partie mobil hochkant mit Brett in voller Breite.
