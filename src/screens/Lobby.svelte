<script lang="ts">
  import Picker from '../Picker.svelte';
  import Icon from '../lib/Icon.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatDesc, formatName, serverReasonText, t, timeControlName } from '../lib/i18n';
  import { watchRatingChange } from '../lib/ranked.svelte';
  import { signedDelta } from '../lib/ratingText';
  import { watchLink } from '../lib/watch.svelte';
  import { TIME_CONTROLS } from '../lib/clock';
  import { app } from '../lib/session.svelte';
  import { FORMATS } from '../lib/modes';
  import { hostStart, leave, copy, share } from '../lib/online.svelte';
  import { resolveHostColor } from '../lib/matchRules';
  import StartPos from './StartPos.svelte';
  import Stairs from '../lib/Stairs.svelte';
  import CardGists from '../lib/CardGists.svelte';
  import { loadoutCards } from '../lib/cards';
  import { readReturning } from '../lib/onboarding.svelte';

  const tr = $derived(t(prefs.lang));
  // Vor Partiebeginn entschieden: auch hier die verbuchte Änderung holen
  $effect(() => { if (app.ranked?.outcome?.status === 'done') void watchRatingChange(); });
  // Eingeladene Neulinge; in Spiegelpartie und Abwechselnd wählen stehen die Karten erst später fest (Play.svelte)
  const newcomer = !readReturning();
  // Gast ohne Gegner: Nach dieser Frist erklärt die Lobby das Warten und bietet den Bot an
  const GUEST_ALONE_MS = 8000;
  const alone = $derived(!app.isHost && !app.ranked && !app.peerConnected && !app.netErrorKey);
  let longAlone = $state(false);
  $effect(() => {
    if (!alone) return;
    const id = setTimeout(() => (longAlone = true), GUEST_ALONE_MS);
    return () => { clearTimeout(id); longAlone = false; };
  });
  // Selten Genutztes ist eingeklappt; was vom Standard abweicht, bleibt sichtbar
  let more = $state(false);
  const COMMON_TCS = ['none', '5+0', '10+0', '15+10'];
  const times = $derived(TIME_CONTROLS.filter((c) => more || COMMON_TCS.includes(c.id) || c.id === app.onlineTc));
  let watchCopied = $state(false);
  async function copyWatch() {
    try { await navigator.clipboard.writeText(watchLink(app.room)); watchCopied = true; setTimeout(() => (watchCopied = false), 1800); } catch { /* Feld bleibt markierbar */ }
  }
</script>

