<script lang="ts">
  import { onlineEnabled } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { PUZZLES } from '../lib/puzzles';
  import { CHAPTERS } from '../lib/campaign';
  import { parseRoom, newRoomCode } from '../net';
  import { app } from '../lib/session.svelte';
  import { openRoom } from '../lib/online.svelte';
  import { openLeaderboard } from '../lib/ranked.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="intro">
  <h1>{tr.homeH1Before}<em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</h1>
  <p class="lead">{tr.homeLead}</p>
  <label class="name">{tr.yourName} <input bind:value={app.name} maxlength="20" /></label>
  <div class="modes">
    <button type="button" class="big" onclick={() => (app.screen = 'localSetup')}>
      <b>{tr.modeLocalTitle}</b>
      <small>{tr.modeLocalDesc}</small>
    </button>
    <button type="button" class="big" onclick={() => (app.screen = 'botSetup')}>
      <b>{tr.modeBotTitle}</b>
      <small>{tr.modeBotDesc}</small>
    </button>
    <button type="button" class="big primary" onclick={() => openRoom(newRoomCode(), true)}>
      <b>{tr.modeOnlineTitle}</b>
      <small>{tr.modeOnlineDesc}</small>
    </button>
    <button type="button" class="big" onclick={() => { app.puzzleMode = 'all'; app.screen = 'puzzles'; }}>
      <span class="big-top">
        <b>{tr.modePuzzlesTitle}</b>
        <span class="badge tnum">{app.puzzleSolved} / {PUZZLES.length}</span>
      </span>
      <small>{tr.modePuzzlesDesc}</small>
    </button>
    {#if onlineEnabled}
      <button type="button" class="big primary" onclick={() => (app.screen = 'queue')}>
        <b>{tr.modeRankedTitle}</b>
        <small>{tr.modeRankedDesc}</small>
      </button>
      <button type="button" class="big" onclick={openLeaderboard}>
        <b>{tr.leaderboardTitle}</b>
        <small>{tr.leaderboardDesc}</small>
      </button>
    {/if}
    <button type="button" class="big campaign-btn" onclick={() => (app.screen = 'campaign')}>
      <span class="big-top">
        <b>{tr.modeCampaignTitle}</b>
        <span class="badge tnum">{app.campaignDone} / {CHAPTERS.length}</span>
      </span>
      <small>{tr.modeCampaignDesc}</small>
    </button>
    <div class="mini-modes">
      {#each [['tutorial', tr.modeTutorialTitle, tr.modeTutorialDesc], ['daily', tr.modeDailyTitle, tr.modeDailyDesc], ['rush', tr.modeRushTitle, tr.modeRushDesc]] as [m, title, desc]}
        <button type="button" class="big small-mode" onclick={() => { app.puzzleMode = m as typeof app.puzzleMode; app.screen = 'puzzles'; }}>
          <b>{title}</b>
          <small>{desc}</small>
        </button>
      {/each}
    </div>
    <form
      class="join"
      onsubmit={(e) => {
        e.preventDefault();
        const c = parseRoom(app.joinInput);
        if (c) openRoom(c, false);
      }}
    >
      <input placeholder={tr.joinPlaceholder} aria-label={tr.joinAria} bind:value={app.joinInput} />
      <button type="submit" disabled={!parseRoom(app.joinInput)}>{tr.joinBtn}</button>
    </form>
    <p class="legal">
      {tr.p2pNote}
      <a href="datenschutz.html">{tr.privacy}</a> · <a href="impressum.html">{tr.imprint}</a>
    </p>
  </div>
</section>

<style>
  .intro { max-width: 680px; margin: 6vh auto 0; }
  h1 { font: 400 clamp(30px, 5vw, 50px)/1.1 var(--display); margin: 0 0 14px; letter-spacing: -.01em; color: var(--ink); }
  h1 em { font-style: normal; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .lead { color: var(--muted); font-size: 18px; margin: 0 0 28px; }
  .name { display: grid; gap: 6px; color: var(--muted); font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: 5px; padding: 10px 12px; font-size: 16px; color: var(--ink); }
  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .big {
    text-align: left; padding: 16px 18px; border-radius: 6px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); cursor: pointer; display: grid; gap: 3px; align-content: start; font-size: 17px;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .big:hover { background: var(--panel-2); border-color: var(--muted); }
  .big b { font-weight: 600; color: var(--ink); }
  .big small { color: var(--muted); font-size: 14px; line-height: 1.35; }
  .big.primary { background: var(--panel-2); border-color: var(--muted); border-left: 3px solid var(--ink); }
  .big.primary:hover { background: #372e26; border-color: var(--ink); }
  .big-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .badge {
    font-size: 12px; font-weight: 600; color: var(--muted); padding: 1px 7px; border-radius: 99px;
    border: 1px solid var(--line); background: var(--table); white-space: nowrap;
  }
  .campaign-btn { grid-column: 1 / -1; border-left: 3px solid var(--champ, #b22a40); }
  .mini-modes { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .small-mode { padding: 12px 14px; font-size: 15px; }
  @media (max-width: 640px) {
    .mini-modes { grid-template-columns: 1fr; }
  }
  .join { grid-column: 1 / -1; display: flex; gap: 8px; }
  .join input { flex: 1; min-width: 0; }
  button.primary:not(.big), .join button {
    border-radius: 5px; padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color 120ms var(--ease), opacity 120ms var(--ease);
  }
  button.primary:not(.big):hover:not(:disabled), .join button:hover:not(:disabled) { opacity: .92; }
  button:disabled { opacity: .4; cursor: not-allowed; }
  /* Bots mit Charakter */
  .legal {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    opacity: 0.7;
    text-align: center;
  }
  .legal a {
    color: inherit;
  }
  @media (max-width: 640px) {
    .modes { grid-template-columns: 1fr; }
  }
</style>
