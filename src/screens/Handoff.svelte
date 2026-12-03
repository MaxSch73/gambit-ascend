<script lang="ts">
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="handoff">
  <div class="handoff-card">
    <span class="handoff-dot"></span>
    <h1>{tr.handoffTitle}</h1>
    <p class="muted">{tr.handoffDesc}</p>
    <div class="row handoff-actions">
      <button type="button" class="ghost" onclick={() => (app.screen = 'pickW')}>{tr.backToWhite}</button>
      <button type="button" class="primary" onclick={() => (app.screen = 'pickB')}>{tr.blackPicks}</button>
    </div>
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
  .muted { color: var(--muted); }
  /* Lokale Übergabe zwischen Weiß und Schwarz */
  .handoff { max-width: 480px; margin: 12vh auto 0; }
  .handoff-card {
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-m);
    padding: 28px 24px; text-align: center;
  }
  .handoff-dot {
    display: inline-block; width: 16px; height: 16px; border-radius: 50%;
    background: var(--table); box-shadow: 0 0 0 2px rgb(241 233 218 / .5); margin-bottom: 10px;
  }
  .handoff-card h1 { margin: 0 0 8px; }
  .handoff-card p { margin: 0; }
  .handoff-actions { justify-content: center; margin-top: 22px; }
</style>
