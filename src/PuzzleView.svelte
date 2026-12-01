<script lang="ts">
  import Board from './Board.svelte';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';
  import { CHAMPS, EVOS, HEROES, inCheck, legalActions, play, type Action, type Kind, type State } from './core/chess';
  import { PUZZLES, actionMatches, buildPuzzleState, type CardSlot } from './lib/puzzles';
  import { abilityHint, abilityPreview, gameEvents, isEvoMove, lastActionKind } from './lib/ui';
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

  let { onback }: { onback: () => void } = $props();

  const STORAGE_KEY = 's27:puzzles';
  const VALID_IDS = new Set(PUZZLES.map((p) => p.id));

  function loadSolved(): string[] {
    return readJson<string[]>(STORAGE_KEY, [], (raw) =>
      Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && VALID_IDS.has(x)) : [],
    );
  }

  let solvedIds = $state<string[]>(loadSolved());
  const initialIndex = (() => {
    const idx = PUZZLES.findIndex((p) => !solvedIds.includes(p.id));
    return idx >= 0 ? idx : 0;
  })();

  let activeIdx = $state(initialIndex);
  let s = $state<State>(buildPuzzleState(PUZZLES[initialIndex].setup));
  let stepIdx = $state(0);
  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let hoverAbil = $state<'hero' | 'champ' | null>(null);
  let showHint = $state(false);
  let feedback = $state<'idle' | 'wrong' | 'replying' | 'solved'>('idle');
  let replyTimer: ReturnType<typeof setTimeout> | undefined;

  const tr = $derived(t(prefs.lang));
  const puzzle = $derived(PUZZLES[activeIdx]);
  const isSolvedEver = $derived(solvedIds.includes(puzzle.id));
  const allSolved = $derived(solvedIds.length >= PUZZLES.length);
  const flipped = $derived(puzzle.setup.turn === 'b');

  const legal = $derived(legalActions(s));
  const canAct = $derived(feedback !== 'replying' && feedback !== 'solved');
  const fromSel = $derived(sel === null ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel));
  const heroHere = $derived(fromSel.filter((a) => a.t === 'hero'));
  const champHere = $derived(fromSel.filter((a) => a.t === 'champ'));
  const selKind = $derived(sel !== null ? s.board[sel]?.k : undefined);
  const check = $derived(!s.result && inCheck(s, s.turn));
  const lastKind = $derived(lastActionKind(s));

  const evoMoves = $derived.by(() => {
    if (sel === null) return undefined;
    const set = new Set<number>();
    for (const a of fromSel) {
      if (a.t === 'move' && isEvoMove(s, a)) set.add(a.to);
    }
    return set.size ? set : undefined;
  });

  const preview = $derived.by(() => {
    if (abil || sel === null || !hoverAbil) return null;
    const squares = abilityPreview(s, sel, hoverAbil, legal);
    return squares.length ? { kind: hoverAbil, squares } : null;
  });

  const hintMsg = $derived(canAct && sel !== null && !abil ? abilityHint(s, sel, legal, prefs.lang) : null);

  const aimText = $derived.by(() => {
    if (!abil || !selKind) return '';
    const key = `${abil}-${selKind}`;
    if (key === 'hero-n') return tr.aimHeroN;
    if (key === 'hero-b') return tr.aimHeroB;
    if (key === 'champ-k') return tr.aimChampK;
    if (key === 'champ-q') return tr.aimChampQ;
    return tr.aimDefault;
  });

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
    s = buildPuzzleState(PUZZLES[idx].setup);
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
    const nextUnsolved = PUZZLES.findIndex((p, i) => i > activeIdx && !solvedIds.includes(p.id));
    if (nextUnsolved >= 0) {
      loadPuzzle(nextUnsolved);
      return;
    }
    loadPuzzle((activeIdx + 1) % PUZZLES.length);
  }

  function markSolved(id: string) {
    if (solvedIds.includes(id)) return;
    solvedIds = [...solvedIds, id];
    writeJson(STORAGE_KEY, solvedIds);
  }

  function handleAct(a: Action) {
    if (!canAct) return;
    const step = puzzle.steps[stepIdx];
    if (!step) return;

    const accepted = step.accept.some((ok) => actionMatches(ok, a));
    if (!accepted) {
      sel = null;
      abil = null;
      hoverAbil = null;
      feedback = 'wrong';
      return;
    }

    const next = play(s, a);
    if (!next) return;
    gameEvents(s, next).forEach((e, i) => sfx(e, i * 0.08));
    s = next;
    sel = null;
    abil = null;
    hoverAbil = null;

    if (step.reply) {
      const replyAct = step.reply;
      const targetPuzzleId = puzzle.id;
      feedback = 'replying';
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => {
        if (PUZZLES[activeIdx].id !== targetPuzzleId) return;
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

    if (stepIdx + 1 < puzzle.steps.length) {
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
    if (list.length === 1 && list[0].t === 'hero' && list[0].target === undefined) {
      sel = null;
      handleAct(list[0]);
    } else {
      abil = abil === kind ? null : kind;
    }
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
      <h2>{tr.modePuzzlesTitle}</h2>
      <span class="pz-prog tnum" class:done={allSolved}>
        {puzzleProgressText(solvedIds.length, PUZZLES.length, prefs.lang)}
      </span>
    </div>
  </header>

  <nav class="strip" aria-label={tr.puzzleListAria}>
    {#each PUZZLES as p, i}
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
            <h3>{puzzle.title[prefs.lang]}</h3>
          </div>
        </div>
        <p class="prompt">{puzzle.prompt[prefs.lang]}</p>
        <p class="card-rule">{activeMeta.text}</p>
      </div>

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
          <p class="ab-hint">{hintMsg}</p>
        {:else if check && canAct}
          <p class="status-check">{tr.checkPrefix}{puzzle.setup.turn === 'w' ? tr.whiteToMove : tr.blackToMove}</p>
        {/if}
      </div>

      {#if feedback === 'wrong'}
        <p class="fb wrong" role="status">{tr.puzzleWrong}</p>
      {:else if feedback === 'solved'}
        <div class="fb ok" role="status">
          <div class="ok-head">
            <span class="ok-ic"><Icon name="check" /></span>
            <b>{tr.puzzleCompleted}</b>
          </div>
          <p>{puzzle.success[prefs.lang]}</p>
          {#if allSolved}
            <p class="all-done">{tr.puzzleAllSolved}</p>
          {/if}
          <button type="button" class="btn primary next-btn" onclick={nextPuzzle}>
            <span>{tr.puzzleNextFull}</span>
            <span class="bic"><Icon name="next" /></span>
          </button>
        </div>
      {/if}

      {#if showHint && feedback !== 'solved'}
        <div class="hint-box">
          <b>{tr.puzzleHint}</b>
          <p>{puzzle.hint[prefs.lang]}</p>
        </div>
      {/if}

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
        <button type="button" class="btn" onclick={nextPuzzle}>
          <span>{tr.puzzleNext}</span>
          <span class="bic"><Icon name="next" /></span>
        </button>
      </div>
    </aside>
  </div>
</div>

<style>
  .pz-page {
    max-width: 1360px; margin: 0 auto; padding: 12px 14px 24px;
    display: grid; gap: 12px;
  }

  .pz-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .pz-title-wrap { display: flex; align-items: baseline; gap: 10px; margin-right: auto; }
  .pz-title-wrap h2 { margin: 0; font: 600 22px/1.2 var(--display); }
  .pz-prog {
    font-size: 13px; color: var(--muted); padding: 2px 8px;
    border-radius: 99px; border: 1px solid var(--line); background: var(--panel);
  }
  .pz-prog.done { border-color: var(--evo); color: var(--evo-hi); background: rgb(217 162 58 / .12); }

  .strip {
    display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px;
    scrollbar-width: thin;
  }
  .pill {
    flex: none; display: inline-flex; align-items: center; gap: 6px;
    height: 34px; padding: 0 10px; border-radius: 6px;
    border: 1px solid var(--line); border-left-width: 3px;
    background: var(--panel); cursor: pointer; font-size: 13px; white-space: nowrap;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .pill:hover { background: var(--panel-2); }
  .pill.evo { border-left-color: var(--evo); }
  .pill.hero { border-left-color: var(--hero); }
  .pill.champ { border-left-color: var(--champ); }
  .pill.on { background: var(--panel-2); border-color: var(--ink); font-weight: 600; }
  .pill.on.evo { border-left-color: var(--evo); }
  .pill.on.hero { border-left-color: var(--hero); }
  .pill.on.champ { border-left-color: var(--champ); }
  .pill .ic { width: 12px; height: 12px; flex: none; }
  .pill.evo .ic { color: var(--evo-hi); }
  .pill.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .pill.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .chk { width: 13px; height: 13px; color: var(--evo-hi); flex: none; }

  .workspace {
    --bs: min(calc(100vw - 28px), 720px);
    display: grid; gap: 14px; justify-content: center;
    grid-template-columns: var(--bs);
  }
  .board-col { width: var(--bs); }
  .side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

  .card-box {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: 7px; border: 1px solid var(--line); border-left-width: 3px;
    background: var(--panel);
  }
  .card-box.evo { border-left-color: var(--evo); }
  .card-box.hero { border-left-color: var(--hero); }
  .card-box.champ { border-left-color: var(--champ); }

  .card-head { display: flex; gap: 11px; align-items: flex-start; }
  .card-info { display: grid; gap: 4px; min-width: 0; flex: 1; }
  .slot-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .slot-row .ic { width: 12px; height: 12px; flex: none; }
  .card-box.evo .slot-row .ic { color: var(--evo-hi); }
  .card-box.hero .slot-row .ic { color: var(--hero); --icon-rim: var(--ink); }
  .card-box.champ .slot-row .ic { color: var(--champ); --icon-rim: var(--ink); }
  .slot-name { font-weight: 600; color: var(--ink); }
  .card-sub { color: var(--muted); }
  .solved-tag {
    margin-left: auto; display: inline-flex; align-items: center; gap: 4px;
    font-size: 11.5px; font-weight: 600; color: var(--evo-hi);
  }
  .sic { width: 12px; height: 12px; display: block; }
  .card-info h3 { margin: 0; font: 600 17px/1.25 var(--display); }
  .prompt { margin: 0; font-size: 14.5px; line-height: 1.48; color: var(--ink); }
  .card-rule {
    margin: 0; padding-top: 8px; border-top: 1px solid var(--line);
    font-size: 12.5px; line-height: 1.42; color: var(--muted);
  }

  .abil { display: grid; gap: 6px; min-width: 0; }
  .aim {
    margin: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 10px; border-radius: 6px; border: 1px solid; font-size: 13.5px; line-height: 1.35;
  }
  .aim.hero { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .aim.champ { border-color: var(--champ); background: rgb(178 42 64 / .14); }
  .aim-msg { min-width: 0; }
  .txt {
    border: 0; background: none; color: var(--muted); cursor: pointer; padding: 2px 0;
    font-size: 13px; white-space: nowrap; flex: none; display: inline-flex; align-items: center; gap: 4px;
  }
  .txt:hover { color: var(--ink); }
  kbd { font: 500 11px var(--ui); border: 1px solid var(--line); border-radius: 3px; padding: 1px 4px; }

  .ab {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 8px 10px; border-radius: 6px; background: var(--panel); border: 1px solid var(--line); cursor: pointer;
    transition: background-color 120ms var(--ease);
  }
  .ab:hover { background: var(--panel-2); }
  .ab .ic { width: 14px; height: 14px; margin-top: 3px; flex: none; }
  .ab.hero { border-left: 3px solid var(--hero); } .ab.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .ab.champ { border-left: 3px solid var(--champ); } .ab.champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .tx { display: grid; gap: 1px; min-width: 0; }
  .tx b { font-weight: 600; font-size: 14.5px; line-height: 1.25; }
  .tx small { color: var(--muted); font-size: 12.5px; line-height: 1.35; }
  .ab-hint { margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.35; }
  .status-check { margin: 0; color: #f08a7a; font-size: 13.5px; font-weight: 600; }

  .fb { margin: 0; padding: 10px 12px; border-radius: 6px; font-size: 13.5px; line-height: 1.45; }
  .fb.wrong {
    border: 1px solid rgb(216 67 47 / .5); background: rgb(216 67 47 / .1); color: #f4b9b0;
  }
  .fb.ok {
    display: grid; gap: 8px;
    border: 1px solid var(--evo); background: rgb(217 162 58 / .11);
  }
  .ok-head { display: flex; align-items: center; gap: 6px; color: var(--evo-hi); font-size: 14px; }
  .ok-ic { width: 15px; height: 15px; display: block; }
  .fb.ok p { margin: 0; color: var(--ink); }
  .all-done { color: var(--evo-hi) !important; font-weight: 600; font-size: 13px; }
  .next-btn { justify-self: start; }

  .hint-box {
    display: grid; gap: 4px; padding: 10px 12px; border-radius: 6px;
    border: 1px solid var(--line); background: var(--panel-2); font-size: 13px; line-height: 1.42;
  }
  .hint-box b { font-size: 12px; text-transform: uppercase; letter-spacing: .03em; color: var(--muted); }
  .hint-box p { margin: 0; color: #e2d8c7; }

  .ctl { display: flex; gap: 6px; flex-wrap: wrap; margin-top: auto; }
  .ctl .btn { flex: 1; }

  .btn {
    height: 36px; padding: 0 11px; border-radius: 5px; border: 1px solid var(--line);
    background: var(--panel); cursor: pointer; font-size: 14px; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:hover:not(:disabled) { background: var(--panel-2); }
  .btn:disabled { opacity: .45; cursor: default; }
  .btn.on { border-color: var(--ink); background: var(--panel-2); }
  .btn.primary { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
  .btn.primary:hover:not(:disabled) { opacity: .92; background: var(--ink); }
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

  @media (max-width: 480px) {
    .pz-page { padding: 10px 10px 20px; }
    .workspace { --bs: calc(100vw - 20px); }
    .aim kbd { display: none; }
  }
</style>
