<script lang="ts">
  // Lernen: Grundkurs, Tutorial, Kampagne und Rätsel in Pfadreihenfolge. Zählung nur über learnProgress, alles direkt anwählbar.
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { learnProgress } from '../lib/progress';
  import { readBasicsSolved } from '../lib/basics';
  import { app, readSolved } from '../lib/session.svelte';
  import { resetOnboarding } from '../lib/onboarding.svelte';

  const tr = $derived(t(prefs.lang));
  const lp = $derived(learnProgress(readSolved(), readBasicsSolved(), app.campaignDone));
  const items = $derived(
    [
      { id: 'basics', href: '#puzzles/basics', title: tr.modeBasicsTitle, desc: tr.modeBasicsDesc, ...lp.basics },
      { id: 'tutorial', href: '#puzzles/tutorial', title: tr.modeTutorialTitle, desc: tr.modeTutorialDesc, ...lp.tutorial },
      { id: 'campaign', href: '#campaign', title: tr.modeCampaignTitle, desc: tr.modeCampaignDesc, ...lp.campaign },
      { id: 'puzzles', href: '#puzzles', title: tr.modePuzzlesTitle, desc: tr.modePuzzlesDesc, ...lp.puzzles },
    ].filter((it) => it.total > 0), // Grundkurs ohne Inhalt entfällt
  );
</script>

<section class="page">
  <h1>{tr.navLearn}</h1>
  <p class="muted">{tr.learnLead}</p>
  <ol class="list">
    {#each items as it, i}
      <li>
        <a href={it.href} class:next={it.id === lp.next}>
          <span class="n tnum" aria-hidden="true">{i + 1}</span>
          <b>{it.title}{#if it.id === lp.next}<span class="badge">{it.id === 'basics' ? tr.homeRecommended : tr.learnNext}</span>{/if}</b>
          <small>{it.desc}</small>
          <span class="stat tnum" aria-label={tr.learnProgressAria}>{it.done} / {it.total}</span>
        </a>
      </li>
    {/each}
    <li>
      <button type="button" class="row" onclick={() => (app.showRules = true)}>
        <span class="n" aria-hidden="true">?</span><b>{tr.rules}</b><small>{tr.learnRulesDesc}</small>
      </button>
    </li>
    <li>
      <button type="button" class="row" onclick={() => { resetOnboarding(); app.screen = 'home'; }}>
        <span class="n" aria-hidden="true">↺</span><b>{tr.learnRestart}</b><small>{tr.learnRestartDesc}</small>
      </button>
    </li>
  </ol>
</section>

<style>
  .page { max-width: 760px; margin: 0 auto; display: grid; gap: 10px; }
  h1 { font: 400 clamp(28px, 4vw, 38px)/1.15 var(--display); margin: 8px 0 0; }
  .muted { color: var(--muted); margin: 0 0 10px; }
  .list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
  .list li { border-bottom: 1px solid var(--line); }
  a, .row {
    all: unset; box-sizing: border-box; cursor: pointer; width: 100%; display: grid; grid-template-columns: 44px 1fr auto; gap: 0 14px; align-items: center;
    padding: 14px 8px; min-height: 72px; color: var(--ink); transition: background-color 120ms var(--ease);
  }
  a:hover, .row:hover { background: var(--panel-2); }
  a:focus-visible, .row:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: -2px; }
  .n { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font: 700 16px var(--mono); background: var(--panel-2); color: var(--muted); grid-row: 1 / 3; }
  b { font-weight: 600; font-size: 17px; }
  small { grid-column: 2; color: var(--muted); font-size: 14px; line-height: 1.35; }
  .stat { grid-row: 1 / 3; grid-column: 3; font: 500 13px var(--mono); color: var(--muted); text-align: right; }
  a.next { box-shadow: inset 3px 0 0 var(--evo); background: linear-gradient(90deg, #e8b84a1f, transparent 60%); }
  a.next .n { background: var(--evo); color: var(--on-evo); }
  .badge { display: inline-block; font: 700 11px var(--ui); padding: 2px 10px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); margin-left: 8px; vertical-align: 2px; }
</style>
