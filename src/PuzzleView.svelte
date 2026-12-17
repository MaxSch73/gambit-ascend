<script lang="ts">
  import { untrack } from 'svelte';
  import Board from './Board.svelte';
  import AbilityBar from './AbilityBar.svelte';
  import CardDiagram from './lib/CardDiagram.svelte';
  import CardText from './lib/CardText.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';
  import { evolved, inCheck, legalActions, play, type Action, type Kind, type State } from './core/chess';
  import { BASICS_TASKS, lessonStartingWith } from './lib/basics';
  import { PUZZLES, TUTORIAL_PUZZLES, buildPuzzleState, judgeStep, type CardSlot, type Puzzle } from './lib/puzzles';
  import { POOL, RUSH_LIVES, RUSH_SECONDS, dailyPuzzle, dayNumber, rushOrder } from './lib/rushPuzzles';
  import { readBasicsSolved, readDaily, readRushBest, readSolved, recordPuzzleSolved, recordRushBest, type Daily } from './lib/progress';
  import { cardInfo, deployPlan, deployTargets, type CardSlot as Slot } from './lib/cards';
  import { COACH_STEPS, cardUsed, coachPhase, coachRows, coachText } from './lib/coach';
  import { markStep } from './lib/onboarding.svelte';
  import { app } from './lib/session.svelte';
  import { abilityClick, abilityHint, gameEvents, lastActionKind, puzzleTitle, selection } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import {
    pieceName,
    puzzleProgressText,
    t,
    tapMarkedText,
  } from './lib/i18n';
  import { play as sfx } from './lib/sound';

  type Mode = 'all' | 'tutorial' | 'daily' | 'rush' | 'basics';
  let { onback, mode: reqMode = 'all' }: { onback: () => void; mode?: Mode } = $props();
  // ohne Grundkurs-Inhalt fällt #puzzles/basics auf die Rätselliste zurück
  // svelte-ignore state_referenced_locally
  const mode: Mode = reqMode === 'basics' && BASICS_TASKS.length === 0 ? 'all' : reqMode;

  const tutorialList = TUTORIAL_PUZZLES;
  const today = dayNumber(new Date());
  // svelte-ignore state_referenced_locally
  const list: Puzzle[] =
    mode === 'basics' ? [...BASICS_TASKS] : mode === 'tutorial' ? [...tutorialList] : mode === 'daily' ? [dailyPuzzle(new Date())] : mode === 'rush' ? rushOrder(POOL) : [...PUZZLES];

  let daily = $state<Daily | null>(readDaily());
  const dailyDone = $derived(daily?.day === today);
  const streak = $derived(daily && daily.day >= today - 1 ? daily.streak : 0);

  let rushScore = $state(0);
  let rushLives = $state(RUSH_LIVES);
  let rushEnd = $state(0);
  let rushNow = $state(Date.now());
  let rushOver = $state(false);
  let rushBest = $state(readRushBest());
  const rushLeft = $derived(Math.max(0, Math.ceil((rushEnd - rushNow) / 1000)));

  let solvedIds = $state<string[]>(mode === 'basics' ? readBasicsSolved() : readSolved());
  const initialIndex = (() => {
    if (mode === 'daily' || mode === 'rush') return 0;
    const idx = list.findIndex((p) => !solvedIds.includes(p.id));
    return idx >= 0 ? idx : 0;
  })();

  // Tutorial: Karte vor jeder Aufgabe erklären; Grundkurs: Erklärung vor der ersten Aufgabe jeder Lektion
  const introFor = (p: Puzzle) => mode === 'tutorial' || (mode === 'basics' && !!lessonStartingWith(p.id));
  // svelte-ignore state_referenced_locally
  let intro = $state(introFor(list[initialIndex]));
  let activeIdx = $state(initialIndex);
  let s = $state<State>(buildPuzzleState(list[initialIndex].setup));
  let stepIdx = $state(0);
  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let hoverAbil = $state<'hero' | 'champ' | null>(null);
  let showHint = $state(false);
  let feedback = $state<'idle' | 'wrong' | 'replying' | 'solved'>('idle');
  /** Eigene, angenommene Aktionen dieser Aufgabe (Kartenkurs: ist die Karte schon benutzt?). */
  let mine = $state<Action[]>([]);
  let deployMark = $state<{ slot: 'hero' | 'champ'; squares: number[]; kind: Kind } | null>(null);
  let spot = $state<{ slot: Slot; squares: number[] } | null>(null);
  let replyTimer: ReturnType<typeof setTimeout> | undefined;

  const tr = $derived(t(prefs.lang));
  const puzzle = $derived(list[activeIdx]);
  const isSolvedEver = $derived(solvedIds.includes(puzzle.id));
  const solvedInList = $derived(list.filter((p) => solvedIds.includes(p.id)).length);
  const allSolved = $derived(solvedInList >= list.length);
  const flipped = $derived(puzzle.setup.turn === 'b');

  const legal = $derived(legalActions(s));
  const canAct = $derived(feedback !== 'replying' && feedback !== 'solved' && !intro && !rushOver && !(mode === 'rush' && (rushEnd === 0 || feedback === 'wrong')));
  // Auswahl, Evolutionsfelder, Vorschau und Zieltext: gemeinsam mit der Partie (selection in src/lib/ui.ts)
  const pick = $derived(selection(s, legal, sel, abil, hoverAbil));
  const { heroHere, champHere, selKind, evoMoves, preview } = $derived(pick);
  const check = $derived(!s.result && inCheck(s, s.turn));
  const lastKind = $derived(lastActionKind(s));

  const hintMsg = $derived(canAct && sel !== null && !abil ? abilityHint(s, sel, legal, prefs.lang) : null);

  const aimText = $derived(pick.aim ? tr[pick.aim] : '');
  // Motiv erst nach dem Lösen zeigen (Titel „Karte: Motiv“)
  const shownTitle = $derived(puzzleTitle(puzzle.title[prefs.lang], mode, isSolvedEver || feedback === 'solved'));

  const slotIcon = (slot: CardSlot): IconName =>
    slot === 'evo' ? 'chevron' : slot === 'hero' ? 'diamond' : 'crown';

  const slotLabel = (slot: CardSlot): string =>
    slot === 'evo' ? tr.slotEvo : slot === 'hero' ? tr.slotHero : tr.slotChamp;

  function cardMeta(slot: CardSlot, kind: Kind): { name: string; sub: string; gist: string; text: string } {
    const info = cardInfo(slot, kind, prefs.lang);
    return { name: info.name, sub: info.shortMeta, gist: info.gist, text: info.cost ? `${info.text} ${info.cost}` : info.text };
  }

  $effect(() => {
    void sel;
    void abil;
    hoverAbil = null;
  });

  $effect(() => {
    if (sel !== null && feedback === 'wrong') feedback = 'idle';
  });

  $effect(() => () => clearTimeout(replyTimer));

  function loadPuzzle(idx: number) {
    clearTimeout(replyTimer);
    activeIdx = idx;
    s = buildPuzzleState(list[idx].setup);
    intro = introFor(list[idx]);
    stepIdx = 0;
    sel = null;
    abil = null;
    hoverAbil = null;
    showHint = false;
    feedback = 'idle';
    mine = [];
    deployMark = null;
    spot = null;
  }

  function resetCurrent() {
    loadPuzzle(activeIdx);
  }

  function nextPuzzle() {
    if (mode === 'rush') {
      loadPuzzle((activeIdx + 1) % list.length);
      return;
    }
    const nextUnsolved = list.findIndex((p, i) => i > activeIdx && !solvedIds.includes(p.id));
    if (nextUnsolved >= 0) {
      loadPuzzle(nextUnsolved);
      return;
    }
    loadPuzzle((activeIdx + 1) % list.length);
  }

  function startRush() {
    rushScore = 0;
    rushLives = RUSH_LIVES;
    rushOver = false;
    rushNow = Date.now();
    rushEnd = rushNow + RUSH_SECONDS * 1000;
    loadPuzzle((activeIdx + 1) % list.length);
  }

  function endRush() {
    rushOver = true;
    rushBest = recordRushBest(rushScore);
  }

  $effect(() => {
    if (mode !== 'rush' || rushEnd === 0 || rushOver) return;
    const iv = setInterval(() => {
      rushNow = Date.now();
      if (rushNow >= rushEnd) endRush();
    }, 250);
    return () => clearInterval(iv);
  });

  function markSolved(id: string) {
    if (mode === 'rush') {
      rushScore += 1;
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => !rushOver && nextPuzzle(), 450);
      return;
    }
    const res = recordPuzzleSolved(mode, id, {
      campaignDone: app.campaignDone,
      onSolvedCount: (n) => (app.puzzleSolved = n),
      onTutorialDone: () => markStep('tutorial'),
    });
    solvedIds = res.solved;
    daily = res.daily;
  }

  function handleAct(a: Action) {
    if (!canAct) return;
    const r = judgeStep(puzzle, stepIdx, s, a);
    if (r.kind === 'wrong') {
      sel = null;
      abil = null;
      hoverAbil = null;
      feedback = 'wrong';
      if (mode === 'rush') {
        rushLives -= 1;
        if (rushLives <= 0) endRush();
        else {
          clearTimeout(replyTimer);
          replyTimer = setTimeout(nextPuzzle, 450);
        }
      }
      return;
    }

    const next = r.after;
    mine = [...mine, a];
    gameEvents(s, next).forEach((e, i) => sfx(e, i * 0.08));
    s = next;
    sel = null;
    abil = null;
    hoverAbil = null;

    if (r.kind === 'reply') {
      const replyAct = r.reply;
      const targetPuzzleId = puzzle.id;
      feedback = 'replying';
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => {
        if (list[activeIdx].id !== targetPuzzleId) return;
        const after = play(s, replyAct);
        if (after) {
          gameEvents(s, after).forEach((e, i) => sfx(e, i * 0.08));
          s = after;
        }
        stepIdx += 1;
        feedback = 'idle';
      }, 320);
      return;
    }

    if (r.kind === 'next') {
      stepIdx += 1;
      feedback = 'idle';
    } else {
      feedback = 'solved';
      markSolved(puzzle.id);
      if (!next.result) sfx('evo', 0.1);
    }
  }

  function useAbility(list: Action[], kind: 'hero' | 'champ') {
    hoverAbil = null;
    const r = abilityClick(list, kind, abil);
    if ('act' in r) { sel = null; handleAct(r.act); } else abil = r.abil;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && abil) {
      abil = null;
    }
  }

  const activeMeta = $derived(cardMeta(puzzle.slot, puzzle.kind));

  // ---------- Fähigkeiten unter dem Brett (wie in der Partie) ----------
  const side = $derived(puzzle.setup.turn);
  $effect(() => { void s; deployMark = null; });
  // Nach „Einsetzen“ mit mehreren Figuren: Antippen einer markierten Figur startet die Fähigkeit gleich mit
  $effect(() => {
    if (sel === null) return;
    const m = untrack(() => deployMark);
    deployMark = null;
    if (!m || !m.squares.includes(sel)) return;
    const from = sel;
    const acts = untrack(() => legal).filter((x) => x.t === m.slot && x.from === from);
    // Held ohne Ziel nicht sofort auslösen: nur wählen, erst der Knopf „Einsetzen“ spielt ihn
    if (acts.length && !('act' in abilityClick(acts, m.slot, null))) untrack(() => useAbility(acts, m.slot));
  });
  function deploy(slot: 'hero' | 'champ') {
    abil = null;
    if (!canAct) return;
    const plan = deployPlan(s, side, slot, legal);
    if (!plan) return;
    if ('mark' in plan) { sel = null; deployMark = { slot, squares: plan.mark, kind: plan.kind }; return; }
    sel = plan.from;
    if (!('act' in abilityClick(plan.acts, slot, null))) useAbility(plan.acts, slot); // Held ohne Ziel: erst der zweite Klick spielt ihn
  }

  // ---------- Kartenkurs: Schritt-Anleitung (src/lib/coach.ts) ----------
  const coachOn = $derived(mode === 'tutorial' && !intro && !puzzle.generic);
  const cardPiece = $derived(pieceName(puzzle.kind, prefs.lang));
  /** Figuren, mit denen die Karte jetzt geht: Evolution nur entwickelte, Held/Champion nur mit möglicher Aktion. */
  const cardSquares = $derived.by(() => {
    if (puzzle.slot === 'evo') return s.board.flatMap((p, i) => (p && p.c === side && p.k === puzzle.kind && evolved(s, p) ? [i] : []));
    return deployTargets(s, side, puzzle.slot, legal)?.squares ?? [];
  });
  const phase = $derived(coachPhase(puzzle.slot, {
    selIsCardPiece: sel !== null && cardSquares.includes(sel),
    aiming: abil !== null,
    used: cardUsed(puzzle.slot, mine, stepIdx > 0),
  }));
  const coach = $derived(coachRows(puzzle.slot, phase, feedback === 'solved'));
  // Am Anfang die richtige Figur auf dem Brett hervorheben, bis sie gewählt ist
  const boardSpot = $derived(spot ?? deployMark ?? (coachOn && canAct && phase === 0 && cardSquares.length ? { slot: puzzle.slot, squares: cardSquares } : null));
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="pz-page">
  <header class="pz-top">
    <button type="button" class="btn back-btn" onclick={onback}>
      <span class="bic"><Icon name="prev" /></span>
      <span>{tr.back}</span>
    </button>
    <div class="pz-title-wrap">
      <h1>{mode === 'basics' ? tr.basicsTitle : mode === 'tutorial' ? tr.tutorialTitle : mode === 'daily' ? tr.dailyTitle : mode === 'rush' ? tr.rushTitle : tr.modePuzzlesTitle}</h1>
      {#if mode === 'daily'}
        <span class="pz-prog tnum" class:done={dailyDone}>{tr.dailyStreak} {streak}</span>
      {:else if mode === 'rush'}
        <span class="pz-prog tnum">{tr.rushBest} {rushBest}</span>
      {:else}
        <span class="pz-prog tnum" class:done={allSolved}>
          {puzzleProgressText(solvedInList, list.length, prefs.lang)}
        </span>
      {/if}
    </div>
  </header>

  {#if mode === 'rush'}
    <div class="rush-bar tnum" role="status">
      <span class="rush-time" class:low={rushEnd > 0 && rushLeft <= 20}>{Math.floor(rushLeft / 60)}:{String(rushLeft % 60).padStart(2, '0')}</span>
      <span class="rush-score">{tr.rushScore} <b>{rushScore}</b></span>
      <span class="rush-lives" aria-label="{rushLives} / {RUSH_LIVES}">
        {#each Array(RUSH_LIVES) as _, i}<i class:lost={i >= rushLives}></i>{/each}
      </span>
    </div>
  {/if}

  {#if mode === 'all' || mode === 'tutorial'}
  <nav class="strip" aria-label={tr.puzzleListAria}>
    {#each list as p, i}
      {@const solved = solvedIds.includes(p.id)}
      {@const meta = cardMeta(p.slot, p.kind)}
      <button
        type="button"
        class="pill {p.slot}"
        class:on={i === activeIdx}
        class:solved
        aria-current={i === activeIdx ? 'step' : undefined}
        onclick={() => loadPuzzle(i)}
      >
        <span class="ic"><Icon name={slotIcon(p.slot)} /></span>
        <span class="pn">{meta.name}</span>
        {#if solved}
          <span class="chk" aria-label={tr.puzzleSolved}><Icon name="check" /></span>
        {/if}
      </button>
    {/each}
  </nav>
  {/if}

  <div class="workspace">
    <div class="board-col">
      <Board
        {s}
        legal={canAct ? legal : []}
        {canAct}
        {flipped}
        bind:sel
        bind:abil
        onact={handleAct}
        {evoMoves}
        {preview}
        {lastKind}
        spot={boardSpot}
      />
      {#if intro && (mode === 'tutorial' || mode === 'basics')}
        <!-- Einführung groß und mittig über dem Brett, nicht klein in der Seitenspalte -->
        <div class="intro-ov">
          {#if mode === 'basics'}
            {@const lesson = lessonStartingWith(puzzle.id)}
            {#if lesson}
              <div class="intro-card" role="dialog" aria-modal="false" aria-labelledby="intro-h">
                <span class="intro-step tnum">{tr.basicsTitle} · {tr.tutorialStep} {activeIdx + 1} / {list.length}</span>
                <h2 id="intro-h">{lesson.title[prefs.lang]}</h2>
                <p class="intro-text">{lesson.intro[prefs.lang]}</p>
                <button type="button" class="btn primary big" onclick={() => (intro = false)}>{tr.tutorialTry} <span class="bic"><Icon name="next" /></span></button>
              </div>
            {/if}
          {:else}
            <div class="intro-card {puzzle.slot}" role="dialog" aria-modal="false" aria-labelledby="intro-h">
              <span class="intro-step tnum">{tr.tutorialOf.replace('{n}', String(activeIdx + 1)).replace('{total}', String(list.length))}</span>
              <div class="intro-prog" aria-hidden="true">{#each list as p, i}<i class:d={solvedIds.includes(p.id)} class:c={i === activeIdx}></i>{/each}</div>
              <div class="intro-diagram"><CardDiagram slot={puzzle.slot} kind={puzzle.kind} color={puzzle.setup.turn} size={132} /></div>
              <h2 id="intro-h">{activeMeta.name}</h2>
              <p class="intro-sub"><span class="ic"><Icon name={slotIcon(puzzle.slot)} /></span>{slotLabel(puzzle.slot)} · {cardPiece}</p>
              <p class="intro-text"><CardText card={activeMeta} /></p>
              <button type="button" class="btn primary big" onclick={() => (intro = false)}>{tr.tutorialTry} <span class="bic"><Icon name="next" /></span></button>
            </div>
          {/if}
        </div>
      {/if}
      {#if !intro && !(mode === 'rush' && (rushEnd === 0 || rushOver))}
        <div class="abar">
          <AbilityBar
            {s}
            c={side}
            name={side === 'w' ? tr.white : tr.black}
            {legal}
            {canAct}
            {abil}
            heroHere={canAct && heroHere.length > 0}
            champHere={canAct && champHere.length > 0}
            {aimText}
            onuse={deploy}
            onhere={(slot) => useAbility(slot === 'hero' ? heroHere : champHere, slot)}
            oncancel={() => (abil = null)}
            onspot={(x) => (spot = x)}
            onhover={(x) => (hoverAbil = x)}
          />
        </div>
      {/if}
    </div>

    <aside class="side">
      {#if mode === 'rush' && (rushEnd === 0 || rushOver)}
        <div class="card-box mode-box">
          <h2>{rushOver ? tr.rushOver : tr.rushTitle}</h2>
          {#if rushOver}
            <p class="big-num tnum">{rushScore}</p>
            <p class="prompt">{rushScore >= rushBest && rushScore > 0 ? tr.rushNewBest : `${tr.rushBest} ${rushBest}`}</p>
          {:else}
            <p class="prompt">{tr.rushDesc}</p>
          {/if}
          <button type="button" class="btn primary next-btn" onclick={startRush}>{rushOver ? tr.rushAgain : tr.rushStart}</button>
        </div>
      {:else if intro && (mode === 'tutorial' || mode === 'basics')}
        <!-- Einführung liegt über dem Brett -->
      {:else if puzzle.generic}
        <div class="card-box">
          <h2>{shownTitle}</h2>
          <p class="prompt">{puzzle.prompt[prefs.lang]}</p>
        </div>
      {:else}
      <div class="card-box {puzzle.slot}">
        <div class="card-head">
          <CardDiagram slot={puzzle.slot} kind={puzzle.kind} color={puzzle.setup.turn} size={52} />
          <div class="card-info">
            <div class="slot-row">
              <span class="ic"><Icon name={slotIcon(puzzle.slot)} /></span>
              <span class="slot-name">{slotLabel(puzzle.slot)}</span>
              <span class="card-sub tnum">{activeMeta.sub}</span>
              {#if isSolvedEver}
                <span class="solved-tag">
                  <span class="sic"><Icon name="check" /></span>
                  {tr.puzzleSolved}
                </span>
              {/if}
            </div>
            <h2>{shownTitle}</h2>
          </div>
        </div>
        {#if coachOn}<span class="task-lbl">{tr.coachTask}</span>{/if}
        <p class="prompt" class:big={coachOn}>{puzzle.prompt[prefs.lang]}</p>
        {#if coachOn}
          <div class="coach">
            <span class="task-lbl">{tr.coachTitle}</span>
            <ol>
              {#each COACH_STEPS[puzzle.slot] as key, i}
                {@const r = coach.rows[i]}
                <li class:done={r.done} class:active={r.active} aria-current={r.active ? 'step' : undefined}>
                  <span class="num" aria-hidden="true">{#if r.done}<Icon name="check" />{:else}{i + 1}{/if}</span>
                  <span>{coachText(tr[key], activeMeta.name, cardPiece)}</span>
                </li>
              {/each}
            </ol>
            {#if coach.finishing}<p class="coach-fin" role="status">{tr.coachFinish}</p>{/if}
          </div>
        {/if}
        <p class="card-rule"><CardText card={activeMeta} /></p>
      </div>
      {/if}

      <div class="abil">
        {#if deployMark}
          <p class="ab-hint" role="status">{tapMarkedText(deployMark.kind, prefs.lang)}</p>
        {:else if hintMsg}
          <p class="ab-hint" role="status">{hintMsg}</p>
        {:else if check && canAct}
          <p class="status-check">{tr.checkPrefix}{puzzle.setup.turn === 'w' ? tr.whiteToMove : tr.blackToMove}</p>
        {/if}
      </div>

      {#if mode === 'daily' && dailyDone && feedback !== 'solved'}
        <p class="fb ok" role="status">{tr.dailyDone}</p>
      {/if}
      <!-- Dauerhafte Live-Region: frisch eingefügte role=status-Knoten sagen viele Screenreader nicht an -->
      <div class="fb-live" aria-live="polite">
      {#if feedback === 'wrong'}
        <p class="fb wrong">{tr.puzzleWrong}</p>
      {:else if feedback === 'solved'}
        <div class="fb ok">
          <div class="ok-head">
            <span class="ok-ic"><Icon name="check" /></span>
            <b>{tr.puzzleCompleted}</b>
          </div>
          <p>{puzzle.success[prefs.lang]}</p>
          {#if mode === 'daily'}
            <p class="all-done">{tr.dailyStreak} {streak}. {tr.dailyComeBack}</p>
          {:else if allSolved && mode !== 'rush'}
            <p class="all-done">{mode === 'basics' ? tr.basicsDone : mode === 'tutorial' ? tr.tutorialDone : tr.puzzleAllSolved}</p>
          {/if}
          {#if mode !== 'daily' && mode !== 'rush'}
          <button type="button" class="btn primary next-btn" onclick={nextPuzzle}>
            <span>{tr.puzzleNextFull}</span>
            <span class="bic"><Icon name="next" /></span>
          </button>
          {/if}
        </div>
      {/if}
      </div>

      <div aria-live="polite">
        {#if showHint && feedback !== 'solved'}
          <div class="hint-box">
            <b>{tr.puzzleHint}</b>
            <p>{puzzle.hint[prefs.lang]}</p>
          </div>
        {/if}
      </div>

      {#if mode !== 'rush'}
      <div class="ctl">
        <button
          type="button"
          class="btn"
          class:on={showHint}
          aria-pressed={showHint}
          disabled={feedback === 'solved'}
          onclick={() => (showHint = !showHint)}
        >
          <span class="bic"><Icon name="info" /></span>
          <span>{tr.puzzleHint}</span>
        </button>
        <button type="button" class="btn" onclick={resetCurrent}>{tr.puzzleReset}</button>
        {#if mode === 'all' || mode === 'tutorial' || mode === 'basics'}
        <button type="button" class="btn" onclick={nextPuzzle}>
          <span>{tr.puzzleNext}</span>
          <span class="bic"><Icon name="next" /></span>
        </button>
        {/if}
      </div>
      {/if}
    </aside>
  </div>
</div>

<style>
  .rush-bar { display: flex; align-items: center; gap: 18px; font-size: var(--fs-15); }
  .rush-time { font: 400 var(--fs-26)/1 var(--display); min-width: 3.2em; }
  .rush-time.low { color: var(--danger-ink); }
  .rush-score b { font-size: var(--fs-18); }
  .rush-lives { display: inline-flex; gap: 6px; }
  .rush-lives i { width: 12px; height: 12px; border-radius: 50%; background: var(--evo); }
  .rush-lives i.lost { background: var(--line); }
  .mode-box { display: grid; gap: 10px; justify-items: start; }
  .mode-box h2 { margin: 0; }
  .intro-diagram { justify-self: center; padding: 6px 0; }
  .big-num { margin: 0; font: 400 3rem/1 var(--display); }
  .pz-page {
    max-width: 1360px; margin: 0 auto; padding: 12px 14px 24px;
    display: grid; gap: 12px;
  }

  .pz-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  /* Kopf wie .page > h1 (app.css): große Anzeigeschrift, Fortschritt als Zusatz daneben */
  .pz-title-wrap { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin-right: auto; }
  .pz-title-wrap h1 { margin: 0; font: 400 clamp(1.75rem, 3vw, 2.5rem)/1.1 var(--display); }
  .pz-prog {
    font-size: var(--fs-13); color: var(--muted); padding: 2px 8px; white-space: nowrap;
    border-radius: var(--r-pill); border: 1px solid var(--line); background: var(--panel);
  }
  .pz-prog.done { border-color: var(--evo); color: var(--evo-hi); background: rgb(var(--evo-rgb) / .12); }

  .strip {
    display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px;
    scrollbar-width: thin;
  }
  .pill {
    flex: none; display: inline-flex; align-items: center; gap: 6px;
    min-height: 34px; padding: 0 10px; border-radius: var(--r-s);
    border: 1px solid var(--line);
    background: var(--panel); cursor: pointer; font-size: var(--fs-13); white-space: nowrap;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .pill:hover { background: var(--panel-2); }
  .pill.evo { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  .pill.hero { border-color: color-mix(in srgb, var(--hero-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); }
  .pill.champ { border-color: color-mix(in srgb, var(--champ-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); }
  .pill.on { background: var(--panel-2); border-color: var(--ink); font-weight: 600; }
  .pill .ic { width: 12px; height: 12px; flex: none; }
  .pill.evo .ic { color: var(--evo-hi); }
  .pill.hero .ic { color: var(--hero-hi); }
  .pill.champ .ic { color: var(--champ-hi); }
  .chk { width: 13px; height: 13px; color: var(--evo-hi); flex: none; }

  .workspace {
    --bs: min(100%, 720px);
    display: grid; gap: 14px; justify-content: center;
    grid-template-columns: var(--bs);
  }
  .board-col { width: var(--bs); position: relative; display: grid; gap: 8px; align-content: start; }
  .abar { min-width: 0; }

  /* Einführung einer Karte: groß über dem Brett */
  .intro-ov {
    position: absolute; inset: 0 0 auto 0; aspect-ratio: 1; display: grid; place-items: center; padding: 16px; box-sizing: border-box; z-index: 5;
    background: rgb(var(--black-rgb) / .55); backdrop-filter: blur(3px); border-radius: var(--r-s); overflow: auto;
  }
  .intro-card {
    --c: var(--line); --hi: var(--ink);
    width: min(440px, 100%); box-sizing: border-box; display: grid; gap: 10px; justify-items: center; text-align: center;
    padding: 22px 24px 24px; border-radius: var(--r-l); background: var(--panel); border: 2px solid var(--c);
    box-shadow: 0 18px 48px rgb(var(--black-rgb) / .5); animation: intro-in var(--dur-l) var(--ease) both;
  }
  .intro-card.evo { --c: var(--evo); --hi: var(--evo-hi); }
  .intro-card.hero { --c: var(--hero); --hi: var(--hero-hi); }
  .intro-card.champ { --c: var(--champ); --hi: var(--champ-hi); }
  @keyframes intro-in { from { opacity: 0; transform: translateY(10px) scale(.98); } }
  :global(.no-motion) .intro-card { animation: none; }
  @media (prefers-reduced-motion: reduce) { .intro-card { animation: none; } }
  .intro-step { font-size: var(--fs-13); color: var(--muted); font-weight: 600; letter-spacing: .02em; }
  .intro-prog { display: flex; gap: 4px; width: 100%; max-width: 260px; }
  .intro-prog i { flex: 1; height: 5px; border-radius: var(--r-pill); background: var(--line); }
  .intro-prog i.d { background: color-mix(in srgb, var(--hi) 55%, var(--line)); }
  .intro-prog i.c { background: var(--hi); }
  .intro-diagram { padding: 4px 0; }
  .intro-card h2 { margin: 0; font: 400 var(--fs-26)/1.15 var(--display); }
  .intro-sub { margin: -4px 0 0; display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-14); font-weight: 600; color: var(--hi); }
  .intro-sub .ic { width: 13px; height: 13px; }
  .intro-text { margin: 0; font-size: var(--fs-16); line-height: 1.5; color: var(--ink-2); max-width: 36ch; }
  .btn.big { min-height: 48px; padding: 0 26px; font-size: var(--fs-16); margin-top: 4px; }

  /* Kartenkurs: Aufgabe und Schritte */
  .task-lbl { font: 700 var(--fs-12) var(--ui); letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  .prompt.big { font-size: var(--fs-16); line-height: 1.5; }
  .coach { display: grid; gap: 8px; padding: 10px 12px; border-radius: var(--r-m); background: rgb(var(--black-rgb) / .18); border: 1px solid var(--line); }
  .coach ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .coach li { display: flex; gap: 10px; align-items: flex-start; font-size: var(--fs-14); line-height: 1.42; color: var(--muted); transition: color var(--dur-s) var(--ease); }
  .coach li.active { color: var(--ink); font-weight: 600; }
  .coach li.done { color: var(--muted); }
  .num {
    flex: none; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; box-sizing: border-box;
    border: 1.5px solid var(--line); font: 700 var(--fs-12) var(--ui); color: var(--muted);
  }
  .num :global(svg) { width: 13px; height: 13px; }
  .coach li.active .num { border-color: var(--evo-hi); background: var(--evo); color: var(--on-evo); }
  .card-box.hero .coach li.active .num { border-color: var(--hero-hi); background: var(--hero); color: var(--on-mech); }
  .card-box.champ .coach li.active .num { border-color: var(--champ-hi); background: var(--champ); color: var(--on-mech); }
  .coach li.done .num { border-color: var(--ok); background: var(--ok); color: var(--on-ok); }
  .coach-fin { margin: 0; font-size: var(--fs-14); font-weight: 600; color: var(--ok); }
  .side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

  .card-box {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel);
  }
  .card-box.evo { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  .card-box.hero { border-color: color-mix(in srgb, var(--hero-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); }
  .card-box.champ { border-color: color-mix(in srgb, var(--champ-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); }

  .card-head { display: flex; gap: 11px; align-items: flex-start; }
  .card-info { display: grid; gap: 4px; min-width: 0; flex: 1; }
  .slot-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--fs-12); color: var(--muted); }
  .slot-row .ic { width: 12px; height: 12px; flex: none; }
  .card-box.evo .slot-row .ic { color: var(--evo-hi); }
  .card-box.hero .slot-row .ic { color: var(--hero-hi); }
  .card-box.champ .slot-row .ic { color: var(--champ-hi); }
  .slot-name { font-weight: 600; color: var(--ink); }
  .card-sub { color: var(--muted); }
  .solved-tag {
    margin-left: auto; display: inline-flex; align-items: center; gap: 4px;
    font-size: var(--fs-12); font-weight: 600; color: var(--evo-hi);
  }
  .sic { width: 12px; height: 12px; display: block; }
  .card-info h2 { margin: 0; font: 400 var(--fs-18)/1.25 var(--display); }
  .prompt { margin: 0; font-size: var(--fs-15); line-height: 1.48; color: var(--ink); }
  .card-rule {
    margin: 0; padding-top: 8px; border-top: 1px solid var(--line);
    font-size: var(--fs-13); line-height: 1.42; color: var(--muted);
  }

  .abil { display: grid; gap: 6px; min-width: 0; }
  .ab-hint { margin: 0; color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  .status-check { margin: 0; color: var(--danger-ink); font-size: var(--fs-14); font-weight: 600; }

  .fb { margin: 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.45; }
  .fb.wrong {
    border: 1px solid rgb(var(--danger-rgb) / .5); background: rgb(var(--danger-rgb) / .1); color: var(--danger-ink);
  }
  .fb.ok {
    display: grid; gap: 8px;
    border: 1px solid var(--evo); background: rgb(var(--evo-rgb) / .11);
  }
  .ok-head { display: flex; align-items: center; gap: 6px; color: var(--evo-hi); font-size: var(--fs-14); }
  .ok-ic { width: 15px; height: 15px; display: block; }
  .fb.ok p { margin: 0; color: var(--ink); }
  .all-done { color: var(--evo-hi) !important; font-weight: 600; font-size: var(--fs-13); }
  .next-btn { justify-self: start; }

  .hint-box {
    display: grid; gap: 4px; padding: 10px 12px; border-radius: var(--r-s);
    border: 1px solid var(--line); background: var(--panel-2); font-size: var(--fs-13); line-height: 1.42;
  }
  .hint-box b { font-size: var(--fs-12); text-transform: uppercase; letter-spacing: .03em; color: var(--muted); }
  .hint-box p { margin: 0; color: var(--ink-2); }

  .ctl { display: flex; gap: 6px; flex-wrap: wrap; margin-top: auto; }
  .ctl .btn { flex: 1; }

  /* Gleiche Familie wie .btn-ghost.btn-sm und .btn-primary (app.css), nur flacher für die enge Seitenspalte; auf Touch 44 px */
  .btn {
    min-height: 36px; padding: 0 14px; border-radius: var(--r-pill); border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); cursor: pointer; font-size: var(--fs-14); font-weight: 600; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:hover:not(:disabled) { background: var(--panel-2); }
  .btn:disabled { opacity: .45; cursor: default; }
  .btn.on { border-color: var(--ink); background: var(--panel-2); }
  .btn.primary { background: var(--evo); color: var(--on-evo); border-color: var(--evo); font-weight: 700; box-shadow: 0 3px 0 var(--evo-edge); }
  .btn.primary:hover:not(:disabled) { background: var(--evo); }
  .bic { width: 14px; height: 14px; display: block; flex: none; }

  @media (min-width: 780px) {
    .workspace {
      --side: clamp(300px, 36vw, 370px);
      --bs: min(calc(100dvh - var(--bar) - 214px), calc(100vw - var(--side) - 56px), 900px); /* darunter die Fähigkeiten-Leiste */
      grid-template-columns: var(--bs) var(--side);
      gap: 18px;
      align-items: start;
    }
    /* Rätselleiste bleibt einzeilig (scrollt), damit die Brett-Höhe stimmt */
  }

  /* Einspaltig: Aktionsreihe direkt unter dem Brett, darunter die Karteninfo */
  @media (max-width: 779px) {
    .ctl { order: -1; margin-top: 0; }
  }

  @media (max-width: 480px) {
    .pz-page { padding: 10px 10px 20px; }
    .workspace { --bs: 100%; }
    /* Chips umbrechen statt abzuschneiden; Brett randlos in voller Breite */
    .strip { flex-wrap: wrap; overflow-x: visible; padding-bottom: 0; }
    .pill { flex: 0 1 auto; min-width: 0; min-height: 30px; padding: 0 8px; }
    .pill .pn { overflow: hidden; text-overflow: ellipsis; }
    .board-col { margin-inline: -24px; width: auto; } /* main 14 px + pz-page 10 px */
    .abar { padding-inline: 10px; }
    .ctl .btn { padding: 0 8px; }
    .strip { order: 1; }
  }
  @media (pointer: coarse) and (min-height: 520px) { .btn, .btn.sm { min-height: 44px; } }
</style>
