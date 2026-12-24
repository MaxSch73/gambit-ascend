<script lang="ts">
  import Pending from './lib/Pending.svelte';
  import { untrack } from 'svelte';
  import { account, initAccount } from './lib/account.svelte';
  import { prefs } from './lib/prefs.svelte';
  import { t } from './lib/i18n';
  import { unlockAudio } from './lib/sound';
  import { readReplay } from './lib/replay';
  import { keysWithPrefix, readJson, removeKey, writeJson, writeText } from './lib/storage';
  import { MATCH_PREFIX, app } from './lib/session.svelte';
  import { syncProgress } from './lib/progress';
  import { botClient, cancelBot, openReplay, initPlayEffects } from './lib/play.svelte';
  import { acceptHandover, closeNet, joinRoom, leave, initOnlineEffects } from './lib/online.svelte';
  import { initWatchEffects, leaveWatch, watch, watchRoom } from './lib/watch.svelte';
  import { cancelQueue, initRankedEffects, openLeaderboard } from './lib/ranked.svelte';
  import { docTitle, formatHash, isBusyScreen, isPausedRoute, parseHash, routeOfScreen, type Route } from './lib/route';
  import { installRoving } from './lib/roving';
  import Header from './screens/Header.svelte';
  import TabBar from './screens/TabBar.svelte';
  import Settings from './screens/Settings.svelte';
  import Online from './screens/Online.svelte';
  import Home from './screens/Home.svelte';
  import LocalSetup from './screens/LocalSetup.svelte';
  import BotSetup from './screens/BotSetup.svelte';
  // Alles außer Start, Kopfzeile und Einrichtung lädt erst bei Bedarf (kleineres Hauptpaket).
  // Nach dem ersten Bild holt der Browser die Teile im Leerlauf vor, damit der Wechsel sofort geht.
  const loadAscent = () => import('./screens/Ascent.svelte');
  const loadWatch = () => import('./screens/Watch.svelte');
  const loadLearn = () => import('./screens/Learn.svelte');
  const loadPick = () => import('./screens/Pick.svelte');
  const loadHandoff = () => import('./screens/Handoff.svelte');
  const loadDraft = () => import('./screens/Draft.svelte');
  const loadQueue = () => import('./screens/Queue.svelte');
  const loadLeaderboard = () => import('./screens/Leaderboard.svelte');
  const loadStats = () => import('./screens/Stats.svelte');
  const loadCampaign = () => import('./screens/Campaign.svelte');
  const loadLobby = () => import('./screens/Lobby.svelte');
  const loadPlay = () => import('./screens/Play.svelte');
  const loadRulesDrawer = () => import('./RulesDrawer.svelte');
  const loadAccountPanel = () => import('./AccountPanel.svelte');
  const tr = $derived(t(prefs.lang));
  let mainEl = $state<HTMLElement>();
  const preload = () => [loadPlay, loadLearn, loadPick, loadHandoff, loadDraft, loadLobby, loadRulesDrawer].forEach((l) => l().catch(() => {}));
  if (typeof requestIdleCallback === 'function') requestIdleCallback(preload, { timeout: 4000 }); else setTimeout(preload, 2000);

  // Einmaliger Abgleich beim Start für ältere Gerätestände (Kartenkurs-Schritt und Fortschritts-Erfolge)
  syncProgress({ campaignDone: app.campaignDone });

  const MATCH_TTL = 3 * 24 * 60 * 60 * 1000;

  initPlayEffects();
  initOnlineEffects();
  initWatchEffects();
  initRankedEffects();
  void initAccount();
  // Pfeiltasten und ein Tab-Stopp für alle Radiogruppen und Tablisten (src/lib/roving.ts)
  $effect(() => installRoving());

  // Neues Google-Konto: einmal nach dem Namen fragen
  $effect(() => {
    if (account.namePending) untrack(() => app.openAccount());
  });

  // Angemeldet: Profilname ist der Spielername
  $effect(() => {
    const n = account.profile?.name;
    if (n) app.name = n;
  });

  let prevLang = prefs.lang;
  $effect(() => {
    const l = prefs.lang;
    document.documentElement.lang = l;
    // index.html liefert Englisch aus; die Laufzeit-Sprache überschreibt es.
    document.querySelector('meta[name="description"]')?.setAttribute('content', t(l).metaDescription);
    if (l !== prevLang) {
      const curName = untrack(() => app.name);
      if (curName === t(prevLang).defaultPlayer) app.name = t(l).defaultPlayer;
      prevLang = l;
    }
  });

  $effect(() => {
    writeText('s27:name', app.name);
    writeJson('s27:loadout', app.loadout);
  });

  $effect(() => {
    return () => {
      closeNet();
      clearTimeout(app.copyTimer);
      clearTimeout(app.botDraftTimer);
      clearTimeout(app.reactionTimers.w);
      clearTimeout(app.reactionTimers.b);
      botClient.dispose();
    };
  });

  $effect(() => {
    document.documentElement.classList.toggle('no-motion', !prefs.motion);
  });
  // Fokus-Modus nur in der Partie: blendet die Kopfzeile aus (Regel in app.css), den Rest regelt Game.svelte
  $effect(() => {
    document.documentElement.classList.toggle('focus', prefs.focus && (app.screen === 'game' || app.screen === 'replay'));
  });

  // Dokumenttitel nennt die aktuelle Seite (Route und Sprache)
  $effect(() => {
    void app.screen;
    void app.puzzleMode;
    document.title = docTitle(currentRoute(), prefs.lang);
  });

  // Neuer Bildschirm beginnt oben (sonst bleibt die Scrollposition der Startseite stehen).
  // Nach einem Wechsel bekommt die Überschrift den Fokus (Screenreader sagen die Seite an); beim Öffnen der App nicht.
  // Nachgeladene Bildschirme haben ihre h1 erst nach dem Import, daher kurz warten.
  let firstScreen = true;
  $effect(() => {
    void app.screen;
    void app.puzzleMode;
    window.scrollTo(0, 0);
    if (firstScreen) { firstScreen = false; return; }
    let tries = 0;
    const id = setInterval(() => {
      const h1 = document.querySelector<HTMLElement>('main h1');
      if (h1 || ++tries > 40) clearInterval(id);
      if (!h1) return;
      if (document.activeElement?.closest('dialog, [role="dialog"]')) return; // inzwischen geöffneter Dialog (z. B. Regeln) behält den Fokus
      if (!h1.hasAttribute('tabindex')) h1.tabIndex = -1;
      h1.focus({ preventScroll: true });
    }, 50);
    return () => clearInterval(id);
  });

  // Tischfarbe folgt dem Brett-Theme (Variablen in app.css); wechselt die Darstellung, setzt public/theme.js die Browserleiste
  $effect(() => {
    document.documentElement.dataset.board = prefs.board;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--table').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  });

  // Gespeicherte Online-Partien nach einigen Tagen aufräumen
  for (const k of keysWithPrefix(MATCH_PREFIX)) {
    const at = readJson(k, 0, (r) => (r && typeof r === 'object' && typeof (r as { at?: unknown }).at === 'number' ? (r as { at: number }).at : 0));
    if (Date.now() - at > MATCH_TTL) removeKey(k);
  }

  // Statistik nur für Admins: alle anderen landen auf der Startseite (die RPC prüft es zusätzlich serverseitig)
  $effect(() => {
    if (app.screen === 'stats' && account.ready && !account.isAdmin) app.screen = 'home';
  });

  // ---------- Hash-Router (reine Funktionen in src/lib/route.ts) ----------
  // Die Adresse folgt dem Bildschirm: Menüseiten, Raum und Replay haben eine eigene, alles Flüchtige (Partie, Auswahl,
  // Übergabe, Draft) heißt #play. Zurück-Knopf und Links laufen über hashchange.
  const urlOf = (r: Route) => location.pathname + location.search + formatHash(r);
  const currentRoute = (): Route =>
    routeOfScreen(app.screen, { room: app.room, watchRoom: watch.room, puzzleMode: app.puzzleMode, hash: location.hash });

  let addressSynced = false;
  $effect(() => {
    const r = currentRoute();
    const want = formatHash(r);
    if (want === location.hash) return;
    // Erster Lauf (Seite geöffnet): Adresse nur korrigieren, keinen Verlaufseintrag anlegen
    if (!addressSynced) history.replaceState(history.state, '', urlOf(r));
    else history.pushState(null, '', urlOf(r));
  });
  $effect(() => {
    addressSynced = true;
  });

  // Die offenen Regeln haben einen eigenen Verlaufseintrag mit derselben Adresse: „Zurück“ schließt sie, statt die Seite darunter zu wechseln
  $effect(() => {
    if (app.showRules) { if (!history.state?.rules) history.pushState({ rules: true }, ''); }
    else if (history.state?.rules) history.back();
  });
  function onPopState() {
    if (app.showRules && !history.state?.rules) app.showRules = false;
  }

  // Der Hinweis gehört zum Sprung auf die Startseite, danach ist er erledigt
  $effect(() => {
    if (app.screen !== 'home') app.pausedNotice = false;
  });

  // Dieselbe Regel für den Replay-Hinweis
  $effect(() => {
    if (app.screen !== 'home') app.replayError = null;
  });
  const REPLAY_ERRORS = { invalid: 'linkInvalid', outdated: 'linkOutdated', unplayable: 'linkUnplayable' } as const;

  function showRoute(r: Route, opts: { initial?: boolean } = {}) {
    if (isPausedRoute(r)) {
      app.pausedNotice = true;
      r = { kind: 'home' };
    }
    if (opts.initial && r.kind === 'home') return;
    if (r.kind === 'replay') {
      const rep = readReplay(r.hash);
      // Aus einem Raum (Lobby oder beendete Partie) ganz heraus, sonst bliebe er ohne Netz stehen
      if (app.room) {
        leave();
        history.replaceState(null, '', urlOf(r));
      } else closeNet();
      if (typeof rep !== 'string') return openReplay(rep);
      app.game = null;
      app.screen = 'home';
      app.replayError = rep;
      history.replaceState(null, '', location.pathname + location.search);
    } else if (r.kind === 'handover') {
      closeNet();
      if (!acceptHandover(r.hash)) app.screen = 'home';
    } else if (r.kind === 'room') {
      if (r.code !== app.room) joinRoom(r.code);
    } else if (r.kind === 'watch') {
      if (app.room) leave();
      if (r.code !== watch.room) void watchRoom(r.code);
    } else if (r.kind === 'play' && !opts.initial && currentRoute().kind === 'play') {
      // schon in einer flüchtigen Ansicht: nichts zu tun
    } else if (r.kind === 'play' && !opts.initial && history.length > 1) {
      history.back(); // Eintrag einer beendeten Partie überspringen
    } else {
      if (watch.room) leaveWatch(false);
      if (app.room) leave();
      else {
        cancelBot();
        app.game = null;
        app.draftSession = null;
      }
      const next = r.kind === 'menu' ? r.page : 'home';
      if (next !== 'queue' && app.queueSince !== null) void cancelQueue(); // Zurück im Browser beendet die Suche wie der Knopf
      app.screen = next;
      if (r.kind === 'menu' && r.page === 'puzzles') app.puzzleMode = r.mode;
      if (next === 'leaderboard') void openLeaderboard();
      // Zustand behalten: nach einem Neuladen mit offenen Regeln steht dort ihr Eintrag, den entfernt der Effekt oben
      history.replaceState(history.state, '', urlOf(currentRoute()));
    }
  }

  function onHashChange() {
    const r = parseHash(location.hash);
    const g = app.game;
    const stays = currentRoute();
    if (app.screen === 'game' && g && !g.s.result && formatHash(r) !== formatHash(stays)) {
      // Zurück aus einer laufenden Partie: nicht still verwerfen, sondern wie beim Knopf „Verlassen“ nachfragen
      history.pushState(null, '', urlOf(stays));
      app.gameView?.leaveClick();
      return;
    }
    // Freie Wahl: „Zurück“ geht wie der Knopf einen Schritt zurück (von der ersten Wahl zur Einrichtung), die Karten bleiben
    if ((app.screen === 'handoff' || app.screen === 'pickB') && r.kind === 'menu' && r.page === 'localSetup') {
      history.pushState(null, '', urlOf(stays));
      app.screen = app.screen === 'pickB' ? 'handoff' : 'pickW';
      return;
    }
    showRoute(r);
  }

  // Beim Start: anfänglichen Hash über denselben Pfad wie hashchange auswerten (ohne history.back() bei #play)
  showRoute(parseHash(location.hash), { initial: true });

  /** Escape schließt nur den obersten Dialog; Regeln, Blätter und Menüs behandeln es selbst. */
  function onGlobalKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || app.screen !== 'game' || app.showRules || app.showAccount) return;
    if (app.handoverLink) app.handoverLink = null;
    else if (app.game?.s.result) app.hideResult = true;
  }
