<script lang="ts">
  // Einführung in vier Schritten über dem Bot-Raster: Spielstärke, Tutorial, erste Partie, Kampagne. Alles überspringbar, nichts gesperrt.
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { TUTORIAL_PUZZLES } from '../lib/puzzles';
  import { BASICS_TASKS } from '../lib/basics';
  import { app, readSolved } from '../lib/session.svelte';
  import { LEVELS, LEVEL_BOT, type Level } from '../lib/onboarding';
  import { markStep, onb, setLevel, skipOnboarding } from '../lib/onboarding.svelte';

  const tr = $derived(t(prefs.lang));
  const solved = new Set(readSolved());
  if (TUTORIAL_PUZZLES.every((p) => solved.has(p.id))) markStep('tutorial');

  const levelText = $derived<Record<Level, string>>({ neu: tr.levelNew, regeln: tr.levelRules, erfahren: tr.levelRegular });
  const learner = $derived(onb.level !== 'erfahren');
  const rows = $derived([
    { id: 'level', title: tr.stepLevel, desc: tr.stepLevelDesc, done: onb.level !== null, tag: '' },
    { id: 'tutorial', title: tr.modeTutorialTitle, desc: tr.modeTutorialDesc, done: onb.steps.tutorial, tag: onb.level ? (learner ? tr.homeRecommended : tr.hubOptional) : '' },
    { id: 'game', title: tr.stepGame, desc: tr.stepGameDesc, done: onb.steps.game, tag: '' },
    { id: 'campaign', title: tr.stepCampaign, desc: tr.modeCampaignDesc, done: onb.steps.campaign, tag: '' },
  ]);
  const count = $derived(rows.filter((r) => r.done).length);
  const next = $derived(rows.findIndex((r) => !r.done));

  function pick(l: Level) {
    setLevel(l);
    app.botId = LEVEL_BOT[l]; // nur Vorauswahl, der Gegner bleibt frei wählbar
  }
  function go() {
    const id = rows[next]?.id;
    if (id === 'tutorial') { app.puzzleMode = 'tutorial'; app.screen = 'puzzles'; }
    else if (id === 'campaign') app.screen = 'campaign';
    else if (id === 'game') {
      const b = document.getElementById('start-bot');
      b?.focus();
      b?.scrollIntoView({ block: 'center' });
    } else document.querySelector<HTMLElement>('.hub .lv button')?.focus();
  }
</script>

{#if !onb.skipped}
  <section class="hub" aria-label={tr.hubAria}>
    {#if onb.done}
      <p class="fin">{tr.hubDone}</p>
      <button type="button" class="skip" onclick={skipOnboarding}>{tr.hubHide}</button>
    {:else}
      <div class="head">
        <h2>{count > 0 ? tr.hubTitleResume + ' ' + (next + 1) : tr.hubTitle}</h2>
        <p class="st tnum">{count} {tr.hubOf} {rows.length}</p>
      </div>
      <div class="act">
        <button type="button" class="btn" onclick={go}>{count > 0 ? tr.hubContinue : tr.hubGo}</button>
        <button type="button" class="skip" onclick={skipOnboarding}>{tr.hubSkip}</button>
      </div>
      <div class="prog" aria-hidden="true">{#each rows as r}<i class:d={r.done}></i>{/each}</div>
      <ol class="steps">
        {#each rows as r, i}
          <li class:done={r.done} class:next={i === next}>
            <span class="n tnum" aria-hidden="true">{r.done ? '✓' : i + 1}</span>
            <b>{r.title}{#if r.done}<span class="sr">: {tr.hubDoneStep}</span>{/if}{#if r.tag && !r.done}<span class="tag">{r.tag}</span>{/if}</b>
            {#if r.id === 'level'}
              <div class="lv" role="group" aria-label={r.desc}>
                {#each LEVELS as l}
                  <button type="button" aria-pressed={onb.level === l} onclick={() => pick(l)}>{levelText[l]}</button>
                {/each}
              </div>
            {:else if r.id === 'tutorial'}
              {#if BASICS_TASKS.length && onb.level === 'neu'}<a href="#puzzles/basics">{tr.modeBasicsTitle}: {tr.homeRecommended}</a>{/if}
              <a href="#puzzles/tutorial">{r.desc}</a>
            {:else if r.id === 'campaign'}
              <a href="#campaign">{r.desc}</a>
            {:else}
              <small>{r.desc}</small>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}
  </section>
{/if}

<style>
  .hub {
    max-width: 860px; margin: 18px auto 26px; padding: 16px 20px; border-radius: var(--r-l); background: var(--panel); border: 1px solid var(--line);
    display: grid; grid-template-columns: 1fr auto; gap: 8px 20px; text-align: left; align-items: center;
  }
  h2 { font: 400 20px/1.2 var(--display); margin: 0; }
  .st { margin: 2px 0 0; color: var(--muted); font: 500 14px var(--mono); }
  .act { display: flex; gap: 10px; align-items: center; }
  .fin { margin: 0; font-size: 16px; }
  .btn { font: 700 15px var(--ui); padding: 10px 22px; min-height: 44px; border-radius: var(--r-pill); border: 0; background: var(--evo); color: var(--on-evo); cursor: pointer; box-shadow: 0 3px 0 var(--evo-edge); }
  .btn:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--evo-edge); }
  .skip { background: none; border: 0; color: var(--muted); text-decoration: underline; padding: 10px; font-size: 14px; min-height: 44px; cursor: pointer; }
  .skip:hover { color: var(--ink); }
  .prog { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .prog i { height: 6px; border-radius: var(--r-s); background: var(--line); }
  .prog i.d { background: var(--evo); }
  .steps { grid-column: 1 / -1; list-style: none; margin: 4px 0 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .steps li { display: grid; grid-template-columns: 32px 1fr; gap: 4px 10px; align-content: start; padding: 10px 12px; border-radius: var(--r-m); border: 1px solid var(--line); background: var(--table); }
  .steps li.next { border-color: var(--evo); }
  .n { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font: 700 14px var(--mono); background: var(--line); grid-row: 1 / 2; }
  .done .n { background: var(--ok); color: #10261a; }
  b { font-weight: 600; align-self: center; }
  .tag { display: inline-block; margin-left: 6px; font: 700 11px var(--ui); padding: 1px 8px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); }
  small, a { grid-column: 1 / -1; color: var(--muted); font-size: 13px; line-height: 1.35; }
  a { text-decoration: underline; min-height: 24px; }
  a:hover { color: var(--ink); }
  .lv { grid-column: 1 / -1; display: grid; gap: 6px; }
  .lv button { min-height: 44px; padding: 6px 12px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--panel); color: var(--ink); font-size: 14px; text-align: left; cursor: pointer; }
  .lv button[aria-pressed='true'] { border-color: var(--evo); background: var(--panel-2); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: 900px) { .steps { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 640px) {
    .hub { grid-template-columns: 1fr; padding: 14px 16px; }
    .act { margin-top: 2px; }
    .act .btn { flex: 1; }
    .steps { grid-template-columns: 1fr; gap: 6px; }
    .steps li { padding: 8px 12px; }
    /* kompakt: Beschreibung und Link entfallen, "Weiter" führt zum nächsten Schritt */
    .steps small, .steps a { display: none; }
  }
</style>
