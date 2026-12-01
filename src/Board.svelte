<script lang="ts">
  import { legalActions, inCheck, evolved, isFrozen, isShielded, EVOS, HEROES, CHAMPS, NAMES, sqName, type State, type Action, type Color, type Kind } from './core/chess';

  import type { Snippet } from 'svelte';
  let { s, me, flipped = false, names, onact, children }: { s: State; me: Color | null; flipped?: boolean; names: Record<Color, string>; onact: (a: Action) => void; children?: Snippet } = $props();

  const GLYPH: Record<Kind, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let promo = $state<Action[] | null>(null);

  const legal = $derived(legalActions(s));
  const canAct = $derived(!s.result && (me === null || me === s.turn));
  const fromSel = $derived(sel === null ? [] : legal.filter((a) => 'from' in a && a.from === sel));
  const moveTo = $derived(new Set(fromSel.flatMap((a) => (a.t === 'move' ? [a.to] : []))));
  const abilTo = $derived(new Map(fromSel.flatMap((a): [number, Action][] => (abil && a.t === abil ? [[a.t === 'hero' ? a.target! : a.to, a]] : [])) ));
  const heroHere = $derived(fromSel.filter((a) => a.t === 'hero'));
  const champHere = $derived(fromSel.filter((a) => a.t === 'champ'));
  const checkSq = $derived(inCheck(s, s.turn) ? s.board.findIndex((p) => p?.c === s.turn && p.k === 'k') : -1);
  const order = $derived(Array.from({ length: 64 }, (_, i) => (flipped ? (i >> 3) * 8 + (7 - (i & 7)) : (7 - (i >> 3)) * 8 + (i & 7))));
  const ready = $derived(new Set(legal.flatMap((a) => (a.t === 'hero' || a.t === 'champ' ? [a.from] : []))));

  $effect(() => { s; sel = null; abil = null; promo = null; });

  function act(a: Action) { sel = null; abil = null; promo = null; onact(a); }
  function click(sq: number) {
    if (!canAct) return;
    if (abil) { const a = abilTo.get(sq); if (a) return act(a); abil = null; }
    if (sel !== null && moveTo.has(sq)) {
      const opts = fromSel.filter((a) => a.t === 'move' && a.to === sq);
      return opts.length > 1 ? void (promo = opts) : act(opts[0]);
    }
    sel = s.board[sq]?.c === s.turn && sq !== sel ? sq : null;
  }
  function useAbility(list: Action[], kind: 'hero' | 'champ') {
    if (list.length === 1 && list[0].t === 'hero' && list[0].target === undefined) act(list[0]);
    else abil = abil === kind ? null : kind;
  }
  const champTurns = (c: Color) => Math.max(0, Math.ceil((s.champReady[c] - s.ply) / 2));
</script>

