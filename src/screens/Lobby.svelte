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
        <button type="button" class="ghost ib" onclick={copy}>
          <span class="ico"><Icon name={app.copyFeedback ? 'check' : 'link'} /></span>
          {app.copyFeedback || tr.copyLink}
        </button>
        {#if app.canShare}
          <button type="button" class="ghost ib" onclick={share}>
            <span class="ico"><Icon name="share" /></span>{tr.share}
          </button>
        {/if}
      </div>
      <label class="watchl"><span class="muted">{tr.watchLinkLabel}</span>
        <span class="wrow">
          <input class="linkin" readonly value={watchLink(app.room)} onfocus={(e) => e.currentTarget.select()} />
          <button type="button" class="ghost ib" onclick={copyWatch}><span class="ico"><Icon name={watchCopied ? 'check' : 'link'} /></span>{watchCopied ? tr.linkCopied : tr.watchCopy}</button>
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
    <h1>{tr.yourLoadout}</h1>
    <p class="muted">{tr.sealedHint}</p>
    <Picker bind:loadout={app.loadout} />
  {:else}
    <div class="fmt-note">
      <b>{formatName(app.onlineFormat, prefs.lang)}</b>
      <p class="muted">{formatDesc(app.onlineFormat, prefs.lang)}</p>
    </div>
  {/if}

  <div class="row actions lobby-actions">
    <button type="button" class="ghost" onclick={leave}>{tr.leave}</button>
    {#if app.isHost}
      <div class="start-pair">
        <button
          type="button"
          class="primary"
          disabled={!app.peerConnected || (app.onlineFormat !== 'draft' && !app.peerCommit) || app.peerGone || app.starting}
          onclick={() => hostStart('w')}
        >
          {app.starting ? tr.starting : tr.startWhite}
        </button>
        <button
          type="button"
          class="primary"
          disabled={!app.peerConnected || (app.onlineFormat !== 'draft' && !app.peerCommit) || app.peerGone || app.starting}
          onclick={() => hostStart('b')}
        >
          {app.starting ? tr.starting : tr.startBlack}
        </button>
      </div>
    {/if}
  </div>
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; font-size: 16px; color: var(--ink); }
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
  .pick { max-width: 980px; margin: 0 auto; }
  .pick > h1:first-child { margin-top: 0; }
  .pick > p.muted { margin: 0 0 14px; }
  .muted { color: var(--muted); }
  .cfg-row { display: grid; gap: 7px; }
  .cfg-lbl { font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .cfg-val { font-size: 15px; font-weight: 600; color: var(--ink); }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    height: 34px; padding: 0 12px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; font-size: 14px; white-space: nowrap;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .pill:hover { background: var(--panel-2); border-color: var(--muted); }
  .pill.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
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
  .fmt-note b { font-size: 16px; font-weight: 600; }
  .fmt-note p { margin: 4px 0 0; font-size: 14px; }
  .roombox {
    display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
    background: var(--panel); border-radius: var(--r-s); padding: 14px 18px; border: 1px solid var(--line);
  }
  .code.opp { letter-spacing: 0; font-size: 24px; }
  .code.opp span { color: var(--muted); font-size: 18px; }
  .code { font: 600 30px/1.1 var(--ui); letter-spacing: .14em; font-variant-numeric: tabular-nums; }
  .share { display: grid; gap: 8px; flex: 1; min-width: 240px; max-width: 460px; }
  .linkin { width: 100%; font-size: 13px; color: var(--muted); padding: 7px 10px; }
  .row.tight { margin-top: 0; gap: 8px; }
  .ib { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; }
  .ico { display: inline-block; width: 16px; height: 16px; flex: none; }
  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 14px 0 4px; font-size: 14px; }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: var(--r-s); font-size: 14px; line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: var(--danger-ink);
  }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  .lobby-actions { justify-content: space-between; }
  .start-pair { display: flex; gap: 8px; flex-wrap: wrap; }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
    .lobby-actions { flex-wrap: nowrap; align-items: center; gap: 6px; }
    .lobby-actions > .ghost { padding: 8px 10px; font-size: 13px; white-space: nowrap; flex: none; }
    .start-pair { flex: 1; flex-wrap: nowrap; gap: 6px; min-width: 0; }
    .start-pair button.primary:not(.big) { flex: 1; padding: 8px 6px; font-size: 13px; white-space: nowrap; text-align: center; }
  }
  .watchl { display: grid; gap: 6px; margin-top: 10px; font-size: 13px; }
  .wrow { display: flex; gap: 8px; flex-wrap: wrap; }
  .wrow input { flex: 1 1 200px; }
</style>
