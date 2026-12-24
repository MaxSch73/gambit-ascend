// Speichern und Verlassen einer Online-Partie, ohne Svelte (ADR 0002). Aufrufer: online.svelte.ts und tests/room.test.ts.
import type { Match } from './match.ts';
import { currentRecord, resetRoomView, type Room, type RoomView } from './room.ts';
import type { App } from './session.svelte.ts';
import { recKey, writeJson } from './storage.ts';

/** Was das Verlassen an der Oberfläche zurücksetzt. */
export type LeaveView = RoomView & Pick<App, 'watchers' | 'botDraftTimer'>;

/** Stand der Online-Partie im Gerätespeicher ablegen, damit Neuladen oder Tab-Schließen sie nicht beendet. */
export function saveRecord(v: Pick<App, 'game' | 'clock' | 'room' | 'drawOffer' | 'handedOver' | 'isHost'>) {
  const rec = currentRecord(v);
  // Abgelöst: der Stand gehört jetzt dem anderen Gerät
  if (!rec || v.handedOver) return;
  writeJson(recKey(v.room, v.isHost), rec);
}

/** Raum verlassen: Verbindung schließen, Anzeige und Partie zurücksetzen, zurück zur Startseite. */
export function leaveRoom(v: LeaveView, o: { room: Pick<Room, 'close'> | null; match: Pick<Match, 'reset'>; cancelBot(): void; clearHash(): void }) {
  o.room?.close();
  o.cancelBot();
  clearTimeout(v.botDraftTimer);
  resetRoomView(v);
  o.match.reset('none');
  v.room = '';
  v.watchers = 0;
  v.ranked = null;
  o.clearHash();
  v.screen = 'home';
}
