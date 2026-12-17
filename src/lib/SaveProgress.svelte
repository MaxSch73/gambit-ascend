<script lang="ts">
  // „Fortschritt sichern“: nur ohne Konto (und nur, wenn es Konten gibt); öffnet das Konto-Fenster im Registrieren-Modus.
  import { account, onlineEnabled } from './account.svelte';
  import { prefs } from './prefs.svelte';
  import { app } from './session.svelte';
  import { t } from './i18n';
</script>

{#if onlineEnabled && account.ready && !account.profile}
  <button type="button" class="btn-ghost" onclick={() => app.openAccount('up')}>{t(prefs.lang).saveProgress}</button>
{/if}
