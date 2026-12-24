<script lang="ts">
  import { tick } from 'svelte';
  import { parseNotation } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import { formatNotation, t } from './lib/i18n';
  import Icon from './lib/Icon.svelte';

  let {
    history,
    activePly = history.length,
    onselect,
  }: {
    history: string[];
    activePly?: number;
    onselect?: (ply: number) => void;
  } = $props();

  let el: HTMLOListElement | undefined = $state();
  const tr = $derived(t(prefs.lang));
  const pairs = $derived(
    Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => [history[2 * i], history[2 * i + 1]] as const),
  );
  const canBack = $derived(activePly > 0);
  const canFwd = $derived(activePly < history.length);

  function syncScroll() {
    if (!el) return;
    if (activePly <= 0) {
      el.scrollTop = 0;
      el.scrollLeft = 0;
      return;
    }
    const cur = el.querySelector<HTMLElement>('.mv.cur');
    if (cur) {
      // Nur die Liste scrollen: scrollIntoView nimmt am Handy auch die Seite mit
      const box = el.getBoundingClientRect();
      const mv = cur.getBoundingClientRect();
      el.scrollTop += Math.min(0, mv.top - box.top) + Math.max(0, mv.bottom - box.top - el.clientHeight);
      el.scrollLeft += Math.min(0, mv.left - box.left) + Math.max(0, mv.right - box.left - el.clientWidth);
    } else {
      el.scrollTop = el.scrollHeight;
      el.scrollLeft = el.scrollWidth;
    }
  }

  $effect(() => {
    void history.length;
    void activePly;
    tick().then(syncScroll);
  });

  $effect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncScroll());
    ro.observe(el);
    return () => ro.disconnect();
  });

  const go = (ply: number) => onselect?.(Math.max(0, Math.min(history.length, ply)));
</script>

