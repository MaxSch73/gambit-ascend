<script lang="ts">
  import { untrack } from 'svelte';
  import Game from './Game.svelte';
  import Picker from './Picker.svelte';
  import RulesDrawer from './RulesDrawer.svelte';
  import Icon from './lib/Icon.svelte';
  import { prefs, nextTheme, toggleLang, toggleSound } from './lib/prefs.svelte';
  import {
    connReadyText, formatResultReason, netErrorText, t, themeAria, themeName as getThemeName,
    winsText, type NetErrorKey,
  } from './lib/i18n';
  import { unlockAudio } from './lib/sound';
  import { newGame, play, sanitizeLoadout, other, type Action, type Color, type Loadout, type State } from './core/chess';
  import {
    applyCatchup,
    checkSeatProof,
    cleanName,
    commitLoadout,
    compatTag,
    deriveMatchKey,
    isToken,
    makeNonce,
    parseMatchRecord,
    seatProof,
    validateRemoteAct,
    verifyCommit,
    type MatchRecord,
    type MatchStart,
    type PlayerSide,
  } from './lib/protocol';
  import { keysWithPrefix, readJson, readSession, readText, removeKey, writeJson, writeSession, writeText } from './lib/storage';
  import { connect, parseRoom, newRoomCode, type Net } from './net';

  /** Online-Partien tragen `id` und `key` (geheimer Partieschlüssel für den Sitz-Nachweis). */
  type GameSession = {
    s: State;
    names: Record<Color, string> | null;
    me: Color | null;
    start?: MatchStart;
    actions: Action[];
    id?: string;
    key?: string;
  };
  /** Ein verschicktes Commitment samt dem, was es verbirgt. */
  type Sent = { lo: Loadout; nonce: string; commit: string };
  type PendingHost = { id: string; hostColor: Color; name: string; mine: Sent; guestCommit: string };
  type PendingGuest = { id: string; start: MatchStart; key: string };

  const COMPAT = compatTag(__RULES_HASH__);
  const MATCH_PREFIX = 's27:match:';
  const MATCH_TTL = 3 * 24 * 60 * 60 * 1000;
  const ADMIT_MS = 8000;
  const recKey = (code: string, host: boolean) => MATCH_PREFIX + code + (host ? ':h' : ':g');

  const DEFAULT_LOADOUT: Loadout = { evo: 'n', hero: 'b', champ: 'k' };

  const tr = $derived(t(prefs.lang));
  let screen = $state<'home' | 'pickW' | 'handoff' | 'pickB' | 'lobby' | 'game'>('home');
  let name = $state(readText('s27:name', t(prefs.lang).defaultPlayer));
  let loadout = $state<Loadout>(readJson('s27:loadout', DEFAULT_LOADOUT, sanitizeLoadout));
  let loadoutB = $state<Loadout>({ evo: 'p', hero: 'r', champ: 'q' });
  let game = $state.raw<GameSession | null>(null);
  let hideResult = $state(false);
  let flipped = $state(false);
  let joinInput = $state('');
  let showRules = $state(false);

  // Online-Zustand & Commit-Reveal
  let net: Net | null = null;
  let roomGen = 0;
  let nonce = makeNonce();
  let lastLoKey = '';
  let helloSeq = 0;
  let sent: Sent[] = []; // die letzten zwei verschickten Commitments
  let pendingHost: PendingHost | null = null;
  let pendingGuest: PendingGuest | null = null;
  let revealedUnstarted = false; // Gast hat aufgedeckt, aber die Partie begann nicht
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  let admitTimer: ReturnType<typeof setTimeout> | undefined;

  // Pro Verbindung (neu bei jedem Beitritt eines Peers)
  let connSeq = 0;
  let myChal = '';
  let peerChal = '';
  let replied = false;
  let seatShown = false; // Gegner weiß, dass wir in der aktuellen Partie sitzen
  let peerN: number | null = null; // Aktionsanzahl des Gegners laut `resume`
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  let room = $state('');
  let isHost = $state(false);
  let peerConnected = $state(false);
  let peerName = $state<string | null>(null);
  let peerCommit = $state<string | null>(null);
  let peerGone = $state(false);
  let starting = $state(false);
  let netErrorKey = $state<NetErrorKey | null>(null);
  let copyState = $state<'copied' | 'selected' | null>(null);
  let netKind = $state<'p2p' | 'local' | null>(null);
  let linkEl: HTMLInputElement | undefined = $state();
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  const netError = $derived(netErrorKey ? netErrorText(netErrorKey, prefs.lang) : null);
  const copyFeedback = $derived(copyState === 'copied' ? tr.copied : copyState === 'selected' ? tr.linkSelected : '');
  const gameNames = $derived(game?.names ?? { w: tr.white, b: tr.black });

  let prevLang = prefs.lang;
  $effect(() => {
    const l = prefs.lang;
    document.documentElement.lang = l;
    document.title = t(l).title;
    if (l !== prevLang) {
      const curName = untrack(() => name);
      if (curName === t(prevLang).defaultPlayer) name = t(l).defaultPlayer;
      prevLang = l;
    }
  });

  $effect(() => {
    writeText('s27:name', name);
    writeJson('s27:loadout', loadout);
  });

  $effect(() => {
    return () => {
      clearTimeout(startTimer);
      clearTimeout(admitTimer);
      clearTimeout(copyTimer);
    };
  });

  // ---------- lokal ----------
  function startLocal() {
    hideResult = false;
    game = { s: newGame(loadout, loadoutB), names: null, me: null, actions: [] };
    flipped = false;
    screen = 'game';
  }

  // ---------- online ----------
  // Ablauf: `hello` (Commitment, Herausforderung, Partie-ID) -> beim Start `reveal-req`/`reveal-res`/`start`.
  // Nach dem Wiederverbinden beweisen beide mit `resume` ihren Sitz und holen fehlende Züge per `catchup` nach.
  // Wer in einer laufenden Partie seinen Sitz nicht beweist, wird abgewiesen (`busy`) und übersprungen.

  async function sendHello() {
    const cur = net;
    if (!cur || cur.closed) return;
    const seq = ++helloSeq;
    const lo = sanitizeLoadout(loadout);
    const n = nonce;
    const commit = await commitLoadout(lo, n);
    if (net !== cur || cur.closed || seq !== helloSeq) return;
    if (sent.at(-1)?.commit !== commit) sent = [...sent.slice(-1), { lo, nonce: n, commit }];
    cur.send('hello', {
      v: COMPAT,
      name: cleanName(name, tr.defaultPlayer),
      commit,
      chal: myChal,
      match: game?.id ?? null,
    });
  }

  function applyStart(start: MatchStart, state: State, actions: Action[], id: string, key: string) {
    const me: Color = isHost ? start.hostColor : other(start.hostColor);
    hideResult = false;
    // Gleiche Namen (z. B. beide „Spieler“ / „Player“) wären mehrdeutig: dann Farben zeigen.
    const names = start.w.name === start.b.name ? null : { w: start.w.name, b: start.b.name };
    game = { s: state, names, me, start, actions, id, key };
    flipped = me === 'b';
    screen = 'game';
  }

  /** Neue Partie mit dem gerade verbundenen Gegner: er kennt unseren Sitz schon. */
  function begin(start: MatchStart, id: string, key: string) {
    applyStart(start, newGame(start.w.loadout, start.b.loadout), [], id, key);
    seatShown = true;
    peerN = 0;
  }

  function resetConn() {
    connSeq++;
    clearTimeout(admitTimer);
    myChal = makeNonce();
    peerChal = '';
    replied = false;
    seatShown = false;
    peerN = null;
    peerConnected = false;
    peerName = null;
    peerCommit = null;
  }

  function sendResume(cur: Net) {
    const g = game;
    if (!g?.id || !g.key || !peerChal || seatShown) return;
    cur.send('resume', { match: g.id, n: g.actions.length, proof: seatProof(g.key, peerChal, isHost ? 'h' : 'g') });
    seatShown = true;
    maybeCatchup(cur);
  }

  /** Schickt dem Gegner die Aktionen, die ihm laut `resume` fehlen. */
  function maybeCatchup(cur: Net) {
    const g = game;
    if (!g?.id || !peerConnected || !seatShown || peerN === null || g.actions.length <= peerN) return;
    cur.send('catchup', { match: g.id, from: peerN, actions: g.actions.slice(peerN) });
    peerN = g.actions.length;
  }

  function rejectPeer(cur: Net) {
    cur.send('busy', {});
    resetConn();
    peerGone = true;
    if (netErrorKey !== 'versionMismatch') netErrorKey = 'intruder';
    cur.skip();
  }

  async function openRoom(code: string, host: boolean) {
    net?.leave();
    net = null;
    clearTimeout(startTimer);
    const gen = ++roomGen;
    pendingHost = null;
    pendingGuest = null;
    revealedUnstarted = false;
    sent = [];
    nonce = makeNonce();
    lastLoKey = JSON.stringify(loadout);

    room = code;
    isHost = host;
    resetConn();
    peerGone = false;
    starting = false;
    netErrorKey = null;
    netKind = null;
    game = null;

    if (host) writeSession('s27:host:' + code, '1');
    history.replaceState(null, '', '#room=' + code);
    screen = 'lobby';

    // Eigene gespeicherte Partie in diesem Raum fortsetzen (komplett über play() geprüft).
    const rec = readJson(recKey(code, host), null, parseMatchRecord);
    if (rec) {
      applyStart(rec.start, rec.state, rec.actions, rec.id, rec.key);
      peerGone = true;
    }

    const connNet = await connect(code);
    if (gen !== roomGen) {
      connNet.leave();
      return;
    }
    net = connNet;
    netKind = connNet.kind;

    connNet.onError = () => {
      if (gen !== roomGen) return;
      netErrorKey = 'connProblem';
    };

    connNet.onJoin = () => {
      if (gen !== roomGen) return;
      resetConn();
      netErrorKey = null;
      if (game?.id) {
        // Laufende oder beendete Partie: Neuer Peer muss sich rechtzeitig ausweisen.
        const seq = connSeq;
        admitTimer = setTimeout(() => {
          if (gen === roomGen && seq === connSeq && net === connNet && !peerConnected) rejectPeer(connNet);
        }, ADMIT_MS);
      } else {
        peerGone = false;
      }
      void sendHello();
    };

    connNet.onLeave = () => {
      if (gen !== roomGen) return;
      resetConn();
      peerGone = true;
      starting = false;
      pendingHost = null;
      clearTimeout(startTimer);
    };

    connNet.on('hello', (d) => {
      if (gen !== roomGen || !d || typeof d !== 'object') return;
      if (!replied) {
        replied = true;
        void sendHello();
      }
      if (d.v !== COMPAT) {
        peerConnected = false;
        netErrorKey = 'versionMismatch';
        return;
      }
      if (!isToken(d.commit, 64) || !isToken(d.chal, 32) || (peerChal && d.chal !== peerChal)) return;
      const first = !peerChal;
      peerChal = d.chal;
      peerName = cleanName(d.name, '') || null;
      peerCommit = d.commit;
      if (netErrorKey === 'versionMismatch') netErrorKey = null;

      // Verbindung brach nach dem Aufdecken ab: Hat der Gastgeber die Partie begonnen, steigen wir ein.
      if (first && pendingGuest) {
        const pg = pendingGuest;
        pendingGuest = null;
        if (d.match === pg.id) {
          revealedUnstarted = false;
          begin(pg.start, pg.id, pg.key);
          seatShown = false;
          peerN = null;
        }
      }

      const g = game;
      if (g?.id && d.match === g.id) sendResume(connNet);
      // In einer Partie zählt nur der Sitz-Nachweis (`resume`). Laufende Partie ohne Nachweis: Zeitlimit aus onJoin.
      if (peerConnected || (g?.id && (d.match === g.id || !g.s.result))) return;
      peerConnected = true;
      peerGone = false;
    });

    connNet.on('resume', (d) => {
      const g = game;
      if (gen !== roomGen || peerConnected || !g?.id || !g.key || !d || d.match !== g.id) return;
      if (!checkSeatProof(g.key, myChal, isHost ? 'g' : 'h', d.proof)) return rejectPeer(connNet);
      clearTimeout(admitTimer);
      peerConnected = true;
      peerGone = false;
      netErrorKey = null;
      peerN = Number.isInteger(d.n) && d.n >= 0 ? d.n : g.actions.length;
      sendResume(connNet);
      maybeCatchup(connNet);
    });

    connNet.on('catchup', (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || !g.me || !d || d.match !== g.id || d.from !== g.actions.length) return;
      const res = applyCatchup(g.s, g.me, d.actions);
      if (res.actions.length) game = { ...g, s: res.state, actions: [...g.actions, ...res.actions] };
    });

    connNet.on('busy', () => {
      if (gen !== roomGen) return;
      peerConnected = false;
      if (netErrorKey !== 'versionMismatch') netErrorKey = 'roomBusy';
    });

    connNet.on('reveal-req', async (d) => {
      if (gen !== roomGen || isHost || !d || !isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b')) return;
      const refuse = (reason: string, key: NetErrorKey | null) => {
        if (key && netErrorKey !== 'versionMismatch') netErrorKey = key;
        connNet.send('reveal-err', { matchId: d.matchId, reason });
      };
      if (!peerConnected || !peerCommit) return refuse('missing-commit', 'missingHostCommit');
      if (game?.id && !game.s.result) return refuse('in-game', null);
      // Nach einem abgebrochenen Start nicht sofort wieder aufdecken: Der Gastgeber kennt das Loadout schon.
      if (revealedUnstarted) {
        revealedUnstarted = false;
        return refuse('reveal-pending', 'revealedAborted');
      }
      // Genau das Commitment aufdecken, das der Gastgeber beim Klick eingefroren hat.
      const mine = sent.find((c) => c.commit === d.expect);
      if (!mine) return refuse('commit-mismatch', 'startAborted');
      const hostCommit = peerCommit;
      const hostLo = sanitizeLoadout(d.loadout);
      const hostNonce = isToken(d.nonce, 32) ? d.nonce : '';
      const ok = hostNonce !== '' && (await verifyCommit(hostLo, hostNonce, hostCommit));
      if (gen !== roomGen || !peerConnected) return;
      if (!ok) return refuse('commit-mismatch', 'hostCommitMismatch');
      const myName = cleanName(name, tr.defaultPlayer);
      const hostSide: PlayerSide = { name: cleanName(d.name, peerName ?? tr.defaultOpponent), loadout: hostLo };
      const guestSide: PlayerSide = { name: myName, loadout: mine.lo };
      const start: MatchStart =
        d.hostColor === 'w'
          ? { w: hostSide, b: guestSide, hostColor: 'w' }
          : { w: guestSide, b: hostSide, hostColor: 'b' };
      pendingGuest = { id: d.matchId, start, key: deriveMatchKey(d.matchId, hostNonce, mine.nonce) };
      revealedUnstarted = true;
      netErrorKey = null;
      connNet.send('reveal-res', { matchId: d.matchId, name: myName, loadout: mine.lo, nonce: mine.nonce });
      // Aufgedeckte Nonce nie wiederverwenden, sonst wäre ein neues Loadout durchprobierbar.
      nonce = makeNonce();
      void sendHello();
    });

    connNet.on('reveal-res', async (d) => {
      const pm = pendingHost;
      if (gen !== roomGen || !isHost || !pm || !d || d.matchId !== pm.id) return;
      pendingHost = null;
      starting = false;
      clearTimeout(startTimer);
      const guestLo = sanitizeLoadout(d.loadout);
      const guestNonce = isToken(d.nonce, 32) ? d.nonce : '';
      // Gegen das beim Klick eingefrorene Commitment prüfen, nicht gegen ein später geschicktes.
      const ok = guestNonce !== '' && (await verifyCommit(guestLo, guestNonce, pm.guestCommit));
      if (gen !== roomGen || !peerConnected) return;
      if (!ok) {
        netErrorKey = 'peerCommitMismatch';
        connNet.send('reveal-err', { matchId: pm.id, reason: 'commit-mismatch' });
        return;
      }
      const hostSide: PlayerSide = { name: pm.name, loadout: pm.mine.lo };
      const guestSide: PlayerSide = { name: cleanName(d.name, peerName ?? tr.defaultOpponent), loadout: guestLo };
      const start: MatchStart =
        pm.hostColor === 'w'
          ? { w: hostSide, b: guestSide, hostColor: 'w' }
          : { w: guestSide, b: hostSide, hostColor: 'b' };
      connNet.send('start', { matchId: pm.id });
      netErrorKey = null;
      begin(start, pm.id, deriveMatchKey(pm.id, pm.mine.nonce, guestNonce));
    });

    connNet.on('start', (d) => {
      const pg = pendingGuest;
      if (gen !== roomGen || isHost || !pg || !d || d.matchId !== pg.id) return;
      pendingGuest = null;
      revealedUnstarted = false;
      netErrorKey = null;
      begin(pg.start, pg.id, pg.key);
    });

    connNet.on('reveal-err', (d) => {
      if (gen !== roomGen || !d) return;
      if (pendingHost && d.matchId === pendingHost.id) {
        pendingHost = null;
        starting = false;
        clearTimeout(startTimer);
        netErrorKey = 'startUnconfirmed';
      }
      if (pendingGuest && d.matchId === pendingGuest.id) {
        pendingGuest = null;
        netErrorKey = 'revealedAborted';
      }
    });

    connNet.on('act', (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || !g.me) return;
      const res = validateRemoteAct(g.s, g.me, d?.a, d?.ply);
      if (res.ok) game = { ...g, s: res.next, actions: [...g.actions, res.action] };
    });
  }

  function hostStart(hostColor: Color) {
    const mine = sent.at(-1);
    if (!isHost || !peerConnected || !peerCommit || peerGone || starting || !net || !mine) return;
    if (game?.id && !game.s.result) return;
    const matchId = makeNonce();
    const myName = cleanName(name, tr.defaultPlayer);
    // Commitment des Gasts jetzt einfrieren: Ein später geschicktes (Konter-Loadout) zählt nicht.
    pendingHost = { id: matchId, hostColor, name: myName, mine, guestCommit: peerCommit };
    starting = true;
    netErrorKey = null;
    clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      // Knöpfe wieder freigeben; eine späte, gültige Antwort startet die Partie trotzdem.
      if (pendingHost?.id === matchId) {
        starting = false;
        netErrorKey = 'startTimeout';
      }
    }, 5000);
    net.send('reveal-req', { matchId, hostColor, name: myName, loadout: mine.lo, nonce: mine.nonce, expect: peerCommit });
    nonce = makeNonce();
    void sendHello();
  }

  function rematch() {
    if (!game?.start) return startLocal();
    const next = other(game.start.hostColor);
    if (isHost) hostStart(next);
    else {
      game = null;
      screen = 'lobby';
    }
  }

  function leave() {
    roomGen++;
    clearTimeout(startTimer);
    net?.leave();
    net = null;
    netKind = null;
    game = null;
    resetConn();
    peerGone = false;
    starting = false;
    pendingHost = null;
    pendingGuest = null;
    revealedUnstarted = false;
    sent = [];
    netErrorKey = null;
    room = '';
    history.replaceState(null, '', location.pathname + location.search);
    screen = 'home';
  }

  function onact(a: Action) {
    const g = game;
    if (!g) return;
    const ply = g.s.ply;
    const n = play(g.s, a);
    if (!n) return;
    game = { ...g, s: n, actions: [...g.actions, a] };
    // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
    if (g.id && peerConnected && seatShown) net?.send('act', { ply, a });
  }

  // Online-Partie nach jeder Aktion speichern, damit Neuladen oder Tab-Schließen sie nicht beendet.
  $effect(() => {
    const g = game;
    if (!g?.id || !g.key || !g.start || !room) return;
    const rec: MatchRecord = { id: g.id, key: g.key, start: g.start, actions: g.actions, at: Date.now() };
    writeJson(recKey(room, isHost), rec);
  });

  const link = $derived(location.origin + location.pathname + location.search + '#room=' + room);

  async function copy() {
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(link);
      copyState = 'copied';
    } catch {
      linkEl?.focus();
      linkEl?.select();
      copyState = 'selected';
    }
    copyTimer = setTimeout(() => (copyState = null), 1800);
  }

  function share() {
    navigator.share?.({ title: tr.title, text: tr.shareText, url: link }).catch(() => {});
  }

  /** Verbindungszustand für Lobby und Kopfzeile. */
  const conn = $derived(!room ? null : !netKind ? 'connecting' : peerGone ? 'lost' : peerConnected ? 'ready' : 'waiting');
  const connText = $derived(
    conn === 'connecting'
      ? tr.connConnecting
      : conn === 'lost'
        ? tr.connLost
        : conn === 'ready'
          ? connReadyText(peerName ?? tr.defaultOpponent, prefs.lang)
          : tr.connWaiting,
  );
  const curThemeName = $derived(getThemeName(prefs.board, prefs.lang));

  $effect(() => {
    document.documentElement.classList.toggle('no-motion', !prefs.motion);
  });

  // Gespeicherte Online-Partien nach einigen Tagen aufräumen
  for (const k of keysWithPrefix(MATCH_PREFIX)) {
    const at = readJson(k, 0, (r) => (r && typeof r === 'object' && typeof (r as { at?: unknown }).at === 'number' ? (r as { at: number }).at : 0));
    if (Date.now() - at > MATCH_TTL) removeKey(k);
  }

  // Einladungslink geöffnet. Ohne Tab-Merker zählt als Gastgeber, wer hier nur die Gastgeber-Partie gespeichert hat
  // (Tab geschlossen und Link neu geöffnet).
  const fromUrl = parseRoom(location.hash);
  if (fromUrl) {
    const hostTab = readSession('s27:host:' + fromUrl) === '1';
    const hostRec = readText(recKey(fromUrl, true), '') !== '' && readText(recKey(fromUrl, false), '') === '';
    void openRoom(fromUrl, hostTab || hostRec);
  }

  // Gegner bekommt Commitment-Updates in der Lobby (nie das Klartext-Loadout!)
  $effect(() => {
    const loKey = JSON.stringify(loadout);
    const nm = name;
    if (screen === 'lobby' && net && !net.closed) {
      if (loKey !== lastLoKey) {
        lastLoKey = loKey;
        nonce = makeNonce();
      }
      void nm;
      void sendHello();
    }
  });

  function onGlobalKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && screen === 'game' && game?.s.result && !hideResult && !showRules) {
      hideResult = true;
    }
  }
