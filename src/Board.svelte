<script lang="ts">
  import { inCheck, NAMES, sqName, fileOf, rankOf, type State, type Action, type Kind } from './core/chess';
  import { pieceUrl } from './lib/pieces';
  import { pieceStatus } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import PieceView from './lib/PieceView.svelte';

  let {
    s, legal, canAct, flipped = false, sel = $bindable(null), abil = $bindable(null), onact,
  }: {
    s: State; legal: Action[]; canAct: boolean; flipped?: boolean;
    sel?: number | null; abil?: 'hero' | 'champ' | null; onact: (a: Action) => void;
  } = $props();

  type Drag = { from: number; sx: number; sy: number; x: number; y: number; size: number; moved: boolean; over: number };
  let promo = $state<Action[] | null>(null);
  let snapId = $state<number | null>(null);
  let drag = $state<Drag | null>(null);
  let boardEl: HTMLDivElement;
  /** War die Figur schon gewählt, bevor sie gedrückt wurde? Dann hebt ein Klick die Wahl auf. */
  let reselect = false;

  const fromSel = $derived(sel === null ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel));
  const moveTo = $derived(new Set(fromSel.flatMap((a) => (a.t === 'move' ? [a.to] : []))));
  const abilTo = $derived(new Map(fromSel.flatMap((a): [number, Action][] =>
    abil && a.t === abil ? [[a.t === 'hero' ? a.target! : a.to, a]] : [])));
  const checkSq = $derived(inCheck(s, s.turn) ? s.board.findIndex((p) => p?.c === s.turn && p.k === 'k') : -1);
  const order = $derived(Array.from({ length: 64 }, (_, i) => {
    const r = i >> 3, c = i & 7;
    return flipped ? r * 8 + (7 - c) : (7 - r) * 8 + c;
  }));
  const pieces = $derived(s.board.flatMap((p, sq) => (p ? [{ p, sq }] : [])));

  const col = (sq: number) => (flipped ? 7 - fileOf(sq) : fileOf(sq));
  const row = (sq: number) => (flipped ? rankOf(sq) : 7 - rankOf(sq));
  const isCapture = (to: number) => !!s.board[to] || (sel !== null && s.board[sel]?.k === 'p' && to === s.ep);

  $effect(() => { void s; sel = null; abil = null; promo = null; drag = null; });

  function act(a: Action, snap = false) {
    if (snap && a.t === 'move') {
      snapId = s.board[a.from]!.id;
      setTimeout(() => (snapId = null), 80);
    }
    sel = null; abil = null; promo = null;
    onact(a);
  }
  function tryMove(from: number, to: number, snap: boolean): boolean {
    const opts = legal.filter((a) => a.t === 'move' && a.from === from && a.to === to);
    if (!opts.length) return false;
    if (opts.length > 1) { sel = from; promo = opts; return true; }
    act(opts[0], snap);
    return true;
  }
  /** Druck auf ein Feld (Maus, Finger oder Tastatur). Gibt zurück, ob die Figur gezogen werden darf. */
  function press(sq: number): boolean {
    if (!canAct || promo) return false;
    if (abil) {
      const a = abilTo.get(sq);
      if (a) { act(a); return false; }
      // Daneben geklickt: nur abbrechen, nie versehentlich normal ziehen. Eigene Figur wählt neu.
      abil = null;
      if (s.board[sq]?.c !== s.turn || sq === sel) return false;
    }
    if (sel !== null && moveTo.has(sq)) { tryMove(sel, sq, false); return false; }
    if (s.board[sq]?.c === s.turn) { reselect = sel === sq; sel = sq; return true; }
    sel = null;
    return false;
  }

  function sqAt(x: number, y: number): number {
    const r = boardEl.getBoundingClientRect();
    const c = Math.floor(((x - r.left) / r.width) * 8), rw = Math.floor(((y - r.top) / r.height) * 8);
    if (c < 0 || c > 7 || rw < 0 || rw > 7) return -1;
    return flipped ? rw * 8 + (7 - c) : (7 - rw) * 8 + c;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    const sq = sqAt(e.clientX, e.clientY);
    if (sq < 0 || !press(sq)) return;
    e.preventDefault();
    boardEl.setPointerCapture(e.pointerId);
    const size = boardEl.getBoundingClientRect().width / 8;
    drag = { from: sq, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, size, moved: false, over: sq };
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
    drag.over = sqAt(e.clientX, e.clientY);
  }
  function up(e: PointerEvent) {
    if (!drag) return;
    const d = drag;
    drag = null;
    const to = sqAt(e.clientX, e.clientY);
    if (d.moved) { if (to >= 0 && to !== d.from) tryMove(d.from, to, true); }
    else if (to === d.from && reselect) sel = null;
  }
  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (promo) promo = null;
    else if (abil) abil = null;
    else sel = null;
  }

  const label = (sq: number) => {
    const p = s.board[sq];
    return sqName(sq) + (p ? ', ' + (p.c === 'w' ? 'weißer ' : 'schwarzer ') + NAMES[p.k] : '');
  };
  const promoKind = (a: Action) => (a as { promo: Kind }).promo;
