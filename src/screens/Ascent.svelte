<script lang="ts">
  // Aufstieg: Startseite für Neue (und unter #ascent für alle). Drei Runden, je eine Karte; sie bringt Farbe in den Kupferstich und wird danach ein Stockwerk des Turms.
  // Regeln in lib/ascent.ts, Bild in lib/ascentScene.ts.
  import { onMount, tick } from 'svelte';
  import type { State } from '../core/chess';
  import { ROUNDS, playCard, targets, type MoveAction } from '../lib/ascent';
  import { play, sqName } from '../core/chess';
  import { AscentScene, THEMES, cardFigure } from '../lib/ascentScene';
  import { cardInfo, cardName } from '../lib/cards';
  import { pieceName, t } from '../lib/i18n';
  import { readReturning, skipOnboarding } from '../lib/onboarding.svelte';
  import { quickStartBot, startFirstGame } from '../lib/play.svelte';
  import { isStill, look, prefs } from '../lib/prefs.svelte';
  import { app, preferredBot } from '../lib/session.svelte';

  const { onknow }: { onknow?: () => void } = $props();
  const tr = $derived(t(prefs.lang));
  const returning = readReturning();
  const TEXT = [
    { title: 'ascent1Title', text: 'ascent1Text', go: 'ascent1Go', won: 'ascent1Won', done: 'ascent1Done' },
    { title: 'ascent2Title', text: 'ascent2Text', go: 'ascent2Go', won: 'ascent2Won', done: 'ascent2Done' },
    { title: 'ascent3Title', text: 'ascent3Text', go: 'ascent3Go', won: 'ascent3Won', done: 'ascent3Done' },
  ] as const;

  let round = $state(0);
  // calm: Stich mit Karte; opening: Farbe läuft, Karte wirkt; aim: Zielfeld antippen; won: gelöst
  let phase = $state<'calm' | 'opening' | 'aim' | 'won'>('calm');
  let goals = $state.raw<MoveAction[]>([]);
  let position = $state.raw<State>(ROUNDS[0].start);
  let layoutNo = $state(0); // zählt neue Maße, damit die Zielfelder mitwandern
  // Die farbige Fassung behält ihren Text, bis der Kreis zu ist
  let loudRound = $state(0), won = $state(false);
  let closing = $state(false);
  let busy = false;
  let box: HTMLElement, layers: HTMLElement, canvas: HTMLCanvasElement;
  let cardEl = $state<HTMLButtonElement>(), nextEl = $state<HTMLElement>(), figure = $state<HTMLCanvasElement>();
  let scene: AscentScene;

  const text = $derived(TEXT[round]);
  const card = $derived(cardInfo(ROUNDS[round].slot, ROUNDS[round].kind, prefs.lang));
  const last = $derived(round === ROUNDS.length - 1);
  const loud = $derived(phase !== 'calm');
  const loudText = $derived(TEXT[loudRound]);
  const loudTitle = $derived(won ? tr[loudText.won] : tr.ascentSo), loudBody = $derived(won ? tr[loudText.done] : tr[loudText.go]);
  const live = $derived(loud ? loudTitle + ' ' + loudBody : round ? tr[text.title] + ' ' + tr[text.text] : '');
  const board = $derived(position.board.flatMap((p, sq) => (p ? [(p.c === 'w' ? tr.white : tr.black) + ' ' + pieceName(p.k, prefs.lang) + ' ' + sqName(sq)] : [])).join(', '));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, isStill() ? 0 : ms));

  onMount(() => {
    scene = new AscentScene(canvas, {
      still: isStill,
      floorName: (i) => cardName(ROUNDS[i].slot, ROUNDS[i].kind, prefs.lang),
      onflood: (r, x, y) => { box.style.setProperty('--r', r + 'px'); box.style.setProperty('--x', x + 'px'); box.style.setProperty('--y', y + 'px'); },
    });
    let gone = false;
    const layout = () => {
      if (gone) return;
      const w = box.clientWidth, view = parseFloat(getComputedStyle(box).minHeight);
      const small = w <= 720 || w < view;
      box.classList.toggle('small', small);
      box.style.setProperty('--top', scene.layout(w, box.clientHeight, view, small) + 'px');
      // Der Kreis rechnet ab dem Bild, der Text beginnt weiter innen
      const a = box.getBoundingClientRect(), b = layers.getBoundingClientRect();
      box.style.setProperty('--dx', b.left - a.left + 'px'); box.style.setProperty('--dy', b.top - a.top + 'px');
      layoutNo++;
    };
    layout();
    scene.setCalm(0);
    const resize = new ResizeObserver(layout);
    resize.observe(box);
    void document.fonts.load("1em 'Dela Gothic One'").then(layout, () => {}); // Kartennamen am Turm
    return () => { gone = true; resize.disconnect(); scene.destroy(); };
  });
  $effect(() => { void prefs.lang; void look.dark; scene.redraw(); });
  $effect(() => { if (figure) cardFigure(figure, round); });

  async function open(at?: [number, number]) {
    if (busy) return;
    busy = true;
    phase = 'opening'; loudRound = round; won = false;
    await tick();
    await scene.open(at);
    const states = playCard(round);
    if (states.length > 1) {
      scene.move(states[0]); scene.shield();
      await wait(700);
      await wait(scene.move(states[1]) + 100);
    }
    position = states.at(-1)!;
    goals = targets(round, position);
    scene.setGoals(round, position);
    phase = 'aim';
    busy = false;
    await tick();
    box.querySelector<HTMLElement>('.goal')?.focus({ preventScroll: true });
  }
  async function finish(a: MoveAction) {
    if (busy) return;
    busy = true;
    goals = [];
    scene.setGoals(round, null);
    position = play(position, a)!;
    await wait(scene.move(position) + 80);
    phase = 'won'; won = true;
    busy = false; // der Turm wächst weiter, der Knopf geht schon
    void scene.raise();
    await tick();
    nextEl?.focus({ preventScroll: true });
  }
  async function next() {
    if (busy) return;
    busy = true;
    round++;
    position = ROUNDS[round].start;
    phase = 'calm'; closing = true;
    await tick();
    await scene.close(round);
    closing = busy = false;
    await tick(); // erst jetzt ist die Karte wieder bedienbar
    cardEl?.focus({ preventScroll: true });
  }
  function know() {
    skipOnboarding();
    app.botId = preferredBot();
    if (onknow) onknow(); else app.screen = 'home';
  }

  // Karte ziehen; ohne Bewegung zählt der Klick (auch Enter und Leertaste)
  let grab: { x: number; y: number } | null = null, dragged = false;
  const local = (e: PointerEvent): [number, number] => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function down(e: PointerEvent) {
    if (e.button) return;
    grab = { x: e.clientX, y: e.clientY }; dragged = false;
    cardEl!.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (!grab) return;
    const x = e.clientX - grab.x, y = e.clientY - grab.y;
    if (Math.hypot(x, y) > 6) dragged = true;
    if (!dragged) return;
    cardEl!.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + Math.max(-9, Math.min(9, x / 24)) + 'deg) scale(.8)';
    scene.setOver(scene.onBoard(...local(e)));
  }
  function drop(e: PointerEvent) {
    if (!grab) return;
    grab = null;
    scene.setOver(false);
    if (dragged && e.type === 'pointerup' && scene.onBoard(...local(e))) void open(local(e));
    else cardEl!.style.transform = '';
  }
  function click(e: MouseEvent) {
    if (dragged && e.detail) { dragged = false; return; } // Ende des Ziehens, kein Tippen (Tastatur: detail 0)
    void open();
  }
  /** Lage der Schaltfläche über dem Zielfeld; _layout nur, damit sie nach neuen Maßen neu berechnet wird */
  const goalStyle = (a: MoveAction, _layout: number) => { const f = scene.field(a.to); return 'left:' + f.x + 'px;top:' + f.y + 'px;width:' + f.w + 'px;height:' + f.h + 'px'; };
