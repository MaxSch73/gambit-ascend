// Ein Sitz (Raum plus Gastgeber oder Gast) gehört auf diesem Gerät genau einem Tab (#130), sonst überschreibt ein zweiter
// die gespeicherte Partie. Web Locks gibt der Browser beim Schließen, Neuladen und Absturz eines Tabs selbst frei.
// Ohne die API (oder wenn sie ablehnt) darf jeder Tab.

export interface SeatOpts {
  /** Ein anderer Tab hielt den Sitz und ist jetzt weg: Er gehört nun uns. */
  free?(): void;
  /** Sitz sofort nehmen (Übergabe-Link, gewertete Partie fortsetzen). */
  steal?: boolean;
  /** Ein anderer Tab hat uns den Sitz genommen. */
  stolen?(): void;
}

type Held = { name: string; holding: boolean; got: Promise<boolean>; drop(): void };

export function createSeatLock(locks: Pick<LockManager, 'request'> | null = globalThis.navigator?.locks ?? null) {
  let cur: Held | null = null;

  function release() {
    cur?.drop();
    cur = null;
  }

  /** `true`: Der Sitz gehört diesem Tab. `false`: Ein anderer hat ihn; sobald er frei wird, folgt `free`. */
  function claim(name: string, o: SeatOpts = {}): Promise<boolean> {
    if (cur?.name === name && (cur.holding || !o.steal)) return cur.got;
    release();
    const waiting = new AbortController();
    let done = () => {};
    const until = new Promise<void>((r) => (done = r));
    const entry: Held = { name, holding: false, got: Promise.resolve(true), drop: () => { waiting.abort(); done(); } };
    cur = entry;
    if (!locks) return entry.got;
    const hold = () => {
      entry.holding = true;
      entry.got = Promise.resolve(true);
      return until;
    };
    const got = new Promise<boolean>((resolve) => {
      const failed = () => {
        if (cur !== entry) return resolve(false); // selbst losgelassen
        if (!entry.holding) return resolve(true); // API lehnt ab
        cur = null;
        o.stolen?.();
      };
      locks.request(name, o.steal ? { steal: true } : { ifAvailable: true }, (lock) => {
        if (lock) {
          resolve(true);
          return hold();
        }
        resolve(false);
        locks.request(name, { signal: waiting.signal }, () => {
          if (cur !== entry) return;
          const held = hold();
          o.free?.();
          return held;
        }).catch(failed);
      }).catch(failed);
    });
    if (!entry.holding) entry.got = got;
    return got;
  }

  return { claim, release };
}
