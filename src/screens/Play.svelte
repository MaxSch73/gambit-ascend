<script lang="ts">
  import { ratingText } from '../lib/botRating';
  import Game, { type ClockView, type DrawControl, type EmoteControl } from '../Game.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import FeedbackLink from '../lib/FeedbackLink.svelte';
  import { achCopy, botLevelName, champCopy, evoCopy, formatName, formatResultReason, heroCopy, t, timeControlName, winsText } from '../lib/i18n';
  import { abandonRemaining, clockRemaining } from '../lib/clock';
  import { botById } from '../lib/bots';
  import { other } from '../core/chess';
  import { CHAPTERS } from '../lib/campaign';
  import { cardStats, replayStates } from '../lib/ui';
  import { app } from '../lib/session.svelte';
  import { botClient, sendEmote, offerDraw, replyDraw, restart, toMenu, onact, leaveReplay } from '../lib/play.svelte';
  import { rankedOn, watchRatingChange } from '../lib/ranked.svelte';
  import { createHandoverLink } from '../lib/online.svelte';

  const tr = $derived(t(prefs.lang));
  // Gewertete Partie zu Ende: Wertungsänderung holen, sobald der Server sie verbucht hat
  $effect(() => {
    const g = app.game;
    if (g?.s.result && app.ranked?.key && app.ranked.gameId === g.id) void watchRatingChange();
  });
  let handoverEl = $state<HTMLInputElement>();
  let handoverCopied = $state(false);
  async function copyHandover() {
    try {
      await navigator.clipboard.writeText(app.handoverLink ?? '');
      handoverCopied = true;
      setTimeout(() => (handoverCopied = false), 1800);
    } catch {
      handoverEl?.focus();
    }
  }
    const clockView = $derived.by<ClockView | null>(() => {
      if (!app.clock || app.clock.tc === 'none') return null;
      return {
        ms: {
          w: clockRemaining(app.clock, 'w', app.clockNow),
          b: clockRemaining(app.clock, 'b', app.clockNow),
        },
        active: app.clock.active,
        running: app.clock.running,
      };
    });
    const gameBots = $derived.by(() => {
      const g = app.game;
      return g?.bot?.id && g.me ? { [other(g.me)]: botById(g.bot.id) } : {};
    });
    const resultCards = $derived.by(() => {
      const g = app.game;
      if (!g?.s.result) return null;
      const lo = g.s.loadout;
      return { lo, st: cardStats(replayStates(lo.w, lo.b, g.actions, g.s.c960?.n), g.actions) };
    });
    const forfeitSecs = $derived.by<number | null>(() => {
      if (!app.game?.start || app.game.s.result || !app.peerGone || app.disconnectedAt === null) return null;
      if (rankedOn(app.game) && app.game.s.turn === app.game.me) return null;
      return Math.ceil(abandonRemaining(app.disconnectedAt, app.clockNow) / 1000);
    });
    const drawControl = $derived.by<DrawControl | null>(() => {
      const g = app.game;
      if (!g || g.bot || app.screen === 'replay') return null;
      const canOffer = !g.s.result && (!g.start || (app.peerConnected && app.seatShown && !app.peerGone));
      return {
        incoming: app.drawOffer === 'incoming',
        outgoing: app.drawOffer === 'outgoing',
        canOffer,
        onoffer: offerDraw,
        onreply: replyDraw,
      };
    });
    const emoteControl = $derived.by<EmoteControl | null>(() => {
      const g = app.game;
      if (!g?.start || app.screen === 'replay') return null;
      return {
        muted: app.emotesMuted,
        onsend: sendEmote,
        ontoggleMute: () => {
          app.emotesMuted = !app.emotesMuted;
        },
      };
    });
</script>

