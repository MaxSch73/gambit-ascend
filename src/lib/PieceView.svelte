<script lang="ts">
  // Eine Figur mit ihren Zustands-Overlays. Füllt das Elternelement (ein Feld), Größen relativ zum Feld.
  import type { Color, Kind } from '../core/chess';
  import type { PieceStatus } from './ui';
  import { pieceUrl } from './pieces';
  import Icon from './Icon.svelte';

  let { c, k, st, lifted = false }: { c: Color; k: Kind; st: PieceStatus; lifted?: boolean } = $props();
</script>

<div class="pv" class:lifted class:frozen={st.frozen} class:shield={st.shield}>
  <img src={pieceUrl(c, k)} alt="" draggable="false" />
  {#if st.evo}
    {#if st.evo.full}
      <span class="evo-ring"></span><span class="evo-mark"><Icon name="chevron" /></span>
    {:else}
      <span class="pips">{#each Array(st.evo.need) as _, i}<i class:on={i < st.evo.charge}></i>{/each}</span>
    {/if}
  {/if}
  {#if st.hero}<span class="b tl hero"><Icon name="diamond" /></span>{/if}
  {#if st.champ}
    <span class="b tl champ" class:ready={st.champ.ready}><Icon name="crown" />{#if !st.champ.ready}<i class="n tnum">{st.champ.wait}</i>{/if}</span>
  {/if}
  {#if st.frozen}<span class="b tr frost"><Icon name="lock" /></span>
  {:else if st.shield}<span class="b tr guard"><Icon name="shield" /></span>
  {:else if st.kingOnly}<span class="b tr limit"><Icon name="dots" /></span>{/if}
</div>

<style>
  .pv { position: absolute; inset: 0; container-type: size; }
  img { position: absolute; inset: 5%; width: 90%; height: 90%; }
  .lifted img { opacity: .3; }
  .frozen img { filter: grayscale(.85); opacity: .8; }
  .frozen::before {
    content: ''; position: absolute; inset: 0;
    background: repeating-linear-gradient(135deg, rgb(157 189 246 / .45) 0 2.4cqw, transparent 2.4cqw 8cqw);
  }
  .shield::before { content: ''; position: absolute; inset: 9%; border-radius: 20%; box-shadow: inset 0 0 0 max(2px, 3.2cqw) var(--hero); }

  .evo-ring { position: absolute; inset: 3%; border-radius: 16%; box-shadow: inset 0 0 0 max(2px, 3.2cqw) var(--evo-hi); animation: evo-in 450ms var(--ease); }
  @keyframes evo-in { from { opacity: 0; transform: scale(1.25); box-shadow: inset 0 0 0 9.6cqw #fff1c4; } }
  .evo-mark { position: absolute; left: 50%; bottom: 0; width: max(12px, 22cqw); height: max(9px, 16cqw); transform: translateX(-50%); color: var(--evo-hi); filter: drop-shadow(0 0 1px var(--ink-dark)); }
  .pips { position: absolute; left: 24%; right: 24%; bottom: 5%; display: flex; gap: 7%; }
  .pips i { flex: 1; height: max(3px, 4.4cqw); border-radius: 1px; background: rgb(27 23 20 / .5); box-shadow: 0 0 0 1px rgb(241 233 218 / .3); }
  .pips i.on { background: var(--evo); box-shadow: 0 0 0 1px var(--evo-lo); }

  .b { position: absolute; width: max(11px, 23cqw); height: max(11px, 23cqw); }
  .b.tl { top: 5%; left: 5%; }
  .b.tr { top: 5%; right: 5%; }
  .b.hero { color: var(--hero); --icon-rim: var(--ink); }
  .b.champ { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .b.champ.ready { color: var(--champ); --icon-rim: var(--ink); }
  .b .n {
    position: absolute; left: 100%; top: 50%; transform: translate(2px, -50%);
    font: 600 max(9px, 15cqw)/1 var(--ui); font-style: normal;
    background: var(--champ); color: #fff; padding: .2em .4em; border-radius: 99px;
  }
  .b.frost { color: var(--hero-hi); }
  .b.guard { color: var(--hero); --icon-rim: var(--ink); }
  .b.limit { color: var(--champ-hi); }

  @media (prefers-reduced-motion: reduce) { .evo-ring { animation: none; } }
  :global(.no-motion) .evo-ring { animation: none; }
</style>
