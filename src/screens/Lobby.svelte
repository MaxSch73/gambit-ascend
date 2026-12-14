<script lang="ts">
  import Picker from '../Picker.svelte';
  import Icon from '../lib/Icon.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatDesc, formatName, t, timeControlName } from '../lib/i18n';
  import { watchLink } from '../lib/watch.svelte';
  import { TIME_CONTROLS } from '../lib/clock';
  import { FORMATS, app } from '../lib/session.svelte';
  import { hostStart, leave, copy, share } from '../lib/online.svelte';
  import StartPos from './StartPos.svelte';

  const tr = $derived(t(prefs.lang));
  let watchCopied = $state(false);
  async function copyWatch() {
    try { await navigator.clipboard.writeText(watchLink(app.room)); watchCopied = true; setTimeout(() => (watchCopied = false), 1800); } catch { /* Feld bleibt markierbar */ }
  }
</script>

<section class="pick">
  <h1 class="sr">{tr.room} {app.room}</h1>
  {#if app.ranked}
  <div class="roombox ranked-box">
    <div class="rc">
      <span class="muted">{tr.rankedOpponent}</span>
      <div class="code opp">{app.ranked.opponent.name} <span class="tnum">{app.ranked.opponent.rating}</span></div>
    </div>
    <span class="muted">{app.ranked.color === 'w' ? tr.rankedYouWhite : tr.rankedYouBlack}</span>
  </div>
  {:else}
  <div class="roombox">
    <div class="rc">
      <span class="muted">{tr.room}</span>
      <div class="code">{app.room}</div>
    </div>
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
      <label class="watchl"><span class="muted">{tr.watchLinkLabel}</span>
        <span class="wrow">
          <input class="linkin" readonly value={watchLink(app.room)} onfocus={(e) => e.currentTarget.select()} />
          <button type="button" class="btn-ghost btn-sm ib" onclick={copyWatch}><span class="ico"><Icon name={watchCopied ? 'check' : 'link'} /></span>{watchCopied ? tr.linkCopied : tr.watchCopy}</button>
        </span>
      </label>
    </div>
  </div>
  {/if}

  <p class="lobbystate">
    <span class="conn {app.conn}"><i></i>{app.connText}</span>
    <span class="muted">
      {#if app.conn === 'ready'}
        {app.isHost ? tr.lobbyReadyHost : tr.lobbyReadyGuest}
      {:else if app.conn === 'waiting' && !app.ranked}
        {tr.lobbyWaitHint}{app.netKind === 'p2p' ? ' ' + tr.lobbyWaitP2p : ''}
      {/if}
      {#if app.netKind === 'local'} · {tr.lobbyLocalTest}{/if}
    </span>
  </p>

  {#if app.netError}
    <p class="neterr" role="alert">{app.netError}</p>
  {/if}

  <div class="lobby-cfg">
    <div class="cfg-row">
      <span class="cfg-lbl">{tr.formatLabel}</span>
      {#if app.isHost}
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
      {#if app.isHost}
        <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
          {#each TIME_CONTROLS as tc}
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
    {#if !app.ranked}<StartPos readonly={!app.isHost} />{/if}
  </div>

  {#if app.onlineFormat === 'free'}
    <h2 class="loadout-h">{tr.yourLoadout}</h2>
    <p class="muted">{tr.sealedHint}</p>
    <Picker bind:loadout={app.loadout} />
  {:else}
    <div class="fmt-note">
      <b>{formatName(app.onlineFormat, prefs.lang)}</b>
      <p class="muted">{formatDesc(app.onlineFormat, prefs.lang)}</p>
    </div>
  {/if}

  <div class="page-actions lobby-actions">
    <button type="button" class="btn-ghost leave-bar" class:host={app.isHost} onclick={leave}>{tr.leave}</button>
    {#if app.isHost}
      <div class="start-pair">
        <button
          type="button"
          class="btn-primary"
          disabled={!app.peerConnected || (app.onlineFormat !== 'draft' && !app.peerCommit) || app.peerGone || app.starting}
          onclick={() => hostStart('w')}
        >
          {app.starting ? tr.starting : tr.startWhite}
        </button>
        <button
          type="button"
          class="btn-primary"
          disabled={!app.peerConnected || (app.onlineFormat !== 'draft' && !app.peerCommit) || app.peerGone || app.starting}
          onclick={() => hostStart('b')}
        >
          {app.starting ? tr.starting : tr.startBlack}
        </button>
      </div>
    {/if}
  </div>
  <!-- Handy, Gastgeber: „Verlassen“ unter der klebenden Leiste, damit sie nur eine Zeile hoch ist (sonst verdeckt sie die Einstellungen) -->
  {#if app.isHost}<button type="button" class="btn-ghost leave-below" onclick={leave}>{tr.leave}</button>{/if}
</section>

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
  .fmt-note b { font-size: var(--fs-16); font-weight: 600; }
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
  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 14px 0 4px; font-size: var(--fs-14); }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-13); color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  .conn.ready i { background: var(--ok); }
  .conn.waiting i, .conn.connecting i { background: var(--evo); }
  .conn.lost i { background: var(--danger); }
  .lobby-actions { justify-content: space-between; }
  .start-pair { display: flex; gap: 8px; flex-wrap: wrap; }
  .leave-below { display: none; }
  @media (max-width: 640px) {
    /* Drei Knöpfe passen bei 375 px nicht in eine Zeile: in der Leiste nur das Startpaar, „Verlassen“ darunter */
    .leave-bar.host { display: none; }
    .leave-below { display: block; margin-top: 12px; }
    .lobby-actions { align-items: stretch; }
    .start-pair { flex: 1; flex-wrap: nowrap; gap: 8px; min-width: 0; }
    .start-pair .btn-primary { flex: 1 1 0; min-width: 0; padding: 0 8px; font-size: var(--fs-15); white-space: nowrap; }
  }
  .watchl { display: grid; gap: 6px; margin-top: 10px; font-size: var(--fs-13); }
  .wrow { display: flex; gap: 8px; flex-wrap: wrap; }
  .wrow input { flex: 1 1 200px; }
</style>
