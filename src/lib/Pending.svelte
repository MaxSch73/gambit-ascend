<script lang="ts">
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';
</script>

<!-- Ladezustand für nachgeladene Bildschirme. Erscheint erst nach kurzer Verzögerung (rein per CSS), damit schnelles Laden nicht aufblitzt. -->
<p class="pending" role="status">{t(prefs.lang).loading}</p>

<style>
  .pending { color: var(--muted); text-align: center; padding: 40px 0; opacity: 0; animation: pending-in var(--dur-m) var(--ease) forwards; animation-delay: 250ms; }
  @keyframes pending-in { to { opacity: 1; } }
  :global(.no-motion) .pending { animation-duration: 1ms; }
  @media (prefers-reduced-motion: reduce) { .pending { animation-duration: 1ms; } }
</style>
