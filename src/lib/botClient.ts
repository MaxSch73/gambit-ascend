// Typed browser client for the Gambit-Ascend bot Web Worker.
// Safely clones Svelte 5 $state proxies before postMessage, terminates busy workers
// on cancel/dispose, and seamlessly falls back to async main-thread computation
// whenever Web Workers are unavailable, blocked by CSP/file://, 404 after deploy, or time out.

import type { State } from '../core/chess.ts';
import type { BotLevel, BotResult } from './bot.ts';
import type { GameReview } from './analysis.ts';
import type { BotWorkerRequest, BotWorkerResponse } from './botWorker.ts';

export interface BotClient {
  requestMove(
    state: State,
    level: BotLevel,
    opts?: { timeBudgetMs?: number; seed?: number; bot?: string },
  ): Promise<BotResult | null>;
  /** Partieanalyse (review.ts); null, wenn abgebrochen. */
  analyzeGame(states: State[], maxMoments?: number): Promise<GameReview | null>;
  cancel(): void;
  dispose(): void;
}

export interface BotClientOptions {
  /** Safety timeout (ms) before a non-responding Worker request falls back locally. Default: 5000. */
  watchdogMs?: number;
}

interface PendingEntry {
  req: BotWorkerRequest;
  resolve: (value: unknown) => void;
  timer: ReturnType<typeof setTimeout> | null;
  inFallback: boolean;
}

const DEFAULT_WATCHDOG_MS = 5000;

