<script lang="ts">
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import Board from './Board.svelte';
  import AbilityBar from './AbilityBar.svelte';
  import CardDiagram from './lib/CardDiagram.svelte';
  import CardText from './lib/CardText.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';
  import CourseDone from './lib/CourseDone.svelte';
  import RewardNote from './lib/RewardNote.svelte';
  import type { AchId } from './lib/achievements';
  import { evolved, inCheck, legalActions, play, type Action, type Kind, type State } from './core/chess';
  import { BASICS_TASKS, lessonOf } from './lib/basics';
  import { PUZZLES, TUTORIAL_PUZZLES, buildPuzzleState, demoAction, judgeStep, taskMarks, type CardSlot, type LocalizedText, type Puzzle } from './lib/puzzles';
  import { POOL, RUSH_LIVES, RUSH_SECONDS, dailyPuzzle, dayNumber, rushOrder } from './lib/rushPuzzles';
  import { nextTask, readBasicsSolved, readDaily, readRushBest, readSolved, recordPuzzleSolved, recordRushBest, type Daily } from './lib/progress';
  import { cardInfo, deployPlan, deployTargets, type CardSlot as Slot } from './lib/cards';
  import { coachSteps, cardUsed, coachPhase, coachRows, coachText } from './lib/coach';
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
  /** Erfolge aus dem letzten Tagesrätsel oder Rush, für die Meldung der Belohnung. */
  let freshAch = $state<AchId[]>([]);
  const rushLeft = $derived(Math.max(0, Math.ceil((rushEnd - rushNow) / 1000)));

  let solvedIds = $state<string[]>(mode === 'basics' ? readBasicsSolved() : readSolved());
  const initialIndex = (() => {
    if (mode === 'daily' || mode === 'rush') return 0;
    const idx = list.findIndex((p) => !solvedIds.includes(p.id));
    return idx >= 0 ? idx : 0;
  })();

  const isCourse = mode === 'basics' || mode === 'tutorial';
  // Fertiger Kurs öffnet auf dem Abschluss, nicht bei Aufgabe 1
  // svelte-ignore state_referenced_locally
  let finished = $state(isCourse && list.every((p) => solvedIds.includes(p.id)));
  let replay = $state(false);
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
  /** Grund des letzten Fehlzugs (falls an der Aufgabe hinterlegt) und das Feld, das dabei rot blinkt. */
  let wrongWhy = $state<LocalizedText | null>(null);
  let flashSq = $state<number | null>(null);
  let rejected = $state<{ from: number; to: number } | null>(null);
  let replyTimer: ReturnType<typeof setTimeout> | undefined;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  /** Einspaltig oder Handy quer; dieselben Bedingungen wie in den Media-Queries unten. */
  const narrow = new MediaQuery('(max-width: 779px), (orientation: landscape) and (max-height: 519px)');
  const compact = $derived(narrow.current);
  const rushIdle = $derived(mode === 'rush' && (rushEnd === 0 || rushOver));
  const tr = $derived(t(prefs.lang));
  const puzzle = $derived(list[activeIdx]);
  const isSolvedEver = $derived(solvedIds.includes(puzzle.id));
  const solvedInList = $derived(list.filter((p) => solvedIds.includes(p.id)).length);
  const allSolved = $derived(solvedInList >= list.length);
  const lesson = $derived(mode === 'basics' ? lessonOf(puzzle.id) : undefined);
  const flipped = $derived(puzzle.setup.turn === 'b');

  const legal = $derived(legalActions(s));
  const canAct = $derived(feedback !== 'replying' && feedback !== 'solved' && !rushOver && !(mode === 'rush' && (rushEnd === 0 || feedback === 'wrong')));
  // Auswahl, Evolutionsfelder, Vorschau und Zieltext: gemeinsam mit der Partie (selection in src/lib/ui.ts)
  const pick = $derived(selection(s, legal, sel, abil, hoverAbil));
  const { heroHere, champHere, selKind, evoMoves, preview } = $derived(pick);
  const check = $derived(!s.result && inCheck(s, s.turn));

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

  /** Namen in der Liste: Karten mit mehreren Rätseln werden durchgezählt („Veteran 2“). */
  const pillNames = $derived.by(() => {
    const names = list.map((p) => cardMeta(p.slot, p.kind).name);
    return names.map((n, i) => (names.indexOf(n) === names.lastIndexOf(n) ? n : `${n} ${names.slice(0, i + 1).filter((x) => x === n).length}`));
  });

  $effect(() => {
    void sel;
    void abil;
    hoverAbil = null;
  });

  $effect(() => {
    if (sel !== null && feedback === 'wrong') feedback = 'idle';
  });

  $effect(() => () => { clearTimeout(replyTimer); clearTimeout(flashTimer); });

  function loadPuzzle(idx: number) {
    clearTimeout(replyTimer);
    activeIdx = idx;
    finished = false;
    wrongWhy = null;
    flashSq = null;
    rejected = null;
    s = buildPuzzleState(list[idx].setup);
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
    const nxt = nextTask(list.map((p) => p.id), solvedIds, activeIdx, !isCourse ? 'loop' : replay ? 'replay' : 'course');
    if (nxt === 'done') finished = true;
    else loadPuzzle(nxt);
  }

  function restartCourse() {
    replay = true;
    loadPuzzle(0);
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
    ({ best: rushBest, freshAch } = recordRushBest(rushScore));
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
    });
    solvedIds = res.solved;
    daily = res.daily;
    freshAch = res.freshAch;
  }

  function handleAct(a: Action) {
    if (!canAct) return;
    const r = judgeStep(puzzle, stepIdx, s, a);
    if (r.kind === 'wrong') {
      sel = null;
      abil = null;
      hoverAbil = null;
      feedback = 'wrong';
      wrongWhy = r.why ?? null;
      rejected = a.t === 'move' || a.t === 'champ' ? { from: a.from, to: a.to } : a.t === 'hero' ? { from: a.from, to: a.target ?? a.from } : null;
      flashSq = a.t === 'move' || a.t === 'champ' ? a.to : a.t === 'hero' ? (a.target ?? a.from) : null;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (flashSq = null), 700);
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
  const coachOn = $derived(mode === 'tutorial' && !puzzle.generic);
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
  /** Gemeinte Figur und Zielfelder aus der Musterlösung: in den Kursen immer, in Rätseln erst mit geöffnetem Hinweis (sonst wäre die Lösung verraten). */
  const marks = $derived(mode !== 'rush' && (feedback === 'idle' || feedback === 'wrong') && (mode === 'basics' || mode === 'tutorial' || showHint) ? taskMarks(puzzle, stepIdx) : null);
  // ---------- Kartenkurs: Geisterzug führt die Fähigkeit vor ----------
  /** watch: Ausgangsstellung, result: Ergebnis des Geisterzugs, you: Vorführung vorbei. */
  let demo = $state<'watch' | 'result' | 'you' | null>(null);
  let demoRuns = $state(0);
  /** Nur Anzeige: die Aufgabe (`s`, `stepIdx`, …) bleibt während der Vorführung unberührt. */
  const demoAfter = $derived(coachOn ? play(buildPuzzleState(puzzle.setup), demoAction(puzzle)) : null);
  const demoId = $derived(coachOn ? buildPuzzleState(puzzle.setup).board[demoAction(puzzle).from]?.id ?? null : null);
  const shown = $derived(demo === 'result' && demoAfter ? demoAfter : s);
  const lastKind = $derived(lastActionKind(shown));
  $effect(() => {
    void puzzle.id;
    void demoRuns;
    if (!coachOn || !untrack(() => demoAfter)) { demo = null; return; }
    demo = 'watch';
    const t1 = setTimeout(() => (demo = 'result'), 500);
    const t2 = setTimeout(() => (demo = 'you'), 2200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  });
  function demoAgain() {
    loadPuzzle(activeIdx);
    demoRuns += 1;
  }
  const demoBusy = $derived(demo === 'watch' || demo === 'result');
  const boardSpot = $derived(spot ?? deployMark ?? (coachOn && canAct && phase === 0 && cardSquares.length ? { slot: puzzle.slot, squares: cardSquares } : null));
</script>

<svelte:window onkeydown={onWindowKey} />

{#snippet rushBox()}
  <div class="card-box mode-box">
    <h2>{!rushOver ? tr.rushTitle : rushLives <= 0 ? tr.rushNoLives : tr.rushOver}</h2>
    {#if rushOver}
      <p class="big-num tnum">{rushScore}</p>
      <p class="prompt">{rushScore >= rushBest && rushScore > 0 ? tr.rushNewBest : `${tr.rushBest} ${rushBest}`}</p>
      <RewardNote ach={freshAch} />
    {:else}
      <p class="prompt">{tr.rushDesc}</p>
    {/if}
    <button type="button" class="btn primary next-btn" onclick={startRush}>{rushOver ? tr.rushAgain : tr.rushStart}</button>
  </div>
{/snippet}

{#snippet feedbackBox()}
  <!-- Dauerhafte Live-Region: frisch eingefügte role=status-Knoten sagen viele Screenreader nicht an -->
  <div class="fb-live" aria-live="polite">
  {#if feedback === 'wrong' && mode !== 'rush'}
    <p class="fb wrong">{#if wrongWhy}<b>{tr.puzzleWrongWhy}</b> {wrongWhy[prefs.lang]}{:else}{tr.puzzleWrong}{/if}</p>
  {:else if feedback === 'solved'}
    <div class="fb ok">
      <div class="ok-head">
        <span class="ok-ic"><Icon name="check" /></span>
        <b>{tr.puzzleCompleted}</b>
      </div>
      <p>{puzzle.success[prefs.lang]}</p>
      {#if mode === 'daily'}
        <p class="all-done">{tr.dailyStreak} {streak}. {tr.dailyComeBack}</p>
        <RewardNote ach={freshAch} />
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
{/snippet}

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
    {#if mode === 'rush'}
      <div class="rush-bar tnum" role="status">
        <span class="rush-time" class:low={rushEnd > 0 && rushLeft <= 20}>{Math.floor(rushLeft / 60)}:{String(rushLeft % 60).padStart(2, '0')}</span>
        <span class="rush-score">{tr.rushScore} <b>{rushScore}</b></span>
        <span class="rush-lives" role="img" aria-label="{rushLives} / {RUSH_LIVES}">
          {#each Array(RUSH_LIVES) as _, i}<i class:lost={i >= rushLives}></i>{/each}
        </span>
      </div>
    {/if}
  </header>

  {#if mode === 'all' || mode === 'tutorial'}
  <nav class="strip" aria-label={tr.puzzleListAria}>
    {#each list as p, i}
      {@const solved = solvedIds.includes(p.id)}
      <button
        type="button"
        class="pill {p.slot}"
        class:on={i === activeIdx}
        class:solved
        aria-current={i === activeIdx ? 'step' : undefined}
        onclick={() => loadPuzzle(i)}
      >
        <span class="ic"><Icon name={slotIcon(p.slot)} /></span>
        <span class="pn">{pillNames[i]}</span>
        {#if solved}
          <span class="chk" aria-label={tr.puzzleSolved}><Icon name="check" /></span>
        {/if}
      </button>
    {/each}
  </nav>
  {/if}

  {#if finished}
    <CourseDone
      title={mode === 'basics' ? tr.courseDoneBasics : tr.courseDoneTutorial}
      count={tr.courseDoneCount.replace('{n}', String(solvedInList)).replace('{total}', String(list.length))}
      onagain={restartCourse}
    />
  {:else}
  <div class="workspace">
    <div class="board-col">
      <!-- Schmal oder niedrig: Rush-Start und Rückmeldung stehen am Brett, sonst lägen sie unter dem Bildschirmrand -->
      {#if compact && rushIdle}{@render rushBox()}{/if}
      {#if compact && mode !== 'rush'}{@render feedbackBox()}{/if}
      {#if mode !== 'rush' && !(compact && (feedback === 'wrong' || feedback === 'solved'))}<h2 class="task-big">{puzzle.prompt[prefs.lang]}</h2>{/if}
      <Board
        s={shown}
        legal={canAct && !demoBusy ? legal : []}
        canAct={canAct && !demoBusy}
        ghost={demo === 'result' ? demoId : null}
        {flipped}
        bind:sel
        bind:abil
        onact={handleAct}
        {evoMoves}
        {preview}
        {lastKind}
        spot={boardSpot}
        flash={flashSq}
        {rejected}
        task={marks}
      />
      {#if !(mode === 'rush' && (rushEnd === 0 || rushOver))}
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
      {#if rushIdle}
        {#if !compact}{@render rushBox()}{/if}
      {:else if puzzle.generic}
        <div class="card-box">
          {#if lesson}
            <h2>{lesson.title[prefs.lang]}</h2>
            <p class="card-rule">{lesson.intro[prefs.lang]}</p>
          {/if}
          <h3 class="task-lbl">{shownTitle}</h3>
          {#if mode === 'rush'}<p class="prompt">{puzzle.prompt[prefs.lang]}</p>{/if}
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
        {#if mode === 'rush'}<p class="prompt">{puzzle.prompt[prefs.lang]}</p>{/if}
        {#if coachOn}
          <div class="coach">
            <span class="task-lbl">{tr.coachTitle}</span>
            <ol>
              {#each coachSteps(puzzle.slot, puzzle.kind) as key, i}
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
      {#if coachOn}
        <div class="demo" role="status">
          <span class="demo-msg">{demoBusy ? tr.demoWatch : demo === 'you' ? tr.demoYou : ''}</span>
          <button type="button" class="btn" disabled={demoBusy} onclick={demoAgain}>{tr.demoAgain}</button>
        </div>
      {/if}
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
      {#if !compact || mode === 'rush'}{@render feedbackBox()}{/if}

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
  {/if}
</div>

<style>
  .rush-bar { display: flex; align-items: center; gap: 18px; flex-basis: 100%; font-size: var(--fs-15); }
  .rush-time { font: 400 var(--fs-26)/1 var(--display); min-width: 3.2em; }
  .rush-time.low { color: var(--danger-ink); }
  .rush-score b { font-size: var(--fs-18); }
  .rush-lives { display: inline-flex; gap: 6px; }
  .rush-lives i { width: 12px; height: 12px; border-radius: 50%; background: var(--go-ink); }
  .rush-lives i.lost { background: var(--line); }
  .mode-box { display: grid; gap: 10px; justify-items: start; }
  .mode-box h2 { margin: 0; }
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
  .pz-prog.done { border-color: var(--card-evo); color: var(--evo-ink); background: color-mix(in srgb, var(--card-evo) 12%, transparent); }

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
  .pill.evo { border-color: var(--card-evo); background-image: linear-gradient(color-mix(in srgb, var(--card-evo) 12%, transparent), color-mix(in srgb, var(--card-evo) 12%, transparent)); }
  .pill.hero { border-color: var(--card-hero); background-image: linear-gradient(color-mix(in srgb, var(--card-hero) 12%, transparent), color-mix(in srgb, var(--card-hero) 12%, transparent)); }
  .pill.champ { border-color: var(--card-champ); background-image: linear-gradient(color-mix(in srgb, var(--card-champ) 12%, transparent), color-mix(in srgb, var(--card-champ) 12%, transparent)); }
  .pill.on { background: var(--pick); border-color: var(--ink); font-weight: 600; }
  .pill.on .ic { color: var(--ink); }
  .pill .ic { width: 12px; height: 12px; flex: none; }
  .pill.evo .ic { color: var(--evo-ink); }
  .pill.hero .ic { color: var(--hero-ink); }
  .pill.champ .ic { color: var(--champ-ink); }
  .chk { width: 13px; height: 13px; color: var(--evo-ink); flex: none; }

  .workspace {
    --bs: min(100%, 720px);
    display: grid; gap: 14px; justify-content: center;
    grid-template-columns: var(--bs);
  }
  .board-col { width: var(--bs); position: relative; display: grid; gap: 8px; align-content: start; }
  /* Leere Live-Region nimmt keine Zeile ein, bleibt aber im Baum */
  .board-col .fb-live:not(:has(*)) { position: absolute; }
  .abar { min-width: 0; }


  /* Kartenkurs: Aufgabe und Schritte */
  .task-lbl { font: 700 var(--fs-12) var(--ui); letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  .demo { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 36px; }
  .demo-msg { font-size: var(--fs-16); font-weight: 600; color: var(--evo-ink); }
  /* Aufgabe groß direkt über dem Brett */
  .task-big { margin: 0; font: 400 var(--fs-22)/1.25 var(--display); color: var(--ink); text-wrap: balance; }
  .coach { display: grid; gap: 8px; padding: 10px 12px; border-radius: var(--r-m); background: var(--panel); border: 1px solid var(--line); }
  .coach ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .coach li { display: flex; gap: 10px; align-items: flex-start; font-size: var(--fs-16); line-height: 1.4; color: var(--muted); transition: color var(--dur-s) var(--ease); }
  .coach li.active { color: var(--ink); font-weight: 600; }
  .coach li.done { color: var(--muted); }
  .num {
    flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; box-sizing: border-box;
    border: 1.5px solid var(--line); font: 700 var(--fs-14) var(--ui); color: var(--muted);
  }
  .num :global(svg) { width: 13px; height: 13px; }
  .coach li.active .num { border-color: var(--evo-ink); background: var(--go); color: var(--on-go); }
  .card-box.hero .coach li.active .num { border-color: var(--hero-ink); background: var(--card-hero); color: var(--on-ink); }
  .card-box.champ .coach li.active .num { border-color: var(--champ-ink); background: var(--card-champ); color: var(--on-ink); }
  .coach li.done .num { border-color: var(--ok); background: var(--ok); color: var(--on-ok); }
  .coach-fin { margin: 0; font-size: var(--fs-14); font-weight: 600; color: var(--ok); }
  .side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

  .card-box {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel);
  }
  .card-box.evo { border-color: var(--card-evo); background-image: linear-gradient(color-mix(in srgb, var(--card-evo) 12%, transparent), color-mix(in srgb, var(--card-evo) 12%, transparent)); }
  .card-box.hero { border-color: var(--card-hero); background-image: linear-gradient(color-mix(in srgb, var(--card-hero) 12%, transparent), color-mix(in srgb, var(--card-hero) 12%, transparent)); }
  .card-box.champ { border-color: var(--card-champ); background-image: linear-gradient(color-mix(in srgb, var(--card-champ) 12%, transparent), color-mix(in srgb, var(--card-champ) 12%, transparent)); }

  .card-head { display: flex; gap: 11px; align-items: flex-start; }
  .card-info { display: grid; gap: 4px; min-width: 0; flex: 1; }
  .slot-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--fs-12); color: var(--muted); }
  .slot-row .ic { width: 12px; height: 12px; flex: none; }
  .card-box.evo .slot-row .ic { color: var(--evo-ink); }
  .card-box.hero .slot-row .ic { color: var(--hero-ink); }
  .card-box.champ .slot-row .ic { color: var(--champ-ink); }
  .slot-name { font-weight: 600; color: var(--ink); }
  .card-sub { color: var(--muted); }
  .solved-tag {
    margin-left: auto; display: inline-flex; align-items: center; gap: 4px;
    font-size: var(--fs-12); font-weight: 600; color: var(--evo-ink);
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
  .fb.wrong { font-size: var(--fs-16); line-height: 1.5; padding: 12px 14px;
    border: 1px solid rgb(var(--danger-rgb) / .5); background: rgb(var(--danger-rgb) / .1); color: var(--danger-ink);
  }
  .fb.ok {
    display: grid; gap: 8px;
    border: 1px solid var(--card-evo); background: color-mix(in srgb, var(--card-evo) 11%, transparent);
  }
  .ok-head { display: flex; align-items: center; gap: 6px; color: var(--evo-ink); font-size: var(--fs-14); }
  .ok-ic { width: 15px; height: 15px; display: block; }
  .fb.ok p { margin: 0; color: var(--ink); }
  .all-done { color: var(--evo-ink) !important; font-weight: 600; font-size: var(--fs-13); }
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
    min-height: 36px; padding: 0 14px; border-radius: var(--r-s); border: 1.5px solid var(--ink);
    background: var(--panel); color: var(--ink); cursor: pointer; font-size: var(--fs-14); font-weight: 600; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:hover:not(:disabled, .on) { background: var(--panel-2); }
  .btn:disabled { opacity: .45; cursor: default; }
  .btn.on { background: var(--pick); }
  .btn.primary { background: var(--go); color: var(--on-go); border: 0; border-radius: 0; margin: 0 0 6px 6px; font-weight: 700; box-shadow: var(--block); }
  .btn.primary:hover:not(:disabled) { background: var(--go); transform: translate(1px, -1px); }
  .btn.primary:active:not(:disabled) { transform: translate(-3px, 3px); }
  .bic { width: 14px; height: 14px; display: block; flex: none; }

  @media (min-width: 780px) {
    .workspace {
      --side: clamp(300px, 36vw, 370px);
      --bs: min(calc(100dvh - var(--bar) - 300px), calc(100vw - var(--side) - 56px), 900px); /* darunter die Fähigkeiten-Leiste */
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
    /* Kopf einzeilig und Aufgabe klein, damit das Brett ganz über der Tab-Leiste steht */
    .pz-page { padding: 0 10px 20px; margin-top: -8px; gap: 8px; }
    .pz-top { gap: 8px; }
    .pz-top .back-btn { position: relative; width: 44px; padding: 0; }
    .back-btn span:not(.bic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .pz-title-wrap h1 { font-size: var(--fs-22); }
    .task-big { font-size: var(--fs-15); }
    .board-col .fb.wrong { font-size: var(--fs-14); line-height: 1.4; padding-block: 8px; }
    .workspace { --bs: 100%; }
    /* Chips umbrechen statt abzuschneiden; Brett randlos in voller Breite */
    .strip { flex-wrap: wrap; overflow-x: visible; padding-bottom: 0; }
    .pill { flex: 0 1 auto; min-width: 0; min-height: 30px; padding: 0 8px; }
    .pill .pn { overflow: hidden; text-overflow: ellipsis; }
    .board-col { margin-inline: -24px; width: auto; } /* main 14 px + pz-page 10 px */
    .abar { padding-inline: 10px; }
    .task-big, .board-col .fb-live { padding-inline: 14px; }
    .board-col .mode-box { margin-inline: 14px; }
    .ctl .btn { padding: 0 8px; }
    .strip { order: 1; }
  }
  /* Handy quer: Brett nach der Fensterhöhe, Aufgabe, Rückmeldung und Karte rechts daneben */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 519px) {
    .pz-page { margin-top: -16px; padding-block: 8px; gap: 8px; }
    .rush-bar { flex-basis: auto; }
    .strip { order: 1; }
    .workspace {
      --bs: max(260px, calc(100dvh - var(--bar) - 72px));
      grid-template-columns: var(--bs) minmax(0, 420px);
      grid-template-rows: repeat(4, auto) 1fr;
      gap: 8px 16px;
      align-items: start;
    }
    .board-col { display: contents; }
    .board-col > :global(*) { grid-column: 2; }
    .board-col > :global(.board) { grid-column: 1; grid-row: 1 / -1; width: var(--bs); }
    .side { grid-column: 2; }
  }
  /* Kleines Handy quer (mit Tab-Leiste, die hier weicht: TabBar.svelte, oder sehr niedrig): auch der Kopf steht rechts neben dem Brett */
  @media (min-width: 640px) and (max-width: 720px) and (orientation: landscape) and (max-height: 519px),
         (min-width: 640px) and (orientation: landscape) and (max-height: 389px) {
    .pz-page:has(> .workspace), .pz-page > .workspace { --bs: max(260px, calc(100dvh - var(--bar) - 16px)); }
    .pz-page:has(> .workspace) {
      grid-template-columns: var(--bs) minmax(0, 420px);
      grid-template-rows: repeat(5, auto) 1fr;
      justify-content: center; align-items: start; column-gap: 16px;
    }
    .pz-page > .workspace { display: contents; }
    .pz-page:has(> .workspace) > .pz-top { grid-column: 2; }
    .pz-page > .strip { grid-column: 1 / -1; }
    /* Schmale Spalte: Zurück nur als Symbol, sonst schiebt der umbrechende Kopf den Rush-Start aus dem Bild */
    .pz-top { gap: 8px; }
    .pz-top .back-btn { position: relative; width: 44px; padding: 0; }
    .back-btn span:not(.bic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .pz-title-wrap { flex: 1; min-width: 0; }
    .pz-title-wrap h1 { font-size: var(--fs-22); }
    .task-big { font-size: var(--fs-18); }
  }
  @media (pointer: coarse) { .btn, .btn.sm, .strip .pill { min-height: 44px; } }
  /* Große Schrift: Spalte und Rush-Leiste brechen um */
  .board-col { grid-template-columns: minmax(0, 1fr); }
  .rush-bar { flex-wrap: wrap; }
</style>
