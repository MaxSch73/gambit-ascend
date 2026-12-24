// Abwechselnd wählen an diesem Gerät (lokal und gegen den Bot), ohne Svelte (ADR 0002): App und Test rufen dieselben Funktionen.
import type { Color, Kind, Loadout } from '../core/chess.ts';
import type { TimeControlId } from './clock.ts';
import type { BotId } from './bots.ts';
import { applyDraftMove, botDraftMove, draftLoadouts, draftProgress, draftSeat, isDraftComplete, type DraftSlot, type GameFormat } from './modes.ts';
import type { App, DraftSession } from './session.svelte.ts';

export interface LocalDraftPort {
  view: Pick<App, 'draftSession' | 'screen' | 'isHost' | 'botDraftTimer'>;
  startLocal(w: Loadout, b: Loadout, format: GameFormat, tc: TimeControlId): void;
  startBot(w: Loadout, b: Loadout, humanColor: Color, id: BotId, format: GameFormat, tc: TimeControlId): void;
  /** Zufall in [0, 1) für den Schritt des Bots. */
  random(): number;
}

type Session = Extract<DraftSession, { mode: 'local' | 'bot' }>;

/** Schritt übernehmen und nach dem letzten die Partie beginnen. */
function advance(o: LocalDraftPort, ds: Session, state: Session['state']) {
  const updated = { ...ds, state };
  o.view.draftSession = updated;
  if (!isDraftComplete(state)) return;
  const los = draftLoadouts(state);
  o.view.draftSession = null;
  if (updated.mode === 'local') o.startLocal(los.w, los.b, 'draft', updated.tc);
  else o.startBot(los.w, los.b, updated.myColor, updated.botId, 'draft', updated.tc);
}

/** Eigener Schritt; wer am Zug ist, prüft `applyDraftMove`. */
export function draftStep(o: LocalDraftPort, phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) {
  const ds = o.view.draftSession;
  if (!ds || ds.mode === 'online') return;
  const by = ds.mode === 'local' ? draftProgress(ds.state).actor : draftSeat(ds, o.view.isHost);
  if (!by) return;
  const next = applyDraftMove(ds.state, by, { phase, slot, kind });
  if (next) advance(o, ds, next);
}

/** Ist der Bot am Zug, macht er nach ~350 ms seinen Bann/Pick. Nach jeder Änderung neu aufrufen; die Rückgabe bricht ab. */
export function botDraftTurn(o: LocalDraftPort): (() => void) | undefined {
  const v = o.view;
  clearTimeout(v.botDraftTimer);
  const ds = v.draftSession;
  if (v.screen !== 'draft' || !ds || ds.mode !== 'bot') return;
  const prog = draftProgress(ds.state);
  if (prog.phase === 'done' || prog.actor === ds.myColor) return;
  v.botDraftTimer = setTimeout(() => {
    const cur = v.draftSession;
    if (!cur || cur.mode !== 'bot' || cur.state.step !== ds.state.step) return;
    const actor = draftProgress(cur.state).actor;
    const m = botDraftMove(cur.state, o.random());
    const next = actor && m ? applyDraftMove(cur.state, actor, m) : null;
    if (next) advance(o, cur, next);
  }, 350);
  return () => clearTimeout(v.botDraftTimer);
}

/** Kartenwahl verlassen, zurück zum Bildschirm davor (auch online). */
export function leaveDraft(v: LocalDraftPort['view']) {
  clearTimeout(v.botDraftTimer);
  const ds = v.draftSession;
  v.draftSession = null;
  if (ds?.mode === 'online') v.screen = 'lobby';
  else if (ds?.mode === 'bot') v.screen = 'botSetup';
  else v.screen = 'localSetup';
}