</script>

<svelte:window onkeydown={key} />

<div
  class="board" data-board={prefs.board} bind:this={boardEl}
  class:can={canAct} class:aim-hero={abil === 'hero'} class:aim-champ={abil === 'champ'} class:dragging={drag?.moved}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (drag = null)}
  role="grid" tabindex="-1" aria-label="Schachbrett"
>
  <div class="squares">
    {#each order as sq (sq)}
      {@const light = (rankOf(sq) + fileOf(sq)) % 2 === 1}
      {@const target = moveTo.has(sq) && !abil}
      <button
        class="sq" class:light class:last={s.last.includes(sq)} class:sel={sel === sq} class:check={checkSq === sq}
        class:own={canAct && s.board[sq]?.c === s.turn}
        class:move={target && !isCapture(sq)} class:cap={target && isCapture(sq)}
        class:over={drag?.moved && drag.over === sq && moveTo.has(sq)}
        class:t-hero={abil === 'hero' && abilTo.has(sq)} class:t-champ={abil === 'champ' && abilTo.has(sq)}
        aria-label={label(sq)}
        onclick={(e) => e.detail === 0 && press(sq)}
      >
        {#if col(sq) === 0}<span class="coord rank">{rankOf(sq) + 1}</span>{/if}
        {#if row(sq) === 7}<span class="coord file">{'abcdefgh'[fileOf(sq)]}</span>{/if}
      </button>
    {/each}
  </div>

  <div class="layer">
    {#each pieces as { p, sq } (p.id)}
      <div class="pc" class:snap={snapId === p.id} style="transform: translate({col(sq) * 100}%, {row(sq) * 100}%)">
        <PieceView c={p.c} k={p.k} st={pieceStatus(s, p)} lifted={drag?.moved && drag.from === sq} />
      </div>
    {/each}
  </div>

  {#if promo}
    {@const to = (promo[0] as { to: number }).to}
    {@const top = row(to) === 0}
    <button class="promo-back" aria-label="Umwandlung abbrechen" onpointerdown={(e) => e.stopPropagation()} onclick={() => (promo = null)}></button>
    <div class="promo" style="left: {col(to) * 12.5}%; {top ? 'top: 0' : 'bottom: 0'}; flex-direction: {top ? 'column' : 'column-reverse'}" onpointerdown={(e) => e.stopPropagation()} role="menu" tabindex="-1">
      {#each promo as a}
        <button role="menuitem" aria-label={NAMES[promoKind(a)]} onclick={() => act(a)}><img src={pieceUrl(s.turn, promoKind(a))} alt="" /></button>
      {/each}
    </div>
  {/if}
</div>

{#if drag?.moved && s.board[drag.from]}
  {@const p = s.board[drag.from]!}
  <img class="ghost" src={pieceUrl(p.c, p.k)} alt="" style="left: {drag.x}px; top: {drag.y}px; width: {drag.size}px; height: {drag.size}px" />
{/if}

<style>
  .board {
    position: relative; width: 100%; aspect-ratio: 1; container-type: inline-size;
    touch-action: none; user-select: none; -webkit-user-select: none;
    border-radius: 3px; overflow: hidden; outline: none;
    box-shadow: 0 0 0 1px rgb(0 0 0 / .5), 0 14px 34px rgb(0 0 0 / .4);
    transition: box-shadow 120ms var(--ease);
  }
  .board.aim-hero { box-shadow: 0 0 0 3px var(--hero), 0 14px 34px rgb(0 0 0 / .4); }
  .board.aim-champ { box-shadow: 0 0 0 3px var(--champ), 0 14px 34px rgb(0 0 0 / .4); }
  .board.dragging, .board.dragging .sq { cursor: grabbing; }

  .squares { position: absolute; inset: 0; display: grid; grid-template: repeat(8, 1fr) / repeat(8, 1fr); }
  .sq { position: relative; border: 0; margin: 0; padding: 0; border-radius: 0; background: var(--sq-dark); cursor: default; }
  .sq.light { background: var(--sq-light); }
  .board.can .sq.own { cursor: grab; }
  .board.can .sq:is(.move, .cap) { cursor: pointer; }
  .sq.last { background-image: linear-gradient(var(--mk-last), var(--mk-last)); }
  .sq.sel { background-image: linear-gradient(var(--mk-sel), var(--mk-sel)); }
  .sq.check { background-image: radial-gradient(circle, rgb(216 67 47) 0, rgb(216 67 47 / .85) 38%, rgb(216 67 47 / .25) 62%, rgb(216 67 47 / 0) 74%); }
  .sq:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--ink-dark), inset 0 0 0 4px var(--ink); }
  .sq.move::after { content: ''; position: absolute; inset: 36%; border-radius: 50%; background: var(--mk-move); }
  .sq.cap::after {
    content: ''; position: absolute; inset: 0;
    background:
      linear-gradient(135deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(225deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(315deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(45deg, var(--mk-move) 17%, transparent 17%);
  }
  .sq.over, .board.can:not(.dragging) .sq:is(.move, .cap):hover { box-shadow: inset 0 0 0 max(2px, .5cqw) rgb(28 24 20 / .45); }
  .sq:is(.t-hero, .t-champ)::after {
    content: ''; position: absolute; inset: 21%; transform: rotate(45deg); border-radius: 2px;
    border: max(2px, .45cqw) solid var(--hero); background: rgb(47 107 216 / .2);
  }
  .sq.t-champ::after { border-color: var(--champ); background: rgb(178 42 64 / .2); }
  .coord { position: absolute; font: 600 max(9px, 1.8cqw)/1 var(--ui); color: var(--sq-light); pointer-events: none; }
  .sq.light .coord { color: var(--sq-dark); }
  .coord.rank { bottom: 4%; left: 6%; }
  .coord.file { bottom: 4%; right: 6%; }

  .layer { position: absolute; inset: 0; pointer-events: none; }
  .pc { position: absolute; left: 0; top: 0; width: 12.5%; height: 12.5%; transition: transform 140ms var(--ease); }
  .pc.snap { transition: none; }
  .promo-back { position: absolute; inset: 0; border: 0; padding: 0; background: rgb(27 23 20 / .55); cursor: default; }
  .promo { position: absolute; width: 12.5%; height: 50%; display: flex; background: var(--ink); border-radius: 3px; box-shadow: 0 8px 24px rgb(0 0 0 / .45); overflow: hidden; }
  .promo button { flex: 1; border: 0; padding: 6%; background: transparent; cursor: pointer; }
  .promo button:hover, .promo button:focus-visible { background: var(--sq-light); }
  .promo img { width: 100%; height: 100%; display: block; }

  .ghost { position: fixed; z-index: 50; pointer-events: none; transform: translate(-50%, -50%) scale(1.08); filter: drop-shadow(0 6px 8px rgb(0 0 0 / .35)); }

  @media (prefers-reduced-motion: reduce) { .pc, .board { transition: none; } }
  :global(.no-motion) :is(.pc, .board) { transition: none; }
</style>
