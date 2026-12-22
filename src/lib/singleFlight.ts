// Ein asynchroner Ablauf je Schlüssel gleichzeitig: ein zweiter Aufruf, während der erste noch läuft, bekommt dasselbe Versprechen.
// Gebraucht für das Betreten einer gewerteten Partie (queue.ts): Die Warteschlange fragt alle 2 s nach, und `poll_queue` liefert dieselbe
// Partie-ID bis zu 2 Minuten lang. Dauert das Laden länger als ein Takt, liefe der Ablauf sonst doppelt und registrierte einen
// zweiten Schlüssel, den der Server (`register_key`, nur einmal je Partie) verwirft: Die Partie würde nicht gewertet.

export function singleFlight<A extends unknown[], R>(key: (...args: A) => string, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  const running = new Map<string, Promise<R>>();
  return (...args: A) => {
    const k = key(...args);
    const cur = running.get(k);
    if (cur) return cur;
    const p = fn(...args).finally(() => running.delete(k));
    running.set(k, p);
    return p;
  };
}