<div class="game">
  {#snippet panel(c: Color)}
    {@const lo = s.loadout[c]}
    <section class="panel" class:turn={s.turn === c && !s.result}>
      <header><span class="dot {c}"></span><b>{names[c]}</b>{#if names[c] !== (c === 'w' ? 'Weiß' : 'Schwarz')}<span class="muted">{c === 'w' ? 'Weiß' : 'Schwarz'}</span>{/if}</header>
      <ul>
        <li class:off={!lo.evo}><span class="tag evo">Evo</span><span>{#if lo.evo}<b>{EVOS[lo.evo]!.name}</b> · {NAMES[lo.evo]}, ab {EVOS[lo.evo]!.need} Zügen{:else}–{/if}</span></li>
        <li class:off={!lo.hero || s.heroUsed[c]}><span class="tag hero">Held</span><span>{#if lo.hero}<b>{HEROES[lo.hero]!.name}</b> · {NAMES[lo.hero]} · {s.heroUsed[c] ? 'verbraucht' : 'bereit'}{:else}–{/if}</span></li>
        <li class:off={!lo.champ}><span class="tag champ">Champion</span><span>{#if lo.champ}<b>{CHAMPS[lo.champ].name}</b> · {champTurns(c) ? 'bereit in ' + champTurns(c) + (champTurns(c) === 1 ? ' Zug' : ' Zügen') : 'bereit'}{:else}–{/if}</span></li>
      </ul>
    </section>
  {/snippet}

  <div class="side">{@render panel(flipped ? 'w' : 'b')}</div>

  <div class="boardwrap">
    <div class="board" class:wait={!canAct}>
      {#each order as sq (sq)}
        {@const p = s.board[sq]}
        {@const light = ((sq >> 3) + (sq & 7)) % 2 === 1}
        <button
          class="sq" class:light class:sel={sel === sq} class:last={s.last.includes(sq)} class:check={checkSq === sq}
          class:target={moveTo.has(sq)} class:capture={moveTo.has(sq) && !!p} class:atarget={abilTo.has(sq)}
          aria-label={sqName(sq) + (p ? ' ' + NAMES[p.k] : '')}
          onclick={() => click(sq)}
        >
          {#if p}
            {@const evo = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined}
            <span class="pc {p.c}" class:evolved={evolved(s, p)} class:frozen={isFrozen(s, p)} class:shield={isShielded(s, p)}>{GLYPH[p.k]}&#xFE0E;</span>
            {#if evo && !evolved(s, p)}<span class="bar" title="Evolution: {Math.min(p.charge, evo.need)} von {evo.need}"><i style="width: {(100 * Math.min(p.charge, evo.need)) / evo.need}%"></i></span>{/if}
            {#if ready.has(sq) && canAct}<span class="star" title="Fähigkeit bereit">✦</span>{/if}
          {/if}
          {#if (sq & 7) === (flipped ? 7 : 0)}<span class="coord r">{(sq >> 3) + 1}</span>{/if}
          {#if (sq >> 3) === (flipped ? 7 : 0)}<span class="coord f">{'abcdefgh'[sq & 7]}</span>{/if}
        </button>
      {/each}
      {#if promo}
        <div class="promo">
          {#each promo as a}<button onclick={() => act(a)} aria-label={NAMES[(a as any).promo as Kind]}><span class="pc {s.turn}">{GLYPH[(a as any).promo as Kind]}&#xFE0E;</span></button>{/each}
        </div>
      {/if}
    </div>
    <div class="abilities">
      {#if heroHere.length}
        {@const h = HEROES[s.board[sel!]!.k]!}
        <button class="ab hero" class:on={abil === 'hero'} onclick={() => useAbility(heroHere, 'hero')}>✦ {h.name}<small>{h.text}</small></button>
      {/if}
      {#if champHere.length}
        {@const c = CHAMPS[s.board[sel!]!.k as 'k' | 'q']}
        <button class="ab champ" class:on={abil === 'champ'} onclick={() => useAbility(champHere, 'champ')}>{s.board[sel!]!.k === 'k' ? '♚' : '♛'} {c.name}<small>{c.text} {c.cost}</small></button>
      {/if}
      {#if abil}<p class="hint">Ziel auf dem Brett wählen.</p>{/if}
    </div>
  </div>

  <div class="side">
    {@render panel(flipped ? 'b' : 'w')}
    {@render children?.()}
  </div>
</div>

<style>
  .game { display: grid; grid-template-columns: 1fr; gap: 12px; justify-items: center; }
  .side { width: min(92vw, 560px); }
  .boardwrap { width: min(92vw, 560px); }
  .board { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); aspect-ratio: 1; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 3px #2a2236, 0 18px 50px #0008; }
  .sq { position: relative; border: 0; padding: 0; background: var(--dark); cursor: pointer; display: grid; place-items: center; aspect-ratio: 1; }
  .sq.light { background: var(--light); }
  .sq.last { background-image: linear-gradient(#f3c94a55, #f3c94a55); }
  .sq.sel { background-image: linear-gradient(#f3c94a99, #f3c94a99); }
  .sq.check { background-image: radial-gradient(circle, #ff3b3b 0%, #ff3b3b55 45%, transparent 75%); }
  .sq.target::after { content: ''; position: absolute; width: 28%; height: 28%; border-radius: 50%; background: #1b143088; }
  .sq.capture::after { width: 86%; height: 86%; background: none; border: 5px solid #1b143077; }
  .sq.atarget::after { content: ''; position: absolute; inset: 8%; border-radius: 50%; border: 4px dashed var(--violet); }
  .board.wait .sq { cursor: default; }
  .pc { font-family: 'Segoe UI Symbol', 'Noto Sans Symbols 2', 'DejaVu Sans', serif; font-size: min(9vw, 52px); line-height: 1; user-select: none; transition: filter .2s, transform .15s; }
  .pc.w { color: #fbf6ea; -webkit-text-stroke: 1.2px #2a2030; text-shadow: 0 2px 2px #0006; }
  .pc.b { color: #221c2b; -webkit-text-stroke: 1px #e8dcc8; text-shadow: 0 2px 2px #0005; }
  .pc.evolved { filter: drop-shadow(0 0 6px var(--gold)) drop-shadow(0 0 2px var(--gold)); }
  .pc.frozen { filter: drop-shadow(0 0 6px #7fd4ff) saturate(.3) brightness(1.1); opacity: .75; }
  .pc.shield { filter: drop-shadow(0 0 0 #fff) drop-shadow(0 0 5px #fff6b0) drop-shadow(0 0 2px #e2b04a); }
  .sq:has(.shield)::before { content: ''; position: absolute; inset: 6%; border: 3px solid var(--gold); border-radius: 30% 30% 50% 50%; }
  .sq:has(.frozen)::before { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, #9fe3ff33 0 4px, transparent 4px 9px); }
  .bar { position: absolute; bottom: 5%; left: 22%; right: 22%; height: 4px; border-radius: 2px; background: #0006; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--gold); }
  .star { position: absolute; top: 2px; left: 4px; color: var(--violet); font-size: 14px; text-shadow: 0 0 4px #fff; }
  .coord { position: absolute; font: 700 10px/1 var(--ui); color: #0007; }
  .coord.r { top: 3px; right: 4px; } .coord.f { bottom: 3px; left: 4px; }
  .promo { position: absolute; inset: 35% 10%; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 10px; background: #1b1427ee; border-radius: 12px; }
  .promo button { background: var(--light); border: 0; border-radius: 8px; cursor: pointer; }
  .panel { background: var(--card); border: 1px solid #ffffff14; border-radius: 12px; padding: 10px 14px; }
  .panel.turn { border-color: var(--gold); box-shadow: 0 0 0 1px var(--gold) inset; }
  .panel header { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
  .panel ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 14px; }
  .panel li { display: grid; grid-template-columns: 84px 1fr; align-items: baseline; }
  .panel li.off { opacity: .5; }
  .muted { color: var(--muted); font-size: 13px; }
  .dot { width: 12px; height: 12px; border-radius: 50%; border: 1px solid #fff6; } .dot.w { background: #fbf6ea; } .dot.b { background: #221c2b; }
  .tag { display: inline-block; min-width: 74px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
  .tag.evo { color: var(--gold); } .tag.hero { color: var(--violet); } .tag.champ { color: #ff7a59; }
  .abilities { display: grid; gap: 8px; margin-top: 10px; min-height: 8px; }
  .ab { text-align: left; border: 1px solid; border-radius: 10px; padding: 10px 12px; background: var(--card); color: var(--text); font: 700 15px var(--ui); cursor: pointer; }
  .ab small { display: block; font-weight: 400; color: var(--muted); margin-top: 2px; }
  .ab.hero { border-color: var(--violet); } .ab.champ { border-color: #ff7a59; }
  .ab.on { background: #2b2145; }
  .hint { margin: 0; color: var(--violet); font-size: 14px; }
  @media (min-width: 1000px) {
    .game { grid-template-columns: 280px auto 280px; align-items: start; }
    .side { width: 280px; }
    .boardwrap { width: min(70vh, 600px); }
    .pc { font-size: min(6.4vh, 58px); }
  }
</style>
