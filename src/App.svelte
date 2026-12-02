<script lang="ts">
  import { untrack } from 'svelte';
  import RulesDrawer from './RulesDrawer.svelte';
  import AccountPanel from './AccountPanel.svelte';
  import { account, initAccount } from './lib/account.svelte';
  import { prefs } from './lib/prefs.svelte';
  import { t } from './lib/i18n';
  import { unlockAudio } from './lib/sound';
  import { decodeReplay } from './lib/replay';
  import { keysWithPrefix, readJson, removeKey, writeJson, writeText } from './lib/storage';
  import { BUSY_SCREENS, MATCH_PREFIX, readPuzzleCount, app } from './lib/session.svelte';
  import { botClient, cancelBot, openReplay, initPlayEffects } from './lib/play.svelte';
  import { joinRoom, leave, initOnlineEffects } from './lib/online.svelte';
  import { initWatchEffects, leaveWatch, watch, watchRoom } from './lib/watch.svelte';
  import Watch from './screens/Watch.svelte';
  import { cancelQueue, initRankedEffects, openLeaderboard } from './lib/ranked.svelte';
  import { formatHash, parseHash, type Route } from './lib/route';
  import Header from './screens/Header.svelte';
  import TabBar from './screens/TabBar.svelte';
  import Learn from './screens/Learn.svelte';
  import Settings from './screens/Settings.svelte';
  import Online from './screens/Online.svelte';
  import Home from './screens/Home.svelte';
  import LocalSetup from './screens/LocalSetup.svelte';
  import BotSetup from './screens/BotSetup.svelte';
  import Pick from './screens/Pick.svelte';
  import Handoff from './screens/Handoff.svelte';
  import Draft from './screens/Draft.svelte';
  import Queue from './screens/Queue.svelte';
  import Leaderboard from './screens/Leaderboard.svelte';
  import Campaign from './screens/Campaign.svelte';
  import Lobby from './screens/Lobby.svelte';
  import Play from './screens/Play.svelte';

  const MATCH_TTL = 3 * 24 * 60 * 60 * 1000;

  initPlayEffects();
  initOnlineEffects();
  initWatchEffects();
  initRankedEffects();
  void initAccount();

  // Angemeldet: Profilname ist der Spielername
  $effect(() => {
    const n = account.profile?.name;
    if (n) app.name = n;
  });

  let prevLang = prefs.lang;
  $effect(() => {
    const l = prefs.lang;
    document.documentElement.lang = l;
    document.title = t(l).title;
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
      clearTimeout(app.startTimer);
      clearTimeout(app.admitTimer);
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

  // Neuer Bildschirm beginnt oben (sonst bleibt die Scrollposition der Startseite stehen)
  $effect(() => {
    void app.screen;
    window.scrollTo(0, 0);
  });

  // Tischfarbe folgt dem Brett-Theme (Variablen in app.css)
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

  // ---------- Hash-Router (reine Funktionen in src/lib/route.ts) ----------
  // Die Adresse folgt dem Bildschirm: Menüseiten, Raum und Replay haben eine eigene, alles Flüchtige (Partie, Auswahl,
  // Übergabe, Draft) heißt #play. Zurück-Knopf und Links laufen über hashchange.
  const MENU_PAGES = ['localSetup', 'botSetup', 'campaign', 'queue', 'leaderboard', 'puzzles', 'learn', 'settings', 'online'] as const;
  const urlOf = (r: Route) => location.pathname + location.search + formatHash(r);

  function routeOfScreen(): Route {
    const s = app.screen;
    if (s === 'home') return { kind: 'home' };
    if (s === 'replay') return { kind: 'replay', hash: location.hash };
    if (s === 'watch') return { kind: 'watch', code: watch.room };
    if (app.room && (s === 'lobby' || s === 'game' || s === 'draft')) return { kind: 'room', code: app.room };
    const page = MENU_PAGES.find((p) => p === s);
    return page ? { kind: 'menu', page, mode: page === 'puzzles' ? app.puzzleMode : 'all' } : { kind: 'play' };
  }

  let addressSynced = false;
  $effect(() => {
    const want = formatHash(routeOfScreen());
    if (want === location.hash) return;
    // Erster Lauf (Seite geöffnet): Adresse nur korrigieren, keinen Verlaufseintrag anlegen
    if (!addressSynced) history.replaceState(null, '', urlOf(routeOfScreen()));
    else history.pushState(null, '', urlOf(routeOfScreen()));
  });
  $effect(() => {
    addressSynced = true;
  });

  function showRoute(r: Route) {
    if (r.kind === 'replay') {
      const rep = decodeReplay(r.hash);
      if (!rep) return;
      if (app.net && !app.net.closed) app.net.leave();
      openReplay(rep);
    } else if (r.kind === 'room') {
      if (r.code !== app.room) joinRoom(r.code);
    } else if (r.kind === 'watch') {
      if (app.room) leave();
      if (r.code !== watch.room) void watchRoom(r.code);
    } else if (r.kind === 'play' && routeOfScreen().kind === 'play') {
      // schon in einer flüchtigen Ansicht: nichts zu tun
    } else if (r.kind === 'play' && history.length > 1) {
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
      app.puzzleSolved = readPuzzleCount();
      app.screen = next;
      if (r.kind === 'menu' && r.page === 'puzzles') app.puzzleMode = r.mode;
      if (next === 'leaderboard') void openLeaderboard();
      history.replaceState(null, '', urlOf(routeOfScreen()));
    }
  }

  function onHashChange() {
    const r = parseHash(location.hash);
    const g = app.game;
    const stays = routeOfScreen();
    if (app.screen === 'game' && g && !g.s.result && formatHash(r) !== formatHash(stays)) {
      // Zurück aus einer laufenden Partie: nicht still verwerfen, sondern wie beim Knopf „Verlassen“ nachfragen
      history.pushState(null, '', urlOf(stays));
      app.gameView?.leaveClick();
      return;
    }
    showRoute(r);
  }

  // Beim Start: erst #replay= prüfen, dann #room=, dann Menüseite
  {
    const r = parseHash(location.hash);
    if (r.kind === 'replay') showRoute(r);
    else if (r.kind === 'room') joinRoom(r.code);
    else if (r.kind === 'watch') void watchRoom(r.code);
    else if (r.kind === 'menu') showRoute(r);
  }

  function onGlobalKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && app.screen === 'game' && app.game?.s.result && !app.hideResult && !app.showRules) {
      app.hideResult = true;
    }
  }