/** Plain JSON clone so Svelte 5 reactive $state proxies never throw DataCloneError. */
const plainClone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function createBotClient(options?: BotClientOptions): BotClient {
  const baseWatchdogMs = Math.max(20, options?.watchdogMs ?? DEFAULT_WATCHDOG_MS);

  let worker: Worker | null = null;
  let workerHealthy = false;
  let workerBroken = false;
  let disposed = false;
  let nextId = 1;
  const pending = new Map<number, PendingEntry>();

  const clearEntryTimer = (entry: PendingEntry) => {
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
  };

  const settleEntryWithFallback = (id: number, entry: PendingEntry) => {
    if (entry.inFallback) return;
    clearEntryTimer(entry);
    entry.inFallback = true;
    entry.timer = setTimeout(async () => {
      entry.timer = null;
      if (disposed || !pending.has(id)) return;
      try {
        // Erst bei Bedarf laden: Suche und Analyse gehören sonst in den Worker, nicht ins Hauptpaket
        const req = entry.req;
        if (req.type === 'analyze') {
          const { reviewGameAsync } = await import('./review.ts');
          // Abgebrochen, wenn cancel()/dispose() den Eintrag entfernt haben
          const review = await reviewGameAsync(req.states, () => disposed || pending.get(id) !== entry, { maxMoments: req.maxMoments });
          if (pending.get(id) === entry) { pending.delete(id); entry.resolve(review); }
          return;
        }
        const { handleBotWorkerRequest } = await import('./botWorker.ts');
        if (disposed || pending.get(id) !== entry) return;
        pending.delete(id);
        const resp = handleBotWorkerRequest(req);
        entry.resolve(resp.type === 'move' ? resp.result : resp.review);
      } catch {
        if (pending.get(id) === entry) pending.delete(id);
        entry.resolve(null);
      }
    }, 0);
  };

  const fallbackAllPending = () => {
    for (const [id, entry] of pending.entries()) {
      settleEntryWithFallback(id, entry);
    }
  };

  const settleAllCancelled = () => {
    for (const entry of pending.values()) {
      clearEntryTimer(entry);
      entry.resolve(null);
    }
    pending.clear();
  };

  const terminateWorker = () => {
    if (worker) {
      const w = worker;
      worker = null;
      workerHealthy = false;
      w.onmessage = null;
      w.onerror = null;
      w.onmessageerror = null;
      try {
        w.terminate();
      } catch {
        // Ignore terminate errors on already-closed workers.
      }
    }
  };

  const handleWorkerFailure = (failedWorker: Worker) => {
    if (!workerHealthy) {
      // Worker failed before completing even a single request (e.g. 404 chunk after deploy,
      // MIME/module error, or silent worker block): avoid re-spawning broken workers every turn.
      workerBroken = true;
    }
    if (worker === failedWorker) {
      terminateWorker();
    } else {
      try {
        failedWorker.terminate();
      } catch {
        // Ignore
      }
    }
    if (!disposed) {
      fallbackAllPending();
    } else {
      settleAllCancelled();
    }
  };

  const ensureWorker = (): Worker | null => {
    if (disposed || workerBroken || typeof Worker === 'undefined') return null;
    if (worker) return worker;

    let w: Worker;
    try {
      w = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      // Synchronous throw under strict CSP, file:// origin, or restricted WebViews.
      workerBroken = true;
      return null;
    }

    workerHealthy = false;

    w.onmessage = (ev: MessageEvent<BotWorkerResponse>) => {
      const msg = ev?.data;
      if (!msg || typeof msg.id !== 'number') return;
      workerHealthy = true;
      const entry = pending.get(msg.id);
      if (!entry || entry.inFallback) return;
      clearEntryTimer(entry);
      pending.delete(msg.id);
      if (msg.type === 'move') entry.resolve(msg.result);
      else entry.resolve(msg.review);
    };

    w.onerror = (ev) => {
      ev?.preventDefault?.();
      handleWorkerFailure(w);
    };

    w.onmessageerror = () => {
      handleWorkerFailure(w);
    };

    worker = w;
    return worker;
  };

  // Eine laufende Analyse ist überholt, sobald ein Zug oder eine neue Analyse gefragt ist: sonst wartete die Anfrage
  // im Worker dahinter, und der Watchdog hielte ihn für hängen geblieben.
  const dropAnalysis = () => {
    for (const entry of pending.values()) if (entry.req.type === 'analyze') return client.cancel();
  };

  const computeWatchdogMs = (req: BotWorkerRequest): number => {
    if (req.type === 'move' && typeof req.timeBudgetMs === 'number' && Number.isFinite(req.timeBudgetMs)) {
      return Math.max(baseWatchdogMs, Math.ceil(req.timeBudgetMs) + 2500);
    }
    // Analyse einer langen Partie darf im Worker dauern; ein zu früher Fallback würde den Haupt-Thread blockieren
    // Die Suche hat feste Tiefe statt Zeitbudget: auf langsamen Geräten wächst die Dauer mit der Partielänge
    return req.type === 'analyze' ? Math.max(baseWatchdogMs, 120000, req.states.length * 2000) : baseWatchdogMs;
  };

  const send = <T>(req: BotWorkerRequest): Promise<T> => {
    if (disposed) {
      return Promise.resolve(null as T);
    }

    const w = ensureWorker();
    if (!w) {
      // Headless / Node / SSR / CSP / stale-deploy fallback: compute asynchronously on next macrotask
      // so UI updates (such as the human's move & thinking indicator) paint cleanly first.
      return new Promise<T>((resolve) => {
        const entry: PendingEntry = {
          req,
          resolve: resolve as (v: unknown) => void,
          timer: null,
          inFallback: false,
        };
        pending.set(req.id, entry);
        settleEntryWithFallback(req.id, entry);
      });
    }

    return new Promise<T>((resolve) => {
      const timeoutMs = computeWatchdogMs(req);
      const entry: PendingEntry = {
        req,
        resolve: resolve as (v: unknown) => void,
        timer: setTimeout(() => {
          if (!disposed && pending.has(req.id) && !entry.inFallback) {
            handleWorkerFailure(w);
          }
        }, timeoutMs),
        inFallback: false,
      };
      pending.set(req.id, entry);

      try {
        w.postMessage(req);
      } catch {
        handleWorkerFailure(w);
      }
    });
  };

  const client: BotClient = {
    requestMove(state, level, opts) {
      if (disposed) return Promise.resolve(null);
      dropAnalysis();
      try {
        const req: BotWorkerRequest = {
          id: nextId++,
          type: 'move',
          state: plainClone(state),
          level,
          bot: opts?.bot,
          timeBudgetMs: opts?.timeBudgetMs,
          seed: opts?.seed,
        };
        return send<BotResult | null>(req);
      } catch {
        return Promise.resolve(null);
      }
    },

    analyzeGame(states, maxMoments) {
      if (disposed) return Promise.resolve(null);
      dropAnalysis();
      try {
        const req: BotWorkerRequest = {
          id: nextId++,
          type: 'analyze',
          states: plainClone(states),
          maxMoments,
        };
        return send<GameReview | null>(req);
      } catch {
        return Promise.resolve(null);
      }
    },

    cancel() {
      // Terminating an actively searching worker stops CPU usage immediately;
      // the next request lazily spawns a fresh worker (unless workers are broken in this environment).
      if (pending.size > 0) {
        terminateWorker();
        settleAllCancelled();
      }
    },

    dispose() {
      disposed = true;
      terminateWorker();
      settleAllCancelled();
    },
  };
  return client;
}
