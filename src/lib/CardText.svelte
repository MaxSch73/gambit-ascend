<script lang="ts">
  // Kartentext: zuerst der Kurzsatz, die volle Regel aufklappbar (<details>, Tastatur bedienbar).
  // `full` erzwingt den Zustand (true: volle Regel, false: nur Kurzsatz); ohne Angabe klappt der Nutzer selbst auf.
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';

  let { card, full }: { card: { gist: string; text: string; cost?: string }; full?: boolean } = $props();
  const tr = $derived(t(prefs.lang));
</script>

<span class="ct">
  <span class="gist">{card.gist}</span>
  {#if full === undefined}
    <details>
      <summary>{tr.cardFullRule}</summary>
      <span class="rule">{card.text}{#if card.cost}{' '}<span class="cost"><b>{tr.drawback}:</b> {card.cost}</span>{/if}</span>
    </details>
  {:else if full}
    <span class="rule">{card.text}{#if card.cost}{' '}<span class="cost"><b>{tr.drawback}:</b> {card.cost}</span>{/if}</span>
  {/if}
</span>

<style>
  .ct { display: block; }
  .gist { display: block; font-weight: 600; }
  .rule { display: block; margin-top: 2px; opacity: .85; }
  details { margin-top: 2px; }
  summary { cursor: pointer; opacity: .75; font-size: .9em; width: fit-content; }
  summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
