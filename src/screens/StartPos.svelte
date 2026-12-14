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
  .cfg-val { font-size: var(--fs-14); }
  .hint { font-size: var(--fs-13); color: var(--muted); line-height: 1.35; }
</style>
