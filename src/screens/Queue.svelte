<script lang="ts">
  import Picker from '../Picker.svelte';
  import { account } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { TIME_CONTROLS } from '../lib/clock';
  import { FORMATS, app } from '../lib/session.svelte';
  import { startQueue, cancelQueue } from '../lib/ranked.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="setup">
  <h1>{tr.modeRankedTitle}</h1>
  {#if !account.profile}
    <p class="muted">{tr.rankedNeedLogin}</p>
    <div class="row actions">
      <button type="button" class="ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
      <button type="button" class="primary" onclick={() => (app.showAccount = true)}>{tr.accSignIn}</button>
    </div>
  {:else}
    <p class="muted">{tr.modeRankedDesc} <span class="tnum">Elo <b>{account.profile.rating}</b></span></p>
    <div class="cfg-panel">
      <div class="cfg-row">
        <span class="cfg-lbl">{tr.formatLabel}</span>
        <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
          {#each FORMATS as f}
            <button type="button" class="seg-card" role="radio" aria-checked={app.rankFormat === f} class:on={app.rankFormat === f}
              disabled={app.queueSince !== null} onclick={() => (app.rankFormat = f)}>
              <b>{formatName(f, prefs.lang)}</b>
              <small>{formatDesc(f, prefs.lang)}</small>
            </button>
          {/each}
        </div>
      </div>
      <div class="cfg-row">
        <span class="cfg-lbl">{tr.timeControlLabel}</span>
        <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
          {#each TIME_CONTROLS.filter((x) => x.id !== 'none') as tc}
            <button type="button" class="pill tnum" role="radio" aria-checked={app.rankTc === tc.id} class:on={app.rankTc === tc.id}
              disabled={app.queueSince !== null} onclick={() => (app.rankTc = tc.id)}>
              {timeControlName(tc.id, prefs.lang)}
            </button>
          {/each}
        </div>
      </div>
    </div>
    {#if app.rankFormat === 'free'}
      <div class="subpick">
        <h2>{tr.yourLoadout}</h2>
        <Picker bind:loadout={app.loadout} color="w" />
      </div>
    {/if}
    {#if app.queueErr}<p class="neterr" role="alert">{app.queueErr}</p>{/if}
    <div class="row actions">
      <button type="button" class="ghost" onclick={() => { void cancelQueue(); app.screen = 'home'; }}>{tr.back}</button>
      {#if app.queueSince === null}
        <button type="button" class="primary" onclick={startQueue}>{tr.rankedSearch}</button>
      {:else}
        <button type="button" class="primary searching" onclick={cancelQueue}>
          {tr.rankedSearching} <span class="tnum">{Math.max(0, Math.floor((app.queueNow - app.queueSince) / 1000))} s</span> · {tr.cancel}
        </button>
      {/if}
    </div>
  {/if}
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  h2 { font: 400 18px/1.2 var(--display); margin: 0; }
  .searching { animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .7; } }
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
  /* Setup-Ansichten (Lokal & Bot) */
  .setup { max-width: 780px; margin: 0 auto; display: grid; gap: 14px; }
  .setup > h1 { margin: 0; }
  .setup > p.muted { margin: -8px 0 0; }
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
  .seg-card.on { background: var(--panel-2); border-color: var(--ink); box-shadow: inset 3px 0 0 var(--ink); }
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
  .subpick { display: grid; gap: 10px; }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: 14px; line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  @media (max-width: 760px) {
    .seg-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
  }
</style>
