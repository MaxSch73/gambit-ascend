<script lang="ts">
  import { CHAMPS, CHAMP_FIRST_PLY, EVOS, HEROES, type Color, type Kind } from './core/chess';
  import {
    canDraftBan,
    canDraftPick,
    draftProgress,
    isCardBanned,
    type DraftSlot,
    type DraftState,
  } from './lib/modes';
  import { prefs } from './lib/prefs.svelte';
  import {
    champCopy,
    champMetaText,
    draftRemainingPicksText,
    draftStepOfText,
    draftStepSentence,
    evoCopy,
    evoMetaText,
    heroCopy,
    heroMetaText,
    pieceName,
    slotChampRuleText,
    t,
  } from './lib/i18n';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';

  let {
    draft,
    myColor,
    names,
    onban,
    onpick,
  }: {
    draft: DraftState;
    myColor: Color | null;
    names: Record<Color, string>;
    onban: (slot: DraftSlot, kind: Kind) => void;
    onpick: (slot: DraftSlot, kind: Kind | null) => void;
  } = $props();

  type Opt = { k: Kind; name: string; meta: string; text: string; cost?: string };

  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  const tr = $derived(t(prefs.lang));
  const progress = $derived(draftProgress(draft));
  const isMyTurn = $derived(progress.actor !== null && (myColor === null || progress.actor === myColor));
  const diagramColor = $derived<Color>(myColor ?? progress.actor ?? 'w');

  let tab = $state<DraftSlot>('evo');

  const slots = $derived<{ id: DraftSlot; title: string; icon: IconName; rule: string; opts: Opt[] }[]>([
    {
      id: 'evo',
      title: tr.slotEvo,
      icon: 'chevron',
      rule: tr.slotEvoRule,
      opts: Object.entries(EVOS).map(([k, e]) => {
        const kind = k as Kind;
        const copy = evoCopy(kind, prefs.lang)!;
        return {
          k: kind,
          name: copy.name,
          meta: evoMetaText(pieceName(kind, prefs.lang), e!.need, prefs.lang),
          text: copy.text,
        };
      }),
    },
    {
      id: 'hero',
      title: tr.slotHero,
      icon: 'diamond',
      rule: tr.slotHeroRule,
      opts: Object.keys(HEROES).map((k) => {
        const kind = k as Kind;
        const copy = heroCopy(kind, prefs.lang)!;
        return {
          k: kind,
          name: copy.name,
          meta: heroMetaText(pieceName(kind, prefs.lang)),
          text: copy.text,
        };
      }),
    },
    {
      id: 'champ',
      title: tr.slotChamp,
      icon: 'crown',
      rule: slotChampRuleText(firstMove, prefs.lang),
      opts: (Object.entries(CHAMPS) as ['k' | 'q', { cooldown: number }][]).map(([k, c]) => {
        const copy = champCopy(k, prefs.lang);
        return {
          k,
          name: copy.name,
          meta: champMetaText(pieceName(k, prefs.lang), c.cooldown, prefs.lang),
          text: copy.text,
          cost: copy.cost,
        };
      }),
    },
  ]);

  const slotIcon = (slot: DraftSlot): IconName =>
    slot === 'evo' ? 'chevron' : slot === 'hero' ? 'diamond' : 'crown';

  function cardName(slot: DraftSlot, kind: Kind): string {
    if (slot === 'evo') return evoCopy(kind, prefs.lang)?.name ?? kind;
    if (slot === 'hero') return heroCopy(kind, prefs.lang)?.name ?? kind;
    return champCopy(kind as 'k' | 'q', prefs.lang).name;
  }

  function hasPieceConflict(slot: DraftSlot, kind: Kind): boolean {
    if (progress.phase !== 'pick' || !progress.actor) return false;
    const own = draft.loadouts[progress.actor];
    if (slot === 'evo' && own.hero === kind) return true;
    if (slot === 'hero' && own.evo === kind) return true;
    return false;
  }

  function isSlotFilledForActor(slot: DraftSlot): boolean {
    if (progress.phase !== 'pick' || !progress.actor) return false;
    return draft.picked[progress.actor][slot];
  }

  function canSelectCard(slot: DraftSlot, kind: Kind): boolean {
    if (!isMyTurn) return false;
    if (progress.phase === 'ban') return canDraftBan(draft, slot, kind);
    if (progress.phase === 'pick') return canDraftPick(draft, slot, kind);
    return false;
  }

  function handleCardClick(slot: DraftSlot, kind: Kind) {
    if (!canSelectCard(slot, kind)) return;
    if (progress.phase === 'ban') onban(slot, kind);
    else if (progress.phase === 'pick') onpick(slot, kind);
  }

  function handleEmptyClick(slot: DraftSlot) {
    if (!isMyTurn || progress.phase !== 'pick' || !canDraftPick(draft, slot, null)) return;
    onpick(slot, null);
  }

  const phaseLabel = $derived(
    progress.phase === 'ban'
      ? tr.draftPhaseBan
      : progress.phase === 'pick'
        ? tr.draftPhasePick
        : tr.draftPhaseDone,
  );

  const promptText = $derived.by(() => {
    if (progress.phase === 'done') return tr.draftPhaseDone;
    return draftStepSentence(progress.phase, names[progress.actor!], prefs.lang);
  });

  const stepCounter = $derived(
    progress.phase === 'done'
      ? draftStepOfText(progress.total, progress.total)
      : draftStepOfText(progress.step + 1, progress.total),
  );
