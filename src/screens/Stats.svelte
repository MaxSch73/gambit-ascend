<script lang="ts">
  // Zähler der letzten 30 Tage (nur Admins; RPC admin_stats prüft das serverseitig).
  import { loadStats, type StatRow } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));
  let rows = $state<StatRow[] | null>(null);
  let failed = $state(false);
  async function load() {
    failed = false;
    rows = null;
    try { rows = await loadStats(); } catch { failed = true; }
  }
  void load();

  const label = (key: string): string => {
    const [mode, format] = key.split('/');
    const m = { local: tr.modeLocalTitle, bot: tr.modeBotTitle, online: tr.modeOnlineTitle, ranked: tr.modeRankedTitle }[mode] ?? mode;
    const f = { mirror: tr.formatMirror, draft: tr.formatDraft, free: tr.formatFree }[format] ?? format;
    return `${m}, ${f}`;
  };
  const EV = { game_start: 0, game_end: 1, game_abort: 2 } as const;
  type Cells = [number, number, number];
  const bump = (m: Map<string, Cells>, k: string, e: keyof typeof EV, n: number) => {
    const c = m.get(k) ?? [0, 0, 0];
    c[EV[e]] += n;
    m.set(k, c);
  };
  const sum = $derived.by(() => {
    const byKey = new Map<string, Cells>(), byDay = new Map<string, Cells>(), returns = new Map<string, number>(), errors = new Map<string, number>();
    for (const r of rows ?? []) {
      if (r.event in EV) { bump(byKey, r.key, r.event as keyof typeof EV, r.n); bump(byDay, r.day, r.event as keyof typeof EV, r.n); }
      else if (r.event === 'return_visit') returns.set(r.day, (returns.get(r.day) ?? 0) + r.n);
      else if (r.event === 'error') errors.set(r.key, (errors.get(r.key) ?? 0) + r.n);
    }
    const days = [...new Set([...byDay.keys(), ...returns.keys()])].sort().reverse();
    return { byKey: [...byKey].sort(), days, byDay, returns, errors: [...errors].sort((a, b) => b[1] - a[1]) };
  });
</script>

<section class="stats">
  <h1>{tr.statsTitle}</h1>
  <p class="muted">{tr.statsLast30}</p>
  {#if failed}
    <p class="muted" role="alert">{tr.statsError}</p>
    <div class="row"><button type="button" onclick={() => void load()}>{tr.retry}</button></div>
  {:else if rows === null}
    <p class="muted">{tr.loading}</p>
  {:else if rows.length === 0}
    <p class="muted">{tr.statsEmpty}</p>
  {:else}
    <h2>{tr.statsGamesBy}</h2>
    <table class="tnum">
      <thead><tr><th></th><th>{tr.statsStarted}</th><th>{tr.statsEnded}</th><th>{tr.statsAborted}</th></tr></thead>
      <tbody>{#each sum.byKey as [k, c]}<tr><td>{label(k)}</td><td>{c[0]}</td><td>{c[1]}</td><td>{c[2]}</td></tr>{/each}</tbody>
    </table>
    <h2>{tr.statsByDay}</h2>
    <table class="tnum">
      <thead><tr><th>{tr.statsDay}</th><th>{tr.statsStarted}</th><th>{tr.statsEnded}</th><th>{tr.statsAborted}</th><th>{tr.statsReturns}</th></tr></thead>
      <tbody>{#each sum.days as d}{@const c = sum.byDay.get(d) ?? [0, 0, 0]}<tr><td>{d}</td><td>{c[0]}</td><td>{c[1]}</td><td>{c[2]}</td><td>{sum.returns.get(d) ?? 0}</td></tr>{/each}</tbody>
    </table>
    {#if sum.errors.length}
      <h2>{tr.statsErrors}</h2>
      <table class="tnum">
        <thead><tr><th></th><th>{tr.statsCount}</th></tr></thead>
        <tbody>{#each sum.errors as [k, n]}<tr><td>{k}</td><td>{n}</td></tr>{/each}</tbody>
      </table>
    {/if}
  {/if}
  <div class="row"><button type="button" onclick={() => (app.screen = 'home')}>{tr.back}</button></div>
</section>

<style>
  .stats { max-width: 780px; margin: 0 auto; display: grid; gap: 10px; }
  h1 { font: 400 var(--fs-26)/1.2 var(--display); margin: 18px 0 0; }
  h2 { font-size: var(--fs-16); margin: 14px 0 0; }
  table { width: 100%; border-collapse: collapse; font-size: var(--fs-15); }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  th { color: var(--muted); font-weight: 600; font-size: var(--fs-13); }
  .muted { color: var(--muted); margin: 0; }
  .row { margin-top: 12px; }
  button { border-radius: var(--r-s); padding: 10px 16px; font-size: var(--fs-15); cursor: pointer; border: 1px solid var(--line); background: transparent; color: var(--ink); }
  button:hover { background: var(--panel); }
</style>
