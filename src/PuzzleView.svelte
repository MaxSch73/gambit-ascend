<script lang="ts">
  import Board from './Board.svelte';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';
  import { CHAMPS, EVOS, HEROES, inCheck, legalActions, play, type Action, type Kind, type State } from './core/chess';
  import { BASICS_KEY, BASICS_TASKS, lessonStartingWith } from './lib/basics';
  import { PUZZLES, TUTORIAL_PUZZLES, buildPuzzleState, judgeStep, type CardSlot, type Puzzle } from './lib/puzzles';
  import { POOL, RUSH_LIVES, RUSH_SECONDS, dailyPuzzle, dayNumber, nextStreak, rushOrder } from './lib/rushPuzzles';
  import { abilityClick, abilityHint, gameEvents, lastActionKind, puzzleTitle, selection } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import {
    champCopy,
    evoCopy,
    heroCopy,
    pieceName,
    puzzleProgressText,
    t,
  } from './lib/i18n';
  import { play as sfx } from './lib/sound';
  import { readJson, writeJson } from './lib/storage';

  type Mode = 'all' | 'tutorial' | 'daily' | 'rush' | 'basics';
  let { onback, mode: reqMode = 'all' }: { onback: () => void; mode?: Mode } = $props();
  // ohne Grundkurs-Inhalt fällt #puzzles/basics auf die Rätselliste zurück
  // svelte-ignore state_referenced_locally
  const mode: Mode = reqMode === 'basics' && BASICS_TASKS.length === 0 ? 'all' : reqMode;

  const STORAGE_KEY = mode === 'basics' ? BASICS_KEY : 's27:puzzles';
  const VALID_IDS = new Set((mode === 'basics' ? BASICS_TASKS : PUZZLES).map((p) => p.id));

  function loadSolved(): string[] {
    return readJson<string[]>(STORAGE_KEY, [], (raw) =>
      Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && VALID_IDS.has(x)) : [],
    );
  }

  const tutorialList = TUTORIAL_PUZZLES;
  const today = dayNumber(new Date());
  // svelte-ignore state_referenced_locally
  const list: Puzzle[] =
    mode === 'basics' ? [...BASICS_TASKS] : mode === 'tutorial' ? [...tutorialList] : mode === 'daily' ? [dailyPuzzle(new Date())] : mode === 'rush' ? rushOrder(POOL) : [...PUZZLES];

  const DAILY_KEY = 's27:daily';
  const RUSH_KEY = 's27:rushBest';
  type Daily = { day: number; streak: number };
  let daily = $state<Daily | null>(
    readJson<Daily | null>(DAILY_KEY, null, (r: any) => (r && Number.isInteger(r.day) && Number.isInteger(r.streak) ? r : null)),
  );
  const dailyDone = $derived(daily?.day === today);
  const streak = $derived(daily && daily.day >= today - 1 ? daily.streak : 0);

  let rushScore = $state(0);
  let rushLives = $state(RUSH_LIVES);
  let rushEnd = $state(0);
  let rushNow = $state(Date.now());
  let rushOver = $state(false);
  let rushBest = $state(readJson<number>(RUSH_KEY, 0, (r) => (typeof r === 'number' && r >= 0 ? r : 0)));
  const rushLeft = $derived(Math.max(0, Math.ceil((rushEnd - rushNow) / 1000)));

  let solvedIds = $state<string[]>(loadSolved());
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

  function cardMeta(slot: CardSlot, kind: Kind): { name: string; sub: string; text: string } {
    if (slot === 'evo') {
      const c = evoCopy(kind, prefs.lang)!;
      const need = EVOS[kind]?.need ?? 2;
      return { name: c.name, sub: `${pieceName(kind, prefs.lang)} · ${need}`, text: c.text };
    }
    if (slot === 'hero') {
      const c = heroCopy(kind, prefs.lang)!;
      return { name: c.name, sub: `${pieceName(kind, prefs.lang)} · 1×`, text: c.text };
    }
    const c = champCopy(kind as 'k' | 'q', prefs.lang);
    const cd = CHAMPS[kind as 'k' | 'q'].cooldown;
    return { name: c.name, sub: `${pieceName(kind, prefs.lang)} · ${cd}`, text: `${c.text} ${c.cost}` };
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
    if (rushScore > rushBest) {
      rushBest = rushScore;
      writeJson(RUSH_KEY, rushBest);
    }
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
    if (mode === 'daily') {
      daily = nextStreak(daily, today);
      writeJson(DAILY_KEY, daily);
    }
    if (!VALID_IDS.has(id) || solvedIds.includes(id)) return;
    solvedIds = [...solvedIds, id];
    writeJson(STORAGE_KEY, solvedIds);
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
      />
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
      {:else if intro && mode === 'basics'}
        {@const lesson = lessonStartingWith(puzzle.id)}
        {#if lesson}
          <div class="card-box mode-box">
            <span class="slot-row"><span class="slot-name">{tr.basicsTitle}</span><span class="card-sub tnum">{tr.tutorialStep} {activeIdx + 1} / {list.length}</span></span>
            <h2>{lesson.title[prefs.lang]}</h2>
            <p class="card-rule">{lesson.intro[prefs.lang]}</p>
            <button type="button" class="btn primary next-btn" onclick={() => (intro = false)}>{tr.tutorialTry}</button>
          </div>
        {/if}
      {:else if intro}
        <div class="card-box {puzzle.slot} mode-box">
          <span class="slot-row">
            <span class="ic"><Icon name={slotIcon(puzzle.slot)} /></span>
            <span class="slot-name">{slotLabel(puzzle.slot)}</span>
            <span class="card-sub tnum">{tr.tutorialStep} {activeIdx + 1} / {list.length}</span>
          </span>
          <div class="intro-diagram"><CardDiagram slot={puzzle.slot} kind={puzzle.kind} color={puzzle.setup.turn} size={140} /></div>
          <h2>{activeMeta.name}</h2>
          <p class="card-rule">{activeMeta.text}</p>
          <button type="button" class="btn primary next-btn" onclick={() => (intro = false)}>{tr.tutorialTry}</button>
        </div>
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
        <p class="prompt">{puzzle.prompt[prefs.lang]}</p>
        <p class="card-rule">{activeMeta.text}</p>
      </div>
      {/if}

      <div class="abil">
        {#if abil}
          <p class="aim" class:hero={abil === 'hero'} class:champ={abil === 'champ'}>
            <span class="aim-msg">{aimText}</span>
            <button type="button" class="txt" onclick={() => (abil = null)}>
              {tr.cancel} <kbd>Esc</kbd>
            </button>
          </p>
        {:else if canAct && selKind && (heroHere.length || champHere.length)}
          {#if heroHere.length}
            {@const h = heroCopy(selKind, prefs.lang)!}
            <button
              type="button"
              class="ab hero"
              onclick={() => useAbility(heroHere, 'hero')}
              onmouseenter={() => (hoverAbil = 'hero')}
              onmouseleave={() => (hoverAbil = null)}
              onfocus={() => (hoverAbil = 'hero')}
              onblur={() => (hoverAbil = null)}
            >
              <span class="ic"><Icon name="diamond" /></span>
              <span class="tx"><b>{h.name}</b><small>{h.text}</small></span>
            </button>
          {/if}
          {#if champHere.length}
            {@const c = champCopy(selKind as 'k' | 'q', prefs.lang)}
            <button
              type="button"
              class="ab champ"
              onclick={() => useAbility(champHere, 'champ')}
              onmouseenter={() => (hoverAbil = 'champ')}
              onmouseleave={() => (hoverAbil = null)}
              onfocus={() => (hoverAbil = 'champ')}
              onblur={() => (hoverAbil = null)}
            >
              <span class="ic"><Icon name="crown" /></span>
              <span class="tx"><b>{c.name}</b><small>{c.text} {c.cost}</small></span>
            </button>
          {/if}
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
  .pz-prog.done { border-color: var(--evo); color: var(--evo-hi); background: rgb(217 162 58 / .12); }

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
  .pill.hero { border-color: color-mix(in srgb, var(--hero) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); }
  .pill.champ { border-color: color-mix(in srgb, var(--champ) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); }
  .pill.on { background: var(--panel-2); border-color: var(--ink); font-weight: 600; }
  .pill .ic { width: 12px; height: 12px; flex: none; }
  .pill.evo .ic { color: var(--evo-hi); }
  .pill.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .pill.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .chk { width: 13px; height: 13px; color: var(--evo-hi); flex: none; }

  .workspace {
    --bs: min(100%, 720px);
    display: grid; gap: 14px; justify-content: center;
    grid-template-columns: var(--bs);
  }
  .board-col { width: var(--bs); }
  .side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

  .card-box {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel);
  }
  .card-box.evo { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  .card-box.hero { border-color: color-mix(in srgb, var(--hero) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); }
  .card-box.champ { border-color: color-mix(in srgb, var(--champ) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); }

  .card-head { display: flex; gap: 11px; align-items: flex-start; }
  .card-info { display: grid; gap: 4px; min-width: 0; flex: 1; }
  .slot-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--fs-12); color: var(--muted); }
  .slot-row .ic { width: 12px; height: 12px; flex: none; }
  .card-box.evo .slot-row .ic { color: var(--evo-hi); }
  .card-box.hero .slot-row .ic { color: var(--hero); --icon-rim: var(--ink); }
  .card-box.champ .slot-row .ic { color: var(--champ); --icon-rim: var(--ink); }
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
  .aim {
    margin: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 10px; border-radius: var(--r-s); border: 1px solid; font-size: var(--fs-14); line-height: 1.35;
  }
  .aim.hero { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .aim.champ { border-color: var(--champ); background: rgb(178 42 64 / .14); }
  .aim-msg { min-width: 0; }
  .txt {
    border: 0; background: none; color: var(--muted); cursor: pointer; padding: 2px 0;
    font-size: var(--fs-13); white-space: nowrap; flex: none; display: inline-flex; align-items: center; gap: 4px;
  }
  .txt:hover { color: var(--ink); }
  kbd { font: 500 var(--fs-12) var(--ui); border: 1px solid var(--line); border-radius: 3px; padding: 1px 4px; }

  .ab {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 8px 10px; border-radius: var(--r-s); background: var(--panel); border: 1px solid var(--line); cursor: pointer;
    transition: background-color var(--dur-s) var(--ease);
  }
  .ab:hover { background: var(--panel-2); }
  .ab .ic { width: 14px; height: 14px; margin-top: 3px; flex: none; }
  .ab.hero { border-color: color-mix(in srgb, var(--hero) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); } .ab.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .ab.champ { border-color: color-mix(in srgb, var(--champ) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); } .ab.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .tx { display: grid; gap: 1px; min-width: 0; }
  .tx b { font-weight: 600; font-size: var(--fs-15); line-height: 1.25; }
  .tx small { color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  .ab-hint { margin: 0; color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  .status-check { margin: 0; color: var(--danger-ink); font-size: var(--fs-14); font-weight: 600; }

  .fb { margin: 0; padding: 10px 12px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.45; }
  .fb.wrong {
    border: 1px solid rgb(216 67 47 / .5); background: rgb(216 67 47 / .1); color: var(--danger-ink);
  }
  .fb.ok {
    display: grid; gap: 8px;
    border: 1px solid var(--evo); background: rgb(217 162 58 / .11);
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
      --bs: min(calc(100dvh - var(--bar) - 150px), calc(100vw - var(--side) - 56px), 900px);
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
    .aim kbd { display: none; }
    /* Chips umbrechen statt abzuschneiden; Brett randlos in voller Breite */
    .strip { flex-wrap: wrap; overflow-x: visible; padding-bottom: 0; }
    .pill { flex: 0 1 auto; min-width: 0; min-height: 30px; padding: 0 8px; }
    .pill .pn { overflow: hidden; text-overflow: ellipsis; }
    .board-col { margin-inline: -24px; width: auto; } /* main 14 px + pz-page 10 px */
    .ctl .btn { padding: 0 8px; }
    .strip { order: 1; }
  }
  @media (pointer: coarse) and (min-height: 520px) { .btn, .btn.sm { min-height: 44px; } }
</style>
