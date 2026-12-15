<script lang="ts">
  // Aufklappmenü (Disclosure): Taste mit aria-expanded, Esc schließt und gibt den Fokus zurück, Pfeiltasten gehen durch die Links.
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { label, cur = false, color = 'var(--evo)', align = 'left', plain = false, trigger, children }: {
    label: string; cur?: boolean; color?: string; align?: 'left' | 'right'; plain?: boolean;
    /** Inhalt der Taste (Standard: Beschriftung und Pfeil). */
    trigger?: Snippet; children: Snippet;
  } = $props();

  let open = $state(false);
  let root = $state<HTMLElement>();
  let btn = $state<HTMLButtonElement>();
  const id = 'nm-' + Math.random().toString(36).slice(2, 8);
  const links = () => [...(root?.querySelectorAll<HTMLElement>('.menu a')) ?? []];

  function close(refocus: boolean) {
    open = false;
    if (refocus) btn?.focus();
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) { e.stopPropagation(); close(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const inMenu = (e.target as HTMLElement).closest('.menu a');
    if (!open && e.target === btn && e.key === 'ArrowDown') {
      e.preventDefault(); open = true;
      queueMicrotask(() => root?.querySelector<HTMLElement>('.menu a, .menu select, .menu input, .menu button')?.focus());
    } else if (open && inMenu) {
      e.preventDefault();
      const l = links(), i = l.indexOf(inMenu as HTMLElement);
      l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus();
    }
  }
</script>

<!-- Tastatur (Esc, Pfeile) und Klick sind an den Container delegiert, die Bedienelemente darin sind echte Knöpfe und Links -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="nm" class:cur class:plain bind:this={root} style:--g={color}
  onkeydown={onkey}
  onfocusout={(e) => { if (open && !root?.contains(e.relatedTarget as Node | null)) open = false; }}
>
  <button type="button" class="nm-btn" bind:this={btn} aria-expanded={open} aria-controls={id} aria-label={plain ? label : undefined} onclick={() => (open = !open)}>
    {#if trigger}{@render trigger()}{:else}{label}<span class="chev" aria-hidden="true"><Icon name="chevron" /></span>{/if}
  </button>
  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="menu" {id} tabindex="-1" class:right={align === 'right'} onclick={(e) => { if ((e.target as HTMLElement).closest('a, button:not([role="radio"])')) close(false); }}>
      {@render children()}
    </div>
  {/if}
</div>

<style>
  .nm { position: relative; display: flex; align-items: center; }
  .nm-btn {
    all: unset; cursor: pointer; box-sizing: border-box; min-height: 44px; padding: 0 12px; border-radius: var(--r-pill);
    display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-15); color: var(--muted);
    transition: background-color var(--dur-s) var(--ease), color var(--dur-s) var(--ease);
  }
  .nm-btn:hover, .nm-btn[aria-expanded='true'] { color: var(--ink); background: var(--panel); }
  .nm-btn:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; }
  .nm.cur .nm-btn { color: var(--ink); }
  .nm.cur:not(.plain)::after { content: ''; position: absolute; left: 14px; right: 14px; bottom: -1px; height: 2px; border-radius: var(--r-xs); background: var(--g); }
  .chev { width: 12px; height: 12px; display: block; transition: transform var(--dur-m) var(--ease); transform: rotate(180deg); }
  .nm-btn[aria-expanded='true'] .chev { transform: none; }
  .menu {
    position: absolute; top: calc(100% + 8px); left: 0; z-index: 40; width: min(340px, calc(100vw - 24px)); padding: 8px;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-l); box-shadow: 0 30px 50px -20px rgb(var(--black-rgb)); outline: none;
  }
  .menu.right { left: auto; right: 0; }
  :global(.no-motion) .chev { transition: none; }
  @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
