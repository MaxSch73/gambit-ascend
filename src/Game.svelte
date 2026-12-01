<script lang="ts">
  import Board from './Board.svelte';
  import PlayerStrip from './PlayerStrip.svelte';
  import MoveList from './MoveList.svelte';
  import Icon from './lib/Icon.svelte';
  import { legalActions, inCheck, type State, type Action, type Color } from './core/chess';
  import { abilityHint, abilityPreview, gameEvents, isEvoMove, lastActionKind, replayStates } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import { champCopy, heroCopy, moveOfText, nameToMoveText, t } from './lib/i18n';
  import { play as sfx } from './lib/sound';

  let {
    s,
    actions,
    me,
    names,
    flipped,
    onact,
    onflip,
    onleave,
    leaveLabel,
    peerGone = false,
    notice = null,
    onrematch,
    onshowresult,
  }: {
    s: State;
    actions: Action[];
    me: Color | null;
    names: Record<Color, string>;
    flipped: boolean;
    onact: (a: Action) => void;
    onflip?: () => void;
    onleave: () => void;
    leaveLabel: string;
    peerGone?: boolean;
    /** Netzhinweis (z. B. abgewiesener Fremder), wird unter dem Status gezeigt. */
    notice?: string | null;
    onrematch?: () => void;
    onshowresult?: () => void;
  } = $props();

  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let hoverAbil = $state<'hero' | 'champ' | null>(null);
  let viewPly = $state<number | null>(null);
  let confirmResign = $state(false);
  let resignTimer: ReturnType<typeof setTimeout> | undefined;

  const states = $derived(replayStates(s.loadout.w, s.loadout.b, actions));
  const activePly = $derived(viewPly === null ? s.history.length : Math.min(viewPly, s.history.length));
  const viewingHistory = $derived(viewPly !== null && viewPly < s.history.length);
  const display = $derived(viewingHistory && states[activePly] ? states[activePly] : s);

  const legal = $derived(legalActions(s));
  const canAct = $derived(!s.result && (me === null || me === s.turn));
  const fromSel = $derived(sel === null || viewingHistory ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel));
  const heroHere = $derived(fromSel.filter((a) => a.t === 'hero'));
  const champHere = $derived(fromSel.filter((a) => a.t === 'champ'));
  const selKind = $derived(sel !== null && !viewingHistory ? display.board[sel]?.k : undefined);
  const top = $derived<Color>(flipped ? 'w' : 'b');
  const bottom = $derived<Color>(flipped ? 'b' : 'w');
  const check = $derived(!display.result && inCheck(display, display.turn));

  const evoMoves = $derived.by(() => {
    if (viewingHistory || sel === null) return undefined;
    const set = new Set<number>();
    for (const a of fromSel) {
      if (a.t === 'move' && isEvoMove(display, a)) set.add(a.to);
    }
    return set.size ? set : undefined;
  });

  const preview = $derived.by(() => {
    if (viewingHistory || abil || sel === null || !hoverAbil) return null;
    const squares = abilityPreview(display, sel, hoverAbil, legal);
    return squares.length ? { kind: hoverAbil, squares } : null;
  });

  const tr = $derived(t(prefs.lang));
  const hintMsg = $derived(!viewingHistory && canAct && sel !== null && !abil ? abilityHint(display, sel, legal, prefs.lang) : null);
  const lastKind = $derived(lastActionKind(display));

  const status = $derived.by(() => {
    if (s.result) return tr.gameOver;
    if (me === null) return s.turn === 'w' ? tr.whiteToMove : tr.blackToMove;
    return me === s.turn ? tr.yourTurn : nameToMoveText(names[s.turn], prefs.lang);
  });

  // Bei neuem Zug oder Partieende automatisch zurück zum aktuellen Stand
  let lastLiveKey = '';
  $effect(() => {
    const k = `${s.ply}:${s.history.length}:${s.result ? 1 : 0}`;
    if (lastLiveKey && lastLiveKey !== k) {
      viewPly = null;
      confirmResign = false;
    }
    lastLiveKey = k;
  });

  $effect(() => {
    void sel;
    void abil;
    void viewingHistory;
    hoverAbil = null;
  });

  // Klänge: aus dem Unterschied zum vorigen Zustand, nicht beim ersten Anzeigen
  let prev: State | null = null;
  $effect(() => {
    const cur = s;
    if (prev) gameEvents(prev, cur).forEach((e, i) => sfx(e, i * 0.08));
    prev = cur;
  });

  $effect(() => () => clearTimeout(resignTimer));

  /** Was bei der Zielwahl anzuklicken ist. */
  const aimText = $derived.by(() => {
    if (!abil || !selKind) return '';
    const key = `${abil}-${selKind}`;
    if (key === 'hero-n') return tr.aimHeroN;
    if (key === 'hero-b') return tr.aimHeroB;
    if (key === 'champ-k') return tr.aimChampK;
    if (key === 'champ-q') return tr.aimChampQ;
    return tr.aimDefault;
  });

  function selectPly(ply: number) {
    const clamped = Math.max(0, Math.min(s.history.length, ply));
    viewPly = clamped >= s.history.length ? null : clamped;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || s.history.length === 0) return;
    const t = e.target as HTMLElement | null;
    if (t) {
      if (t.isContentEditable) return;
      const tag = t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (t.closest('.board') || t.closest('[role="dialog"]')) return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); selectPly(activePly - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); selectPly(activePly + 1); }
    else if (e.key === 'Home') { e.preventDefault(); selectPly(0); }
    else if (e.key === 'End') { e.preventDefault(); selectPly(s.history.length); }
  }

  function useAbility(list: Action[], kind: 'hero' | 'champ') {
    hoverAbil = null;
    if (list.length === 1 && list[0].t === 'hero' && list[0].target === undefined) {
      sel = null;
      onact(list[0]);
    } else {
      abil = abil === kind ? null : kind;
    }
  }

  function resign() {
    if (s.result) return;
    if (!confirmResign) {
      confirmResign = true;
      clearTimeout(resignTimer);
      resignTimer = setTimeout(() => (confirmResign = false), 3000);
      return;
    }
    confirmResign = false;
    onact({ t: 'resign', c: me ?? s.turn });
  }
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="game">
  <div class="a-opp">
    <PlayerStrip s={display} c={top} name={names[top]} active={!display.result && display.turn === top} popover="below" />
  </div>
  <div class="a-moves">
    <MoveList history={s.history} {activePly} onselect={selectPly} />
  </div>
  <div class="a-board">
    <Board
      s={display}
      legal={viewingHistory ? [] : legal}
      canAct={canAct && !viewingHistory}
      {flipped}
      bind:sel
      bind:abil
      {onact}
      {evoMoves}
      {preview}
      {lastKind}
      {viewingHistory}
    />
  </div>
  <div class="a-me">
    <PlayerStrip s={display} c={bottom} name={names[bottom]} active={!display.result && display.turn === bottom} popover="above" />
  </div>

  <div class="a-actions">
    <div class="abil">
      {#if viewingHistory}
        <div class="hist-bar">
          <span class="tnum">{moveOfText(activePly, s.history.length, prefs.lang)}</span>
          <button type="button" class="hist-live" onclick={() => (viewPly = null)}>{tr.toLive}</button>
        </div>
      {:else if abil}
        <p class="hint" class:hero={abil === 'hero'} class:champ={abil === 'champ'}>
          <span class="aim-msg">{aimText}</span>
          <button type="button" class="txt" onclick={() => (abil = null)}>{tr.cancel} <kbd>Esc</kbd></button>
        </p>
      {:else if selKind && (heroHere.length || champHere.length)}
        {#if heroHere.length}
          {@const h = heroCopy(selKind, prefs.lang)!}
          <button
            type="button"
            class="ab hero"
            onclick={() => useAbility(heroHere, 'hero')}
            onmouseenter={() => (hoverAbil = 'hero')}
            onmouseleave={() => (hoverAbil = null)}
            onfocus={() => (hoverAbil = 'hero')}
            onblur={() => (hoverAbil = null)}
          >
            <span class="ic"><Icon name="diamond" /></span>
            <span class="tx"><b>{h.name}</b><small>{h.text}</small></span>
          </button>
        {/if}
        {#if champHere.length}
          {@const c = champCopy(selKind as 'k' | 'q', prefs.lang)}
          <button
            type="button"
            class="ab champ"
            onclick={() => useAbility(champHere, 'champ')}
            onmouseenter={() => (hoverAbil = 'champ')}
            onmouseleave={() => (hoverAbil = null)}
            onfocus={() => (hoverAbil = 'champ')}
            onblur={() => (hoverAbil = null)}
          >
            <span class="ic"><Icon name="crown" /></span>
            <span class="tx"><b>{c.name}</b><small>{c.text} {c.cost}</small></span>
          </button>
        {/if}
      {:else}
        <p class="status" class:check>{check ? tr.checkPrefix : ''}{status}</p>
        {#if hintMsg}<p class="ab-hint">{hintMsg}</p>{/if}
      {/if}
      {#if peerGone}<p class="warn">{tr.peerDisconnected}</p>{/if}
      {#if notice}<p class="warn" role="alert">{notice}</p>{/if}
    </div>

    <div class="ctl">
      {#if s.result}
        {#if onrematch}<button type="button" class="btn primary" disabled={peerGone} onclick={onrematch}>{tr.rematch}</button>{/if}
        {#if onshowresult}<button type="button" class="btn" onclick={onshowresult}>{tr.resultBtn}</button>{/if}
      {:else}
        <button type="button" class="btn" class:danger={confirmResign} onclick={resign}>
          {confirmResign ? tr.confirmResign : tr.resign}
        </button>
      {/if}
      {#if onflip}
        <button type="button" class="btn ib" onclick={onflip} title={tr.flipBoardTitle}>
          <span class="bic"><Icon name="flip" /></span><span>{tr.flip}</span>
        </button>
      {/if}
      <button type="button" class="btn" onclick={onleave}>{leaveLabel}</button>
    </div>
  </div>
</div>

<style>
  /* Mobil/Hochformat: oben sauber verankert ohne tote Ränder, volle Breite für Fähigkeiten + Knöpfe */
  .game {
    --bs: min(100vw, calc(100dvh - var(--bar) - 216px));
    display: grid; justify-content: center; align-content: start; gap: 6px; padding: 8px 0 14px;
    min-height: calc(100dvh - var(--bar));
    grid-template-columns: var(--bs);
    grid-template-areas: 'opp' 'moves' 'board' 'me' 'actions';
  }
  .a-opp { grid-area: opp; } .a-moves { grid-area: moves; } .a-board { grid-area: board; }
  .a-me { grid-area: me; } .a-actions { grid-area: actions; }
  .a-opp, .a-me, .a-moves, .a-actions { padding: 0 8px; min-width: 0; }
  .a-board { width: var(--bs); }

  .a-actions { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
  .abil { display: grid; gap: 5px; min-width: 0; }
  .ctl { display: flex; gap: 6px; flex-wrap: wrap; }
  .ctl .btn { flex: 1; }

  .status { margin: 0; color: var(--muted); font-size: 14px; }
  .status.check { color: #f08a7a; font-weight: 600; }
  .ab-hint { margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.35; }
  .warn { margin: 0; color: var(--evo-hi); font-size: 13px; line-height: 1.35; }

  .hist-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 10px; border-radius: 6px; background: var(--panel); border: 1px solid var(--muted);
    font-size: 13.5px;
  }
  .hist-live {
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    border-radius: 4px; padding: 3px 9px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
  }
  .hist-live:hover { opacity: .92; }

  .hint {
    margin: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 10px; border-radius: 6px; border: 1px solid; font-size: 14px; line-height: 1.35;
  }
  .hint.hero { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .hint.champ { border-color: var(--champ); background: rgb(178 42 64 / .14); }
  .aim-msg { min-width: 0; }
  .txt {
    border: 0; background: none; color: var(--muted); cursor: pointer; padding: 2px 0;
    font-size: 13px; white-space: nowrap; flex: none; display: inline-flex; align-items: center; gap: 4px;
  }
  .txt:hover { color: var(--ink); }
  kbd { font: 500 11px var(--ui); border: 1px solid var(--line); border-radius: 3px; padding: 1px 4px; }

  .ab {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 8px 10px; border-radius: 6px; background: var(--panel); border: 1px solid var(--line); cursor: pointer;
    transition: background-color 120ms var(--ease);
  }
  .ab:hover { background: var(--panel-2); }
  .ab .ic { width: 14px; height: 14px; margin-top: 3px; flex: none; }
  .ab.hero { border-left: 3px solid var(--hero); } .ab.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .ab.champ { border-left: 3px solid var(--champ); } .ab.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .tx { display: grid; gap: 1px; min-width: 0; }
  .tx b { font-weight: 600; font-size: 15px; line-height: 1.25; }
  .tx small { color: var(--muted); font-size: 13px; line-height: 1.35; }

  .btn {
    height: 36px; padding: 0 11px; border-radius: 5px; border: 1px solid var(--line);
    background: var(--panel); cursor: pointer; font-size: 14px; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:hover { background: var(--panel-2); }
  .btn.primary { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
  .btn.primary:hover { opacity: .92; background: var(--ink); }
  .btn.danger { border-color: var(--danger); color: #f6b3a8; }
  .bic { width: 14px; height: 14px; display: block; flex: none; }

  @media (max-width: 639px), (orientation: portrait), (max-height: 519px) {
    .hint kbd { display: none; }
    .ab { padding: 7px 9px; }
    .tx small { font-size: 12.5px; }
  }

  /* Desktop & Querformat (>= 640px): Brett links, Seitenspalte rechts, auf Brett-Höhe */
  @media (min-width: 640px) and (orientation: landscape) {
    .game {
      --side: clamp(270px, 34vw, 340px);
      --bs: min(calc(100dvh - var(--bar) - 32px), calc(100vw - var(--side) - 52px));
      gap: 10px 18px; padding: 16px;
      align-content: center;
      grid-template-columns: var(--bs) var(--side);
      grid-template-rows: auto minmax(0, 1fr) auto auto;
      grid-template-areas: 'board opp' 'board moves' 'board actions' 'board me';
      height: calc(var(--bs) + 32px); min-height: 0;
    }
    .a-opp, .a-me, .a-moves, .a-actions { padding: 0; }
    .a-moves { min-height: 0; height: 100%; }
  }

  /* Sehr flaches Querformat (z. B. 844×390): kompaktere Abstände */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 519px) {
    .game { gap: 6px 14px; padding: 8px 12px; height: calc(var(--bs) + 16px); --bs: min(calc(100dvh - var(--bar) - 16px), calc(100vw - var(--side) - 40px)); }
    .tx small { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .btn { height: 32px; font-size: 13px; padding: 0 8px; }
  }
</style>
