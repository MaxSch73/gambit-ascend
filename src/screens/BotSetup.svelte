<script lang="ts">
  import { botRatingText } from '../lib/botRating';
  import { isProvisional } from '../core/glicko';
  import Picker from '../Picker.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { botLevelName, formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { TIME_CONTROLS } from '../lib/clock';
  import { BOTS, botById } from '../lib/bots';
  import BotPortrait from '../lib/BotPortrait.svelte';
  import MirrorPreview from './MirrorPreview.svelte';
  import StartPos from './StartPos.svelte';
  import { app } from '../lib/session.svelte';
  import { FORMATS } from '../lib/modes';
  import { beginBotSetup } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="page" class:wide={app.botFormat === 'free'}>
  <h1>{tr.modeBotTitle}</h1>
  <p class="muted">{tr.modeBotDesc}</p>
  <p class="muted rating">{tr.botElo} <b class="tnum" title={isProvisional(app.botRating) ? tr.ratingProvisional : undefined}>{botRatingText(app.botRating, tr.ratingProvisionalWord)}</b></p>

  <div class="cfg-panel">
    <div class="cfg-two">
      <div class="cfg-row bot-row">
        <span class="cfg-lbl">{tr.botLevelLabel}</span>
        <div class="bots" role="radiogroup" aria-label={tr.botLevelLabel}>
          {#each BOTS as b (b.id)}
            <button
              type="button"
              class="bot-card"
              role="radio"
              aria-checked={app.botId === b.id}
              class:on={app.botId === b.id}
              onclick={() => app.chooseBot(b.id)}
            >
              <BotPortrait bot={b} size={40} quiet={app.botId !== b.id} />
              <span class="bot-txt">
                <b>{b.name}</b>
                <small class="tnum"><span class="lvl">{botLevelName(b.level, prefs.lang)}</span><span class="num">{b.elo}</span></small>
              </span>
            </button>
          {/each}
        </div>
        <p class="bot-style muted">{botById(app.botId).style[prefs.lang]}</p>
        <p class="scale muted">{tr.botScaleNote}</p>
      </div>

      <div class="cfg-row">
        <span class="cfg-lbl">{tr.botColorLabel}</span>
        <div class="pills" role="radiogroup" aria-label={tr.botColorLabel}>
          <button type="button" class="pill" role="radio" aria-checked={app.botColorPref === 'w'} class:on={app.botColorPref === 'w'} onclick={() => (app.botColorPref = 'w')}>{tr.white}</button>
          <button type="button" class="pill" role="radio" aria-checked={app.botColorPref === 'b'} class:on={app.botColorPref === 'b'} onclick={() => (app.botColorPref = 'b')}>{tr.black}</button>
          <button type="button" class="pill" role="radio" aria-checked={app.botColorPref === 'random'} class:on={app.botColorPref === 'random'} onclick={() => (app.botColorPref = 'random')}>{tr.colorRandom}</button>
        </div>
      </div>
    </div>

    <div class="cfg-row">
      <span class="cfg-lbl">{tr.formatLabel}</span>
      <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
        {#each FORMATS as f}
          <button
            type="button"
            class="seg-card"
            role="radio"
            aria-checked={app.botFormat === f}
            class:on={app.botFormat === f}
            onclick={() => (app.botFormat = f)}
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
            aria-checked={app.botTc === tc.id}
            class:on={app.botTc === tc.id}
            onclick={() => (app.botTc = tc.id)}
          >
            {timeControlName(tc.id, prefs.lang)}
          </button>
        {/each}
      </div>
    </div>
    <StartPos />
  </div>

  {#if app.botFormat === 'mirror'}
    <MirrorPreview lo={app.mirrorLoadout} color={app.botColorPref === 'b' ? 'b' : 'w'} />
  {:else if app.botFormat === 'free'}
    <div class="subpick">
      <h2>{tr.yourLoadout}</h2>
      <Picker bind:loadout={app.loadout} color={app.botColorPref === 'b' ? 'b' : 'w'} />
    </div>
  {/if}

  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
    <button type="button" class="btn-primary" onclick={beginBotSetup}>
      {app.botFormat === 'draft' ? tr.formatDraft : tr.startMatch}
    </button>
  </div>
</section>

<style>
  h2 { font: 400 var(--fs-18)/1.2 var(--display); margin: 0; }
  .muted { color: var(--muted); }
  .rating { margin: -8px 0 0; }
  .cfg-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .bot-row { grid-column: 1 / -1; }
  .bots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .bot-card {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--r-s); text-align: left;
    border: 2px solid var(--line); background: var(--table); color: var(--ink); cursor: pointer; min-width: 0;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .bot-card:hover { background: var(--panel-2); border-color: var(--muted); }
  .bot-card.on { border-color: var(--ink); background: var(--pick); }
  .bot-txt { display: grid; gap: 1px; min-width: 0; }
  .bot-txt b { font-size: var(--fs-15); }
  .bot-txt small { display: grid; font-size: var(--fs-12); color: var(--muted); line-height: 1.3; }
  .bot-style { margin: 2px 0 0; font-size: var(--fs-14); }
  .scale { margin: 0; font-size: var(--fs-12); }
  @media (max-width: 640px) {
    .bots { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  /* Schmal: Porträt über den Text, sonst bricht die Stufe mitten im Wort */
  @media (max-width: 440px) {
    .bot-card { flex-direction: column; text-align: center; gap: 4px; }
  }
  .subpick { display: grid; gap: 10px; }
  @media (max-width: 760px) {
    .cfg-two { grid-template-columns: 1fr; }
  }
  /* em folgt der Browser-Schrift: bei 200 % eine Spalte */
  @media (max-width: 18em) { .bots { grid-template-columns: minmax(0, 1fr); } }
</style>
