<script lang="ts">
  // Eine Figur mit ihren Zustands-Overlays. Füllt das Elternelement (ein Feld), Größen relativ zum Feld.
  import type { Color, Kind } from '../core/chess';
  import type { PieceStatus } from './ui';
  import { pieceUrl } from './pieces';
  import Icon from './Icon.svelte';

  let { c, k, st, lifted = false }: { c: Color; k: Kind; st: PieceStatus; lifted?: boolean } = $props();
</script>

<div class="pv" class:lifted class:frozen={st.frozen} class:shield={st.shield}>
  {#if st.frozen}<span class="frost-hatch" aria-hidden="true"></span>{/if}
  {#if st.shield}<span class="shield-frame" aria-hidden="true"></span>{/if}
  <img src={pieceUrl(c, k)} alt="" draggable="false" />
  {#if st.evo}
    {#if st.evo.full}
      <span class="evo-ring" aria-hidden="true"></span><span class="evo-mark"><Icon name="chevron" /></span>
    {:else}
      <span class="pips">{#each Array(st.evo.need) as _, i}<i class:on={i < st.evo.charge}></i>{/each}</span>
    {/if}
  {/if}
  {#if st.hero}<span class="b tl hero"><Icon name="diamond" /></span>{/if}
  {#if st.champ}
    <span class="b tl champ" class:ready={st.champ.ready}><Icon name="crown" />{#if !st.champ.ready}<i class="n tnum">{st.champ.wait}</i>{/if}</span>
  {/if}
  {#if st.shield || st.frozen || st.kingOnly}
    <span class="tr-stack">
      {#if st.shield}<span class="b guard"><Icon name="shield" /></span>{/if}
      {#if st.frozen}<span class="b frost"><Icon name="lock" /></span>{/if}
      {#if st.kingOnly}<span class="b limit"><Icon name="dots" /></span>{/if}
    </span>
  {/if}
</div>

<style>
  .pv { position: absolute; inset: 0; container-type: size; }
  img { position: absolute; inset: 5%; width: 90%; height: 90%; }
  .lifted img { opacity: .3; }
  .frozen img { filter: grayscale(.85); opacity: .82; }

  /* Getrennte Ebenen, damit Schild + Eingefroren (z. B. Bollwerk) gleichzeitig sichtbar bleiben */
  .frost-hatch {
    position: absolute; inset: 0;
    background: repeating-linear-gradient(135deg, rgb(157 189 246 / .46) 0 2.4cqw, transparent 2.4cqw 8cqw);
  }
  .shield-frame {
    position: absolute; inset: 8% 8% 10% 8%; border-radius: 16% 16% 38% 38%;
    box-shadow: inset 0 0 0 max(2px, 3.2cqw) var(--hero), 0 0 0 1px rgb(27 23 20 / .35);
  }

  .evo-ring { position: absolute; inset: 3.5% 3.5% 8% 3.5%; border-radius: 15% 15% 22% 22%; box-shadow: inset 0 0 0 max(2px, 3cqw) var(--evo-hi); animation: evo-in 450ms var(--ease); }
  @keyframes evo-in { from { opacity: 0; transform: scale(1.2); box-shadow: inset 0 0 0 8cqw #fff1c4; } }
  .evo-mark {
    position: absolute; left: 50%; bottom: 2%;
    width: clamp(16px, 30cqw, 23px); height: clamp(11.5px, 20.5cqw, 16px);
    padding: 1px 3px; border-radius: 99px;
    background: var(--evo-lo); box-shadow: 0 0 0 1px var(--evo-hi);
    transform: translateX(-50%); color: var(--evo-hi);
  }
  .pips { position: absolute; left: 24%; right: 24%; bottom: 5%; display: flex; gap: max(2px, 5cqw); }
  .pips i { flex: 1; height: clamp(3.5px, 5cqw, 5.5px); border-radius: 1.5px; background: rgb(27 23 20 / .55); box-shadow: 0 0 0 1px rgb(241 233 218 / .3); }
  .pips i.on { background: var(--evo); box-shadow: 0 0 0 1px var(--evo-lo); }

  .b { position: relative; display: block; width: clamp(11.5px, 25.5cqw, 19px); height: clamp(11.5px, 25.5cqw, 19px); flex: none; }
  .b.tl { position: absolute; top: 4.5%; left: 4.5%; }
  .tr-stack {
    position: absolute; top: 4.5%; right: 4.5%;
    display: flex; flex-direction: column; align-items: center; gap: max(1.5px, 3.5cqw);
  }
  .b.hero { color: var(--hero); --icon-rim: var(--ink); }
  .b.champ { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .b.champ.ready { color: var(--champ); --icon-rim: var(--ink); }
  .b .n {
    position: absolute; left: 100%; top: 50%; transform: translate(2px, -50%);
    font: 600 clamp(9.5px, 16cqw, 12.5px)/1.05 var(--ui); font-style: normal;
    background: var(--champ); color: #fff; padding: 1px 4px; border-radius: 99px;
    box-shadow: 0 0 0 1px rgb(27 23 20 / .6);
  }
  .b.frost { color: var(--hero-hi); }
  .b.guard { color: var(--hero); --icon-rim: var(--ink); }
  .b.limit { color: var(--champ-hi); }

  @media (prefers-reduced-motion: reduce) { .evo-ring { animation: none; } }
  :global(.no-motion) .evo-ring { animation: none; }
</style>
