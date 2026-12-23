<script lang="ts">
  import { PROVISIONAL_RD } from '../core/glicko';
  import { account, myOpponentCount } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { leaderboardOwnText, leaderboardRuleText, t } from '../lib/i18n';
  import { openLeaderboard } from '../lib/ranked.svelte';
  import { LEADERBOARD_OPPONENTS } from '../lib/rankedOpen';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));

  let opponents = $state<number | null>(null);
  $effect(() => {
    opponents = null;
    if (account.userId) void myOpponentCount().then((n) => (opponents = n), () => {});
  });
  const provisional = $derived((account.profile?.rd ?? 0) > PROVISIONAL_RD);
</script>

<section class="page">
  <h1>{tr.leaderboardTitle}</h1>
  <p class="muted">{leaderboardRuleText(LEADERBOARD_OPPONENTS, prefs.lang)}</p>
  {#if account.userId && opponents !== null}
    <p class="own">{leaderboardOwnText(opponents, LEADERBOARD_OPPONENTS, provisional, prefs.lang)}</p>
  {/if}
  {#if app.boardError}
    <p class="muted" role="alert">{tr.leaderboardError}</p>
    <div><button type="button" class="btn-ghost" onclick={() => void openLeaderboard()}>{tr.retry}</button></div>
  {:else if app.board === null}
    <p class="muted">{tr.loading}</p>
  {:else if app.board.length === 0}
    <p class="muted">{tr.leaderboardEmpty}</p>
    <div><button type="button" class="btn-primary" onclick={() => (app.screen = 'queue')}>{tr.modeRankedTitle}</button></div>
  {:else}
    <div class="lb-wrap">
    <table class="lb tnum">
      <thead><tr><th scope="col">#</th><th scope="col">{tr.defaultPlayer}</th><th scope="col">{tr.onlineScore}</th><th scope="col">{tr.accGames}</th><th scope="col">{tr.accWdl}</th></tr></thead>
      <tbody>
        {#each app.board as p, i}
          <tr class:me={p.id === account.userId}><td>{i + 1}</td><td>{p.name}</td><td><b>{p.rating}</b></td><td>{p.games}</td><td>{p.wins} / {p.draws} / {p.losses}</td></tr>
        {/each}
      </tbody>
    </table>
    </div>
  {/if}
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  </div>
</section>

<style>
  /* Die Seite scrollt nie seitlich, notfalls nur die Tabelle */
  .lb-wrap { min-width: 0; overflow-x: auto; margin: 14px 0; }
  .lb { width: 100%; border-collapse: collapse; font-size: var(--fs-15); }
  .lb th, .lb td { white-space: nowrap; }
  /* Der Name nimmt den Restplatz und bricht um, statt abgeschnitten zu werden */
  .lb td:nth-child(2) { width: 100%; white-space: normal; overflow-wrap: anywhere; }
  .lb th, .lb td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  .lb th { color: var(--muted); font-weight: 600; font-size: var(--fs-13); }
  .lb tr.me { background: var(--panel-2); }
  .muted { color: var(--muted); }
  .own { font-weight: 600; }
  @media (max-width: 640px) {
    .lb { font-size: var(--fs-14); }
    .lb th, .lb td { padding: 7px 6px; }
    .lb th { white-space: normal; } /* „Online-Wertung“ bricht am Bindestrich um */
    /* Die Partienzahl ist die Summe der Bilanz daneben */
    .lb th:nth-child(4), .lb td:nth-child(4) { display: none; }
  }
</style>
