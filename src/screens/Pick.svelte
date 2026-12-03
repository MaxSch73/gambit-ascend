<script lang="ts">
  import Picker from '../Picker.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';
  import { startLocalGame } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="pick">
  <h1>{app.screen === 'pickW' ? tr.pickWhiteTitle : tr.pickBlackTitle}</h1>
  <p class="muted">{app.screen === 'pickW' ? tr.lookAwayBlack : tr.lookAwayWhite}</p>
  {#if app.screen === 'pickW'}
    <Picker bind:loadout={app.loadout} color="w" />
  {:else}
    <Picker bind:loadout={app.loadoutB} color="b" />
  {/if}
  <div class="row actions">
    <button type="button" class="ghost" onclick={() => (app.screen = app.screen === 'pickW' ? 'localSetup' : 'handoff')}>{tr.back}</button>
    <button
      type="button"
      class="primary"
      onclick={() => (app.screen === 'pickW' ? (app.screen = 'handoff') : startLocalGame(app.loadout, app.loadoutB, 'free', app.localTc))}
    >
      {app.screen === 'pickW' ? tr.nextToBlack : tr.startMatch}
    </button>
  </div>
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  button.primary:not(.big), button.ghost {
    border-radius: var(--r-s); padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  button.primary:not(.big):hover:not(:disabled) { opacity: .92; }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); font-weight: 500; }
  button.ghost:hover:not(:disabled) { background: var(--panel); }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .pick > h1:first-child { margin-top: 0; }
  .pick > p.muted { margin: 0 0 14px; }
  .muted { color: var(--muted); }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
  }
</style>
