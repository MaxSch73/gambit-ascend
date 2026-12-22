<script lang="ts">
  import { prefs } from '../lib/prefs.svelte';
  import { botLevelName, campaignMoreText, campaignUnlockText, t } from '../lib/i18n';
  import { defaultBot } from '../lib/bots';
  import { CHAPTERS, visibleChapters } from '../lib/campaign';
  import { app } from '../lib/session.svelte';
  import { startCampaign } from '../lib/play.svelte';
  import CourseDone from '../lib/CourseDone.svelte';

  const tr = $derived(t(prefs.lang));
  const vis = $derived(visibleChapters(app.campaignDone, CHAPTERS.length));
  // Fertige Kampagne öffnet auf dem Abschluss; „Nochmal von vorn“ zeigt die Kapitel, der Stand bleibt
  let again = $state(false);
  const finished = $derived(app.campaignDone >= CHAPTERS.length && !again);
</script>

<section class="page">
  <h1>{tr.modeCampaignTitle}</h1>
  {#if finished}
    <CourseDone title={tr.campaignDone} count={tr.campaignDoneCount.replace('{n}', String(CHAPTERS.length)).replace('{total}', String(CHAPTERS.length))} onagain={() => (again = true)} />
  {:else}
  <p class="muted">{tr.modeCampaignDesc}</p>
  <ol class="chapters">
    {#each CHAPTERS.slice(0, vis.open) as ch, i}
      {@const locked = i > app.campaignDone}
      <li class:done={i < app.campaignDone} class:locked>
        <div>
          <b>{i + 1}. {ch.title[prefs.lang]}</b>
          <small>{ch.story[prefs.lang]}</small>
          <small class="ch-meta">{defaultBot(ch.level).name} · {botLevelName(ch.level, prefs.lang)}</small>
        </div>
        <button type="button" class={i === app.campaignDone ? 'btn-primary' : 'btn-ghost'} disabled={locked} onclick={() => startCampaign(i)}>
          {locked ? tr.campaignLocked : i < app.campaignDone ? tr.campaignReplay : tr.campaignPlay}
        </button>
      </li>
    {/each}
  </ol>
  {#if vis.next !== null}
    <p class="muted">{campaignUnlockText(vis.open, prefs.lang)}{#if vis.more > 0}{' '}{campaignMoreText(vis.more, prefs.lang)}{/if}</p>
  {/if}
  {/if}
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  </div>
</section>

<style>
  .chapters { list-style: none; padding: 0; margin: 16px 0; display: grid; gap: 8px; }
  .chapters li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--panel); }
  .chapters li > div { display: grid; gap: 3px; }
  .chapters li small { color: var(--muted); font-size: var(--fs-14); }
  .chapters li.done { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  /* Gesperrt: gedämpft über Farbe statt Deckkraft, damit der Text lesbar bleibt (WCAG 1.4.3) */
  .chapters li.locked { background: transparent; }
  .chapters li.locked > div { color: var(--muted); }
  .chapters .ch-meta { font-size: var(--fs-12); }
  .muted { color: var(--muted); }
  /* Bei großer Schrift rutscht der Knopf unter den Text */
  .chapters li { flex-wrap: wrap; }
  .chapters li > div { flex: 1 1 12rem; }
</style>