</script>

<svelte:window onpointerdown={unlockAudio} onkeydown={onGlobalKey} onhashchange={onHashChange} onpopstate={onPopState} />

{#snippet failed()}
  <p class="lazy-err" role="alert">{tr.loadFailed} <button type="button" onclick={() => location.reload()}>{tr.updateReload}</button></p>
{/snippet}

<!-- Erster Tab-Stopp: an der Kopfzeile vorbei. Kein echter Sprung, denn die Adresse gehört dem Hash-Router. -->
<a class="skip" href="#main" onclick={(e) => { e.preventDefault(); mainEl?.focus(); }}>{tr.skipToContent}</a>

<Header />

<main id="main" tabindex="-1" bind:this={mainEl} class:play={app.screen === 'game' || app.screen === 'replay'} class:tabs={!isBusyScreen(app.screen)}>
  {#if app.handoverError}
    <p class="lazy-err" role="alert">{tr[app.handoverError]} <button type="button" onclick={() => (app.handoverError = null)}>{tr.handoverClose}</button></p>
  {/if}
  {#if app.replayError && app.screen === 'home'}
    <p class="lazy-err" role="alert">{tr[REPLAY_ERRORS[app.replayError]]} <button type="button" onclick={() => (app.replayError = null)}>{tr.close}</button></p>
  {/if}
  {#if app.pausedNotice && app.screen === 'home'}
    <p class="lazy-err" role="alert">{tr.rankedPaused} <button type="button" onclick={() => (app.pausedNotice = false)}>{tr.close}</button></p>
  {/if}
  {#if app.screen === 'home'}
    <Home />
  {:else if app.screen === 'ascent'}
    {#await loadAscent()}<Pending />{:then { default: Ascent }}<Ascent />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'localSetup'}
    <LocalSetup />
  {:else if app.screen === 'botSetup'}
    <BotSetup />
  {:else if app.screen === 'pickW' || app.screen === 'pickB'}
    {#await loadPick()}<Pending />{:then { default: Pick }}<Pick />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'handoff'}
    {#await loadHandoff()}<Pending />{:then { default: Handoff }}<Handoff />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'draft' && app.draftSession}
    {#await loadDraft()}<Pending />{:then { default: Draft }}<Draft />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'queue'}
    {#await loadQueue()}<Pending />{:then { default: Queue }}<Queue />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'leaderboard'}
    {#await loadLeaderboard()}<Pending />{:then { default: Leaderboard }}<Leaderboard />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'stats'}
    {#if account.isAdmin}{#await loadStats()}<Pending />{:then { default: Stats }}<Stats />{:catch}{@render failed()}{/await}{:else}<Pending />{/if}
  {:else if app.screen === 'campaign'}
    {#await loadCampaign()}<Pending />{:then { default: Campaign }}<Campaign />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'puzzles'}
    <!-- Rätsel samt Rush-Daten als eigener Chunk, erst beim Öffnen geladen -->
    {#await import('./PuzzleView.svelte')}
      <Pending />
    {:then { default: PuzzleView }}
      {#key app.puzzleMode}
        <PuzzleView
          mode={app.puzzleMode}
          onback={() => {
            app.screen = 'home';
          }}
        />
      {/key}
    {:catch}
      {@render failed()}
    {/await}
  {:else if app.screen === 'learn'}
    {#await loadLearn()}<Pending />{:then { default: Learn }}<Learn />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'settings'}
    <Settings />
  {:else if app.screen === 'online'}
    <Online />
  {:else if app.screen === 'lobby'}
    {#await loadLobby()}<Pending />{:then { default: Lobby }}<Lobby />{:catch}{@render failed()}{/await}
  {:else if (app.screen === 'game' || app.screen === 'replay') && app.game}
    {#await loadPlay()}<Pending />{:then { default: Play }}<Play />{:catch}{@render failed()}{/await}
  {:else if app.screen === 'watch'}
    {#await loadWatch()}<Pending />{:then { default: Watch }}<Watch />{:catch}{@render failed()}{/await}
  {/if}

  {#if app.showRules}{#await loadRulesDrawer() then { default: RulesDrawer }}<RulesDrawer onclose={() => (app.showRules = false)} />{:catch}{@render failed()}{/await}{/if}
  {#if app.showAccount}{#await loadAccountPanel() then { default: AccountPanel }}<AccountPanel onclose={() => (app.showAccount = false)} />{:catch}{@render failed()}{/await}{/if}
</main>

{#if !isBusyScreen(app.screen)}<TabBar />{/if}

<style>
  main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 40px; }
  main.play { max-width: none; padding: 0; }
  /* Der Aufstieg füllt die Fläche unter der Kopfzeile */
  main:has(:global(.ascent)) { max-width: none; padding: 0; }
  main:focus { outline: none; }
  .skip {
    position: absolute; left: 8px; top: 8px; z-index: 40; padding: 12px 18px; border-radius: 0;
    background: var(--go); color: var(--on-go); font-weight: 700; text-decoration: none;
  }
  .skip:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; white-space: nowrap; }
  .lazy-err { text-align: center; color: var(--muted); }
  .lazy-err button { margin-left: 8px; min-height: 44px; padding: 0 16px; border-radius: var(--r-s); border: 2px solid var(--ink); background: var(--panel); color: var(--ink); cursor: pointer; }
  @media (max-width: 720px) {
    main { padding: 16px 14px 32px; }
    /* Platz für die Tab-Leiste (60 px) samt Safe-Area */
    main:has(:global(.ascent)) { padding: 0; }
    main.tabs:not(.play) { padding-bottom: calc(60px + env(safe-area-inset-bottom) + 24px); }
    main.tabs.play { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
  }
  /* Rätsel im niedrigen Querformat: ohne Tab-Leiste (TabBar.svelte) auch kein Platz dafür */
  @media (min-width: 640px) and (max-width: 720px) and (orientation: landscape) and (max-height: 519px) {
    main.tabs:has(:global(.pz-page)) { padding-bottom: 24px; }
  }
</style>
