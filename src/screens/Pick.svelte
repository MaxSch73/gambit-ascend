<script lang="ts">
  import Picker from '../Picker.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';
  import { startLocalGame } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="page wide">
  <h1>{app.screen === 'pickW' ? tr.pickWhiteTitle : tr.pickBlackTitle}</h1>
  <p class="muted">{app.screen === 'pickW' ? tr.lookAwayBlack : tr.lookAwayWhite}</p>
  {#if app.screen === 'pickW'}
    <Picker bind:loadout={app.loadout} color="w" />
  {:else}
    <Picker bind:loadout={app.loadoutB} color="b" />
  {/if}
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = app.screen === 'pickW' ? 'localSetup' : 'handoff')}>{tr.back}</button>
    <button
      type="button"
      class="btn-primary"
      onclick={() => (app.screen === 'pickW' ? (app.screen = 'handoff') : startLocalGame(app.loadout, app.loadoutB, 'free', app.localTc))}
    >
      {app.screen === 'pickW' ? tr.nextToBlack : tr.startMatch}
    </button>
  </div>
</section>

<style>
  .muted { color: var(--muted); }
</style>