</script>

<div class="draft-wrap">
  <section class="draft" aria-label={tr.draftBoardAria}>
    <header class="head">
      <div class="head-top">
        <div class="phase-row">
          <span class="phase-badge" class:ban={progress.phase === 'ban'} class:done={progress.phase === 'done'}>
            {phaseLabel}
          </span>
          <span class="step tnum">{stepCounter}</span>
          {#if progress.phase === 'pick' && progress.remainingForActor > 0}
            <span class="rem tnum">{draftRemainingPicksText(progress.remainingForActor, prefs.lang)}</span>
          {/if}
        </div>
        <div class="turn-line">
          {#if progress.actor}
            <span class="disc" class:w={progress.actor === 'w'} class:b={progress.actor === 'b'} aria-hidden="true"></span>
          {/if}
          <span class="prompt">{promptText}</span>
        </div>
      </div>
    </header>

    <div class="summary" aria-label={tr.formatDraft}>
      {#each (['w', 'b'] as const) as side}
        {@const acting = progress.actor === side}
        <div class="side-card" class:acting>
          <div class="side-head">
            <span class="disc" class:w={side === 'w'} class:b={side === 'b'} aria-hidden="true"></span>
            <span class="side-name">{names[side]}</span>
            {#if names[side] !== (side === 'w' ? tr.white : tr.black)}
              <span class="side-col">{side === 'w' ? tr.white : tr.black}</span>
            {/if}
          </div>
          <div class="side-slots">
            {#each (['evo', 'hero', 'champ'] as const) as sl}
              {@const picked = draft.picked[side][sl]}
              {@const kind = draft.loadouts[side][sl]}
              <span class="slot-pill {sl}" class:filled={picked && kind !== null} class:skipped={picked && kind === null}>
                <span class="ic"><Icon name={slotIcon(sl)} /></span>
                <span class="sv">
                  {#if !picked}
                    <span class="sr">{tr.emptySlot}</span>
                  {:else if kind === null}
                    {tr.emptySlot}
                  {:else}
                    {cardName(sl, kind)}
                  {/if}
                </span>
              </span>
            {/each}
          </div>
        </div>
      {/each}
    </div>

    <div class="tabs" role="tablist" aria-label={tr.draftBoardAria}>
      {#each slots as sl}
        {@const actorKind = progress.actor ? draft.loadouts[progress.actor][sl.id] : null}
        {@const actorFilled = progress.actor ? draft.picked[progress.actor][sl.id] : false}
        <button
          type="button"
          class="tab {sl.id}"
          role="tab"
          aria-selected={tab === sl.id}
          class:on={tab === sl.id}
          onclick={() => (tab = sl.id)}
        >
          <span class="ic"><Icon name={sl.icon} /></span>
          <span class="tt">{sl.title}</span>
          <span class="cv">
            {#if actorFilled}
              {actorKind ? cardName(sl.id, actorKind) : tr.emptySlot}
            {:else}
              <span class="sr">{tr.emptySlot}</span>
            {/if}
          </span>
        </button>
      {/each}
    </div>

    <div class="cols">
      {#each slots as sl}
        {@const slotFilled = isSlotFilledForActor(sl.id)}
        {@const canEmpty = isMyTurn && progress.phase === 'pick' && canDraftPick(draft, sl.id, null)}
        <section class="col {sl.id}" class:show={tab === sl.id} aria-label={sl.title}>
          <header class="col-head">
            <span class="ic"><Icon name={sl.icon} /></span>
            <h2>{sl.title}</h2>
            {#if slotFilled}
              <span class="slot-done">{tr.draftSlotLocked}</span>
            {/if}
          </header>
          <p class="rule">{sl.rule}</p>

          <div class="opts">
            {#each sl.opts as o}
              {@const banned = isCardBanned(draft, sl.id, o.k)}
              {@const conflict = !banned && !slotFilled && hasPieceConflict(sl.id, o.k)}
              {@const pickedW = draft.loadouts.w[sl.id] === o.k}
              {@const pickedB = draft.loadouts.b[sl.id] === o.k}
              {@const pickedByActor = progress.actor !== null && draft.loadouts[progress.actor][sl.id] === o.k}
              {@const enabled = canSelectCard(sl.id, o.k)}
              <button
                type="button"
                class="opt"
                class:banned
                class:conflict
                class:picked={pickedByActor}
                class:ban-mode={enabled && progress.phase === 'ban'}
                disabled={!enabled}
                title={conflict ? tr.evoHeroConflict : undefined}
                onclick={() => handleCardClick(sl.id, o.k)}
              >
                <span class="diag-wrap">
                  <CardDiagram slot={sl.id} kind={o.k} color={diagramColor} size={50} />
                </span>
                <span class="body">
                  <span class="top">
                    <b class="name">{o.name}</b>
                    <span class="meta tnum">{o.meta}</span>
                    {#if banned}
                      <span class="tag tag-ban">{tr.draftBannedBadge}</span>
                    {:else if conflict}
                      <span class="tag tag-lock">{tr.oneCardPerPiece}</span>
                    {:else if pickedW || pickedB}
                      <span class="owners" aria-label={tr.draftChosenBadge}>
                        {#if pickedW}<span class="pip w" title={names.w}></span>{/if}
                        {#if pickedB}<span class="pip b" title={names.b}></span>{/if}
                      </span>
                    {/if}
                  </span>
                  <span class="text">{o.text}</span>
                  {#if o.cost}<span class="cost"><b>{tr.drawback}</b> {o.cost}</span>{/if}
                </span>
              </button>
            {/each}

            {#if progress.phase === 'pick'}
              <button
                type="button"
                class="opt empty"
                class:picked={progress.actor !== null && draft.picked[progress.actor][sl.id] && draft.loadouts[progress.actor][sl.id] === null}
                disabled={!canEmpty}
                onclick={() => handleEmptyClick(sl.id)}
              >
                <span class="body"><b>{tr.leaveEmpty}</b></span>
              </button>
            {/if}
          </div>
        </section>
      {/each}
    </div>
  </section>
</div>

<style>
  .draft-wrap { container-type: inline-size; }
  .draft { display: grid; gap: 14px; padding-bottom: 12px; }

  .head {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: var(--r-s); border: 1px solid var(--line); background: var(--panel);
  }
  .head-top { display: grid; gap: 5px; }
  .phase-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .phase-badge {
    font-size: var(--fs-12); font-weight: 600; letter-spacing: .02em; text-transform: uppercase;
    padding: 2px 8px; border-radius: var(--r-xs); border: 1px solid var(--evo);
    background: rgb(var(--evo-rgb) / .14); color: var(--evo-hi);
  }
  .phase-badge.ban {
    border-color: var(--danger); background: rgb(var(--danger-rgb) / .14); color: var(--danger-ink);
  }
  .phase-badge.done {
    border-color: var(--muted); background: var(--panel-2); color: var(--ink);
  }
  .step { color: var(--muted); font-size: var(--fs-13); }
  .rem {
    font-size: var(--fs-12); font-weight: 600; padding: 1px 7px; border-radius: var(--r-pill);
    background: var(--panel-2); border: 1px solid var(--line); color: var(--ink);
  }

  .turn-line { display: flex; align-items: baseline; gap: 7px; font-size: var(--fs-15); line-height: 1.35; }
  .prompt { color: var(--ink-2); }

  .disc {
    width: 11px; height: 11px; border-radius: 50%; flex: none; display: inline-block;
  }
  .disc.w { background: var(--ink); box-shadow: inset 0 0 0 1px rgb(var(--black-rgb) / .35); }
  .disc.b { background: rgb(var(--shade-rgb)); box-shadow: inset 0 0 0 1.5px rgb(var(--stone-rgb)); }


  .summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .side-card {
    display: grid; gap: 7px; padding: 9px 11px; border-radius: var(--r-s);
    border: 1px solid var(--line); background: var(--panel);
    transition: border-color var(--dur-s) var(--ease);
  }
  .side-card.acting { border-color: var(--evo); background: rgb(var(--evo-rgb) / .06); }
  .side-head { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .side-name { font-weight: 600; font-size: var(--fs-14); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .side-col { margin-left: auto; font-size: var(--fs-12); color: var(--muted); flex: none; }
  .side-slots { display: flex; flex-wrap: wrap; gap: 5px; }
  .slot-pill {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 3px 7px; border-radius: var(--r-xs); font-size: var(--fs-12);
    border: 1px solid var(--line); background: var(--table); color: var(--muted);
    max-width: 100%;
  }
  .slot-pill .ic { width: 11px; height: 11px; flex: none; }
  .slot-pill .sv { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .slot-pill.filled { color: var(--ink); }
  .slot-pill:not(.filled):not(.skipped) .ic { opacity: .45; }
  .slot-pill.filled.evo { border-color: rgb(var(--evo-rgb) / .55); }
  .slot-pill.filled.hero { border-color: rgb(var(--hero-rgb) / .6); }
  .slot-pill.filled.champ { border-color: rgb(var(--champ-rgb) / .65); }
  .slot-pill.skipped .sv { font-style: italic; }

  .tabs { display: none; }
  .cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .col-head { display: flex; align-items: center; gap: 8px; }
  .col h2 { margin: 0; font: 400 var(--fs-18)/1.2 var(--display); }
  .slot-done {
    margin-left: auto; font-size: var(--fs-12); color: var(--muted);
    padding: 1px 6px; border-radius: var(--r-xs); border: 1px solid var(--line);
  }
  .col-head .ic, .tab .ic { width: 13px; height: 13px; flex: none; }
  .evo .ic { color: var(--evo-hi); }
  .hero .ic { color: var(--hero-hi); }
  .champ .ic { color: var(--champ-hi); }
  .rule { margin: 4px 0 10px; color: var(--muted); font-size: var(--fs-13); line-height: 1.4; min-height: 2.8em; }
  .opts { display: grid; gap: 7px; }

  .opt {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 9px 11px 9px 9px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel); cursor: pointer;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  .opt:hover:not(:disabled) { background: var(--panel-2); border-color: var(--muted); }
  .opt.ban-mode:hover:not(:disabled) { border-color: var(--danger); background: rgb(var(--danger-rgb) / .09); }
  .opt:disabled { cursor: default; opacity: .6; }
  .opt.banned { opacity: .48; border-color: color-mix(in srgb, var(--danger) 60%, var(--line)); background: rgb(var(--danger-rgb) / .08); }
  .opt.banned .name { text-decoration: line-through; }
  .opt.banned .diag-wrap { filter: grayscale(.85); opacity: .75; }
  .opt.conflict { opacity: .52; }
  .opt.picked { opacity: 1; }
  .evo .opt.picked { border-color: var(--evo); background: rgb(var(--evo-rgb) / .11); }
  .hero .opt.picked { border-color: var(--hero-hi); background: rgb(var(--hero-rgb) / .12); }
  .champ .opt.picked { border-color: var(--champ-hi); background: rgb(var(--champ-rgb) / .14); }

  .diag-wrap { flex: none; display: block; }
  .body { display: grid; gap: 2px; min-width: 0; flex: 1; }
  .top { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; }
  .name { font-weight: 600; font-size: var(--fs-15); line-height: 1.25; }
  .meta { color: var(--muted); font-size: var(--fs-12); }
  .text { font-size: var(--fs-13); line-height: 1.38; color: var(--ink-2); }
  .cost { font-size: var(--fs-12); line-height: 1.38; color: var(--champ-hi); }
  .cost b { font-weight: 600; margin-right: 2px; }

  .tag {
    margin-left: auto; font-size: var(--fs-12); font-weight: 600; line-height: 1.2;
    padding: 2px 6px; border-radius: var(--r-xs); white-space: nowrap;
  }
  .tag-ban { color: var(--danger-ink); background: rgb(var(--danger-rgb) / .18); border: 1px solid rgb(var(--danger-rgb) / .45); }
  .tag-lock { color: var(--muted); background: var(--table); border: 1px solid var(--line); }

  .owners { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; }
  .pip { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
  .pip.w { background: var(--ink); box-shadow: 0 0 0 1px rgb(var(--black-rgb) / .45); }
  .pip.b { background: rgb(var(--shade-rgb)); box-shadow: 0 0 0 1.5px rgb(var(--stone-rgb)); }

  .opt.empty { padding: 9px 12px; color: var(--muted); }
  .opt.empty b { font-weight: 500; font-size: var(--fs-14); }
  .opt.empty.picked { border-color: var(--muted); background: var(--panel-2); color: var(--ink); }

  @container (max-width: 720px) {
    .summary { grid-template-columns: 1fr; gap: 7px; }
    .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .tab {
      display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 0 6px;
      padding: 8px 9px; text-align: left; border-radius: var(--r-s); border: 1px solid var(--line);
      border-bottom-width: 3px; background: var(--panel); cursor: pointer; min-width: 0;
    }
    .tab .tt { font-weight: 600; font-size: var(--fs-14); }
    .tab .cv { grid-column: 1 / -1; font-size: var(--fs-12); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tab.on.evo { border-bottom-color: var(--evo); }
    .tab.on.hero { border-bottom-color: var(--hero-hi); }
    .tab.on.champ { border-bottom-color: var(--champ-hi); }
    .tab:not(.on) { opacity: .75; }
    .cols { grid-template-columns: 1fr; }
    .col { display: none; }
    .col.show { display: block; }
    .col-head { display: none; }
    .rule { min-height: 0; margin-top: 0; }
  }
</style>
