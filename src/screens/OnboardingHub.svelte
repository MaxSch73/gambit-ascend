<script lang="ts">
  // Einführung unter bzw. neben dem Start: Spielstärke, Kartenkurs, erste Partie, Kampagne. Einheitliche Zeilen (Haken erledigt, Pfeil offen), alles überspringbar, nichts gesperrt.
  // Die Spielstärke selbst wird oben auf der Startseite gefragt (Home.svelte).
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { TUTORIAL_PUZZLES } from '../lib/puzzles';
  import { BASICS_TASKS } from '../lib/basics';
  import { readSolved } from '../lib/session.svelte';
  import type { Level } from '../lib/onboarding';
  import { markStep, onb, skipOnboarding } from '../lib/onboarding.svelte';

  const tr = $derived(t(prefs.lang));
  const solved = new Set(readSolved());
  if (TUTORIAL_PUZZLES.every((p) => solved.has(p.id))) markStep('tutorial');

  const levelText = $derived<Record<Level, string>>({ neu: tr.levelNew, regeln: tr.levelRules, erfahren: tr.levelRegular });
  const learner = $derived(onb.level !== 'erfahren');
  type Row = { id: string; title: string; desc: string; done: boolean; tag: string; href?: string; step: boolean };
  const steps = $derived<Row[]>([
    { id: 'level', title: tr.stepLevel, desc: onb.level ? levelText[onb.level] : tr.stepLevelDesc, done: onb.level !== null, tag: '', step: true },
    { id: 'tutorial', title: tr.modeTutorialTitle, desc: tr.modeTutorialDesc, done: onb.steps.tutorial, tag: onb.level ? (learner ? tr.homeRecommended : tr.hubOptional) : '', href: '#puzzles/tutorial', step: true },
    { id: 'game', title: tr.stepGame, desc: tr.stepGameDesc, done: onb.steps.game, tag: '', step: true },
    { id: 'campaign', title: tr.stepCampaign, desc: tr.modeCampaignDesc, done: onb.steps.campaign, tag: '', href: '#campaign', step: true },
  ]);
  // Grundkurs: kein eigener Schritt, für „Neu“ als Zeile direkt vor dem Kartenkurs
  const rows = $derived<Row[]>(
    BASICS_TASKS.length && onb.level === 'neu' && !onb.steps.tutorial
      ? [steps[0], { id: 'basics', title: tr.modeBasicsTitle, desc: tr.modeBasicsDesc, done: false, tag: tr.homeRecommended, href: '#puzzles/basics', step: false }, ...steps.slice(1)]
      : steps,
  );
  const count = $derived(steps.filter((r) => r.done).length);
  const next = $derived(steps.findIndex((r) => !r.done));

  function focusStart(id: string) {
    const el = id === 'level' ? document.querySelector<HTMLElement>('.ask button') : document.getElementById('start-bot');
    el?.focus();
    el?.scrollIntoView({ block: 'center' });
  }
  const isNext = (r: Row) => r.step && steps.indexOf(r) === next;
  function go() {
    const r = steps[next];
    if (r?.href) location.hash = r.href;
    else if (r) focusStart(r.id);
  }
</script>

{#snippet body(r: Row)}
  <span class="tx">
    <b>{r.title}{#if r.done}<span class="sr">: {tr.hubDoneStep}</span>{/if}{#if r.tag && !r.done}<span class="tag">{r.tag}</span>{/if}</b>
    <small>{r.desc}</small>
  </span>
  <span class="mk" aria-hidden="true">{r.done ? '✓' : '→'}</span>
{/snippet}

{#if !onb.skipped}
  <section class="hub" aria-label={tr.hubAria}>
    {#if onb.done}
      <p class="fin">{tr.hubDone}</p>
      <button type="button" class="skip" onclick={skipOnboarding}>{tr.hubHide}</button>
    {:else}
      <div class="head">
        <h2>{count > 0 ? tr.hubTitleResume + ' ' + (next + 1) : tr.hubTitle}</h2>
        <p class="st tnum">{count} {tr.hubOf} {steps.length}</p>
      </div>
      <div class="act">
        <!-- Sekundär: die Hauptaktion der Startseite ist „Partie starten“ -->
        {#if next > 0}<button type="button" class="btn-ghost" onclick={go}>{tr.hubContinue}</button>{/if}
        <button type="button" class="skip" onclick={skipOnboarding}>{tr.hubSkip}</button>
      </div>
      <div class="prog" aria-hidden="true">{#each steps as r}<i class:d={r.done}></i>{/each}</div>
      <ul class="steps">
        {#each rows as r (r.id)}
          <li>
            {#if r.done}<div class="row done">{@render body(r)}</div>
            {:else if r.href}<a class="row" class:next={isNext(r)} href={r.href}>{@render body(r)}</a>
            {:else}<button type="button" class="row" class:next={isNext(r)} onclick={() => focusStart(r.id)}>{@render body(r)}</button>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .hub {
    max-width: 860px; margin: 18px auto 26px; padding: 16px 20px; border-radius: var(--r-l); background: var(--panel); border: 1px solid var(--line);
    display: grid; grid-template-columns: 1fr auto; gap: 8px 20px; text-align: left; align-items: center;
  }
  h2 { font: 400 var(--fs-22)/1.2 var(--display); margin: 0; }
  .st { margin: 2px 0 0; color: var(--muted); font: 500 var(--fs-14) var(--mono); }
  .act { display: flex; gap: 10px; align-items: center; }
  .fin { margin: 0; font-size: var(--fs-16); }
  .skip { background: none; border: 0; color: var(--muted); padding: 10px; font-size: var(--fs-14); min-height: 44px; cursor: pointer; }
  .skip:hover { color: var(--ink); }
  .prog { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .prog i { height: 6px; border-radius: var(--r-s); background: var(--line); }
  .prog i.d { background: var(--evo); }
  /* Zeilen wie „Andere Spielarten“ auf der Startseite: Trennlinien statt Kästen im Kasten */
  .steps { grid-column: 1 / -1; list-style: none; margin: 4px 0 0; padding: 0; border-top: 1px solid var(--line); }
  .steps li { border-bottom: 1px solid var(--line); }
  .row {
    all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 6px;
    color: var(--ink); cursor: pointer; transition: background-color var(--dur-m) var(--ease);
  }
  .row:hover:not(.done) { background: var(--panel-2); }
  .row:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: -2px; border-radius: var(--r-s); }
  .row.done { cursor: default; }
  .row.done .tx { color: var(--muted); }
  .tx { flex: 1; min-width: 0; display: grid; gap: 2px; }
  b { font-weight: 600; }
  .row.next b { color: var(--evo-hi); }
  small { color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  .tag { display: inline-block; margin-left: 6px; font: 700 var(--fs-12) var(--ui); padding: 1px 8px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); }
  .mk { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; font: 700 var(--fs-14) var(--ui); color: var(--muted); }
  .row.done .mk { background: var(--ok); color: var(--on-ok); }
  .row.next .mk { color: var(--evo-hi); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: 640px) {
    .hub { grid-template-columns: 1fr; padding: 14px 16px; }
    .act { margin-top: 2px; }
    .act .btn-ghost { flex: 1; }
    .row { min-height: 48px; padding: 8px 4px; }
    /* kompakt: Beschreibung entfällt, „Weiter“ führt zum nächsten Schritt */
    .row small { display: none; }
  }
</style>
