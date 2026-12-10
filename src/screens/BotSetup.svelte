<script lang="ts">
  import { ratingText } from '../lib/botRating';
  import Picker from '../Picker.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { botLevelName, formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { TIME_CONTROLS } from '../lib/clock';
  import { BOTS, botById } from '../lib/bots';
  import BotPortrait from '../lib/BotPortrait.svelte';
  import MirrorPreview from './MirrorPreview.svelte';
  import StartPos from './StartPos.svelte';
  import { FORMATS, app } from '../lib/session.svelte';
  import { beginBotSetup } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="setup" class:wide={app.botFormat === 'free'}>
  <h1>{tr.modeBotTitle}</h1>
  <p class="muted">{tr.modeBotDesc} <span class="tnum">{tr.botElo} <b>{ratingText(app.botRating)}</b></span></p>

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
              onclick={() => (app.botId = b.id)}
            >
              <BotPortrait bot={b} size={40} />
              <span class="bot-txt">
                <b>{b.name}</b>
                <small class="tnum">{b.elo} · {botLevelName(b.level, prefs.lang)}</small>
              </span>
            </button>
          {/each}
        </div>
        <p class="bot-style muted">{botById(app.botId).style[prefs.lang]}</p>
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

  <div class="row actions">
    <button type="button" class="ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
    <button type="button" class="primary" onclick={beginBotSetup}>
      {app.botFormat === 'draft' ? tr.formatDraft : tr.startMatch}
    </button>
  </div>
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  h2 { font: 400 18px/1.2 var(--display); margin: 0; }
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
  .setup.wide { max-width: 980px; }
  .setup > h1 { margin: 0; }
  .setup > p.muted { margin: -8px 0 0; }
  .cfg-panel {
    display: grid; gap: 14px; padding: 16px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line);
  }
  .cfg-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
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
  .bot-row { grid-column: 1 / -1; }
  .bots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .bot-card {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--r-s); text-align: left;
    border: 1px solid var(--line); background: var(--table); color: var(--ink); cursor: pointer; min-width: 0;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .bot-card:hover { background: var(--panel-2); border-color: var(--muted); }
  .bot-card.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .bot-txt { display: grid; gap: 1px; min-width: 0; }
  .bot-txt b { font-size: 15px; }
  .bot-txt small { font-size: 12px; color: var(--muted); overflow-wrap: anywhere; line-height: 1.3; }
  .bot-style { margin: 2px 0 0; font-size: 14px; }
  @media (max-width: 640px) {
    .bots { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .subpick { display: grid; gap: 10px; }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  @media (max-width: 760px) {
    .seg-grid { grid-template-columns: 1fr; }
    .cfg-two { grid-template-columns: 1fr; }
  }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
  }
</style>
