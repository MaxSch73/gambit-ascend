<script lang="ts">
  import { account } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { openLeaderboard } from '../lib/ranked.svelte';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="page">
  <h1>{tr.leaderboardTitle}</h1>
  {#if app.boardError}
    <p class="muted" role="alert">{tr.leaderboardError}</p>
    <div><button type="button" class="btn-ghost" onclick={() => void openLeaderboard()}>{tr.retry}</button></div>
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
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  </div>
</section>

<style>
  .lb { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 15px; }
  .lb th, .lb td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  .lb th { color: var(--muted); font-weight: 600; font-size: 13px; }
  .lb tr.me { background: var(--panel-2); }
  .muted { color: var(--muted); }
</style>
