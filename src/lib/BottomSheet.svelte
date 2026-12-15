<script lang="ts">
  // Blatt von unten (schmal) bzw. mittig (breit): Fokusfalle, Esc, Tippen außerhalb schließt.
  import type { Snippet } from 'svelte';
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';

  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
  const tr = $derived(t(prefs.lang));
  let el: HTMLDivElement;
  const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

  $effect(() => {
    const opener = document.activeElement as HTMLElement | null;
    el.querySelector<HTMLElement>('.x')?.focus();
    return () => opener?.focus?.();
  });

  function onkey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    } else if (e.key === 'Tab') {
      const f = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
      else if (!el.contains(at)) { e.preventDefault(); first.focus(); }
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabindex="-1" bind:this={el} onkeydown={onkey}>
    <div class="hd">
      <h2>{title}</h2>
      <button type="button" class="x" aria-label={tr.close} onclick={onclose}>×</button>
    </div>
    <div class="bd">{@render children()}</div>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 60; background: rgb(var(--scrim-rgb) / .6); display: flex; align-items: flex-end; justify-content: center; }
  .sheet {
    width: min(100%, 560px); max-height: 82dvh; display: flex; flex-direction: column;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-l) var(--r-l) 0 0;
    padding-bottom: env(safe-area-inset-bottom); box-shadow: 0 -16px 40px rgb(var(--black-rgb) / .5);
    animation: up var(--dur-m, 200ms) var(--ease) backwards;
  }
  @keyframes up { from { translate: 0 30px; opacity: 0; } }
  :global(.no-motion) .sheet { animation: none; }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px 6px 16px; }
  h2 { margin: 0; font: 400 var(--fs-22)/1.2 var(--display); }
  .x { width: 44px; height: 44px; border: 0; border-radius: var(--r-m); background: none; color: var(--muted); font-size: var(--fs-26); cursor: pointer; }
  .x:hover { color: var(--ink); background: var(--panel-2); }
  .bd { overflow: auto; padding: 4px 14px 16px; min-height: 0; }
  @media (min-width: 640px) and (orientation: landscape) {
    .scrim { align-items: center; }
    .sheet { border-radius: var(--r-m); }
  }
</style>
