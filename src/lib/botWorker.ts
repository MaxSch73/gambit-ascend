// Pure Web Worker entry point for non-blocking Gambit-Ascend bot play & post-game analysis.

import type { State } from '../core/chess.ts';
import { pickBotMove, type BotLevel, type BotResult } from './bot.ts';
import { reviewGame, type GameReview } from './review.ts';
import { botById, botOptions } from './bots.ts';

export type BotWorkerRequest =
  | {
      id: number;
      type: 'move';
      state: State;
      level: BotLevel;
      /** Bot mit Charakter (src/lib/bots.ts): seine Suchparameter und Gewichte statt der Stufe. */
      bot?: string;
      timeBudgetMs?: number;
      seed?: number;
    }
  | {
      id: number;
      type: 'analyze';
      states: State[];
      maxMoments?: number;
    };

export type BotWorkerResponse =
  | {
      id: number;
      type: 'move';
      result: BotResult | null;
    }
  | {
      id: number;
      type: 'analyze';
      review: GameReview;
    };

/** Pure message handler (also directly unit-testable without spawning a browser Worker). */
export function handleBotWorkerRequest(req: BotWorkerRequest): BotWorkerResponse {
  if (req.type === 'move') {
    const persona = req.bot ? botById(req.bot) : null;
    const result = persona
      ? pickBotMove(req.state, persona.level, { ...botOptions(persona), seed: req.seed })
      : pickBotMove(req.state, req.level, { timeBudgetMs: req.timeBudgetMs, seed: req.seed });
    return { id: req.id, type: 'move', result };
  }
  return { id: req.id, type: 'analyze', review: reviewGame(req.states, { maxMoments: req.maxMoments }) };
}

// Minimal WorkerGlobalScope shape compatible with both DOM and WebWorker TypeScript libs.
interface WorkerScope {
  onmessage: ((ev: MessageEvent<BotWorkerRequest>) => void) | null;
  postMessage(message: BotWorkerResponse): void;
}

const scope = globalThis as unknown as Partial<WorkerScope>;

// Register listener only inside an actual Worker context (never in Window or Node imports).
if (typeof window === 'undefined' && typeof scope.postMessage === 'function') {
  const post = scope.postMessage.bind(globalThis);
  scope.onmessage = (ev: MessageEvent<BotWorkerRequest>) => {
    const req = ev.data;
    if (!req || typeof req.id !== 'number') return;
    post(handleBotWorkerRequest(req));
  };
}
