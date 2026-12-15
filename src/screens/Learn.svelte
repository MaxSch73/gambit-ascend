<script lang="ts">
  // Lernen: Grundkurs, Tutorial, Kampagne und Rätsel in Pfadreihenfolge. Zählung nur über learnProgress, alles direkt anwählbar.
  import { prefs } from '../lib/prefs.svelte';
  import CardDiagram from '../lib/CardDiagram.svelte';
  import { champCopy, evoCopy, heroCopy, pieceName, t } from '../lib/i18n';
  import { sanitizeLoadout, type Kind } from '../core/chess';
  import { learnProgress } from '../lib/progress';
  import { readBasicsSolved } from '../lib/basics';
  import { app, readSolved } from '../lib/session.svelte';
  import { resetOnboarding } from '../lib/onboarding.svelte';
  import { ACH_KEY, ACHIEVEMENTS, achOrder, readAch, updateAch } from '../lib/achievements';
  import { achCopy } from '../lib/i18n';
  import { progressInput } from '../lib/play.svelte';
  import { dayNumber } from '../lib/puzzles';
  import { writeJson } from '../lib/storage';

  // Fortschritts-Erfolge (Grundkurs, Kampagne, Serie) beim Öffnen nachtragen; Partie-Erfolge kommen beim Partieende
  const ach = (() => {
    const r = updateAch(readAch(), progressInput(), dayNumber(new Date()));
    if (r.fresh.length) writeJson(ACH_KEY, r.next);
    return r.next;
  })();

  const tr = $derived(t(prefs.lang));
  const lp = $derived(learnProgress(readSolved(), readBasicsSolved(), app.campaignDone));
  // Karten der Standardauswahl samt vollem Regeltext (Texte aus chess.ts über i18n)
  const lo = $derived(sanitizeLoadout(app.loadout));
  type Hand = { k: 'evo' | 'hero' | 'champ'; kind: Kind; label: string; name: string; text: string; cost?: string };
  const hand = $derived.by(() => {
    const out: Hand[] = [];
    if (lo.evo) out.push({ k: 'evo', kind: lo.evo, label: tr.slotEvo, ...evoCopy(lo.evo, prefs.lang)! });
    if (lo.hero) out.push({ k: 'hero', kind: lo.hero, label: tr.slotHero, ...heroCopy(lo.hero, prefs.lang)! });
    if (lo.champ) out.push({ k: 'champ', kind: lo.champ, label: tr.slotChamp, ...champCopy(lo.champ, prefs.lang) });
    return out;
  });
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

  {#if hand.length}
    <h2>{tr.homeFanTitle}</h2>
    <div class="fan">
      {#each hand as c}
        <article class="card {c.k}">
          <CardDiagram slot={c.k} kind={c.kind} color="w" size={48} />
          <div class="body"><span class="kind">{c.label} · {pieceName(c.kind, prefs.lang)}</span><h3>{c.name}</h3><p>{c.text}</p>{#if c.cost}<p class="cost">{c.cost}</p>{/if}</div>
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
      <li class:got><span class="mark" aria-hidden="true">{got ? '✓' : '○'}</span><b>{c.name}</b><small>{c.desc}</small><span class="st">{got ? tr.achEarned : tr.achOpen}</span></li>
    {/each}
  </ul>
</section>

<style>
  .page { max-width: 760px; margin: 0 auto; display: grid; gap: 10px; }
  h1 { font: 400 clamp(1.75rem, 4vw, 2.375rem)/1.15 var(--display); margin: 8px 0 0; }
  .muted { color: var(--muted); margin: 0 0 10px; }
  .list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
  .list li { border-bottom: 1px solid var(--line); }
  a, .row {
    all: unset; box-sizing: border-box; cursor: pointer; width: 100%; display: grid; grid-template-columns: 44px 1fr auto; gap: 0 14px; align-items: center;
    padding: 14px 8px; min-height: 72px; color: var(--ink); transition: background-color var(--dur-s) var(--ease);
  }
  a:hover, .row:hover { background: var(--panel-2); }
  a:focus-visible, .row:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: -2px; }
  .n { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font: 700 var(--fs-16) var(--mono); background: var(--panel-2); color: var(--muted); grid-row: 1 / 3; }
  b { font-weight: 600; font-size: var(--fs-18); }
  small { grid-column: 2; color: var(--muted); font-size: var(--fs-14); line-height: 1.35; }
  .stat { grid-row: 1 / 3; grid-column: 3; font: 500 var(--fs-13) var(--mono); color: var(--muted); text-align: right; }
  a.next { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--evo) 60%, transparent); background: color-mix(in srgb, var(--evo) 8%, transparent); }
  a.next .n { background: var(--evo); color: var(--on-evo); }
  .badge { display: inline-block; font: 700 var(--fs-12) var(--ui); padding: 2px 10px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); margin-left: 8px; vertical-align: 2px; }
  h2 { font: 400 var(--fs-26)/1.2 var(--display); margin: 22px 0 0; display: flex; gap: 10px; align-items: baseline; }
  .cnt { font: 500 var(--fs-14) var(--mono); color: var(--muted); }
  .ach { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
  .ach li { display: grid; grid-template-columns: 24px 1fr auto; gap: 0 10px; align-items: baseline; padding: 10px 4px; border-bottom: 1px solid var(--line); color: var(--muted); opacity: .75; }
  .ach li.got { color: var(--ink); opacity: 1; }
  .ach .mark { grid-row: 1 / 3; color: var(--muted); text-align: center; }
  .ach li.got .mark { color: var(--ok); }
  .ach b { font-weight: 700; font-size: var(--fs-16); }
  .ach small { grid-column: 2; font-size: var(--fs-13); line-height: 1.4; }
  .ach .st { grid-row: 1 / 3; grid-column: 3; font: 600 var(--fs-12) var(--mono); text-transform: uppercase; letter-spacing: .04em; }
  .ach li.got .st { color: var(--evo-hi); }
  .fan { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
  .card { --c: var(--evo); --ch: var(--evo-hi); display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: var(--r-m); color: var(--ink); background: color-mix(in srgb, var(--c) 10%, var(--panel)); border: 1px solid color-mix(in srgb, var(--c) 60%, var(--line)); }
  .card.hero { --c: var(--hero); --ch: var(--hero-hi); }
  .card.champ { --c: var(--champ); --ch: var(--champ-hi); }
  .card .body { display: grid; gap: 4px; min-width: 0; }
  .card .kind { font: 600 var(--fs-12) var(--ui); text-transform: uppercase; letter-spacing: .04em; color: var(--ch); }
  .card h3 { margin: 0; font: 400 var(--fs-22)/1.1 var(--display); }
  .card p { margin: 0; font-size: var(--fs-14); line-height: 1.42; color: var(--ink-2); }
  .card .cost { font-size: var(--fs-13); color: var(--muted); }
</style>