{#if app.netErrorKey === 'otherTab'}
<section class="pick">
  <h1 class="sr">{tr.room} {app.room}</h1>
  <p class="neterr" role="alert">{app.netError}</p>
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={leave}>{tr.leave}</button>
  </div>
</section>
{:else}
<section class="pick">
  <h1 class="sr">{tr.room} {app.room}</h1>
  <p class="lobbystate">
    {#if !app.ranked?.outcome}<span class="conn {app.conn}"><i></i>{app.connText}</span>{/if}
    <span class="muted">
      {#if app.conn === 'ready' && !app.ranked}
        {app.isHost ? tr.lobbyReadyHost : app.onlineFormat === 'free' ? tr.lobbyReadyGuestFree : tr.lobbyReadyGuest}
      {:else if app.conn === 'waiting' && !app.ranked}
        {app.isHost ? tr.lobbyWaitHint : ''}{app.isHost && app.netKind === 'p2p' && app.netErrorKey !== 'relayTrying' ? ' ' + tr.lobbyWaitP2p : ''}
      {/if}
      {#if app.netKind === 'local'} · {tr.lobbyLocalTest}{/if}
    </span>
  </p>

  {#if app.ranked}
  <div class="roombox ranked-box">
    <div class="rc">
      <span class="muted">{tr.rankedOpponent}</span>
      <div class="code opp">{app.ranked.opponent.name} <span class="tnum">{app.ranked.opponent.rating}</span></div>
    </div>
    <span class="muted">{app.ranked.color === 'w' ? tr.rankedYouWhite : tr.rankedYouBlack}</span>
  </div>
  {#if app.ranked.outcome}
    {@const o = app.ranked.outcome}
    <div role="status">
      <h2>{o.status === 'abandoned' ? tr.rankedNotRated : o.result === 'd' ? tr.rankedDrawn : o.result === app.ranked.color ? tr.rankedWon : tr.rankedLost}</h2>
      <p>{serverReasonText(o.status, o.reason, prefs.lang) ?? tr.rankedDecided}</p>
      {#if app.ratingChange?.match === app.ranked.id}
        <p class="tnum">{tr.rankedChange} <b>{app.ratingChange.rating}</b> ({signedDelta(app.ratingChange.delta)})</p>
      {/if}
    </div>
  {:else if !app.ranked.gameId}
    <p class="netwait" role="status">{tr.rankedPreparing}</p>
  {/if}
  {:else if app.isHost}
  <details class="invite" open={!app.peerConnected}>
    <summary><span class="code">{app.room}</span> · {tr.invite}</summary>
    <div class="share">
      <input class="linkin" readonly value={app.link} bind:this={app.linkEl} onfocus={(e) => e.currentTarget.select()} aria-label={tr.inviteLinkAria} />
      <div class="row tight">
        <button type="button" class="btn-ghost btn-sm ib" onclick={copy}>
          <span class="ico"><Icon name={app.copyFeedback ? 'check' : 'link'} /></span>
          {app.copyFeedback || tr.copyLink}
        </button>
        {#if app.canShare}
          <button type="button" class="btn-ghost btn-sm ib" onclick={share}>
            <span class="ico"><Icon name="share" /></span>{tr.share}
          </button>
        {/if}
      </div>
    </div>
  </details>
  {/if}

  {#if app.netErrorKey === 'relayTrying'}
    <p class="netwait" role="status">{app.netError}</p>
  {:else if app.netError}
    <p class="neterr" role="alert">{app.netError}</p>
  {/if}

  {#if app.draftAborted}
    <p class="neterr" role="alert">{tr.draftAborted}</p>
  {/if}

  {#if app.netErrorKey === 'roomBusy'}
    <div class="wayout"><a class="btn-primary btn-link" href={'#watch=' + app.room}>{tr.waitWatch}</a></div>
  {:else if longAlone || app.noConnection || app.netErrorKey === 'relayTrying'}
    <div class="wayout">
      {#if longAlone}<p role="status">{tr.guestAlone}</p>{/if}
      <a class="btn-ghost btn-link" href="#bot">{tr.waitPlayBot}</a>
    </div>
  {/if}

  {#if newcomer && !app.isHost && !app.ranked}
    <div class="guest-intro">
      <p>{tr.firstLead}</p>
      {#if app.onlineFormat === 'free'}<CardGists cards={loadoutCards(app.loadout, prefs.lang)} />{/if}
      <button type="button" class="btn-ghost btn-sm" onclick={() => (app.showRules = true)}>{tr.rules}</button>
    </div>
  {/if}

  {#if app.conn === 'waiting' && !app.ranked && !app.netErrorKey}<Stairs />{/if}

  <div class="lobby-cfg">
    <div class="cfg-row">
      <span class="cfg-lbl">{tr.formatLabel}</span>
      {#if app.isHost && !app.ranked}
        <div class="pills" role="radiogroup" aria-label={tr.formatLabel}>
          {#each FORMATS as f}
            <button
              type="button"
              class="pill"
              role="radio"
              aria-checked={app.onlineFormat === f}
              class:on={app.onlineFormat === f}
              onclick={() => (app.onlineFormat = f)}
            >
              {formatName(f, prefs.lang)}
            </button>
          {/each}
        </div>
      {:else}
        <span class="cfg-val">{formatName(app.onlineFormat, prefs.lang)}</span>
      {/if}
    </div>
    <div class="cfg-row">
      <span class="cfg-lbl">{tr.timeControlLabel}</span>
      {#if app.isHost && !app.ranked}
        <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
          {#each times as tc (tc.id)}
            <button
              type="button"
              class="pill tnum"
              role="radio"
              aria-checked={app.onlineTc === tc.id}
              class:on={app.onlineTc === tc.id}
              onclick={() => (app.onlineTc = tc.id)}
            >
              {timeControlName(tc.id, prefs.lang)}
            </button>
          {/each}
        </div>
      {:else}
        <span class="cfg-val tnum">{timeControlName(app.onlineTc, prefs.lang)}</span>
      {/if}
    </div>
    {#if app.isHost && !app.ranked && (more || app.hostColorPref !== 'random')}
      <div class="cfg-row">
        <span class="cfg-lbl">{tr.botColorLabel}</span>
        <div class="pills" role="radiogroup" aria-label={tr.botColorLabel}>
          {#each [['w', tr.white], ['random', tr.colorRandom], ['b', tr.black]] as [id, label]}
            <button type="button" class="pill" role="radio" aria-checked={app.hostColorPref === id} class:on={app.hostColorPref === id} onclick={() => (app.hostColorPref = id as 'w' | 'b' | 'random')}>{label}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if !app.ranked && (!app.isHost || more || app.c960)}<StartPos readonly={!app.isHost} />{/if}
    {#if app.isHost && !app.ranked}
      {#if more}
        <label class="watchl"><span class="muted">{tr.watchLinkLabel}</span>
          <span class="wrow">
            <input class="linkin" readonly value={watchLink(app.room)} onfocus={(e) => e.currentTarget.select()} />
            <button type="button" class="btn-ghost btn-sm ib" onclick={copyWatch}><span class="ico"><Icon name={watchCopied ? 'check' : 'link'} /></span>{watchCopied ? tr.linkCopied : tr.watchCopy}</button>
          </span>
        </label>
      {/if}
      <button type="button" class="btn-ghost btn-sm moreb" aria-expanded={more} onclick={() => (more = !more)}>{tr.lobbyMore}</button>
    {/if}
  </div>

  {#if app.ranked}
    {#if app.onlineFormat === 'free' && app.ranked.setup && !app.ranked.outcome}
      <h2 class="loadout-h">{tr.yourLoadout}</h2>
      <CardGists cards={loadoutCards(app.ranked.setup.lo, prefs.lang)} />
    {/if}
  {:else if app.onlineFormat === 'free'}
    <h2 class="loadout-h">{tr.yourLoadout}</h2>
    <p class="muted">{tr.sealedHint}</p>
    <Picker bind:loadout={app.loadout} />
  {:else}
    <div class="fmt-note">
      <p class="muted">{formatDesc(app.onlineFormat, prefs.lang)}</p>
    </div>
  {/if}

  <div class="page-actions lobby-actions">
    <button type="button" class="btn-ghost" onclick={leave}>{tr.leave}</button>
    {#if app.isHost && !app.ranked}
      <button
        type="button"
        class="btn-primary"
        disabled={!app.peerConnected || (app.onlineFormat !== 'draft' && !app.peerCommit) || app.peerGone || app.starting}
        onclick={() => hostStart(resolveHostColor(app.hostColorPref, Math.random()))}
      >
        {app.starting ? tr.starting : tr.startMatch}
      </button>
    {/if}
  </div>
</section>
{/if}

<style>
  .loadout-h { font: 400 var(--fs-26)/1.2 var(--display); margin: 18px 0 6px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; font-size: var(--fs-16); color: var(--ink); }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .pick > p.muted { margin: 0 0 14px; }
  .muted { color: var(--muted); }
  .cfg-val { font-size: var(--fs-15); font-weight: 600; color: var(--ink); }
  /* Online-Lobby Konfiguration */
  .lobby-cfg {
    display: flex; flex-wrap: wrap; gap: 14px 24px; align-items: flex-start;
    margin: 12px 0 6px; padding: 12px 14px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line);
  }
  .fmt-note {
    margin-top: 14px; padding: 14px 16px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line); border-color: color-mix(in srgb, var(--muted) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--muted) 10%, transparent), color-mix(in srgb, var(--muted) 10%, transparent));
  }
  .guest-intro {
    display: grid; gap: 10px; justify-items: start; padding: 14px 16px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line);
  }
  .guest-intro p { margin: 0; font-size: var(--fs-15); line-height: 1.45; }
  .fmt-note p { margin: 4px 0 0; font-size: var(--fs-14); }
  .roombox {
    display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
    background: var(--panel); border-radius: var(--r-s); padding: 14px 18px; border: 1px solid var(--line);
  }
  .code.opp { letter-spacing: 0; font-size: var(--fs-26); }
  .code.opp span { color: var(--muted); font-size: var(--fs-18); }
  .code { font: 600 1.875rem/1.1 var(--ui); letter-spacing: .14em; font-variant-numeric: tabular-nums; }
  .share { display: grid; gap: 8px; flex: 1; min-width: 240px; max-width: 460px; }
  .linkin { width: 100%; font-size: var(--fs-13); color: var(--muted); padding: 7px 10px; }
  @media (pointer: coarse) { .linkin { min-height: 44px; } }
  .row.tight { margin-top: 0; gap: 8px; }
  .ib { display: inline-flex; align-items: center; gap: 8px; }
  .ico { display: inline-block; width: 16px; height: 16px; flex: none; }
  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 0 0 12px; font-size: var(--fs-14); }
  .lobbystate .conn { font-size: var(--fs-22); font-weight: 600; }
  .lobbystate .conn i { width: 12px; height: 12px; }
  .invite { padding: 10px 14px; border-radius: var(--r-s); background: var(--panel); border: 1px solid var(--line); }
  .invite summary { cursor: pointer; min-height: 32px; display: flex; align-items: center; gap: 6px; }
  .invite summary .code { font-size: var(--fs-22); }
  .invite .share { margin-top: 10px; }
  .neterr, .netwait {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.4;
    background: var(--panel); border: 1px solid var(--line);
  }
  .neterr { background: rgb(var(--danger-rgb) / .12); border-color: var(--danger); color: var(--danger-ink); }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-13); color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  .conn.ready i { background: var(--ok); }
  .conn.waiting i, .conn.connecting i { background: var(--card-evo); }
  .conn.lost i { background: var(--danger); }
  .wayout { display: grid; gap: 10px; justify-items: start; margin: 10px 0; }
  .wayout p { margin: 0; font-size: var(--fs-15); line-height: 1.45; }
  .lobby-actions { justify-content: space-between; }
  .watchl { display: grid; gap: 6px; flex: 1 1 100%; max-width: 460px; font-size: var(--fs-13); }
  .wrow { display: flex; gap: 8px; flex-wrap: wrap; }
  .wrow input { flex: 1 1 200px; }
  .moreb::after { content: ' ▾' / ''; }
  .moreb[aria-expanded='true']::after { content: ' ▴' / ''; }
  .lobbystate .conn { white-space: normal; }
  @media (pointer: coarse) { .invite summary { min-height: 44px; } }
</style>
