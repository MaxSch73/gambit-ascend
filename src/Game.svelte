<script lang="ts">
  import Board from './Board.svelte';
  import PlayerStrip from './PlayerStrip.svelte';
  import MoveList from './MoveList.svelte';
  import Icon from './lib/Icon.svelte';
  import { legalActions, inCheck, HEROES, CHAMPS, type State, type Action, type Color, type Kind } from './core/chess';
  import { gameEvents } from './lib/ui';
  import { play as sfx } from './lib/sound';

  let {
    s, me, names, flipped, onact, onflip, onleave, leaveLabel, peerGone = false,
  }: {
    s: State; me: Color | null; names: Record<Color, string>; flipped: boolean; onact: (a: Action) => void;
    onflip?: () => void; onleave: () => void; leaveLabel: string; peerGone?: boolean;
  } = $props();

  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let confirmResign = $state(false);
  let resignTimer: ReturnType<typeof setTimeout> | undefined;

  const legal = $derived(legalActions(s));
  const canAct = $derived(!s.result && (me === null || me === s.turn));
  const fromSel = $derived(sel === null ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel));
  const heroHere = $derived(fromSel.filter((a) => a.t === 'hero'));
  const champHere = $derived(fromSel.filter((a) => a.t === 'champ'));
  const selKind = $derived(sel !== null ? s.board[sel]?.k : undefined);
  const top = $derived<Color>(flipped ? 'w' : 'b');
  const bottom = $derived<Color>(flipped ? 'b' : 'w');
  const check = $derived(!s.result && inCheck(s, s.turn));

  const status = $derived.by(() => {
    if (s.result) return 'Partie beendet';
    if (me === null) return (s.turn === 'w' ? 'Weiß' : 'Schwarz') + ' am Zug';
    return me === s.turn ? 'Du bist am Zug' : names[s.turn] + ' ist am Zug';
  });

  // Klänge: aus dem Unterschied zum vorigen Zustand, nicht beim ersten Anzeigen
  let prev: State | null = null;
  $effect(() => {
    const cur = s;
    if (prev) gameEvents(prev, cur).forEach((e, i) => sfx(e, i * 0.08));
    prev = cur;
  });

  /** Was bei der Zielwahl anzuklicken ist. */
  const AIM: Record<string, string> = {
    'hero-n': 'Eigene Figur in Springer-Reichweite wählen',
    'hero-b': 'Gegnerische Figur auf einer Diagonale wählen',
    'champ-k': 'Freies Feld im Abstand bis 2 wählen',
    'champ-q': 'Springer-Feld wählen',
  };
  const aimText = $derived(abil && selKind ? AIM[abil + '-' + (selKind as Kind)] ?? 'Ziel auf dem Brett wählen' : '');

  function useAbility(list: Action[], kind: 'hero' | 'champ') {
    if (list.length === 1 && list[0].t === 'hero' && list[0].target === undefined) { sel = null; onact(list[0]); }
    else abil = abil === kind ? null : kind;
  }
  function resign() {
    if (s.result) return;
    if (!confirmResign) {
      confirmResign = true;
      clearTimeout(resignTimer);
      resignTimer = setTimeout(() => (confirmResign = false), 3000);
      return;
    }
    confirmResign = false;
    onact({ t: 'resign', c: me ?? s.turn });
  }
</script>

