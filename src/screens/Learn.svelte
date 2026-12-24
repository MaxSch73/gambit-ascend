<script lang="ts">
  // Lernen: Grundkurs, Tutorial, Kampagne und Rätsel in Pfadreihenfolge. Zählung nur über learnProgress, alles direkt anwählbar.
  import { prefs } from '../lib/prefs.svelte';
  import CardDiagram from '../lib/CardDiagram.svelte';
  import { loadoutCards } from '../lib/cards';
  import { achCopy, pieceName, rewardName, t } from '../lib/i18n';
  import { learnProgress, readBasicsSolved, readSolved } from '../lib/progress';
  import { app } from '../lib/session.svelte';
  import { ACHIEVEMENTS, achOrder, readAch } from '../lib/achievements';
  import { rewardsFor } from '../lib/rewards';
  import CardText from '../lib/CardText.svelte';

  const ach = readAch();

  const tr = $derived(t(prefs.lang));
  const lp = $derived(learnProgress(readSolved(), readBasicsSolved(), app.campaignDone));
  // Karten der Standardauswahl samt vollem Regeltext (Texte aus chess.ts über i18n)
  const hand = $derived(loadoutCards(app.loadout, prefs.lang));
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
  </ol>

  {#if hand.length}
    <h2>{tr.homeFanTitle}</h2>
    <div class="fan">
      {#each hand as c}
        <article class="card full-card {c.slot}">
          <CardDiagram slot={c.slot} kind={c.kind} color="w" size={48} />
          <div class="body"><span class="kind">{c.label} · {pieceName(c.kind, prefs.lang)}</span><h3>{c.name}</h3><p><CardText card={c} /></p></div>
        </article>
      {/each}
    </div>
  {/if}

  <h2 id="achievements">{tr.achTitle} <span class="tnum cnt">{ACHIEVEMENTS.filter((id) => ach.earned[id] !== undefined).length} / {ACHIEVEMENTS.length}</span></h2>
  <p class="muted">{tr.achLead}</p>
  <ul class="ach">
    {#each achOrder(ach) as id}
      {@const c = achCopy(id, prefs.lang)}
      {@const got = ach.earned[id] !== undefined}
      <li class:got><span class="mark" aria-hidden="true">{got ? '✓' : '○'}</span><b>{c.name}</b><small>{c.desc}{#each rewardsFor([id]) as r} <span class="rw">{tr.achReward} {rewardName(r, prefs.lang)}</span>{/each}</small><span class="st">{got ? tr.achEarned : tr.achOpen}</span></li>
    {/each}
  </ul>
</section>

<style>
  .page { max-width: 760px; margin: 0 auto; display: grid; gap: 10px; }
  h1 { font: 400 clamp(2rem, 1.3rem + 2.6vw, 3.4rem)/1.05 var(--display); letter-spacing: -.02em; margin: 8px 0 0; }
  .muted { color: var(--muted); margin: 0 0 10px; }
  .list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
  .list li { border-bottom: 1px solid var(--line); }
  a, .row {
    all: unset; box-sizing: border-box; cursor: pointer; width: 100%; display: grid; grid-template-columns: 44px 1fr auto; gap: 0 14px; align-items: center;
    padding: 14px 8px; min-height: 72px; color: var(--ink); transition: background-color var(--dur-s) var(--ease);
  }
  a:hover, .row:hover { background: var(--panel-2); }
  a:focus-visible, .row:focus-visible { outline: 3px solid var(--focus); outline-offset: -2px; }
  .n { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font: 700 var(--fs-16) var(--mono); background: var(--panel); border: 2px solid var(--ink); box-sizing: border-box; color: var(--ink); grid-row: 1 / 3; }
  b { font-weight: 600; font-size: var(--fs-18); }
  small { grid-column: 2; color: var(--muted); font-size: var(--fs-14); line-height: 1.35; }
  .stat { grid-row: 1 / 3; grid-column: 3; font: 500 var(--fs-13) var(--mono); color: var(--muted); text-align: right; }
  a.next { background: var(--pick); box-shadow: inset 0 0 0 2px var(--ink); }
  a.next:hover { background: var(--pick); }
  a.next .n { color: var(--on-go); }
  a.next .n { background: var(--go); color: var(--on-go); }
  .badge { display: inline-block; font: 700 var(--fs-12) var(--ui); padding: 2px 10px; border-radius: var(--r-pill); background: var(--go); color: var(--on-go); margin-left: 8px; vertical-align: 2px; }
  h2 { font: 400 var(--fs-26)/1.2 var(--display); margin: 22px 0 0; display: flex; gap: 10px; align-items: baseline; }
  .cnt { font: 500 var(--fs-14) var(--mono); color: var(--muted); }
  .ach { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
  .ach li { display: grid; grid-template-columns: 24px 1fr auto; gap: 0 10px; align-items: baseline; padding: 10px 4px; border-bottom: 1px solid var(--line); color: var(--muted); }
  .ach li.got { color: var(--ink); }
  .ach .mark { grid-row: 1 / 3; color: var(--muted); text-align: center; }
  .ach li.got .mark { color: var(--ok); }
  .ach b { font-weight: 700; font-size: var(--fs-16); }
  .ach small { grid-column: 2; font-size: var(--fs-13); line-height: 1.4; }
  .ach .rw { display: block; color: var(--ink-2); }
  .ach .st { grid-row: 1 / 3; grid-column: 3; font: 600 var(--fs-12) var(--mono); text-transform: uppercase; letter-spacing: .04em; }
  .ach li.got .st { color: var(--evo-ink); }
  .fan { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
  .card { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: var(--r-m); }
  .card .body { display: grid; gap: 4px; min-width: 0; }
  .card .kind { font: 600 var(--fs-12) var(--ui); text-transform: uppercase; letter-spacing: .04em; }
  .card h3 { margin: 0; font: 400 var(--fs-22)/1.1 var(--display); }
  .card p { margin: 0; font-size: var(--fs-14); line-height: 1.42; color: var(--ink-2); }
  h2 { flex-wrap: wrap; }
  /* Schmal im Verhältnis zur Schrift (Handy mit großer Systemschrift): Fortschritt und Status rutschen unter den Text */
  @media (max-width: 18em) {
    a, .row { grid-template-columns: 44px minmax(0, 1fr); }
    .stat { grid-row: auto; grid-column: 2; text-align: left; }
    .ach li { grid-template-columns: 1.5em minmax(0, 1fr); } /* Symbol wächst mit der Schrift */
    .ach .st { grid-row: auto; grid-column: 2; }
    h2 { font-size: 1.3rem; }
  }
</style>
