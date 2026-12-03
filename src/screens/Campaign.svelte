<script lang="ts">
  import { prefs } from '../lib/prefs.svelte';
  import { botLevelName, t } from '../lib/i18n';
  import { defaultBot } from '../lib/bots';
  import { CHAPTERS } from '../lib/campaign';
  import { app } from '../lib/session.svelte';
  import { startCampaign } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
</script>

<section class="setup">
  <h1>{tr.modeCampaignTitle}</h1>
  <p class="muted">{tr.modeCampaignDesc}</p>
  <ol class="chapters">
    {#each CHAPTERS as ch, i}
      {@const locked = i > app.campaignDone}
      <li class:done={i < app.campaignDone} class:locked>
        <div>
          <b>{i + 1}. {ch.title[prefs.lang]}</b>
          <small>{ch.story[prefs.lang]}</small>
          <small class="ch-meta">{defaultBot(ch.level).name} · {botLevelName(ch.level, prefs.lang)}</small>
        </div>
        <button type="button" class={i === app.campaignDone ? 'primary' : 'ghost'} disabled={locked} onclick={() => startCampaign(i)}>
          {locked ? tr.campaignLocked : i < app.campaignDone ? tr.campaignReplay : tr.campaignPlay}
        </button>
      </li>
    {/each}
  </ol>
  <div class="row actions">
    <button type="button" class="ghost" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  </div>
</section>

<style>
  h1 { font: 400 24px/1.2 var(--display); margin: 18px 0 6px; }
  .chapters { list-style: none; padding: 0; margin: 16px 0; display: grid; gap: 8px; }
  .chapters li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--panel); }
  .chapters li > div { display: grid; gap: 3px; }
  .chapters li small { color: var(--muted); font-size: 13.5px; }
  .chapters li.done { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  .chapters li.locked { opacity: .55; }
  .chapters .ch-meta { font-size: 12px; }
  button.primary:not(.big), button.ghost {
    border-radius: var(--r-s); padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  button.primary:not(.big):hover:not(:disabled) { opacity: .92; }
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
