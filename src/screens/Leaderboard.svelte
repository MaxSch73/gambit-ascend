<script lang="ts">
  import { account } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { openLeaderboard } from '../lib/ranked.svelte';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="setup">
  <h1>{tr.leaderboardTitle}</h1>
  {#if app.boardError}
    <p class="muted" role="alert">{tr.leaderboardError}</p>
    <div class="row"><button type="button" class="ghost" onclick={() => void openLeaderboard()}>{tr.retry}</button></div>
  {:else if app.board === null}
    <p class="muted">{tr.loading}</p>
  {:else if app.board.length === 0}
    <p class="muted">{tr.leaderboardEmpty}</p>
  {:else}
    <table class="lb tnum">
      <thead><tr><th>#</th><th>{tr.yourName}</th><th>{tr.onlineScore}</th><th>{tr.accGames}</th><th>{tr.accWdl}</th></tr></thead>
      <tbody>
        {#each app.board as p, i}
          <tr class:me={p.id === account.userId}><td>{i + 1}</td><td>{p.name}</td><td><b>{p.rating}</b></td><td>{p.games}</td><td>{p.wins} / {p.draws} / {p.losses}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <div class="row actions">
    <button type="button" class="ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  </div>
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  .lb { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 15px; }
  .lb th, .lb td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  .lb th { color: var(--muted); font-weight: 600; font-size: 13px; }
  .lb tr.me { background: var(--panel-2); }
  button.ghost {
    border-radius: var(--r-s); padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); font-weight: 500; }
  button.ghost:hover:not(:disabled) { background: var(--panel); }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .muted { color: var(--muted); }
  /* Setup-Ansichten (Lokal & Bot) */
  .setup { max-width: 780px; margin: 0 auto; display: grid; gap: 14px; }
  .setup > h1 { margin: 0; }
  .setup > p.muted { margin: -8px 0 0; }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
  }
</style>
