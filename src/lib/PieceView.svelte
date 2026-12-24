<script lang="ts">
  // Eine Figur mit ihren Zustands-Overlays. Füllt das Elternelement (ein Feld), Größen relativ zum Feld.
  import type { Color, Kind } from '../core/chess';
  import { pieceCounters, type PieceStatus } from './ui';
  import { pieceUrl } from './pieces';
  import Icon from './Icon.svelte';

  let { c, k, st, lifted = false }: { c: Color; k: Kind; st: PieceStatus; lifted?: boolean } = $props();
  const n = $derived(pieceCounters(st));
</script>

<!-- Nur Bild: was Screenreader wissen müssen, steht am Feld (`squareLabel`) bzw. neben dem Legendeneintrag -->
<div class="pv" aria-hidden="true" class:lifted class:frozen={st.frozen} class:shield={st.shield}>
  {#if st.frozen}<span class="frost-hatch" aria-hidden="true"></span>{/if}
  {#if st.shield}<span class="shield-frame" aria-hidden="true"></span>{/if}
  <img src={pieceUrl(c, k)} alt="" draggable="false" />
  {#if st.evo}
    {#if st.evo.full}
      <span class="evo-ring" aria-hidden="true"></span><span class="evo-mark"><Icon name="chevron" /></span>
    {:else}
      <span class="pips" class:near={st.evo.near}>{#each Array(st.evo.need) as _, i}<i class:on={i < st.evo.charge}></i>{/each}</span>
    {/if}
  {/if}
  {#if st.hero}<span class="b tl hero"><Icon name="diamond" /></span>{/if}
  {#if st.champ}
    <span class="b tl champ" class:ready={st.champ.ready}><Icon name="crown" />{#if n.champ}<i class="n tnum">{n.champ}</i>{/if}</span>
  {/if}
  {#if n.shield || n.frozen || n.kingOnly}
    <span class="tr-stack">
      {#if n.shield}<span class="b guard"><Icon name="shield" /><i class="n l tnum">{n.shield}</i></span>{/if}
      {#if n.frozen}<span class="b frost"><Icon name="lock" /><i class="n l tnum">{n.frozen}</i></span>{/if}
      {#if n.kingOnly}<span class="b limit"><Icon name="dots" /><i class="n l tnum">{n.kingOnly}</i></span>{/if}
    </span>
  {/if}
</div>

<style>
  .pv { position: absolute; inset: 0; container-type: size; }
  img { position: absolute; inset: 5%; width: 90%; height: 90%; }
  .lifted img { opacity: .3; }
  .frozen img { filter: grayscale(.85); opacity: .82; animation: petrify var(--dur-l) var(--ease-io); }
  @keyframes petrify { from { filter: none; opacity: 1; } }

  /* Getrennte Ebenen, damit Schild + Eingefroren (z. B. Bollwerk) gleichzeitig sichtbar bleiben */
  .frost-hatch {
    position: absolute; inset: 0;
    background: repeating-linear-gradient(135deg, rgb(var(--hero-hi-rgb) / .46) 0 2.4cqw, transparent 2.4cqw 8cqw);
    animation: frost-in var(--dur-l) var(--ease-io);
  }
  /* Versteinern: die Schraffur zieht von oben über die Figur */
  @keyframes frost-in { from { clip-path: inset(0 0 100% 0); } }
  .shield-frame {
    position: absolute; inset: 8% 8% 10% 8%; border-radius: 16% 16% 38% 38%;
    box-shadow: inset 0 0 0 max(2px, 3.2cqw) var(--hero), 0 0 0 1px rgb(var(--shade-rgb) / .35);
    animation: shield-in var(--dur-l) var(--ease);
  }
  /* Schild: legt sich von außen um die Figur */
  @keyframes shield-in { from { opacity: 0; scale: 1.35; box-shadow: inset 0 0 0 8cqw var(--hero-hi), 0 0 0 1px rgb(var(--shade-rgb) / 0); } }

  .evo-ring { position: absolute; inset: 3.5% 3.5% 8% 3.5%; border-radius: 15% 15% 22% 22%; box-shadow: inset 0 0 0 max(2px, 3cqw) var(--evo-hi); animation: evo-in var(--dur-l) var(--ease); }
  /* Evolution frei: heller Ring zieht sich zusammen, die Figur hebt sich kurz an */
  @keyframes evo-in { from { opacity: 0; scale: 1.45; box-shadow: inset 0 0 0 14cqw var(--evo-flash), 0 0 12cqw 4cqw var(--evo-hi); } }
  .pv:has(.evo-ring) img { animation: evo-lift var(--dur-l) var(--ease); }
  @keyframes evo-lift { 40% { scale: 1.12; translate: 0 -4%; } }
  .evo-mark {
    position: absolute; left: 50%; bottom: 2%;
    width: clamp(16px, 30cqw, 23px); height: clamp(11.5px, 20.5cqw, 16px);
    padding: 1px 3px; border-radius: var(--r-pill);
    background: var(--evo-lo); box-shadow: 0 0 0 1px var(--evo-hi);
    transform: translateX(-50%); color: var(--evo-hi);
  }
  .pips { position: absolute; left: 24%; right: 24%; bottom: 5%; display: flex; gap: max(2px, 5cqw); }
  .pips i { flex: 1; height: clamp(3.5px, 5cqw, 5.5px); border-radius: var(--r-xs); background: rgb(var(--shade-rgb) / .55); box-shadow: 0 0 0 1px rgb(var(--paper-rgb) / .3); }
  .pips i.on { background: var(--evo); box-shadow: 0 0 0 1px var(--evo-lo); }
  /* Ein Treffer fehlt: das letzte Segment glimmt, damit beide Seiten es kommen sehen */
  .pips.near i:not(.on) { background: var(--evo-lo); box-shadow: 0 0 0 1px var(--evo-hi), 0 0 5cqw 1cqw rgb(var(--evo-hi-rgb) / .7); animation: near-in var(--dur-l) var(--ease); }
  @keyframes near-in { 50% { scale: 1.6 1.9; } }

  .b { position: relative; display: block; width: clamp(11.5px, 25.5cqw, 19px); height: clamp(11.5px, 25.5cqw, 19px); flex: none; }
  .b.tl { position: absolute; top: 4.5%; left: 4.5%; }
  .tr-stack {
    position: absolute; top: 4.5%; right: 4.5%;
    display: flex; flex-direction: column; align-items: center; gap: max(1.5px, 3.5cqw);
  }
  .b.hero { color: var(--hero); --icon-rim: var(--side-w); }
  .b.champ { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .b.champ.ready { color: var(--champ); --icon-rim: var(--side-w); }
  .b .n {
    position: absolute; left: 100%; top: 50%; transform: translate(2px, -50%);
    font: 600 clamp(11px, 16cqw, 12.5px)/1.05 var(--ui); font-style: normal;
    background: var(--nb, var(--champ)); color: var(--on-mech); padding: 1px 4px; border-radius: var(--r-pill);
    box-shadow: 0 0 0 1px rgb(var(--shade-rgb) / .6);
  }
  /* Restzüge links neben den Zustandssymbolen oben rechts */
  .b .n.l { left: auto; right: 100%; transform: translate(-2px, -50%); }
  .b.frost { color: var(--hero-hi); --nb: var(--hero-lo); }
  .b.guard { color: var(--hero); --icon-rim: var(--side-w); --nb: var(--hero); }
  .b.limit { color: var(--champ-hi); --nb: var(--champ-lo); }

  @media (prefers-reduced-motion: reduce) { .pv *, .pv img { animation: none !important; } }
  :global(.no-motion) .pv :is(*, img) { animation: none !important; }
</style>
