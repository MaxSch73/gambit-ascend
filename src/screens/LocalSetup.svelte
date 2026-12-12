<script lang="ts">
  import { prefs } from '../lib/prefs.svelte';
  import { formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { TIME_CONTROLS } from '../lib/clock';
  import MirrorPreview from './MirrorPreview.svelte';
  import StartPos from './StartPos.svelte';
  import { FORMATS, app } from '../lib/session.svelte';
  import { beginLocalSetup } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="page">
  <h1>{tr.modeLocalTitle}</h1>
  <p class="muted">{tr.modeLocalDesc}</p>

  <div class="cfg-panel">
    <div class="cfg-row">
      <span class="cfg-lbl">{tr.formatLabel}</span>
      <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
        {#each FORMATS as f}
          <button
            type="button"
            class="seg-card"
            role="radio"
            aria-checked={app.localFormat === f}
            class:on={app.localFormat === f}
            onclick={() => (app.localFormat = f)}
          >
            <b>{formatName(f, prefs.lang)}</b>
            <small>{formatDesc(f, prefs.lang)}</small>
          </button>
        {/each}
      </div>
    </div>

    <div class="cfg-row">
      <span class="cfg-lbl">{tr.timeControlLabel}</span>
      <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
        {#each TIME_CONTROLS as tc}
          <button
            type="button"
            class="pill tnum"
            role="radio"
            aria-checked={app.localTc === tc.id}
            class:on={app.localTc === tc.id}
            onclick={() => (app.localTc = tc.id)}
          >
            {timeControlName(tc.id, prefs.lang)}
          </button>
        {/each}
      </div>
    </div>
    <StartPos />
  </div>

  {#if app.localFormat === 'mirror'}
    <MirrorPreview lo={app.mirrorLoadout} color="w" />
  {/if}

  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
    <button type="button" class="btn-primary" onclick={beginLocalSetup}>
      {app.localFormat === 'mirror' ? tr.startMatch : app.localFormat === 'draft' ? tr.formatDraft : tr.pickWhiteTitle}
    </button>
  </div>
</section>

<style>
  .muted { color: var(--muted); }
  .cfg-panel {
    display: grid; gap: 14px; padding: 16px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line);
  }
  .cfg-row { display: grid; gap: 7px; }
  .cfg-lbl { font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .seg-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .seg-card {
    text-align: left; padding: 10px 12px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; display: grid; gap: 3px; align-content: start;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .seg-card:hover { background: var(--panel-2); border-color: var(--muted); }
  .seg-card.on { background: var(--panel-2); border-color: var(--ink); }
  .seg-card b { font-size: 14.5px; font-weight: 600; }
  .seg-card small { font-size: 12.5px; color: var(--muted); line-height: 1.35; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    height: 34px; padding: 0 12px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; font-size: 14px; white-space: nowrap;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .pill:hover { background: var(--panel-2); border-color: var(--muted); }
  .pill.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
  @media (max-width: 760px) {
    .seg-grid { grid-template-columns: 1fr; }
  }
</style>