<h1 class="sr">Gambit Ascend</h1>
<!-- App.svelte zeigt Play nur mit Partie; die Prüfung hier engt den Typ ein -->
{#if app.game}
<Game
  s={app.game.s}
  actions={app.game.actions}
  me={app.game.me}
  names={app.gameNames}
  flipped={app.flipped}
  {onact}
  peerGone={!!app.game.start && app.peerGone}
  notice={app.game.start && !app.game.s.result ? app.netError : null}
  clock={clockView}
  botThinking={app.botThinking}
  replay={app.screen === 'replay'}
  draw={drawControl}
  emotes={emoteControl}
  reactions={app.reactions}
  {forfeitSecs}
  bots={gameBots}
  analyze={(states) => botClient.analyzeGame(states, 3)}
  onhandover={app.screen === 'game' && app.game.start && app.room && !app.handedOver && !rankedOn(app.game) ? () => (app.handoverLink = createHandoverLink()) : undefined}
  onflip={app.screen === 'replay' || !app.game.me ? () => (app.flipped = !app.flipped) : undefined}
  onleave={app.screen === 'replay' ? leaveReplay : toMenu}
  leaveLabel={app.game.start ? tr.leaveRoom : tr.menu}
  onnewgame={app.screen === 'replay' ? undefined : !app.game.start || app.isHost ? () => restart(false) : undefined}
  onshowresult={app.screen === 'game' && app.hideResult ? () => (app.hideResult = false) : undefined}
  bind:this={app.gameView}
/>
{#if app.handoverLink}
  <div class="result handover" role="dialog" aria-label={tr.handoverBtn}>
    <h2>{tr.handoverBtn}</h2>
    <p class="warn" role="alert">{tr.handoverWarn}</p>
    <input bind:this={handoverEl} readonly value={app.handoverLink} aria-label={tr.handoverCopy} onfocus={(e) => e.currentTarget.select()} />
    <div class="row">
      <button type="button" class="primary" onclick={copyHandover}>{handoverCopied ? tr.copied : tr.handoverCopy}</button>
      <button type="button" class="ghost" onclick={() => (app.handoverLink = null)}>{tr.handoverClose}</button>
    </div>
  </div>
{/if}
{#if app.screen === 'game' && app.game.s.result && !app.hideResult}
  {@const canRestart = !app.game.start || app.isHost}
  {@const busy = !!app.game.start && (app.peerGone || app.starting)}
  <div class="result" class:after-mate={app.game.s.result.reason === 'mate'} role="dialog" aria-label={tr.resultAria}>
    <button type="button" class="result-x" aria-label={tr.close} title={tr.close} onclick={() => (app.hideResult = true)}>×</button>
    <h2>{app.game.s.result.winner ? winsText(app.game.s.result.winner === 'w' ? app.gameNames.w : app.gameNames.b, prefs.lang) : tr.draw}</h2>
    <p>{formatResultReason(app.game.s.result, prefs.lang)}</p>
    {#if app.game.bot?.delta !== undefined}
      <p class="elo-line tnum">{tr.botElo} <b>{ratingText(app.botRating)}</b> <span class:up={app.game.bot.delta > 0} class:down={app.game.bot.delta < 0}>({app.game.bot.delta > 0 ? '+' : ''}{app.game.bot.delta})</span></p>
    {/if}
    {#if app.ratingChange && app.ratingChange.match === app.ranked?.id && app.ranked?.gameId === app.game.id}
      <p class="elo-line tnum">{tr.rankedChange} <b>{app.ratingChange.rating}</b> <span class:up={app.ratingChange.delta > 0} class:down={app.ratingChange.delta < 0}>({app.ratingChange.delta > 0 ? '+' : ''}{app.ratingChange.delta})</span></p>
    {/if}
    {#if resultCards}
      {@const { lo, st } = resultCards}
      <table class="card-stats tnum">
        <thead><tr><th></th><th>{app.gameNames.w}</th><th>{app.gameNames.b}</th></tr></thead>
        <tbody>
          <tr><th>{tr.slotEvo}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].evo ? `${evoCopy(lo[c].evo!, prefs.lang)!.name}: ${st[c].evoMoves}×` : '–'}</td>{/each}</tr>
          <tr><th>{tr.slotHero}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].hero ? `${heroCopy(lo[c].hero!, prefs.lang)!.name}: ${st[c].heroPly === null ? tr.cardUnused : `${tr.cardMove} ${Math.floor(st[c].heroPly! / 2) + 1}`}` : '–'}</td>{/each}</tr>
          <tr><th>{tr.slotChamp}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].champ ? `${champCopy(lo[c].champ!, prefs.lang).name}: ${st[c].champUses}×` : '–'}</td>{/each}</tr>
        </tbody>
      </table>
    {/if}
    {#if app.game.ach?.length}
      <p class="ach-new"><span>{tr.achNew}</span> {app.game.ach.map((id) => achCopy(id, prefs.lang).name).join(' · ')} <a href="#learn">{tr.achTitle}</a></p>
    {/if}
    {#if app.netError}<p class="neterr small" role="alert">{app.netError}</p>{/if}
    {#if canRestart}
      <button type="button" class="primary result-main" disabled={busy} onclick={() => restart(false)}>
        <b>{app.starting ? tr.starting : app.game.campaign !== undefined ? (app.game.s.result.winner === app.game.me && app.game.campaign + 1 < CHAPTERS.length ? tr.campaignNext : tr.campaignRetry) : tr.newGame}</b>
        <small>{[formatName(app.game.format, prefs.lang), timeControlName(app.game.tc, prefs.lang), app.game.bot ? (app.game.bot.id ? `${botById(app.game.bot.id).name} (${botById(app.game.bot.id).elo})` : `Bot ${botLevelName(app.game.bot.level, prefs.lang)}`) : null].filter(Boolean).join(' · ')}</small>
      </button>
    {:else}
      <p class="muted">{tr.hostCanRematch}</p>
    {/if}
    <div class="row">
      {#if canRestart && app.game.campaign === undefined}
        <button type="button" class="ghost" disabled={busy} onclick={() => restart(true)}>{tr.rematchSwap}</button>
      {/if}
      <button type="button" class="ghost" onclick={() => { app.hideResult = true; app.gameView?.review(); }}>{tr.reviewGame}</button>
      <button type="button" class="ghost" onclick={toMenu}>{app.game.start ? tr.leaveRoom : tr.mainMenu}</button>
      <FeedbackLink variant="ghost" />
    </div>
  </div>
{/if}
{/if}

<style>
  h2 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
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
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: 14px; line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
  .neterr.small { font-size: 13px; padding: 7px 10px; }
  .result {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    background: var(--panel); border: 1px solid var(--muted); border-radius: var(--r-m); padding: 16px 22px;
    box-shadow: 0 16px 40px rgb(0 0 0 / .55); text-align: center; z-index: 5;
    width: max-content; max-width: calc(100vw - 32px);
    animation: result-in var(--dur-m) var(--ease) backwards;
  }
  /* Nach Matt erst den kippenden König zeigen, dann das Ergebnis */
  .result.after-mate { animation-delay: 750ms; }
  @keyframes result-in { from { visibility: hidden; opacity: 0; translate: 0 12px; } }
  :global(.no-motion) .result { animation: none; }
  @media (prefers-reduced-motion: reduce) {
    .result { animation: none; }
  }
  .result h2 { margin: 0; font-size: 26px; padding: 0 22px; }
  .result p { margin: 4px 0 0; color: var(--muted); }
  .result .row { justify-content: center; margin-top: 10px; gap: 8px; }
  .handover { width: min(480px, calc(100vw - 32px)); z-index: 6; }
  .handover .warn { color: var(--ink); }
  .handover input { width: 100%; margin-top: 10px; min-height: 44px; box-sizing: border-box; }
  .elo-line { color: var(--ink) !important; }
  .elo-line .up { color: var(--ok); }
  .elo-line .down { color: var(--danger-ink); }
  .card-stats { margin: 12px auto 0; border-collapse: collapse; font-size: 13px; text-align: left; }
  .card-stats th, .card-stats td { padding: 3px 8px; border-bottom: 1px solid var(--line); }
  .card-stats thead th { color: var(--muted); font-weight: 600; }
  .card-stats tbody th { color: var(--muted); font-weight: 500; }
  .result-main { display: grid; gap: 2px; width: 100%; margin-top: 14px; padding: 10px 16px; }
  .result-main b { font-size: 17px; }
  .result-main small { font-size: 12.5px; font-weight: 500; opacity: .75; }
  .result-x {
    position: absolute; top: 6px; right: 8px; width: 30px; height: 30px; border: 0; background: none;
    color: var(--muted); font-size: 22px; line-height: 1; cursor: pointer; border-radius: 4px;
  }
  .result-x:hover { color: var(--ink); background: var(--panel-2); }
  .ach-new { margin: 10px 0 0; font-size: 14px; color: var(--ink-2); }
  .ach-new span { font: 700 12px var(--ui); color: var(--evo-hi); margin-right: 4px; }
  .ach-new a { color: var(--muted); margin-left: 6px; }
</style>
