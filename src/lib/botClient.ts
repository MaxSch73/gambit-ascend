// Typed browser client for the Gambit-Ascend bot Web Worker.
// Safely clones Svelte 5 $state proxies before postMessage, terminates busy workers
// on cancel/dispose, and falls back gracefully when Web Workers are unavailable.

import type { State } from '../core/chess.ts';
import type { BotLevel, BotResult, KeyMoment } from './bot.ts';
import {
  handleBotWorkerRequest,
  type BotWorkerRequest,
  type BotWorkerResponse,
} from './botWorker.ts';

export interface BotClient {
  requestMove(
    state: State,
    level: BotLevel,
    opts?: { timeBudgetMs?: number; seed?: number },
  ): Promise<BotResult | null>;
  analyzeGame(states: State[], maxMoments?: number): Promise<KeyMoment[]>;
  cancel(): void;
  dispose(): void;
}

interface PendingEntry {
  type: 'move' | 'analyze';
  resolve: (value: unknown) => void;
}

/** Plain JSON clone so Svelte 5 reactive $state proxies never throw DataCloneError. */
const plainClone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function createBotClient(): BotClient {
  let worker: Worker | null = null;
  let disposed = false;
  let nextId = 1;
  const pending = new Map<number, PendingEntry>();

  const settleAllCancelled = () => {
    for (const entry of pending.values()) {
      entry.resolve(entry.type === 'move' ? null : []);
    }
    pending.clear();
  };

  const ensureWorker = (): Worker | null => {
    if (disposed || typeof Worker === 'undefined') return null;
    if (worker) return worker;

    const w = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<BotWorkerResponse>) => {
      const msg = ev.data;
      if (!msg || typeof msg.id !== 'number') return;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.type === 'move') entry.resolve(msg.result);
      else entry.resolve(msg.moments);
    };
    w.onerror = () => {
      // Recover cleanly on unexpected worker crash without leaving hanging promises.
      if (worker === w) {
        w.terminate();
        worker = null;
      }
      settleAllCancelled();
    };
    worker = w;
    return worker;
  };

  const terminateWorker = () => {
    if (worker) {
      worker.terminate();
      worker = null;
    }
  };

  const send = <T>(req: BotWorkerRequest): Promise<T> => {
    if (disposed) {
      return Promise.resolve((req.type === 'move' ? null : []) as T);
    }

    const w = ensureWorker();
    if (!w) {
      // Headless / Node / SSR fallback: compute asynchronously on a microtask.
      const id = req.id;
      return new Promise<T>((resolve) => {
        pending.set(id, { type: req.type, resolve: resolve as (v: unknown) => void });
        queueMicrotask(() => {
          const entry = pending.get(id);
          if (!entry) return;
          pending.delete(id);
          const resp = handleBotWorkerRequest(req);
          if (resp.type === 'move') entry.resolve(resp.result);
          else entry.resolve(resp.moments);
        });
      });
    }

    return new Promise<T>((resolve) => {
      pending.set(req.id, { type: req.type, resolve: resolve as (v: unknown) => void });
      w.postMessage(req);
    });
  };

  return {
    requestMove(state, level, opts) {
      const req: BotWorkerRequest = {
        id: nextId++,
        type: 'move',
        state: plainClone(state),
        level,
        timeBudgetMs: opts?.timeBudgetMs,
        seed: opts?.seed,
      };
      return send<BotResult | null>(req);
    },

    analyzeGame(states, maxMoments) {
      const req: BotWorkerRequest = {
        id: nextId++,
        type: 'analyze',
        states: plainClone(states),
        maxMoments,
      };
      return send<KeyMoment[]>(req);
    },

    cancel() {
      // Terminating an actively searching worker stops CPU usage immediately;
      // the next request lazily spawns a fresh worker.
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
}
