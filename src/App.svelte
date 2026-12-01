<script lang="ts">
  import Board from './Board.svelte';
  import Picker from './Picker.svelte';
  import { newGame, play, sanitizeLoadout, other, type Action, type Color, type Loadout, type State } from './core/chess';
  import { connect, parseRoom, newRoomCode, type Net } from './net';

  type Side = { name: string; loadout: Loadout };
  /** Startnachricht einer Online-Partie: wer welche Farbe hat und mit welchem Loadout. */
  type Start = { w: Side; b: Side; hostColor: Color };
  type Game = { s: State; names: Record<Color, string>; me: Color | null; start?: Start; actions: Action[] };

  const NONE: Loadout = { evo: null, hero: null, champ: null };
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
    net = await connect(code);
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
    game = { s, names: { w: start.w.name, b: start.b.name }, me, start, actions: done };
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
    net?.leave(); net = null; game = null; peer = null; room = '';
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
  function resign() {
    if (!game || game.s.result) return;
    const c = game.me ?? game.s.turn;
    if (confirm((game.me ? 'Wirklich aufgeben?' : (c === 'w' ? 'Weiß' : 'Schwarz') + ' gibt auf?'))) onact({ t: 'resign', c });
  }

  const link = $derived(location.origin + location.pathname + location.search + '#room=' + room);
  async function copy() { await navigator.clipboard.writeText(link); copied = true; setTimeout(() => (copied = false), 1500); }

  // Einladungslink geöffnet
  const fromUrl = parseRoom(location.hash);
  if (fromUrl) openRoom(fromUrl, sessionStorage.getItem('s27:host:' + fromUrl) === '1');

  // Gegner bekommt Loadout-Änderungen in der Lobby mit
  $effect(() => { const l = JSON.stringify(loadout) + name; if (screen === 'lobby' && net) { void l; net.send('hello', { name, loadout, inGame: false }); } });
</script>