</script>

<svelte:window onpointerdown={unlockAudio} onkeydown={onGlobalKey} />

<header class="top">
  {#if screen === 'game' || screen === 'lobby'}
    <span class="logo static">{tr.brand} <span>2027</span></span>
  {:else}
    <button type="button" class="logo" onclick={() => (screen = 'home')}>{tr.brand} <span>2027</span></button>
  {/if}
  <nav>
    {#if conn && screen === 'game'}
      <span
        class="conn {conn}"
        aria-label={connText}
        title={netKind === 'local' ? `${connText} · ${tr.netModeLocal}` : `${connText} · ${tr.netModeP2p}`}
      ><i></i><span class="lbl">{connText}</span></span>
    {/if}
    <button
      type="button"
      class="link"
      onclick={toggleSound}
      aria-label={prefs.sound ? tr.soundOffAria : tr.soundOnAria}
      title={prefs.sound ? tr.soundOffTitle : tr.soundOnTitle}
    >
      <span class="ico"><Icon name={prefs.sound ? 'sound' : 'mute'} /></span>
    </button>
    <button
      type="button"
      class="link"
      onclick={nextTheme}
      aria-label={themeAria(curThemeName, prefs.lang)}
      title={tr.themeTitle}
    >
      <span class="swatch" data-board={prefs.board}></span><span class="lbl">{curThemeName}</span>
    </button>
    <button
      type="button"
      class="link lang-btn"
      onclick={toggleLang}
      aria-label={tr.langAria}
      title={tr.langTitle}
    >
      <span class:on={prefs.lang === 'de'}>DE</span><span class="sep">/</span><span class:on={prefs.lang === 'en'}>EN</span>
    </button>
    <button type="button" class="link" onclick={() => (showRules = true)}>{tr.rules}</button>
  </nav>
</header>

<main class:play={screen === 'game'}>
  {#if screen === 'home'}
    <section class="intro">
      <h1>{tr.homeH1Before}<em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</h1>
      <p class="lead">{tr.homeLead}</p>
      <label class="name">{tr.yourName} <input bind:value={name} maxlength="20" /></label>
      <div class="modes">
        <button type="button" class="big" onclick={() => (screen = 'pickW')}>
          <b>{tr.modeLocalTitle}</b>
          <small>{tr.modeLocalDesc}</small>
        </button>
        <button type="button" class="big primary" onclick={() => openRoom(newRoomCode(), true)}>
          <b>{tr.modeOnlineTitle}</b>
          <small>{tr.modeOnlineDesc}</small>
        </button>
        <form
          class="join"
          onsubmit={(e) => {
            e.preventDefault();
            const c = parseRoom(joinInput);
            if (c) openRoom(c, false);
          }}
        >
          <input placeholder={tr.joinPlaceholder} aria-label={tr.joinAria} bind:value={joinInput} />
          <button type="submit" disabled={!parseRoom(joinInput)}>{tr.joinBtn}</button>
        </form>
      </div>
    </section>
  {:else if screen === 'pickW' || screen === 'pickB'}
    <section class="pick">
      <h2>{screen === 'pickW' ? tr.pickWhiteTitle : tr.pickBlackTitle}</h2>
      <p class="muted">{screen === 'pickW' ? tr.lookAwayBlack : tr.lookAwayWhite}</p>
      {#if screen === 'pickW'}
        <Picker bind:loadout color="w" />
      {:else}
        <Picker bind:loadout={loadoutB} color="b" />
      {/if}
      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = screen === 'pickW' ? 'home' : 'handoff')}>{tr.back}</button>
        <button type="button" class="primary" onclick={() => (screen === 'pickW' ? (screen = 'handoff') : startLocal())}>
          {screen === 'pickW' ? tr.nextToBlack : tr.startMatch}
        </button>
      </div>
    </section>
  {:else if screen === 'handoff'}
    <section class="handoff">
      <div class="handoff-card">
        <span class="handoff-dot"></span>
        <h2>{tr.handoffTitle}</h2>
        <p class="muted">{tr.handoffDesc}</p>
        <div class="row handoff-actions">
          <button type="button" class="ghost" onclick={() => (screen = 'pickW')}>{tr.backToWhite}</button>
          <button type="button" class="primary" onclick={() => (screen = 'pickB')}>{tr.blackPicks}</button>
        </div>
      </div>
    </section>
  {:else if screen === 'lobby'}
    <section class="pick">
      <div class="roombox">
        <div class="rc">
          <span class="muted">{tr.room}</span>
          <div class="code">{room}</div>
        </div>
        <div class="share">
          <input class="linkin" readonly value={link} bind:this={linkEl} onfocus={(e) => e.currentTarget.select()} aria-label={tr.inviteLinkAria} />
          <div class="row tight">
            <button type="button" class="ghost ib" onclick={copy}>
              <span class="ico"><Icon name={copyFeedback ? 'check' : 'link'} /></span>
              {copyFeedback || tr.copyLink}
            </button>
            {#if canShare}
              <button type="button" class="ghost ib" onclick={share}>
                <span class="ico"><Icon name="share" /></span>{tr.share}
              </button>
            {/if}
          </div>
        </div>
      </div>

      <p class="lobbystate">
        <span class="conn {conn}"><i></i>{connText}</span>
        <span class="muted">
          {#if conn === 'ready'}
            {isHost ? tr.lobbyReadyHost : tr.lobbyReadyGuest}
          {:else if conn === 'waiting'}
            {tr.lobbyWaitHint}{netKind === 'p2p' ? ' ' + tr.lobbyWaitP2p : ''}
          {/if}
          {#if netKind === 'local'} · {tr.lobbyLocalTest}{/if}
        </span>
      </p>

      {#if netError}
        <p class="neterr" role="alert">{netError}</p>
      {/if}

      <h2>{tr.yourLoadout}</h2>
      <p class="muted">{tr.sealedHint}</p>
      <Picker bind:loadout />

      <div class="row actions lobby-actions">
        <button type="button" class="ghost" onclick={leave}>{tr.leave}</button>
        {#if isHost}
          <div class="start-pair">
            <button type="button" class="primary" disabled={!peerConnected || !peerCommit || peerGone || starting} onclick={() => hostStart('w')}>
              {starting ? tr.starting : tr.startWhite}
            </button>
            <button type="button" class="primary" disabled={!peerConnected || !peerCommit || peerGone || starting} onclick={() => hostStart('b')}>
              {starting ? tr.starting : tr.startBlack}
            </button>
          </div>
        {/if}
      </div>
    </section>
  {:else if screen === 'game' && game}
    <Game
      s={game.s}
      actions={game.actions}
      me={game.me}
      names={gameNames}
      {flipped}
      {onact}
      peerGone={!!game.start && peerGone}
      notice={game.start && !game.s.result ? netError : null}
      onflip={game.me ? undefined : () => (flipped = !flipped)}
      onleave={game.start ? leave : () => { game = null; screen = 'home'; }}
      leaveLabel={game.start ? tr.leaveRoom : tr.menu}
      onrematch={!game.start || isHost ? rematch : undefined}
      onshowresult={hideResult ? () => (hideResult = false) : undefined}
    />
    {#if game.s.result && !hideResult}
      <div class="result" role="dialog" aria-label={tr.resultAria}>
        <h2>{game.s.result.winner ? winsText(game.s.result.winner === 'w' ? gameNames.w : gameNames.b, prefs.lang) : tr.draw}</h2>
        <p>{formatResultReason(game.s.result.reason, prefs.lang)}</p>
        {#if netError}<p class="neterr small" role="alert">{netError}</p>{/if}
        <div class="row">
          {#if !game.start || isHost}
            <button type="button" class="primary" disabled={!!game.start && (peerGone || starting)} onclick={rematch}>
              {starting ? tr.starting : game.start ? tr.rematchSwap : tr.rematch}
            </button>
          {:else}
            <span class="muted">{tr.hostCanRematch}</span>
          {/if}
          <button type="button" class="ghost" onclick={() => (hideResult = true)}>{tr.viewBoard}</button>
        </div>
      </div>
    {/if}
  {/if}

  {#if showRules}<RulesDrawer onclose={() => (showRules = false)} />{/if}
</main>

<style>
  .top {
    height: var(--bar); display: flex; justify-content: space-between; align-items: center;
    padding: 0 12px 0 16px; border-bottom: 1px solid var(--line);
  }
  .top nav { display: flex; gap: 6px; align-items: center; }
  .logo { all: unset; cursor: pointer; font: 600 20px/1 var(--display); letter-spacing: .01em; }
  .logo.static { cursor: default; }
  .logo:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; border-radius: 3px; }
  .logo span { color: var(--muted); font-weight: 400; }

  .link {
    all: unset; cursor: pointer; color: var(--muted); font-size: 14px;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-height: 36px; min-width: 36px; padding: 0 8px; border-radius: 5px;
    transition: background-color 120ms var(--ease), color 120ms var(--ease);
  }
  .link:hover { color: var(--ink); background: var(--panel); }
  .link:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .lang-btn { font-size: 12px; letter-spacing: .04em; gap: 2px; padding: 0 7px; }
  .lang-btn .on { color: var(--ink); font-weight: 600; }
  .lang-btn .sep { opacity: .45; }
  .swatch {
    width: 15px; height: 15px; border-radius: 2px; flex: none;
    background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0);
    box-shadow: 0 0 0 1px rgb(0 0 0 / .45);
  }
  @media (max-width: 560px) {
    .lbl { display: none; }
    .top { padding: 0 8px 0 14px; }
    .top nav { gap: 4px; }
  }

  main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 40px; }
  main.play { max-width: none; padding: 0; }

  .intro { max-width: 680px; margin: 6vh auto 0; }
  h1 { font: 600 clamp(30px, 5vw, 50px)/1.1 var(--display); margin: 0 0 14px; letter-spacing: -.01em; color: var(--ink); }
  h2 { font: 600 24px/1.2 var(--display); margin: 18px 0 6px; }
  h1 em { font-style: normal; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .lead { color: var(--muted); font-size: 18px; margin: 0 0 28px; }

  .name { display: grid; gap: 6px; color: var(--muted); font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: 5px; padding: 10px 12px; font-size: 16px; color: var(--ink); }

  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .big {
    text-align: left; padding: 16px 18px; border-radius: 6px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); cursor: pointer; display: grid; gap: 3px; font-size: 17px;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .big:hover { background: var(--panel-2); border-color: var(--muted); }
  .big b { font-weight: 600; color: var(--ink); }
  .big small { color: var(--muted); font-size: 14px; }
  .big.primary { background: var(--panel-2); border-color: var(--muted); border-left: 3px solid var(--ink); }
  .big.primary:hover { background: #372e26; border-color: var(--ink); }

  .join { grid-column: 1 / -1; display: flex; gap: 8px; }
  .join input { flex: 1; min-width: 0; }

  button.primary:not(.big), .join button, button.ghost {
    border-radius: 5px; padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color 120ms var(--ease), opacity 120ms var(--ease);
  }
  button.primary:not(.big):hover:not(:disabled), .join button:hover:not(:disabled) { opacity: .92; }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); font-weight: 500; }
  button.ghost:hover:not(:disabled) { background: var(--panel); }
  button:disabled { opacity: .4; cursor: not-allowed; }

  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .pick > h2:first-child { margin-top: 0; }
  .pick > p.muted { margin: 0 0 14px; }
  .muted { color: var(--muted); }

  /* Lokale Übergabe zwischen Weiß und Schwarz */
  .handoff { max-width: 480px; margin: 12vh auto 0; }
  .handoff-card {
    background: var(--panel); border: 1px solid var(--line); border-radius: 8px;
    padding: 28px 24px; text-align: center;
  }
  .handoff-dot {
    display: inline-block; width: 16px; height: 16px; border-radius: 50%;
    background: #15120f; box-shadow: 0 0 0 2px rgb(241 233 218 / .5); margin-bottom: 10px;
  }
  .handoff-card h2 { margin: 0 0 8px; }
  .handoff-card p { margin: 0; }
  .handoff-actions { justify-content: center; margin-top: 22px; }

  .roombox {
    display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
    background: var(--panel); border-radius: 6px; padding: 14px 18px; border: 1px solid var(--line);
  }
  .code { font: 600 30px/1.1 var(--ui); letter-spacing: .14em; font-variant-numeric: tabular-nums; }
  .share { display: grid; gap: 8px; flex: 1; min-width: 240px; max-width: 460px; }
  .linkin { width: 100%; font-size: 13px; color: var(--muted); padding: 7px 10px; }
  .row.tight { margin-top: 0; gap: 8px; }
  .ib { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; }
  .ico { display: inline-block; width: 16px; height: 16px; flex: none; }

  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 14px 0 4px; font-size: 14px; }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: 6px; font-size: 14px; line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: #f7c3ba;
  }
  .neterr.small { font-size: 13px; padding: 7px 10px; }

  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  .conn.ready i { background: #8fbf7a; }
  .conn.lost i { background: var(--danger); } .conn.lost { color: #f6b3a8; }
  .conn.waiting i, .conn.connecting i { animation: blink 1.4s infinite; }
  @keyframes blink { 50% { opacity: .25; } }

  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  .lobby-actions { justify-content: space-between; }
  .start-pair { display: flex; gap: 8px; flex-wrap: wrap; }

  .result {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    background: var(--panel); border: 1px solid var(--muted); border-radius: 8px; padding: 16px 22px;
    box-shadow: 0 16px 40px rgb(0 0 0 / .55); text-align: center; z-index: 5;
    width: max-content; max-width: calc(100vw - 32px);
  }
  .result h2 { margin: 0; font-size: 26px; }
  .result p { margin: 4px 0 0; color: var(--muted); }
  .result .row { justify-content: center; margin-top: 14px; }

  @media (max-width: 640px) {
    .modes { grid-template-columns: 1fr; }
    main { padding: 16px 14px 32px; }
    .actions { padding: 8px 0; gap: 8px; }
    .lobby-actions { flex-wrap: nowrap; align-items: center; gap: 6px; }
    .lobby-actions > .ghost { padding: 8px 10px; font-size: 13px; white-space: nowrap; flex: none; }
    .start-pair { flex: 1; flex-wrap: nowrap; gap: 6px; min-width: 0; }
    .start-pair .primary { flex: 1; padding: 8px 6px; font-size: 13px; white-space: nowrap; text-align: center; }
  }
</style>
