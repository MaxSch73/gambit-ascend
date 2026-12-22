# `app` bleibt ein reaktives Sammelobjekt, Logik ohne Svelte hängt über Ports daran

`app` (`src/lib/session.svelte.ts`) ist absichtlich ein einziges reaktives Objekt mit dem Zustand aller Bildschirme, weil Svelte 5 Reaktivität über `$state`-Felder eines Objekts am einfachsten durch alle Bildschirme trägt. Logik, die ohne Svelte testbar sein soll, besitzt ihren eigenen Zustand und schreibt nur, was angezeigt wird, über einen Port `Pick<App, …>` hinein: der Raum (`src/lib/room.ts`) und das Zugprotokoll der gewerteten Partie (`src/lib/rankedLog.ts`). Die Supabase-Aufrufe in `src/lib/account.svelte.ts` bleiben flache Adapter; `ranked.svelte.ts` setzt aus ihnen den Server-Adapter des Zugprotokolls zusammen.

## Considered Options

- **`app` in mehrere Zustandsobjekte aufteilen** (UI, Raum, gewertete Partie): verworfen. Verbindung und Timer liegen schon im Raum; was in `app` bleibt, ist Anzeige. Ein Aufteilen verschiebt nur Felder und macht kein Modul tiefer.
- **Die Server-Aufrufe der gewerteten Partie in ein eigenes Modul `rankedServer.ts`**: verworfen, reine Verschiebung; sie bestehen den Deletion-Test dort so wenig wie in `account.svelte.ts`.
- **Zugprotokoll speichert seinen Zustand selbst** statt in `app.ranked` (sessionStorage): verworfen, solange das Wiederherstellen nach Neuladen nur mit zwei echten Konten im Browser prüfbar ist.

## Consequences

- Neue Logik mit eigenem Zustand bekommt ein Modul ohne Svelte und einen `Pick<App, …>`-Port, statt Felder und Timer in `app` abzulegen.
- `app.ranked` trägt weiter die Daten des Zugprotokolls mit, damit sie ein Neuladen überstehen.