</script>

<!-- Zeigerbewegung lenkt nur den Blick der Figur -->
<svelte:window onpointermove={(e) => { if (loud) scene.setLook(...local(e)); }} />

<section class="ascent" bind:this={box} style:--card={THEMES[round].hero.c}>
  <h1 class="sr">{tr.homeH1Before}{tr.homeEvoPlural}{tr.homeH1Mid}{tr.homeHeroPlural}{tr.homeH1And}{tr.homeChampPlural}{tr.homeH1After}</h1>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  <p class="sr">{tr.ascentBoard} {board}</p>

  <div class="quick">
    {#if returning}
      <button type="button" class="plain" onclick={() => (app.screen = 'home')}>{tr.ascentBack}</button>
    {:else}
      <button type="button" class="plain" onclick={know}>{tr.firstKnow}</button>
      {#if !(last && phase === 'won')}<button type="button" id="first-game" class="solid" onclick={startFirstGame}>{tr.firstGame}</button>{/if}
    {/if}
  </div>

  <div class="layers" bind:this={layers}>
    <div class="layer calm" class:cut={loud || closing} inert={loud || closing}>
      <h2>{tr[text.title]}</h2>
      <p>{tr[text.text]}</p>
      {#key round}
        <button type="button" class="card" bind:this={cardEl} onpointerdown={down} onpointermove={drag} onpointerup={drop} onpointercancel={drop} onclick={click}>
          <canvas bind:this={figure} aria-hidden="true"></canvas>
          <span><b>{card.name}</b><small>{card.label}: {card.gist}</small></span>
        </button>
      {/key}
      <p class="tip">{tr.ascentTip}</p>
    </div>
    <!-- Bleibt beim Schließen stehen, bis der Kreis zu ist (--r = 0) -->
    <div class="layer loud" inert={!loud}>
      <h2>{loudTitle}</h2>
      <p>{loudBody}</p>
      {#if won}
        <div class="act">
          {#if !last}
            <button type="button" class="stone" bind:this={nextEl} onclick={next}>{tr.ascentNext}</button>
          {:else}
            <button type="button" id={returning ? undefined : 'first-game'} class="stone" bind:this={nextEl} onclick={returning ? quickStartBot : startFirstGame}>{returning ? tr.startMatch : tr.firstGame}</button>
            <a href="#online">{tr.ascentFriend}</a>
            <a href="#puzzles">{tr.ascentPuzzles}</a>
          {/if}
        </div>
      {/if}
    </div>
    {#if !returning}<a class="basics" href="#puzzles/basics">{tr.firstBasics}</a>{/if}
  </div>

  {#each goals as a (a.to)}
    <button type="button" class="goal" style={goalStyle(a, layoutNo)} onclick={() => finish(a)}
      aria-label={pieceName(position.board[a.from]!.k, prefs.lang) + ' ' + sqName(a.from) + '–' + sqName(a.to)}></button>
  {/each}
  <p class="sr" aria-live="polite">{live}</p>
</section>

<style>
  .ascent {
    --r: 0px; --x: 50%; --y: 50%; --top: 0px; --dx: 0px; --dy: 0px;
    position: relative; display: grid; align-items: center; min-height: calc(100dvh - var(--bar)); overflow: hidden; text-align: left;
    background: var(--art-paper); color: var(--art-text); padding: 84px clamp(20px, 3.6vw, 60px) 40px;
  }
  .ascent > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .quick { position: absolute; z-index: 3; top: 14px; right: clamp(20px, 3.6vw, 60px); display: flex; align-items: center; gap: 8px 20px; }
  .plain, .basics, .act a { color: inherit; font-weight: 600; text-underline-offset: 4px; text-decoration: underline; min-height: 44px; display: inline-flex; align-items: center; }
  .plain { background: none; border: 0; padding: 0; cursor: pointer; text-align: left; }
  .solid { min-height: 44px; padding: 0 22px; border: 0; border-radius: var(--r-pill); background: var(--art-ink); color: var(--art-cream); font-weight: 700; cursor: pointer; }
  .solid:hover { background: var(--art-plum); }
  .layers { position: relative; display: grid; align-items: center; width: min(33vw, 32rem); }
  /* Beide Fassungen des Textes liegen übereinander und teilen sich am selben Kreis wie das Bild. Der Rand lässt Platz für den Schatten der Karte. */
  .layer {
    --cx: calc(var(--x) - var(--dx) + 24px); --cy: calc(var(--y) - var(--dy) + 24px);
    grid-area: 1 / 1; align-self: stretch; display: grid; align-content: center; justify-items: start; margin: -24px; padding: 24px;
  }
  .calm { z-index: 2; }
  .calm.cut { mask: radial-gradient(circle at var(--cx) var(--cy), transparent var(--r), var(--art-ink) calc(var(--r) + 1px)); }
  .loud { clip-path: circle(var(--r) at var(--cx) var(--cy)); }
  h2 { margin: 0 0 16px; font: 400 clamp(2.4rem, 1rem + 4vw, 5.4rem)/1 var(--display); letter-spacing: -.02em; }
  .loud { color: var(--art-plum); }
  .loud h2 { font-family: 'Dela Gothic One', var(--display); font-size: clamp(2rem, .8rem + 3.2vw, 4.4rem); line-height: 1.05; }
  .layer p { margin: 0 0 20px; max-width: 27em; font-size: var(--fs-18); line-height: 1.42; }
  .layer .tip { margin: 18px 0 0; font-size: var(--fs-16); }
  .card {
    position: relative; display: flex; align-items: center; gap: 12px; width: min(24rem, 100%); padding: 8px 14px 8px 8px; text-align: left; cursor: grab; touch-action: none; user-select: none;
    border: 4px solid var(--art-cream); border-radius: var(--r-m); background: var(--card); color: var(--on-mech); rotate: -2deg; box-shadow: 0 0 0 2px var(--art-ink), 5px 6px 0 2px var(--art-ink);
    transition: rotate var(--dur-m) var(--ease);
  }
  .card:hover { rotate: 1deg; }
  .card:active { cursor: grabbing; }
  .card canvas { flex: none; width: 4.4rem; pointer-events: none; }
  .card b { display: block; font: 400 var(--fs-22)/1.15 'Dela Gothic One', var(--display); margin-bottom: 3px; }
  .card small { display: block; font-size: var(--fs-15); line-height: 1.3; }
  .act { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px; }
  /* Knopf als Steinblock: dieselben drei Seiten wie der Turm */
  .stone {
    position: relative; min-height: 52px; margin: 0 0 9px 9px; padding: 0 26px; border: 0; background: var(--art-wine); color: var(--art-cream); font-weight: 700; font-size: var(--fs-18); cursor: pointer;
    transition: translate var(--dur-s) var(--ease);
  }
  .stone::before, .stone::after { content: ''; position: absolute; background: var(--art-plum); }
  .stone::before { left: -9px; top: 0; width: 9px; height: 100%; transform: skewY(-45deg); transform-origin: 100% 0; }
  .stone::after { left: 0; top: 100%; width: 100%; height: 9px; transform: skewX(-45deg); transform-origin: 0 0; }
  .stone:hover { translate: 2px -2px; }
  .stone:active { translate: -4px 4px; }
  .basics { position: relative; z-index: 3; justify-self: start; margin-top: 14px; }
  .goal { position: absolute; z-index: 3; padding: 0; border: 0; background: none; cursor: pointer; translate: -50% -50%; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
  .goal:focus-visible { clip-path: none; outline-color: var(--art-plum); }
  .ascent :is(button, a):not(.goal):focus-visible { outline-color: var(--art-wine); outline-offset: 4px; }
  /* Dunkel: Sobald die Farbwelt offen liegt (heller Himmel), steht dort wieder dunkle Schrift; im Stich heller Fokusring */
  :global(html[data-scheme='dark']) .ascent :is(button, a):not(.goal):focus-visible { outline-color: var(--art-cream); }
  :global(html[data-scheme='dark']) .ascent:has(.calm[inert]) :is(.quick, .basics) { color: var(--art-plum); }
  :global(html[data-scheme='dark']) .ascent:has(.calm[inert]) :is(button, a):not(.goal):focus-visible { outline-color: var(--art-plum); }
  .ascent:global(.small) { align-items: start; padding: var(--top) 20px 16px; min-height: calc(100dvh - var(--bar)); }
  .ascent:global(.small) .layers { width: 100%; }
  .ascent:global(.small) h2 { margin-bottom: 8px; font-size: clamp(1.9rem, 1rem + 5vw, 3.4rem); }
  .ascent:global(.small) .loud h2 { font-size: clamp(1.7rem, .8rem + 4.4vw, 3rem); }
  .ascent:global(.small) .layer p { margin-bottom: 12px; font-size: var(--fs-16); line-height: 1.34; }
  .ascent:global(.small) .layer { align-content: start; }
  .ascent:global(.small) .tip { display: none; }
  .ascent:global(.small) .quick { left: 20px; right: 20px; top: 8px; justify-content: space-between; align-items: flex-start; }
  .ascent:global(.small) .plain { max-width: 8.5rem; line-height: 1.2; }
  .ascent:global(.small) .basics { margin-top: 6px; }
  .ascent:global(.small) .card canvas { width: 3.4rem; }
  /* Tab-Leiste (TabBar.svelte) steht am Handy unten */
  @media (max-width: 720px) { .ascent, .ascent:global(.small) { min-height: calc(100dvh - var(--bar) - 61px - env(safe-area-inset-bottom)); } }
</style>
