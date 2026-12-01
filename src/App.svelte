<script lang="ts">
  import Game from './Game.svelte';
  import Picker from './Picker.svelte';
  import RulesDrawer from './RulesDrawer.svelte';
  import Icon from './lib/Icon.svelte';
  import { prefs, nextTheme, THEMES, toggleSound } from './lib/prefs.svelte';
  import { unlockAudio } from './lib/sound';
  import { newGame, play, sanitizeLoadout, other, type Action, type Color, type Loadout, type State } from './core/chess';
  import { connect, parseRoom, newRoomCode, type Net } from './net';

  type Side = { name: string; loadout: Loadout };
  /** Startnachricht einer Online-Partie: wer welche Farbe hat und mit welchem Loadout. */
  type Start = { w: Side; b: Side; hostColor: Color };
  type Game = { s: State; names: Record<Color, string>; me: Color | null; start?: Start; actions: Action[] };

  const stored = (k: string, d: string) => localStorage.getItem('s27:' + k) ?? d;
  const cleanName = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 20) : '') || 'Gegner';

  let screen = $state<'home' | 'pickW' | 'pickB' | 'lobby' | 'game'>('home');
  let name = $state(stored('name', 'Spieler'));
  let loadout = $state<Loadout>(sanitizeLoadout(JSON.parse(stored('loadout', '{"evo":"n","hero":"b","champ":"k"}'))));
  let loadoutB = $state<Loadout>({ evo: 'p', hero: 'r', champ: 'q' });
  let game = $state.raw<Game | null>(null);
  let hideResult = $state(false);
  let flipped = $state(false);
  let joinInput = $state('');
  let showRules = $state(false);

  // online
  let net: Net | null = null;
  let room = $state('');
  let isHost = $state(false);
  let peer = $state<Side | null>(null);
  let peerGone = $state(false);
  let copied = $state(false);
  let netKind = $state<'p2p' | 'local' | null>(null);
  let linkEl: HTMLInputElement | undefined = $state();
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  $effect(() => { localStorage.setItem('s27:name', name); localStorage.setItem('s27:loadout', JSON.stringify(loadout)); });

  // ---------- lokal ----------
  function startLocal() {
    hideResult = false;
    game = { s: newGame(loadout, loadoutB), names: { w: 'Weiß', b: 'Schwarz' }, me: null, actions: [] };
    flipped = false;
    screen = 'game';
  }

  // ---------- online ----------
  async function openRoom(code: string, host: boolean) {
    room = code; isHost = host; peer = null; peerGone = false;
    if (host) sessionStorage.setItem('s27:host:' + code, '1');
    history.replaceState(null, '', '#room=' + code);
    screen = 'lobby';
    netKind = null;
    net = await connect(code);
    netKind = net.kind;
    const hello = () => net?.send('hello', { name, loadout, inGame: !!game?.start });
    net.onJoin = () => { peerGone = false; hello(); };
    net.onLeave = () => { peerGone = true; if (!game) peer = null; };
    net.on('hello', (d) => {
      const fresh = !peer;
      peer = { name: cleanName(d?.name), loadout: sanitizeLoadout(d?.loadout) };
      peerGone = false;
      if (fresh) hello();
      // Der Gegner hat neu geladen: Partie mit allen bisherigen Aktionen nachschicken.
      if (game?.start && !d?.inGame) net?.send('sync', { start: game.start, actions: game.actions });
    });
    net.on('start', (d) => !isHost && begin(d, []));
    net.on('sync', (d) => !game && begin(d?.start, Array.isArray(d?.actions) ? d.actions : []));
    net.on('act', (d) => {
      if (!game || d?.ply !== game.s.ply) return;
      const n = play(game.s, d.a);
      if (n) game = { ...game, s: n, actions: [...game.actions, d.a] };
    });
    hello();
  }
  function begin(raw: any, actions: unknown[]) {
    if (!raw || (raw.hostColor !== 'w' && raw.hostColor !== 'b')) return;
    const start: Start = {
      w: { name: cleanName(raw.w?.name), loadout: sanitizeLoadout(raw.w?.loadout) },
      b: { name: cleanName(raw.b?.name), loadout: sanitizeLoadout(raw.b?.loadout) },
      hostColor: raw.hostColor,
    };
    const me: Color = isHost ? start.hostColor : other(start.hostColor);
    let s = newGame(start.w.loadout, start.b.loadout);
    const done: Action[] = [];
    for (const a of actions) { const n = play(s, a); if (!n) break; s = n; done.push(a as Action); }
    hideResult = false;
    // Gleiche Namen (z. B. beide „Spieler“) wären mehrdeutig: dann Farben zeigen.
    const names = start.w.name === start.b.name ? { w: 'Weiß', b: 'Schwarz' } : { w: start.w.name, b: start.b.name };
    game = { s, names, me, start, actions: done };
    flipped = me === 'b';
    screen = 'game';
  }
  function hostStart(hostColor: Color) {
    if (!peer) return;
    const mine = { name, loadout }, theirs = peer;
    const start: Start = hostColor === 'w' ? { w: mine, b: theirs, hostColor } : { w: theirs, b: mine, hostColor };
    net?.send('start', start);
    begin(start, []);
  }
  function rematch() {
    if (!game?.start) return startLocal();
    const next = other(game.start.hostColor);
    game = null;
    if (isHost) hostStart(next);
    else screen = 'lobby';
  }
  function leave() {
    net?.leave(); net = null; netKind = null; game = null; peer = null; room = '';
    history.replaceState(null, '', location.pathname + location.search);
    screen = 'home';
  }

  function onact(a: Action) {
    if (!game) return;
    const ply = game.s.ply;
    const n = play(game.s, a);
    if (!n) return;
    game = { ...game, s: n, actions: [...game.actions, a] };
    net?.send('act', { ply, a });
  }
  const link = $derived(location.origin + location.pathname + location.search + '#room=' + room);
  async function copy() {
    try { await navigator.clipboard.writeText(link); copied = true; setTimeout(() => (copied = false), 1500); }
    catch { linkEl?.select(); }
  }
  function share() { navigator.share?.({ title: 'Schach 2027', text: 'Spiel eine Partie Schach 2027 mit mir', url: link }).catch(() => {}); }

  /** Verbindungszustand für Lobby und Kopfzeile. */
  const conn = $derived(!room ? null : !netKind ? 'connecting' : peerGone ? 'lost' : peer ? 'ready' : 'waiting');
  const connText = $derived(
    conn === 'connecting' ? 'Verbinde …'
    : conn === 'lost' ? 'Gegner getrennt'
    : conn === 'ready' ? (peer?.name ?? 'Gegner') + ' ist verbunden'
    : 'Warte auf den Gegner');

  $effect(() => { document.documentElement.classList.toggle('no-motion', !prefs.motion); });

  // Einladungslink geöffnet
  const fromUrl = parseRoom(location.hash);
  if (fromUrl) openRoom(fromUrl, sessionStorage.getItem('s27:host:' + fromUrl) === '1');

  // Gegner bekommt Loadout-Änderungen in der Lobby mit
  $effect(() => { const l = JSON.stringify(loadout) + name; if (screen === 'lobby' && net) { void l; net.send('hello', { name, loadout, inGame: false }); } });