{#snippet mv(h: string | undefined, i: number)}
  {#if h !== undefined}
    {@const ply = i + 1}
    {@const n = parseNotation(formatNotation(h, prefs.lang))}
    <button
      type="button"
      class="mv"
      class:cur={activePly === ply}
      class:latest={i === history.length - 1 && activePly !== ply}
      aria-current={activePly === ply ? 'step' : undefined}
      onclick={() => go(ply)}
    >
      {#if n.icon === 'hero'}<span class="ic hero"><Icon name="diamond" /></span>{:else if n.icon === 'champ'}<span class="ic champ"><Icon name="crown" /></span>{/if}
      <span>{n.text}</span>
      {#if n.evo}<span class="ic evo" title={tr.evoUnlockedTitle}><Icon name="chevron" /></span>{/if}
    </button>
  {:else}
    <span class="mv pad" aria-hidden="true"></span>
  {/if}
{/snippet}

<div class="movelist">
  <ol class="moves tnum" bind:this={el} aria-label={tr.movesAria}>
    {#each pairs as [w, b], i}
      <li><span class="no">{i + 1}.</span>{@render mv(w, 2 * i)}{@render mv(b, 2 * i + 1)}</li>
    {:else}
      <li class="empty">{tr.noMoves}</li>
    {/each}
  </ol>

  {#if onselect && history.length > 0}
    <div class="nav" role="group" aria-label={tr.moveHistoryAria}>
      <button type="button" class="nb desk" disabled={!canBack} aria-label={tr.navFirstAria} title={tr.navFirstTitle} onclick={() => go(0)}>
        <span class="nic"><Icon name="first" /></span>
      </button>
      <button type="button" class="nb" disabled={!canBack} aria-label={tr.navPrevAria} title={tr.navPrevTitle} onclick={() => go(activePly - 1)}>
        <span class="nic"><Icon name="prev" /></span>
      </button>
      <button type="button" class="nb" disabled={!canFwd} aria-label={tr.navNextAria} title={tr.navNextTitle} onclick={() => go(activePly + 1)}>
        <span class="nic"><Icon name="next" /></span>
      </button>
      <button type="button" class="nb desk" disabled={!canFwd} aria-label={tr.navLastAria} title={tr.navLastTitle} onclick={() => go(history.length)}>
        <span class="nic"><Icon name="last" /></span>
      </button>
    </div>
  {/if}
</div>

<style>
  .movelist {
    display: flex; flex-direction: column; height: 100%; min-height: 0;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-s); overflow: hidden;
  }
  .moves {
    list-style: none; margin: 0; padding: 4px 0; flex: 1; min-height: 0; overflow: auto;
    font-size: var(--fs-14);
  }
  li { display: grid; grid-template-columns: 34px 1fr 1fr; align-items: center; padding: 1px 8px; gap: 2px; }
  li:nth-child(even) { background: rgb(var(--shade-rgb) / .025); }
  .no { color: var(--muted); font-size: var(--fs-13); }
  .mv {
    display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: var(--r-xs);
    border: 0; background: transparent; cursor: pointer; text-align: left; white-space: nowrap;
    color: var(--ink); font-size: inherit;
  }
  .mv:hover { background: var(--panel-2); }
  .mv.cur { background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--muted); font-weight: 600; }
  .mv.latest { color: var(--muted); }
  .mv.pad { cursor: default; pointer-events: none; }
  .ic { width: 11px; height: 11px; flex: none; }
  .ic.hero { color: var(--hero-ink); }
  .ic.champ { color: var(--champ-ink); }
  .ic.evo { color: var(--evo-ink); }
  .empty { display: block; color: var(--muted); padding: 4px 10px; }

  .nav {
    display: flex; border-top: 1px solid var(--line); background: var(--panel); flex: none;
  }
  .nb {
    flex: 1; height: 30px; border: 0; border-right: 1px solid var(--line); background: transparent;
    color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    padding: 0;
  }
  .nb:last-child { border-right: 0; }
  .nb:hover:not(:disabled) { background: var(--panel-2); }
  .nb:disabled { opacity: .35; cursor: default; }
  .nic { width: 14px; height: 14px; display: block; }

  /* Mobil hochkant und flaches Querformat: horizontales Band mit dezentem Kanten-Fade und ‹/›-Tasten */
  @media (max-width: 639px), (orientation: portrait), (orientation: landscape) and (max-height: 519px) {
    .movelist { flex-direction: row; align-items: center; height: 34px; }
    .moves {
      display: flex; height: 100%; padding: 0 18px 0 10px; align-items: center;
      overflow-x: auto; overflow-y: hidden; scrollbar-width: none; font-size: var(--fs-13);
      mask-image: linear-gradient(90deg, transparent 0, var(--ink-dark) 10px, var(--ink-dark) calc(100% - 16px), transparent 100%);
      -webkit-mask-image: linear-gradient(90deg, transparent 0, var(--ink-dark) 10px, var(--ink-dark) calc(100% - 16px), transparent 100%);
    }
    .moves::-webkit-scrollbar { display: none; }
    li { display: flex; gap: 2px; padding: 0 3px; background: none !important; flex: none; }
    li:last-child { padding-right: 12px; }
    .no { padding-left: 3px; font-size: var(--fs-12); }
    .mv { padding: 2px 5px; }
    .empty { padding: 0 4px; }
    .nav { border-top: 0; border-left: 1px solid var(--line); height: 100%; }
    .nb.desk { display: none; }
    .nb { flex: none; width: 32px; height: 100%; }
  }
  @media (pointer: coarse) {
    .nb { width: 44px; height: 44px; }
    .mv { min-height: 44px; min-width: 44px; }
  }
  /* Das Band wächst mit seinen 44 px hohen Tasten */
  @media (pointer: coarse) and (max-width: 639px), (pointer: coarse) and (orientation: portrait), (pointer: coarse) and (orientation: landscape) and (max-height: 519px) {
    .movelist { height: 46px; flex: none; }
    .nb { height: 100%; }
  }
</style>