</script>

<svelte:window onpointerdown={unlockAudio} onkeydown={onGlobalKey} onhashchange={onHashChange} />

<Header />

<main class:play={app.screen === 'game' || app.screen === 'replay'} class:tabs={!BUSY_SCREENS.includes(app.screen)}>
  {#if app.screen === 'home'}
    <Home />
  {:else if app.screen === 'localSetup'}
    <LocalSetup />
  {:else if app.screen === 'botSetup'}
    <BotSetup />
  {:else if app.screen === 'pickW' || app.screen === 'pickB'}
    <Pick />
  {:else if app.screen === 'handoff'}
    <Handoff />
  {:else if app.screen === 'draft' && app.draftSession}
    <Draft />
  {:else if app.screen === 'queue'}
    <Queue />
  {:else if app.screen === 'leaderboard'}
    <Leaderboard />
  {:else if app.screen === 'campaign'}
    <Campaign />
  {:else if app.screen === 'puzzles'}
    <!-- Rätsel samt Rush-Daten als eigener Chunk, erst beim Öffnen geladen -->
    {#await import('./PuzzleView.svelte') then { default: PuzzleView }}
      {#key app.puzzleMode}
        <PuzzleView
          mode={app.puzzleMode}
          onback={() => {
            app.puzzleSolved = readPuzzleCount();
            app.screen = 'home';
          }}
        />
      {/key}
    {/await}
  {:else if app.screen === 'learn'}
    <Learn />
  {:else if app.screen === 'settings'}
    <Settings />
  {:else if app.screen === 'online'}
    <Online />
  {:else if app.screen === 'lobby'}
    <Lobby />
  {:else if (app.screen === 'game' || app.screen === 'replay') && app.game}
    <Play />
  {:else if app.screen === 'watch'}
    <Watch />
  {/if}

  {#if app.showRules}<RulesDrawer onclose={() => (app.showRules = false)} />{/if}
  {#if app.showAccount}<AccountPanel onclose={() => (app.showAccount = false)} />{/if}
</main>

{#if !BUSY_SCREENS.includes(app.screen)}<TabBar />{/if}

<style>
  main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 40px; }
  main.play { max-width: none; padding: 0; }
  @media (max-width: 720px) {
    main { padding: 16px 14px 32px; }
    /* Platz für die Tab-Leiste (60 px) samt Safe-Area */
    main.tabs:not(.play) { padding-bottom: calc(60px + env(safe-area-inset-bottom) + 24px); }
    main.tabs.play { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
  }
</style>