</script>

<svelte:window onpointerdown={unlockAudio} />

<header class="top">
  <button class="logo" onclick={() => (screen === 'game' || screen === 'lobby' ? null : (screen = 'home'))}>Schach <span>2027</span></button>
  <nav>
    {#if conn && (screen === 'game' || screen === 'lobby')}
      <span class="conn {conn}" title={netKind === 'local' ? 'Lokaler Testmodus (BroadcastChannel)' : 'Direkte Verbindung (Peer-to-Peer)'}><i></i><span class="lbl">{connText}</span></span>
    {/if}
    <button class="link" onclick={toggleSound} aria-label={prefs.sound ? 'Ton ausschalten' : 'Ton einschalten'} title={prefs.sound ? 'Ton aus' : 'Ton an'}>
      <span class="ico"><Icon name={prefs.sound ? 'sound' : 'mute'} /></span>
    </button>
    <button class="link" onclick={nextTheme} title="Brett-Design wechseln">
      <span class="swatch" data-board={prefs.board}></span><span class="lbl">{THEMES.find((t) => t.id === prefs.board)?.name}</span>
    </button>
    <button class="link" onclick={() => (showRules = true)}>Regeln</button>
  </nav>
</header>

<main class:play={screen === 'game'}>

  {#if screen === 'home'}
    <section class="hero">
      <h1>Schach, aber mit <em class="evo">Evolutionen</em>, <em class="hero">Helden</em> und <em class="champ">Champions</em>.</h1>
      <p class="lead">Vor der Partie belegst du drei Slots. Danach gelten die normalen Schachregeln, nur deine Figuren können mehr.</p>
      <label class="name">Dein Name <input bind:value={name} maxlength="20" /></label>
      <div class="modes">
        <button class="big" onclick={() => (screen = 'pickW')}><b>Lokal spielen</b><small>Zu zweit an einem Gerät</small></button>
        <button class="big primary" onclick={() => openRoom(newRoomCode(), true)}><b>Online: Raum erstellen</b><small>Link an deinen Gegner schicken</small></button>
        <form class="join" onsubmit={(e) => { e.preventDefault(); const c = parseRoom(joinInput); if (c) openRoom(c, false); }}>
          <input placeholder="Raum-Code oder Link" bind:value={joinInput} />
          <button disabled={!parseRoom(joinInput)}>Beitreten</button>
        </form>
      </div>
    </section>
  {:else if screen === 'pickW' || screen === 'pickB'}
    <section class="pick">
      <h2>{screen === 'pickW' ? 'Weiß' : 'Schwarz'} wählt sein Loadout</h2>
      <p class="muted">{screen === 'pickW' ? 'Schwarz bitte wegschauen.' : 'Weiß bitte wegschauen.'}</p>
      {#if screen === 'pickW'}<Picker bind:loadout color="w" />{:else}<Picker bind:loadout={loadoutB} color="b" />{/if}
      <div class="row actions">
        <button class="ghost" onclick={() => (screen = screen === 'pickW' ? 'home' : 'pickW')}>Zurück</button>
        <button class="primary" onclick={() => (screen === 'pickW' ? (screen = 'pickB') : startLocal())}>{screen === 'pickW' ? 'Weiter zu Schwarz' : 'Partie starten'}</button>
      </div>
    </section>
  {:else if screen === 'lobby'}
    <section class="pick">
      <div class="roombox">
        <div class="rc">
          <span class="muted">Raum</span>
          <div class="code">{room}</div>
        </div>
        <div class="share">
          <input class="linkin" readonly value={link} bind:this={linkEl} onfocus={(e) => e.currentTarget.select()} aria-label="Einladungslink" />
          <div class="row tight">
            <button class="ghost ib" onclick={copy}><span class="ico"><Icon name="link" /></span>{copied ? 'Kopiert' : 'Link kopieren'}</button>
            {#if canShare}<button class="ghost ib" onclick={share}><span class="ico"><Icon name="share" /></span>Teilen</button>{/if}
          </div>
        </div>
      </div>
      <p class="lobbystate">
        <span class="conn {conn}"><i></i>{connText}</span>
        <span class="muted">
          {#if conn === 'ready'}{isHost ? 'Wähle dein Loadout und starte die Partie.' : 'Der Gastgeber startet die Partie.'}
          {:else if conn === 'waiting'}Schick ihm den Link.{netKind === 'p2p' ? ' Die Verbindung läuft direkt zwischen euch.' : ''}{/if}
          {#if netKind === 'local'} · Testmodus im selben Browser{/if}
        </span>
      </p>
      <h2>Dein Loadout</h2>
      <p class="muted">Verdeckt: Der Gegner sieht es erst, wenn die Partie beginnt.</p>
      <Picker bind:loadout />
      <div class="row actions">
        <button class="ghost" onclick={leave}>Raum verlassen</button>
        {#if isHost}
          <button class="primary" disabled={!peer || peerGone} onclick={() => hostStart('w')}>Mit Weiß starten</button>
          <button class="primary" disabled={!peer || peerGone} onclick={() => hostStart('b')}>Mit Schwarz starten</button>
        {/if}
      </div>
    </section>
  {:else if screen === 'game' && game}
    <Game
      s={game.s} me={game.me} names={game.names} {flipped} {onact} peerGone={!!game.start && peerGone}
      onflip={game.me ? undefined : () => (flipped = !flipped)}
      onleave={game.start ? leave : () => { game = null; screen = 'home'; }}
      leaveLabel={game.start ? 'Raum verlassen' : 'Menü'}
    />
    {#if game.s.result && !hideResult}
      <div class="result" role="dialog">
        <h2>{game.s.result.winner ? (game.s.result.winner === 'w' ? game.names.w : game.names.b) + ' gewinnt' : 'Remis'}</h2>
        <p>{game.s.result.reason}</p>
        <div class="row">
          {#if !game.start || isHost}<button class="primary" onclick={rematch}>Revanche{game.start ? ' (Farben tauschen)' : ''}</button>{:else}<span class="muted">Der Gastgeber kann eine Revanche starten.</span>{/if}
          <button class="ghost" onclick={() => (hideResult = true)}>Brett ansehen</button>
        </div>
      </div>
    {/if}
  {/if}

  {#if showRules}<RulesDrawer onclose={() => (showRules = false)} />{/if}
</main>

<style>
  .top { height: var(--bar); display: flex; justify-content: space-between; align-items: center; padding: 0 16px; border-bottom: 1px solid var(--line); }
  .top nav { display: flex; gap: 18px; align-items: center; }
  .logo { all: unset; cursor: pointer; font: 600 20px/1 var(--display); letter-spacing: .01em; }
  .logo span { color: var(--muted); font-weight: 400; }
  .link { all: unset; cursor: pointer; color: var(--muted); font-size: 14px; display: flex; align-items: center; gap: 6px; }
  .link:hover { color: var(--ink); }
  .link:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
  .swatch { width: 14px; height: 14px; border-radius: 2px; background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0); box-shadow: 0 0 0 1px rgb(0 0 0 / .4); }
  @media (max-width: 560px) { .lbl { display: none; } .top nav { gap: 14px; } }

  main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 48px; }
  main.play { max-width: none; padding: 0; }
  .hero { max-width: 680px; margin: 6vh auto 0; }
  h1 { font: 600 clamp(30px, 5vw, 50px)/1.1 var(--display); margin: 0 0 14px; letter-spacing: -.01em; }
  h2 { font: 600 24px/1.2 var(--display); }
  h1 em { font-style: normal; }
  .evo { color: var(--evo-hi); } .hero { color: var(--hero-hi); } .champ { color: var(--champ-hi); }
  .lead { color: var(--muted); font-size: 18px; margin: 0 0 28px; }
  .name { display: grid; gap: 6px; color: var(--muted); font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: 5px; padding: 10px 12px; font-size: 16px; }
  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .big { text-align: left; padding: 16px 18px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); cursor: pointer; display: grid; gap: 2px; font-size: 17px; }
  .big:hover { background: var(--panel-2); }
  .big b { font-weight: 600; }
  .big small { color: var(--muted); font-size: 14px; }
  .big.primary { border-color: var(--muted); }
  .join { grid-column: 1 / -1; display: flex; gap: 8px; } .join input { flex: 1; }
  button.primary, .join button, button.ghost { border-radius: 5px; padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer; border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark); }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); }
  button.ghost:hover { background: var(--panel); }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .muted { color: var(--muted); }
  .roombox { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; background: var(--panel); border-radius: 6px; padding: 14px 18px; border: 1px solid var(--line); }
  .code { font: 600 30px/1.1 var(--ui); letter-spacing: .14em; font-variant-numeric: tabular-nums; }
  .share { display: grid; gap: 8px; flex: 1; min-width: 240px; max-width: 460px; }
  .linkin { width: 100%; font-size: 13px; color: var(--muted); padding: 7px 10px; }
  .row.tight { margin-top: 0; gap: 8px; }
  .ib { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; }
  .ico { display: inline-block; width: 16px; height: 16px; }
  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 14px 0 4px; font-size: 14px; }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
  .conn.ready i { background: #8fbf7a; }
  .conn.lost i { background: var(--danger); } .conn.lost { color: #f6b3a8; }
  .conn.waiting i, .conn.connecting i { animation: blink 1.4s infinite; }
  @keyframes blink { 50% { opacity: .25; } }
  .actions { position: sticky; bottom: 0; padding: 12px 0; background: var(--table); border-top: 1px solid var(--line); }
  .result { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 16px 22px; box-shadow: 0 16px 40px rgb(0 0 0 / .5); text-align: center; z-index: 5; width: max-content; max-width: calc(100vw - 32px); }
  .result h2 { margin: 0; font-size: 26px; } .result p { margin: 4px 0 0; color: var(--muted); }
  .result .row { justify-content: center; margin-top: 14px; }
  @media (max-width: 640px) { .modes { grid-template-columns: 1fr; } }
</style>
