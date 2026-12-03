<script lang="ts">
  // Schalter Normal / Chess960 für Lokal, Bot und Online-Lobby (Gast sieht nur den Wert).
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';

  let { readonly = false }: { readonly?: boolean } = $props();
  const tr = $derived(t(prefs.lang));
</script>

<div class="cfg-row">
  <span class="cfg-lbl">{tr.startPosLabel}</span>
  {#if readonly}
    <span class="cfg-val">{app.c960 ? tr.startPos960 : tr.startPosNormal}</span>
  {:else}
    <div class="pills" role="radiogroup" aria-label={tr.startPosLabel}>
      {#each [false, true] as v}
        <button type="button" class="pill" role="radio" aria-checked={app.c960 === v} class:on={app.c960 === v} onclick={() => (app.c960 = v)}>
          {v ? tr.startPos960 : tr.startPosNormal}
        </button>
      {/each}
    </div>
  {/if}
  {#if app.c960}<small class="hint">{tr.startPos960Hint}</small>{/if}
</div>

<style>
  .cfg-row { display: grid; gap: 7px; }
  .cfg-lbl { font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .cfg-val { font-size: 14px; }
  .hint { font-size: 12.5px; color: var(--muted); line-height: 1.35; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    height: 34px; padding: 0 12px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; font-size: 14px; white-space: nowrap;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .pill:hover { background: var(--panel-2); border-color: var(--muted); }
  .pill.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
</style>
