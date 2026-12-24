<script lang="ts">
  import { account, onlineEnabled, provisionalRating, rankedShown, ratingLabel } from '../lib/account.svelte';
  import Icon from '../lib/Icon.svelte';
  import FeedbackLink from '../lib/FeedbackLink.svelte';
  import NavMenu from '../lib/NavMenu.svelte';
  import LearnLinks from '../lib/LearnLinks.svelte';
  import Settings from './Settings.svelte';
  import { prefs, toggleSound } from '../lib/prefs.svelte';
  import { t, watchersText } from '../lib/i18n';
  import { app } from '../lib/session.svelte';
  import { isBusyScreen } from '../lib/route';
  import { leaveReplay } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
  const busy = $derived(isBusyScreen(app.screen));
  const scr = $derived(app.screen);
  const curPlay = $derived(scr === 'localSetup' || scr === 'botSetup' || scr === 'online' || scr === 'queue');
  // „Regeln“ nur dort, wo man sie braucht: in Partie und Kartenwahl; sonst über Lernen
  const rulesHere = $derived(['game', 'replay', 'pickW', 'pickB', 'draft'].includes(scr));
  const curLearn = $derived(scr === 'learn' || scr === 'campaign' || scr === 'puzzles');

  // Mobil führt das Zahnrad nicht in ein Menü, sondern die Tab-Leiste („Mehr“) auf die Seite #settings
  let mobile = $state(false);
  $effect(() => {
    const mq = matchMedia('(max-width: 720px)');
    mobile = mq.matches;
    const on = () => (mobile = mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  });
</script>

<header class="top" class:ingame={busy}>
  {#if busy}
    <span class="logo static">{tr.brand} <em>Ascend</em></span>
  {:else}
    <button
      type="button"
      class="logo"
      onclick={() => {
        if (app.screen === 'replay') leaveReplay();
        else app.screen = 'home';
      }}
    >
      {tr.brand} <em>Ascend</em>
    </button>
  {/if}

  {#if !busy}
    <nav class="grps" aria-label={tr.navMain}>
      <NavMenu label={tr.navPlay} cur={curPlay}>
        <a href="#bot" aria-current={scr === 'botSetup' ? 'page' : undefined}><b>{tr.modeBotTitle}</b><small>{tr.modeBotDesc}</small></a>
        <a href="#local" aria-current={scr === 'localSetup' ? 'page' : undefined}><b>{tr.modeLocalTitle}</b><small>{tr.modeLocalDesc}</small></a>
        <a href="#online" aria-current={scr === 'online' ? 'page' : undefined}><b>{tr.modeOnlineTitle}</b><small>{tr.modeOnlineDesc}</small></a>
        {#if rankedShown}
          <a href="#ranked" aria-current={scr === 'queue' ? 'page' : undefined}><b>{tr.modeRankedTitle}</b><small>{tr.modeRankedDesc}</small></a>
        {/if}
      </NavMenu>
      <NavMenu label={tr.navLearn} cur={curLearn}>
        <LearnLinks />
      </NavMenu>
      {#if rankedShown}
        <a class="lk" class:cur={scr === 'leaderboard'} href="#leaderboard" aria-current={scr === 'leaderboard' ? 'page' : undefined}>{tr.leaderboardTitle}</a>
      {/if}
      {#if account.isAdmin}
        <a class="lk" class:cur={scr === 'stats'} href="#stats" aria-current={scr === 'stats' ? 'page' : undefined}>{tr.statsTitle}</a>
      {/if}
    </nav>
  {/if}

  <span class="sp"></span>
  <div class="tools">
    {#if app.conn && (app.screen === 'game' || app.screen === 'draft')}
      <span
        class="conn {app.conn}"
        aria-label={app.connText}
        title={app.netKind === 'local' ? `${app.connText} · ${tr.netModeLocal}` : `${app.connText} · ${tr.netModeP2p}`}
      ><i></i><span class="lbl">{app.connText}</span></span>
    {/if}
    {#if app.watchers > 0 && (app.screen === 'game' || app.screen === 'lobby')}
      <span class="conn watchers tnum" role="status">{watchersText(app.watchers, prefs.lang)}</span>
    {/if}
    <button
      type="button"
      class="tool"
      onclick={toggleSound}
      aria-label={prefs.sound ? tr.soundOffAria : tr.soundOnAria}
      title={prefs.sound ? tr.soundOffTitle : tr.soundOnTitle}
    >
      <span class="ico"><Icon name={prefs.sound ? 'sound' : 'mute'} /></span>
    </button>
    {#if !mobile || busy}
      <NavMenu label={tr.settingsTitle} align="right" plain>
        {#snippet trigger()}<span class="ico"><Icon name="settings" /></span><span class="lbl">{tr.settingsTitle}</span>{/snippet}
        <Settings inMenu />
        <a href="#settings"><b>{tr.navAllSettings}</b></a>
        <FeedbackLink />
      </NavMenu>
    {/if}
    {#if rulesHere}<button type="button" class="tool" onclick={() => (app.showRules = true)}>{tr.rules}</button>{/if}
    {#if onlineEnabled}
      {#if account.profile}
        {@const p = account.profile}
        {@const prov = provisionalRating(p)}
        <!-- Am Handy fehlt der Name: das Symbol sagt „Konto“, das aria-label nennt alles -->
        <button type="button" class="tool acct" onclick={() => app.openAccount()}
          aria-label={tr.accountAria.replace('{name}', () => p.name).replace('{value}', String(p.rating)) + (prov ? ', ' + tr.ratingProvisionalWord : '')}>
          <span class="ico me"><Icon name="user" /></span>
          <span class="lbl">{p.name}</span> <b class="tnum" title={prov ? tr.ratingProvisional : undefined}>{ratingLabel(p)}</b>
        </button>
      {:else if account.ready}
        <!-- Ohne Konto immer „Anmelden“ (ruhig); Registrieren liegt im Konto-Fenster -->
        <button type="button" class="tool acct" onclick={() => app.openAccount('in')}>
          <span class="ico"><Icon name="user" /></span>{tr.accSignIn}
        </button>
      {/if}
    {/if}
  </div>
</header>

<style>
  .top { position: relative; z-index: 30; min-height: 56px; display: flex; align-items: center; gap: 6px; padding: 0 20px; border-bottom: 2px solid var(--ink); }
  .logo { all: unset; cursor: pointer; display: inline-block; padding: 11px 0; font: 400 var(--fs-22)/1 var(--display); white-space: nowrap; margin-right: 14px; }
  .logo.static { cursor: default; }
  .logo:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; border-radius: var(--r-xs); }
  .logo em { font-style: normal; color: var(--go); }
  .grps { display: flex; gap: 2px; align-items: center; }
  .lk {
    position: relative; display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; border-radius: var(--r-s);
    text-decoration: none; font-size: var(--fs-15); color: var(--muted); transition: background-color var(--dur-s) var(--ease), color var(--dur-s) var(--ease);
  }
  .lk:hover { color: var(--ink); background: var(--panel); }
  .lk.cur { color: var(--ink); }
  .lk.cur::after { content: ''; position: absolute; left: 14px; right: 14px; bottom: 4px; height: 3px; border-radius: var(--r-xs); background: var(--ink); }
  .sp { flex: 1; }
  .tools { display: flex; align-items: center; gap: 2px; }
  .tool {
    all: unset; cursor: pointer; box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 0 12px; border-radius: var(--r-s); color: var(--muted); font-size: var(--fs-14);
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: background-color var(--dur-s) var(--ease), color var(--dur-s) var(--ease);
  }
  .tool:hover { color: var(--ink); background: var(--panel); }
  .tool:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .acct { border: 2px solid var(--line); color: var(--ink); }
  .acct b { margin-left: 2px; }
  .ico { display: inline-block; width: 18px; height: 18px; flex: none; }
  .me { display: none; }
  .tools :global(.nm-btn) { font-size: var(--fs-14); min-width: 44px; justify-content: center; }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-13); color: var(--ink); white-space: nowrap; margin-right: 6px; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  /* Punktfarbe trägt den Zustand, der Text daneben (bzw. title/aria auf dem Handy) sagt ihn in Worten */
  .conn.ready i { background: var(--ok); }
  .conn.waiting i, .conn.connecting i { background: var(--card-evo); }
  .conn.lost i { background: var(--danger); }
  /* Menüeinträge (Inhalt der Aufklappmenüs, daher :global) */
  :global(.menu a) { display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 10px 12px; border-radius: var(--r-m); text-decoration: none; align-items: center; color: var(--ink); }
  :global(.menu a:hover), :global(.menu a:focus-visible) { background: var(--panel-2); outline: none; }
  :global(.menu a:focus-visible) { box-shadow: inset 0 0 0 2px var(--focus); }
  :global(.menu a[aria-current='page']) { background: var(--pick); color: var(--ink); }
  :global(.menu a b) { font-weight: 600; font-size: var(--fs-15); }
  :global(.menu a small) { grid-column: 1; color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  :global(.menu a i) { grid-row: 1 / 3; grid-column: 2; font-size: var(--fs-12); font-style: normal; color: var(--evo-ink); }
  @media (max-width: 720px) {
    .top { padding: 0 10px 0 14px; gap: 2px; }
    .grps { display: none; }
    .lbl { display: none; }
    .me { display: inline-block; }
    .logo { font-size: var(--fs-18); margin-right: 4px; }
    .tool { padding: 0 8px; min-width: 44px; }
    /* In Partie, Draft und Lobby fehlt die Tab-Leiste, dafür steht das Einstellungs-Symbol oben: Anmelden ist dort entbehrlich. */
    .ingame .acct { display: none; }
  }
  /* Schmale Handys (375 px) mit Verbindungspunkt: Logo und Abstände etwas enger, damit „Regeln“ ganz sichtbar bleibt */
  @media (max-width: 420px) {
    .top { padding: 0 6px 0 12px; }
    .logo { font-size: var(--fs-18); margin-right: 2px; }
    .tool, .tools :global(.nm-btn) { padding: 0 6px; }
  }
  /* Große Schrift oder viele Werkzeuge: die Kopfzeile bricht um, statt aus dem Fenster zu laufen */
  .top, .tools { flex-wrap: wrap; }
  .tools { margin-left: auto; justify-content: flex-end; }
  /* Breiter Name (20 × „W“): gekürzt, vollständig steht er im Konto-Fenster */
  .acct .lbl { max-width: min(12rem, 18vw); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (max-width: 720px) { .acct .lbl { max-width: none; } }
  @media (pointer: coarse) {
    .logo { padding-block: max(11px, calc((44px - 1em) / 2)); }
    :global(.menu :is(a, .m, .btn)) { min-height: 44px; box-sizing: border-box; align-content: center; }
  }
</style>
