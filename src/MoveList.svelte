<script lang="ts">
  import { tick } from 'svelte';
  import { parseNotation } from './lib/ui';
  import Icon from './lib/Icon.svelte';

  let { history }: { history: string[] } = $props();
  let el: HTMLOListElement | undefined = $state();
  const pairs = $derived(Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => [history[2 * i], history[2 * i + 1]] as const));

  $effect(() => {
    void history.length;
    tick().then(() => { if (el) { el.scrollTop = el.scrollHeight; el.scrollLeft = el.scrollWidth; } });
  });
</script>

{#snippet mv(h: string | undefined, i: number)}
  {#if h !== undefined}
    {@const n = parseNotation(h)}
    <span class="mv" class:cur={i === history.length - 1}>
      {#if n.icon === 'hero'}<span class="ic hero"><Icon name="diamond" /></span>{:else if n.icon === 'champ'}<span class="ic champ"><Icon name="crown" /></span>{/if}
      {n.text}
      {#if n.evo}<span class="ic evo" title="Evolution freigeschaltet"><Icon name="chevron" /></span>{/if}
    </span>
  {:else}<span class="mv"></span>{/if}
{/snippet}

<ol class="moves tnum" bind:this={el} aria-label="Züge">
  {#each pairs as [w, b], i}
    <li><span class="no">{i + 1}.</span>{@render mv(w, 2 * i)}{@render mv(b, 2 * i + 1)}</li>
  {:else}
    <li class="empty">Noch keine Züge</li>
  {/each}
</ol>

<style>
  .moves { list-style: none; margin: 0; padding: 4px 0; height: 100%; overflow: auto; font-size: 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
  li { display: grid; grid-template-columns: 34px 1fr 1fr; align-items: center; padding: 1px 10px; }
  li:nth-child(even) { background: rgb(255 255 255 / .025); }
  .no { color: var(--muted); }
  .mv { display: inline-flex; align-items: center; gap: 4px; padding: 1px 6px; border-radius: 3px; white-space: nowrap; }
  .mv.cur { background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); font-weight: 600; }
  .ic { width: 11px; height: 11px; flex: none; }
  .ic.hero { color: var(--hero); --icon-rim: var(--ink); }
  .ic.champ { color: var(--champ); --icon-rim: var(--ink); }
  .ic.evo { color: var(--evo-hi); }
  .empty { display: block; color: var(--muted); }
  /* Mobil: eine Zeile, scrollt seitwärts */
  @media (max-width: 639px), (orientation: portrait) {
    .moves { display: flex; height: 30px; padding: 0 6px; align-items: center; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; font-size: 13px; }
    li { display: flex; gap: 2px; padding: 0 4px; background: none !important; }
    .no { padding-left: 4px; }
  }
</style>