<main>
  <header class="top">
    <button class="logo" onclick={() => (screen === 'game' || screen === 'lobby' ? null : (screen = 'home'))}>Schach <span>2027</span></button>
    <button class="link" onclick={() => (showRules = true)}>Regeln</button>
  </header>

  {#if screen === 'home'}
    <section class="hero">
      <h1>Schach, aber mit <em class="g">Evolutionen</em>, <em class="v">Helden</em> und <em class="o">Champions</em>.</h1>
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
      {#if screen === 'pickW'}<Picker bind:loadout />{:else}<Picker bind:loadout={loadoutB} />{/if}
      <div class="row">
        <button class="ghost" onclick={() => (screen = screen === 'pickW' ? 'home' : 'pickW')}>Zurück</button>
        <button class="primary" onclick={() => (screen === 'pickW' ? (screen = 'pickB') : startLocal())}>{screen === 'pickW' ? 'Weiter zu Schwarz' : 'Partie starten'}</button>
      </div>
    </section>
  {:else if screen === 'lobby'}
    <section class="pick">
      <div class="roombox">
        <div>
          <span class="muted">Raum-Code</span>
          <div class="code">{room}</div>
        </div>
        <button class="ghost" onclick={copy}>{copied ? 'Kopiert' : 'Link kopieren'}</button>
      </div>
      <p class="status">
        {#if peer}<span class="ok">●</span> {peer.name} ist da{isHost ? '' : '. Der Gastgeber startet die Partie.'}
        {:else}<span class="wait">●</span> Warte auf den Gegner … Schick ihm den Link. Die Verbindung läuft direkt zwischen euch (Peer-to-Peer).{/if}
      </p>
      <h2>Dein Loadout</h2>
      <p class="muted">Der Gegner sieht dein Loadout erst, wenn die Partie beginnt.</p>
      <Picker bind:loadout />
      <div class="row">
        <button class="ghost" onclick={leave}>Raum verlassen</button>
        {#if isHost}
          <button class="primary" disabled={!peer} onclick={() => hostStart('w')}>Mit Weiß starten</button>
          <button class="primary" disabled={!peer} onclick={() => hostStart('b')}>Mit Schwarz starten</button>
        {/if}
      </div>
    </section>
  {:else if screen === 'game' && game}
    <Board s={game.s} me={game.me} {flipped} names={game.names} {onact}>
      {#if game.s.history.length}<section class="moves">
        <ol>{#each Array(Math.ceil(game.s.history.length / 2)) as _, i}<li><span>{game.s.history[2 * i]}</span><span>{game.s.history[2 * i + 1] ?? ''}</span></li>{/each}</ol>
      </section>{/if}
      <div class="row">
        {#if !game.s.result}<button class="ghost" onclick={resign}>Aufgeben</button>{/if}
        {#if !game.me}<button class="ghost" onclick={() => (flipped = !flipped)}>Brett drehen</button>{/if}
        {#if game.start}<button class="ghost" onclick={leave}>Raum verlassen</button>{:else}<button class="ghost" onclick={() => { game = null; screen = 'home'; }}>Menü</button>{/if}
      </div>
      {#if game.start && peerGone}<p class="warn">Verbindung zum Gegner unterbrochen. Lädt er neu, geht die Partie weiter.</p>{/if}
    </Board>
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

  {#if showRules}
    <div class="modal" role="dialog" tabindex="-1" onclick={(e) => e.target === e.currentTarget && (showRules = false)} onkeydown={(e) => e.key === 'Escape' && (showRules = false)}>
      <div class="sheet">
        <h2>Regeln</h2>
        <p>Es gelten die normalen Schachregeln: Schachmatt gewinnt, Patt ist Remis, mit Rochade, en passant und Umwandlung. Dazu belegt jeder Spieler vor der Partie bis zu drei Slots:</p>
        <ul>
          <li><b class="g">Evolution</b> (passiv): gilt für alle eigenen Figuren dieser Art. Jede Figur lädt sich durch ihre eigenen Züge auf, Schlagen zählt doppelt. Sobald sie voll ist, leuchtet sie golden und kann mehr.</li>
          <li><b class="v">Held</b> (aktiv): einmal pro Partie darf eine Figur dieser Art statt eines Zugs ihre Fähigkeit einsetzen.</li>
          <li><b class="o">Champion</b> (König oder Dame): Fähigkeit statt eines Zugs, erstmals im 6. Zug, danach mit Abklingzeit. Dafür gibt es einen Nachteil.</li>
        </ul>
        <p>Eine Fähigkeit darf den eigenen König nie im Schach lassen. Wähle eine Figur aus, um ihre Fähigkeit zu sehen. Ein <span class="v">✦</span> zeigt, dass sie bereit ist. Eingefrorene Figuren sind blau schraffiert, geschützte haben einen goldenen Schild.</p>
        <Picker loadout={NONE} />
        <div class="row"><button class="primary" onclick={() => (showRules = false)}>Verstanden</button></div>
      </div>
    </div>
  {/if}
</main>

<style>
  main { max-width: 1240px; margin: 0 auto; padding: 16px 16px 48px; }
  .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; }
  .logo { all: unset; cursor: pointer; font: 800 22px var(--display); letter-spacing: .02em; }
  .logo span { color: var(--gold); }
  .link { all: unset; cursor: pointer; color: var(--muted); } .link:hover { color: var(--text); }
  .hero { max-width: 720px; margin: 6vh auto 0; }
  h1 { font: 800 clamp(30px, 5vw, 52px)/1.08 var(--display); margin: 0 0 14px; letter-spacing: -.01em; }
  h1 em { font-style: normal; }
  .g { color: var(--gold); } .v { color: var(--violet); } .o { color: #ff7a59; }
  .lead { color: var(--muted); font-size: 18px; margin: 0 0 28px; }
  .name { display: grid; gap: 6px; color: var(--muted); font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  input { background: var(--card); color: var(--text); border: 1px solid #ffffff22; border-radius: 10px; padding: 11px 12px; font: 16px var(--ui); }
  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .big { text-align: left; padding: 18px; border-radius: 14px; border: 1px solid #ffffff1f; background: var(--card); color: var(--text); cursor: pointer; display: grid; gap: 4px; font: 18px var(--ui); }
  .big small { color: var(--muted); font-size: 14px; }
  .big.primary { background: linear-gradient(135deg, #3b2a6b, #2a1e48); border-color: var(--violet); color: var(--text); }
  .join { grid-column: 1 / -1; display: flex; gap: 8px; } .join input { flex: 1; }
  button.primary, .join button, button.ghost { border-radius: 10px; padding: 11px 16px; font: 700 15px var(--ui); cursor: pointer; border: 1px solid var(--gold); background: var(--gold); color: #1a1322; }
  button.ghost { background: transparent; color: var(--text); border-color: #ffffff33; }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .muted { color: var(--muted); }
  .roombox { display: flex; justify-content: space-between; align-items: center; background: var(--card); border-radius: 14px; padding: 14px 18px; border: 1px solid #ffffff1a; }
  .code { font: 800 34px var(--mono); letter-spacing: .12em; color: var(--gold); }
  .status { font-size: 15px; } .ok { color: #4ade80; } .wait { color: var(--gold); animation: blink 1.2s infinite; }
  @keyframes blink { 50% { opacity: .3; } }
  .moves { margin-top: 12px; background: var(--card); border-radius: 12px; padding: 8px 12px; max-height: 220px; overflow: auto; border: 1px solid #ffffff14; }
  .moves ol { margin: 0; padding-left: 26px; font: 14px/1.7 var(--mono); }
  .moves li span { display: inline-block; min-width: 110px; }
  .warn { color: #ffb86b; font-size: 14px; }
  .result { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #1b1427f2; border: 1px solid var(--gold); border-radius: 16px; padding: 16px 22px; box-shadow: 0 20px 60px #000a; text-align: center; z-index: 5; }
  .result h2 { margin: 0; font: 800 26px var(--display); } .result p { margin: 4px 0 0; color: var(--muted); }
  .modal { position: fixed; inset: 0; background: #0009; display: grid; place-items: center; z-index: 10; padding: 16px; }
  .sheet { background: var(--bg); border: 1px solid #ffffff22; border-radius: 16px; padding: 22px; max-width: 900px; max-height: 88vh; overflow: auto; }
  .sheet :global(.card) { pointer-events: none; }
  @media (max-width: 640px) { .modes { grid-template-columns: 1fr; } }
</style>
