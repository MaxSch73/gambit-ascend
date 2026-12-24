<script lang="ts">
  import { botRatingText } from '../lib/botRating';
  import { isProvisional } from '../core/glicko';
  import { signedDelta } from '../lib/ratingText';
  import Game, { type ClockView, type DrawControl, type EmoteControl } from '../Game.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import FeedbackLink from '../lib/FeedbackLink.svelte';
  import { achCopy, botLevelName, botStrength, champCopy, evoCopy, formatName, formatResultReason, serverReasonText, gameHeading, heroCopy, resultTitle, t, timeControlName } from '../lib/i18n';
  import { abandonRemaining, clockRemaining } from '../lib/clock';
  import { botById } from '../lib/bots';
  import { newGame, other, replayStates } from '../core/chess';
  import { CHAPTERS, offerSaveProgress } from '../lib/campaign';
  import { cardStats, MIN_ANALYSIS_PLIES } from '../lib/analysis';
  import { app, preferredBot } from '../lib/session.svelte';
  import { botClient, sendEmote, offerDraw, replyDraw, restart, startCampaign, toMenu, onact, leaveReplay, matchView } from '../lib/play.svelte';
  import { firstResult, showFirstGameEnd } from '../lib/onboarding';
  import { readGamesStarted } from '../lib/progress';
  import { loadoutCards } from '../lib/cards';
  import { forfeitAgainstMe, forfeitPending, mayHandover, mayOfferDraw } from '../lib/matchRules';
  import { rankedOn, watchRatingChange } from '../lib/ranked.svelte';
  import { serverOnlyReason } from '../lib/protocol';
  import { createHandoverLink } from '../lib/online.svelte';
  import SaveProgress from '../lib/SaveProgress.svelte';
  import RewardNote from '../lib/RewardNote.svelte';
  import BottomSheet from '../lib/BottomSheet.svelte';
  import CardGists from '../lib/CardGists.svelte';
  import { returnFocus, takeFocus } from '../lib/returnFocus';
  import { readReturning } from '../lib/onboarding.svelte';

  const tr = $derived(t(prefs.lang));
  // Ergebnis- und Übergabedialog nehmen den Fokus (Screenreader sagen ihn an) und geben ihn zurück.
  // Nach Matt erst nach dem kippenden König (siehe .after-mate).
  // Eingeladene Neulinge sehen ihre Karten vor ihrem ersten Zug: die eigenen, beim Start schon aufgedeckten
  let introSeen = $state<string>();
  const introCards = $derived.by(() => {
    const g = app.game;
    if (app.screen !== 'game' || !g?.start || !g.me || app.isHost || app.ranked) return null;
    if (g.id === introSeen || g.s.result || g.actions.length > (g.me === 'w' ? 0 : 1) || readReturning(1)) return null;
    const cards = loadoutCards(g.s.loadout[g.me], prefs.lang);
    return cards.length ? cards : null;
  });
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
      return { lo, st: cardStats(replayStates(lo.w, lo.b, g.actions, g.s.c960?.n) ?? [newGame(lo.w, lo.b, g.s.c960?.n)], g.actions) };
    });
    /** Einführung: Ende der ersten Partie zeigt Karten und einen nächsten Schritt statt Neue Partie. */
    const first = $derived.by(() => {
      const g = app.game;
      if (!g?.s.result || !g.me) return null;
      if (!g.bot?.id || !showFirstGameEnd({ gamesStarted: readGamesStarted(), bot: true, campaign: g.campaign })) return null;
      return { cards: loadoutCards(g.s.loadout[g.me], prefs.lang), next: botById(preferredBot(firstResult(g.bot.id, g.s.result.winner === g.me))) };
    });
    const forfeitSecs = $derived.by<number | null>(() => {
      const now = app.clockNow; // zuerst lesen: die eigene Verbindung ist kein Zustand, erst der Takt rechnet neu
      if (!app.game || !forfeitPending(matchView(app.game))) return null;
      return Math.ceil(abandonRemaining(app.disconnectedAt, now) / 1000);
    });
    /** Gewertet und eine Uhr auf 0: Das Ergebnis kommt erst vom Server. */
    const timeCheck = $derived.by(() => {
      const c = app.clock;
      return !!app.game && rankedOn(app.game) && !!c?.running && clockRemaining(c, c.active, app.clockNow) === 0;
    });
    const drawControl = $derived.by<DrawControl | null>(() => {
      const g = app.game;
      if (!g || g.bot || app.screen === 'replay') return null;
      const canOffer = mayOfferDraw({ ...matchView(g), drawPending: false }); // offenes Angebot zeigt Game.svelte selbst
      return {
        incoming: app.drawOffer === 'incoming',
        outgoing: app.drawOffer === 'outgoing',
        accepted: app.drawOffer === 'accepted',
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

<h1 class="sr">{gameHeading(app.gameNames.w, app.gameNames.b, prefs.lang)}</h1>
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
  replayNote={app.screen === 'replay' && app.game.outdatedRules ? tr.replayOlder : undefined}
  rulesHash={app.screen === 'replay' ? app.game.rulesHash : undefined}
  draw={drawControl}
  emotes={emoteControl}
  reactions={app.reactions}
  {forfeitSecs}
  forfeitMine={!!app.game && forfeitAgainstMe(matchView(app.game))}
  peerNote={rankedOn(app.game) ? tr.rankedPeerAway : null}
  serverHint={timeCheck ? tr.rankedTimeCheck : null}
  bots={gameBots}
  analyze={(states) => botClient.analyzeGame(states, 3)}
  onhandover={app.screen === 'game' && app.room && mayHandover(matchView(app.game)) ? () => (app.handoverLink = createHandoverLink()) : undefined}
  onflip={app.screen === 'replay' || !app.game.me ? () => (app.flipped = !app.flipped) : undefined}
  onleave={app.screen === 'replay' ? leaveReplay : toMenu}
  leaveLabel={app.game.start ? tr.leaveRoom : tr.leaveGame}
  saved={app.screen === 'game' && !app.game.start}
  pulse={!!app.game.pulse}
  onnewgame={app.screen === 'replay' ? undefined : !app.game.start || app.isHost ? () => restart(false) : undefined}
  onshowresult={app.screen === 'game' && app.hideResult ? () => (app.hideResult = false) : undefined}
  bind:this={app.gameView}
/>
{#if introCards}
  <BottomSheet title={tr.yourLoadout} onclose={() => (introSeen = app.game?.id)}>
    <CardGists cards={introCards} />
  </BottomSheet>
{/if}
{#if app.handoverLink}
  <!-- showModal: der Rest der Seite ist gesperrt, der Fokus bleibt im Dialog. returnFocus steht davor und merkt sich den Auslöser. -->
  <dialog class="result handover" aria-label={tr.handoverBtn} onclose={() => (app.handoverLink = null)}
    {@attach returnFocus(['.menu-open', '.board .sq[tabindex="0"]'])} {@attach (el: HTMLDialogElement) => el.showModal()} {@attach takeFocus('.btn-primary')}>
    <h2>{tr.handoverBtn}</h2>
    <p class="warn" role="alert">{tr.handoverWarn}</p>
    <input bind:this={handoverEl} readonly value={app.handoverLink} aria-label={tr.handoverCopy} onfocus={(e) => e.currentTarget.select()} />
    <div class="row">
      <button type="button" class="btn-primary" onclick={copyHandover}>{handoverCopied ? tr.copied : tr.handoverCopy}</button>
      <button type="button" class="btn-ghost" onclick={() => (app.handoverLink = null)}>{tr.handoverClose}</button>
    </div>
  </dialog>
{/if}
{#if app.screen === 'game' && app.game.s.result && !app.hideResult}
  {@const canRestart = !app.game.start || app.isHost}
  {@const server = app.ranked && app.ranked.gameId === app.game.id ? app.ranked.outcome : undefined}
  {@const busy = !!app.game.start && (app.peerGone || app.starting)}
  <div class="result" class:after-mate={app.game.s.result.reason === 'mate'} role="dialog" aria-label={tr.resultAria} aria-describedby="result-h"
    {@attach takeFocus('#result-h', app.game.s.result.reason === 'mate' ? 800 : 50)}
    {@attach returnFocus(['.board .sq[tabindex="0"]'])}>
    <button type="button" class="result-x" aria-label={tr.close} title={tr.close} onclick={() => (app.hideResult = true)}>×</button>
    <h2 id="result-h" tabindex="-1">{app.game.unrated ? tr.rankedNotRated : resultTitle(app.game.s.result.winner, app.game.me, app.gameNames, prefs.lang)}</h2>
    <p>{(server && serverReasonText(server.status, server.reason, prefs.lang))
      ?? (app.game.unrated || serverOnlyReason(app.game.decided) ? tr.rankedDecided : formatResultReason(app.game.s.result, prefs.lang))}</p>
    {#if app.game.bot?.delta !== undefined}
      <p class="elo-line tnum">{tr.botElo} <b>{botRatingText(app.botRating, tr.ratingProvisionalWord)}</b>{#if !isProvisional(app.botRating)} <span class:up={app.game.bot.delta > 0} class:down={app.game.bot.delta < 0}>({signedDelta(app.game.bot.delta)})</span>{/if}</p>
    {/if}
    {#if app.ratingChange && app.ratingChange.match === app.ranked?.id && app.ranked?.gameId === app.game.id}
      <p class="elo-line tnum">{tr.rankedChange} <b>{app.ratingChange.rating}</b> <span class:up={app.ratingChange.delta > 0} class:down={app.ratingChange.delta < 0}>({signedDelta(app.ratingChange.delta)})</span></p>
    {/if}
    {#if resultCards && !first}
      {@const { lo, st } = resultCards}
      <table class="card-stats">
        <thead><tr><td></td><th>{app.gameNames.w}</th><th>{app.gameNames.b}</th></tr></thead>
        <tbody>
          <tr><th>{tr.slotEvo}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].evo ? `${evoCopy(lo[c].evo!, prefs.lang)!.name}: ${st[c].evoMoves}×` : '–'}</td>{/each}</tr>
          <tr><th>{tr.slotHero}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].hero ? `${heroCopy(lo[c].hero!, prefs.lang)!.name}: ${st[c].heroPly === null ? tr.cardUnused : `${tr.cardMove} ${Math.floor(st[c].heroPly! / 2) + 1}`}` : '–'}</td>{/each}</tr>
          <tr><th>{tr.slotChamp}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].champ ? `${champCopy(lo[c].champ!, prefs.lang).name}: ${st[c].champUses}×` : '–'}</td>{/each}</tr>
        </tbody>
      </table>
    {/if}
    {#if app.game.ach?.length}
      <p class="ach-new"><span>{tr.achNew}</span> {app.game.ach.map((id) => achCopy(id, prefs.lang).name).join(' · ')} <a href="#learn">{tr.achTitle}</a></p>
      <RewardNote ach={app.game.ach} />
    {/if}
    {#if app.netError}<p class="neterr small" role="alert">{app.netError}</p>{/if}
    {#if first}
      <!-- Platz für „Fortschritt sichern“ (Anmelden) und Erfolge: unter den Karten, vor dem nächsten Schritt -->
      <p class="first-lead">{tr.firstEndDone} {tr.firstEndCards}</p>
      <ul class="first-cards">
        {#each first.cards as c (c.slot)}<li><b>{c.name}:</b> {c.gist}</li>{/each}
      </ul>
      <button type="button" class="btn-primary result-main" onclick={() => restart(false, first.next.id)}>
        <b>{tr.firstEndAgain}</b>
        <small>{tr.againRematchVs} {first.next.name} ({botStrength(first.next, prefs.lang)})</small>
      </button>
      <button type="button" id="first-next" class="btn-ghost result-second" onclick={() => startCampaign(0)}>{tr.firstEndNext}</button>
      <p class="first-alt"><a href="#puzzles/tutorial">{tr.firstEndCourse}</a></p>
    {:else if canRestart}
      <button type="button" class="btn-primary result-main" disabled={busy} onclick={() => restart(false)}>
        <b>{app.starting ? tr.starting : app.game.campaign !== undefined ? (app.game.s.result.winner !== app.game.me ? tr.campaignRetry : app.game.campaign + 1 < CHAPTERS.length ? tr.campaignNext : tr.campaignFinish) : tr.newGame}</b>
        <small>{[formatName(app.game.format, prefs.lang), timeControlName(app.game.tc, prefs.lang), app.game.bot ? (app.game.bot.id ? `${botById(app.game.bot.id).name} (${botStrength(botById(app.game.bot.id), prefs.lang)})` : `Bot ${botLevelName(app.game.bot.level, prefs.lang)}`) : null].filter(Boolean).join(' · ')}</small>
      </button>
    {:else}
      <p class="muted">{tr.hostCanRematch}</p>
    {/if}
    <div class="row">
      {#if offerSaveProgress(app.game.campaign, app.game.s.result.winner === app.game.me, app.game.campaignBefore)}<SaveProgress />{/if}
      {#if canRestart && app.game.campaign === undefined && !first}
        <button type="button" class="btn-ghost" disabled={busy} onclick={() => restart(true)}>{tr.rematchSwap}</button>
      {/if}
      {#if app.game.actions.length >= MIN_ANALYSIS_PLIES}
        <button type="button" class="btn-ghost" onclick={() => { app.hideResult = true; app.gameView?.review(); }}>{tr.reviewGame}</button>
      {/if}
      <button type="button" class="btn-ghost" onclick={toMenu}>{app.game.start ? tr.leaveRoom : tr.mainMenu}</button>
      <FeedbackLink variant="ghost" />
    </div>
  </div>
{/if}
{/if}

<style>
  h2 { font: 400 var(--fs-26)/1.2 var(--display); margin: 18px 0 6px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .muted { color: var(--muted); }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.4;
    background: rgb(var(--danger-rgb) / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
  .neterr.small { font-size: var(--fs-13); padding: 7px 10px; }
  .result {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    background: var(--panel); border: 2px solid var(--ink); border-radius: var(--r-m); padding: 16px 22px;
    box-shadow: var(--drop), 0 16px 40px rgb(var(--black-rgb) / .35); text-align: center; z-index: 5;
    width: max-content; max-width: calc(100vw - 32px);
    max-height: calc(100dvh - var(--bar) - 32px); overflow: auto; box-sizing: border-box; /* bleibt unter der Kopfzeile, sonst scrollt er */
    animation: result-in var(--dur-m) var(--ease) backwards;
  }
  /* Nach Matt erst den kippenden König zeigen, dann das Ergebnis */
  .result.after-mate { animation-name: result-in-late; animation-delay: 750ms; }
  /* Ohne Verzögerung nie unsichtbar: sonst nähme der Dialog beim Öffnen den Fokus nicht an */
  @keyframes result-in { from { opacity: 0; translate: 0 12px; } }
  @keyframes result-in-late { from { visibility: hidden; opacity: 0; translate: 0 12px; } }
  :global(.no-motion) .result { animation: none; }
  @media (prefers-reduced-motion: reduce) {
    .result { animation: none; }
  }
  .result h2 { margin: 0; font-size: var(--fs-26); padding: 0 22px; }
  .result h2:focus { outline: none; }
  .result p { margin: 4px 0 0; color: var(--muted); }
  .result .row { justify-content: center; margin-top: 10px; gap: 8px; }
  /* <dialog>: Vorgaben des Browsers (Lage, Rand, Schriftfarbe) zurück auf die von .result */
  .handover { width: min(480px, calc(100vw - 32px)); top: auto; right: auto; margin: 0; color: var(--ink); }
  .handover::backdrop { background: rgb(var(--scrim-rgb) / .6); }
  .handover .warn { color: var(--ink); }
  .handover input { width: 100%; margin-top: 10px; min-height: 44px; box-sizing: border-box; }
  .elo-line { color: var(--ink) !important; }
  .elo-line .up { color: var(--ok); }
  .elo-line .down { color: var(--danger-ink); }
  .card-stats { margin: 12px auto 0; border-collapse: collapse; font-size: var(--fs-13); text-align: left; font-variant-numeric: tabular-nums; }
  .card-stats th, .card-stats td { padding: 3px 8px; border-bottom: 1px solid var(--line); }
  .card-stats thead th { color: var(--muted); font-weight: 600; }
  /* Lange Namen ohne Leerzeichen brechen um, statt die Tabelle aus dem Dialog zu schieben */
  .card-stats :is(thead th, td) { overflow-wrap: anywhere; }
  /* Schmale Handys: mehr Platz für die Spalten, damit Kartennamen nicht mitten im Wort umbrechen */
  @media (max-width: 420px) {
    .result { padding-inline: 12px; }
    .card-stats th, .card-stats td { padding-inline: 4px; }
  }
  .card-stats tbody th { color: var(--muted); font-weight: 500; }
  .result-main { display: grid; gap: 2px; width: calc(100% - 6px); margin-top: 14px; padding: 10px 16px; }
  .result-main b { font-size: var(--fs-18); }
  .result-main small { font-size: var(--fs-13); font-weight: 500; opacity: .75; }
  .result-x {
    position: absolute; top: 6px; right: 8px; width: 30px; height: 30px; border: 0; background: none;
    color: var(--muted); font-size: var(--fs-22); line-height: 1; cursor: pointer; border-radius: var(--r-xs);
  }
  .result-x:hover { color: var(--ink); background: var(--panel-2); }
  .first-lead { color: var(--ink) !important; margin-top: 12px !important; }
  .first-cards { list-style: none; margin: 8px auto 0; padding: 0; max-width: 46ch; text-align: left; display: grid; gap: 6px; font-size: var(--fs-14); }
  .first-cards b { color: var(--ink); }
  .result-second { width: 100%; margin-top: 8px; }
  .first-alt { font-size: var(--fs-14); }
  .ach-new { margin: 10px 0 0; font-size: var(--fs-14); color: var(--ink-2); }
  .ach-new span { font: 700 var(--fs-12) var(--ui); color: var(--evo-ink); margin-right: 4px; }
  .ach-new a { color: var(--muted); margin-left: 6px; }
  @media (pointer: coarse) {
    .result-x { width: 44px; height: 44px; }
    .first-alt a { display: inline-block; min-height: 44px; box-sizing: border-box; align-content: center; }
  }
</style>