<div class="game">
  <div class="a-opp"><PlayerStrip {s} c={top} name={names[top]} active={!s.result && s.turn === top} /></div>
  <div class="a-moves"><MoveList history={s.history} /></div>
  <div class="a-board"><Board {s} {legal} {canAct} {flipped} bind:sel bind:abil {onact} /></div>
  <div class="a-me"><PlayerStrip {s} c={bottom} name={names[bottom]} active={!s.result && s.turn === bottom} /></div>

  <div class="a-actions">
    <div class="abil">
      {#if abil}
        <p class="hint" class:hero={abil === 'hero'} class:champ={abil === 'champ'}>
          <span>{aimText}</span>
          <button class="txt" onclick={() => (abil = null)}>Abbrechen <kbd>Esc</kbd></button>
        </p>
      {:else if selKind && (heroHere.length || champHere.length)}
        {#if heroHere.length}
          {@const h = HEROES[selKind]!}
          <button class="ab hero" onclick={() => useAbility(heroHere, 'hero')}>
            <span class="ic"><Icon name="diamond" /></span><span class="tx"><b>{h.name}</b><small>{h.text}</small></span>
          </button>
        {/if}
        {#if champHere.length}
          {@const c = CHAMPS[selKind as 'k' | 'q']}
          <button class="ab champ" onclick={() => useAbility(champHere, 'champ')}>
            <span class="ic"><Icon name="crown" /></span><span class="tx"><b>{c.name}</b><small>{c.text} {c.cost}</small></span>
          </button>
        {/if}
      {:else}
        <p class="status" class:check>{check ? 'Schach · ' : ''}{status}</p>
      {/if}
      {#if peerGone}<p class="warn">Verbindung zum Gegner unterbrochen. Lädt er neu, geht die Partie weiter.</p>{/if}
    </div>
    <div class="ctl">
      {#if !s.result}<button class="btn" class:danger={confirmResign} onclick={resign}>{confirmResign ? 'Wirklich aufgeben?' : 'Aufgeben'}</button>{/if}
      {#if onflip}<button class="btn" onclick={onflip}>Drehen</button>{/if}
      <button class="btn" onclick={onleave}>{leaveLabel}</button>
    </div>
  </div>
</div>

<style>
  /* Mobil/Hochformat: alles untereinander, Brett so groß wie möglich ohne Scrollen */
  .game {
    --bs: min(100vw, calc(100dvh - var(--bar) - 236px));
    display: grid; justify-content: center; align-content: center; gap: 6px; padding: 6px 0 8px;
    min-height: calc(100dvh - var(--bar));
    grid-template-columns: var(--bs);
    grid-template-areas: 'opp' 'moves' 'board' 'me' 'actions';
  }
  .a-opp { grid-area: opp; } .a-moves { grid-area: moves; } .a-board { grid-area: board; }
  .a-me { grid-area: me; } .a-actions { grid-area: actions; }
  .a-opp, .a-me, .a-moves, .a-actions { padding: 0 8px; min-width: 0; }
  .a-board { width: var(--bs); }

  .a-actions { display: flex; gap: 8px; align-items: center; min-height: 56px; }
  .abil { flex: 1; min-width: 0; display: grid; gap: 6px; }
  .ctl { display: flex; gap: 6px; flex: none; }

  .status { margin: 0; color: var(--muted); font-size: 14px; }
  .status.check { color: #f08a7a; font-weight: 600; }
  .warn { margin: 0; color: var(--evo-hi); font-size: 13px; }
  .hint { margin: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 6px; border: 1px solid; font-size: 14px; }
  .hint.hero { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .hint.champ { border-color: var(--champ); background: rgb(178 42 64 / .14); }
  .txt { border: 0; background: none; color: var(--muted); cursor: pointer; padding: 0; font-size: 13px; }
  .txt:hover { color: var(--ink); }
  kbd { font: 500 11px var(--ui); border: 1px solid var(--line); border-radius: 3px; padding: 0 4px; margin-left: 4px; }

  .ab { display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%; padding: 8px 10px; border-radius: 6px; background: var(--panel); border: 1px solid var(--line); cursor: pointer; }
  .ab:hover { background: var(--panel-2); }
  .ab .ic { width: 14px; height: 14px; margin-top: 3px; flex: none; }
  .ab.hero { border-left: 3px solid var(--hero); } .ab.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .ab.champ { border-left: 3px solid var(--champ); } .ab.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .tx { display: grid; min-width: 0; }
  .tx b { font-weight: 600; font-size: 15px; }
  .tx small { color: var(--muted); font-size: 13px; line-height: 1.35; }

  .btn { height: 34px; padding: 0 12px; border-radius: 5px; border: 1px solid var(--line); background: var(--panel); cursor: pointer; font-size: 14px; white-space: nowrap; }
  .btn:hover { background: var(--panel-2); }
  .btn.danger { border-color: var(--danger); color: #f6b3a8; }

  @media (max-width: 899px), (orientation: portrait), (max-height: 559px) {
    .tx small { display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
    .ab { padding: 6px 8px; }
    .abil:has(.ab + .ab) .tx small { display: none; }
    /* Fähigkeit offen: volle Breite, die Knöpfe kommen danach wieder */
    .a-actions:has(.ab, .hint) .ctl { display: none; }
    .hint kbd { display: none; }
  }

  /* Desktop: Brett links, Seitenspalte rechts, alles auf Brett-Höhe */
  @media (min-width: 640px) and (orientation: landscape) {
    .game {
      --side: 340px;
      --bs: min(calc(100dvh - var(--bar) - 32px), calc(100vw - var(--side) - 56px));
      gap: 10px 20px; padding: 16px 16px 16px;
      grid-template-columns: var(--bs) var(--side);
      grid-template-rows: auto minmax(0, 1fr) auto auto;
      grid-template-areas: 'board opp' 'board moves' 'board actions' 'board me';
      height: calc(var(--bs) + 32px); min-height: 0;
    }
    .a-opp, .a-me, .a-moves, .a-actions { padding: 0; }
    .a-moves { min-height: 0; height: 100%; }
    .a-actions { flex-direction: column; align-items: stretch; min-height: 0; }
    .ctl .btn { flex: 1; }
  }
</style>
