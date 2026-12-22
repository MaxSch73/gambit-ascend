// Warteschlange der gewerteten Partien: Suche, Treffer, Abbruch, Fehler. Ohne Svelte, Port auf `app` (ADR 0002); die
// Server-Aufrufe (account.svelte.ts) und das Betreten der Partie kommen als Adapter, die Takte setzt ranked.svelte.ts.
import { accountErrorKey } from './accountError.ts';
import { singleFlight } from './singleFlight.ts';
import type { RankedMatch } from './account.svelte.ts';
import type { App } from './session.svelte.ts';

export type QueueView = Pick<App, 'queueSince' | 'queueErr' | 'queueNow' | 'rankTc' | 'rankFormat' | 'screen'>;

export interface QueuePort {
  view: QueueView;
  server: {
    join(tc: string, format: string): Promise<string | null>;
    poll(): Promise<string | null>;
    leave(): Promise<void>;
    leaveOnExit(): void;
    load(id: string): Promise<RankedMatch | null>;
  };
  /** Gefundene Partie betreten. */
  enter(m: RankedMatch): Promise<void>;
}

export function createQueue(o: QueuePort) {
  const v = o.view;

  /** Treffer. Läuft je Partie nur einmal gleichzeitig (siehe singleFlight.ts). */
  const matched = singleFlight((id: string) => id, async (id: string) => {
    const m = await o.server.load(id);
    if (!m) return;
    v.queueSince = null;
    await o.enter(m);
  });

  return {
    async start(now = Date.now()) {
      v.queueErr = null;
      try {
        v.queueSince = now;
        const id = await o.server.join(v.rankTc, v.rankFormat);
        if (id) await matched(id);
      } catch (e) {
        v.queueSince = null;
        v.queueErr = accountErrorKey(e);
      }
    },
    /** Ein Takt der Suche: nachsehen, ob ein Gegner gefunden wurde. */
    async poll() {
      if (v.queueSince === null || v.screen !== 'queue') return;
      try {
        const id = await o.server.poll();
        if (id && v.queueSince !== null) await matched(id);
      } catch {
        // nächster Versuch im nächsten Takt
      }
    },
    /** Ein Takt der Sekundenanzeige. */
    tick(now = Date.now()) {
      v.queueNow = now;
    },
    async cancel() {
      v.queueSince = null;
      await o.server.leave().catch(() => {});
    },
    /** Tab wird geschlossen: während der Suche sofort abmelden. */
    exit() {
      if (v.queueSince !== null) o.server.leaveOnExit();
    },
  };
}
