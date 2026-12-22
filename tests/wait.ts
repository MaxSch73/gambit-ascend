// Warten in Tests ohne feste Zeiten: auf den Zustand oder darauf, dass alle gezählten Nachrichten zugestellt sind.
import { setImmediate as turn } from 'node:timers/promises';

let pending = 0;

/** Zustellung eines nachgebauten BroadcastChannel; `drain` wartet auf sie. */
export function deliver(fn: () => void): void {
  pending++;
  setTimeout(() => { pending--; fn(); }, 0);
}

/** Bis nichts mehr unterwegs ist, auch keine Antwort auf eine Antwort. */
export async function drain(): Promise<void> {
  do await turn(); while (pending);
}

/** Bis `cond` gilt. Die Grenze ist nur der Schutz vor einem hängenden Lauf, keine Anforderung an die Geschwindigkeit. */
export async function until(cond: () => unknown, what: string): Promise<void> {
  const end = performance.now() + 60_000;
  while (!cond()) {
    if (performance.now() > end) throw new Error('hängt: ' + what);
    await turn();
  }
}
