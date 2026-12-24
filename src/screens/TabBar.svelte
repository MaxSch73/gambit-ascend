<script lang="ts">
  // Mobile Tab-Leiste unten: Spielen, Lernen, Mehr. Desktop zeigt sie nicht (CSS), die Kopfzeile übernimmt.
  import { account, onlineEnabled, rankedShown } from '../lib/account.svelte';
  import Icon, { type IconName } from '../lib/Icon.svelte';
  import FeedbackLink from '../lib/FeedbackLink.svelte';
  import NavMenu from '../lib/NavMenu.svelte';
  import LearnLinks from '../lib/LearnLinks.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';

  const tr = $derived(t(prefs.lang));
  const scr = $derived(app.screen);
  const tabs = $derived<{ href: string; icon: IconName; label: string; cur: boolean }[]>([
    { href: '#', icon: 'play', label: tr.navPlay, cur: scr === 'home' || scr === 'localSetup' || scr === 'botSetup' || scr === 'online' || scr === 'queue' },
  ]);
  const learnCur = $derived(scr === 'learn' || scr === 'campaign' || scr === 'puzzles');
  const moreCur = $derived(scr === 'settings' || scr === 'leaderboard' || scr === 'stats');
</script>

<nav class="tabs" class:puzzle={scr === 'puzzles'} aria-label={tr.navMainMobile}>
  {#each tabs as tab}
    <a href={tab.href} aria-current={tab.cur ? 'page' : undefined}><span class="ico"><Icon name={tab.icon} /></span>{tab.label}</a>
  {/each}
  <NavMenu label={tr.navLearn} cur={learnCur} plain>
    {#snippet trigger()}<span class="ico"><Icon name="learn" /></span>{tr.navLearn}{/snippet}
    <LearnLinks />
  </NavMenu>
  <NavMenu label={tr.navMore} cur={moreCur} plain>
    {#snippet trigger()}<span class="ico"><Icon name="more" /></span>{tr.navMore}{/snippet}
    {#if rankedShown}<a href="#leaderboard"><b>{tr.leaderboardTitle}</b></a>{/if}
    {#if account.isAdmin}<a href="#stats"><b>{tr.statsTitle}</b></a>{/if}
    <a href="#settings"><b>{tr.settingsTitle}</b></a>
    <!-- Regeln und Konto sind Aktionen, keine Seiten: als Link-Attrappe mit Rolle Button wäre falsch, daher echte Tasten unten -->
    <button type="button" class="m" onclick={() => (app.showRules = true)}>{tr.rules}</button>
    {#if onlineEnabled}<button type="button" class="m" onclick={() => app.openAccount(account.profile ? null : 'in')}>{account.profile ? tr.accTitle : tr.accSignIn}</button>{/if}
    <FeedbackLink />
    <a href={tr.privacyUrl}><small>{tr.privacy}</small></a>
    <a href={tr.imprintUrl}><small>{tr.imprint}</small></a>
  </NavMenu>
</nav>

<style>
  .tabs { display: none; }
  @media (max-width: 720px) {
    .tabs {
      display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; background: color-mix(in srgb, var(--panel) 95%, transparent); border-top: 2px solid var(--ink);
      padding-bottom: env(safe-area-inset-bottom); backdrop-filter: blur(8px);
    }
    .tabs > a, .tabs :global(.nm) { flex: 1; }
    /* Menüs am Bildschirmrand ausrichten statt an ihrer Taste, sonst ragt das mittlere links hinaus */
    .tabs :global(.nm) { position: static; }
    .tabs > a, .tabs :global(.nm-btn) {
      min-height: 60px; display: grid; justify-items: center; align-content: center; gap: 2px; text-decoration: none; font-size: var(--fs-12); color: var(--muted);
      width: 100%; border-radius: 0; padding: 0;
    }
    .tabs > a[aria-current='page'], .tabs :global(.nm.cur .nm-btn) { color: var(--go-ink); font-weight: 700; }
    .tabs > a:focus-visible { outline: 3px solid var(--focus); outline-offset: -4px; }
    .ico { width: 22px; height: 22px; display: block; }
    .tabs :global(.menu) { top: auto; bottom: calc(100% + 8px); left: auto; right: 8px; width: min(280px, calc(100vw - 16px)); max-height: calc(100dvh - 80px); overflow: auto; }
    .m { all: unset; box-sizing: border-box; display: block; width: 100%; padding: 10px 12px; border-radius: var(--r-m); cursor: pointer; font-weight: 600; font-size: var(--fs-15); color: var(--ink); }
    .m:hover, .m:focus-visible { background: var(--panel-2); }
    .m:focus-visible { box-shadow: inset 0 0 0 2px var(--focus); }
  }
  /* Rätsel im niedrigen Querformat: die Leiste weicht, nicht das Brett (Zurück steht im Seitenkopf) */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 519px) { .tabs.puzzle { display: none; } }
  @media (pointer: coarse) { .m { min-height: 44px; align-content: center; } }
</style>
