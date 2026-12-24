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
      <button type="button" class="btn-ghost" onclick={() => (app.screen = 'pickW')}>{tr.backToWhite}</button>
      <button type="button" class="btn-primary" onclick={() => (app.screen = 'pickB')}>{tr.blackPicks}</button>
    </div>
  </div>
</section>

<style>
  h1 { font: 400 var(--fs-26)/1.2 var(--display); margin: 18px 0 6px; }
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
    background: var(--side-b); box-shadow: 0 0 0 2px rgb(var(--shade-rgb) / .5); margin-bottom: 10px;
  }
  .handoff-card h1 { margin: 0 0 8px; }
  .handoff-card p { margin: 0; }
  .handoff-actions { justify-content: center; margin-top: 22px; }
</style>
