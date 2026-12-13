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
</style>
