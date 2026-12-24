<script lang="ts">
  import Picker from '../Picker.svelte';
  import Stairs from '../lib/Stairs.svelte';
  import { account } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { TIME_CONTROLS } from '../lib/clock';
  import { app } from '../lib/session.svelte';
  import { FORMATS } from '../lib/modes';
  import { startQueue, cancelQueue } from '../lib/ranked.svelte';

  const tr = $derived(t(prefs.lang));
  const waited = $derived(app.queueSince === null ? 0 : Math.max(0, Math.floor((app.queueNow - app.queueSince) / 1000)));
  const long = $derived(waited >= 30);
</script>

<section class="page">
  <h1>{tr.modeRankedTitle}</h1>
  <ul class="explain">
    <li>{tr.rankedExplain1}</li><li>{tr.rankedExplain2}</li><li>{tr.rankedExplain3}</li>
  </ul>
  {#if !account.profile}
    <p class="muted">{tr.rankedNeedLogin}</p>
    <div class="page-actions">
      <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
      <button type="button" class="btn-ghost" onclick={() => app.openAccount('in')}>{tr.accSignIn}</button>
      <button type="button" class="btn-primary" onclick={() => app.openAccount('up')}>{tr.accCreate}</button>
    </div>
  {:else}
    <p class="muted rating">{tr.onlineScore} <b class="tnum">{account.profile.rating}</b></p>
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
    {#if app.queueSince !== null}<Stairs />{/if}
    <!-- Fehler und Status stehen in der klebenden Leiste, sonst liegen sie am Handy unter ihr -->
    <div class="page-actions">
      {#if app.queueErr}<p class="neterr" role="alert">{tr[app.queueErr]}</p>{/if}
      <!-- Statuszeile immer im DOM, damit Beginn und Ende der Suche angesagt werden; die Sekunden nicht (sonst jede Sekunde eine Ansage) -->
      <p class="qstatus" role="status">
        {#if app.queueSince !== null}<i class="dot" aria-hidden="true"></i>{tr.rankedSearching} <span class="tnum" aria-hidden="true">{waited} s</span>{/if}
        {#if long}<span class="qlong">{tr.queueLong}</span>{/if}
      </p>
      <button type="button" class="btn-ghost" onclick={() => { void cancelQueue(); app.screen = 'home'; }}>{tr.back}</button>
      {#if app.queueSince === null}
        <button type="button" class="btn-primary" onclick={startQueue}>{tr.rankedSearch}</button>
      {:else}
        <button type="button" class="btn-ghost" onclick={cancelQueue}>{tr.cancel}</button>
      {/if}
      {#if long}<a class="btn-ghost btn-link" href="#bot">{tr.waitPlayBot}</a>{/if}
    </div>
  {/if}
</section>

<style>
  h2 { font: 400 var(--fs-18)/1.2 var(--display); margin: 0; }
  .qstatus { flex-basis: 100%; margin: 0; min-height: 1.4em; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-weight: 600; }
  .qlong { flex-basis: 100%; font-weight: 400; font-size: var(--fs-14); }
  .qstatus:not(:has(.dot)) { display: none; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--card-evo); animation: pulse calc(var(--dur-l) * 4) var(--ease) infinite; }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
  :global(html.no-motion) .dot { animation: none; }
  @keyframes pulse { 50% { opacity: .3; } }
  .muted { color: var(--muted); }
  .explain { margin: 0; padding-left: 1.2em; color: var(--muted); display: grid; gap: 4px; }
  .rating { margin: -8px 0 0; }
  .subpick { display: grid; gap: 10px; }
  .neterr {
    flex-basis: 100%; margin: 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.4;
    background: rgb(var(--danger-rgb) / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
</style>
