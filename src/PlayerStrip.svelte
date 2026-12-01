<script lang="ts">
  import { EVOS, CHAMPS, evolved, other, type State, type Color, type Kind } from './core/chess';
  import { champUnlockingSoon, materialSummary, ownTurnsUntil } from './lib/ui';
  import { formatClock } from './lib/clock';
  import { pieceUrl } from './lib/pieces';
  import { prefs } from './lib/prefs.svelte';
  import {
    champCopy, champReadyStatusText, champWaitStatusText, chipInspectAriaText,
    evoChargingText, evoCopy, evoProgressText, heroCopy, kingOnlySuffixText,
    matAdvAriaText, pieceName, t,
  } from './lib/i18n';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon from './lib/Icon.svelte';

  type Slot = 'evo' | 'hero' | 'champ';

  let {
    s,
    c,
    name,
    active,
    popover = 'below',
    clockMs = null,
    clockRunning = false,
    reaction = null,
  }: {
    s: State;
    c: Color;
    name: string;
    active: boolean;
    popover?: 'above' | 'below';
    /** Restzeit dieser Seite (null = ohne Bedenkzeit). */
    clockMs?: number | null;
    clockRunning?: boolean;
    /** Kurzreaktion (Emote) dieser Seite, blendet von selbst aus. */
    reaction?: { text: string; seq: number } | null;
  } = $props();

  let stripEl: HTMLElement | undefined = $state();
  let openSlot = $state<Slot | null>(null);

  const tr = $derived(t(prefs.lang));
  const lo = $derived(s.loadout[c]);
  const colorName = $derived(c === 'w' ? tr.white : tr.black);
  const champWait = $derived(ownTurnsUntil(s.ply, s.champReady[c], c));
  const empty = $derived(!lo.evo && !lo.hero && !lo.champ);
  const mat = $derived(materialSummary(s));
  const caps = $derived(mat.captured[c]);
  const adv = $derived(mat.diff[c]);
  const capColor = $derived(other(c));
  const champSoon = $derived(!s.result && champUnlockingSoon(s, c));
  const lowTime = $derived(clockMs !== null && clockMs < 10_000);

  $effect(() => {
    if (openSlot && !lo[openSlot]) openSlot = null;
  });

  const popInfo = $derived.by(() => {
    if (!openSlot) return null;
    if (openSlot === 'evo' && lo.evo) {
      const k = lo.evo;
      const e = EVOS[k]!;
      const copy = evoCopy(k, prefs.lang)!;
      const mine = s.board.filter((p) => p && p.c === c && p.k === k);
      const evCount = mine.filter((p) => p && evolved(s, p)).length;
      const maxCharge = mine.reduce((m, p) => Math.max(m, p ? Math.min(p.charge, e.need) : 0), 0);
      const status =
        mine.length === 0
          ? tr.evoNoneLeft
          : evCount > 0
            ? evoProgressText(evCount, mine.length, e.need, prefs.lang)
            : evoChargingText(maxCharge, e.need, prefs.lang);
      return { slot: 'evo' as const, label: tr.slotEvo, kind: k as Kind, name: copy.name, text: copy.text, cost: undefined, status };
    }
    if (openSlot === 'hero' && lo.hero) {
      const k = lo.hero;
      const copy = heroCopy(k, prefs.lang)!;
      return {
        slot: 'hero' as const,
        label: tr.slotHero,
        kind: k as Kind,
        name: copy.name,
        text: copy.text,
        cost: undefined,
        status: s.heroUsed[c] ? tr.heroUsedStatus : tr.heroAvailStatus,
      };
    }
    if (openSlot === 'champ' && lo.champ) {
      const k = lo.champ;
      const ch = CHAMPS[k];
      const copy = champCopy(k, prefs.lang);
      let status = champWait
        ? champWaitStatusText(champWait, prefs.lang)
        : champReadyStatusText(ch.cooldown, prefs.lang);
      if (k === 'q' && s.ply < s.queenLimit[c]) {
        const left = ownTurnsUntil(s.ply, s.queenLimit[c], c);
        if (left > 0) status += kingOnlySuffixText(left, prefs.lang);
      }
      return { slot: 'champ' as const, label: tr.slotChamp, kind: k as Kind, name: copy.name, text: copy.text, cost: copy.cost, status };
    }
    return null;
  });

  function toggle(slot: Slot) {
    openSlot = openSlot === slot ? null : slot;
  }

  function onWindowClick(e: MouseEvent) {
    if (!openSlot || !stripEl) return;
    if (e.target instanceof Node && !stripEl.contains(e.target)) openSlot = null;
  }
  function onWindowKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && openSlot) {
      openSlot = null;
    }
  }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKey} />

<section
  class="strip"
  class:active
  bind:this={stripEl}
  aria-label={name === colorName ? name : `${name}, ${colorName}`}
>
  <div class="head">
    <div class="who">
      <span class="dot {c}"></span>
      <b class="name">{name}</b>
      {#if name !== colorName}<span class="muted">{colorName}</span>{/if}
      {#if active}<span class="turn">{tr.toMoveBadge}</span>{/if}
      {#if reaction}{#key reaction.seq}<span class="react" role="status">{reaction.text}</span>{/key}{/if}
    </div>
    {#if caps.length || adv > 0}
      <div class="mat" aria-label={adv > 0 ? matAdvAriaText(adv, prefs.lang) : tr.capturedAria}>
        {#if caps.length}
          <span class="cap-pill">
            {#each caps as k, i}
              <img
                src={pieceUrl(capColor, k)}
                alt=""
                class:tight={i > 0 && caps[i - 1] === k}
              />
            {/each}
          </span>
        {/if}
        {#if adv > 0}<span class="adv tnum">+{adv}</span>{/if}
      </div>
    {/if}
  </div>

  {#if clockMs !== null}
    <span class="clock tnum" class:run={clockRunning} class:low={lowTime} role="timer" aria-label="{tr.timeControlLabel}: {formatClock(clockMs)}">
      {formatClock(clockMs)}
    </span>
  {/if}

  <ul class="slots">
    {#if lo.evo}
      {@const e = EVOS[lo.evo]!}
      {@const eCopy = evoCopy(lo.evo, prefs.lang)!}
      <li>
        <button
          type="button"
          class="chip evo"
          class:open={openSlot === 'evo'}
          aria-expanded={openSlot === 'evo'}
          aria-label={chipInspectAriaText(tr.slotEvo, eCopy.name, pieceName(lo.evo, prefs.lang), prefs.lang)}
          onclick={() => toggle('evo')}
        >
          <span class="ic"><Icon name="chevron" /></span>
          <span class="ptile"><img src={pieceUrl(c, lo.evo)} alt="" /></span>
          <span class="nm">{eCopy.name}</span>
          <em class="tnum">{e.need}</em>
        </button>
      </li>
    {/if}
    {#if lo.hero}
      {@const hCopy = heroCopy(lo.hero, prefs.lang)!}
      <li>
        <button
          type="button"
          class="chip hero"
          class:used={s.heroUsed[c]}
          class:open={openSlot === 'hero'}
          aria-expanded={openSlot === 'hero'}
          aria-label={chipInspectAriaText(tr.slotHero, hCopy.name, pieceName(lo.hero, prefs.lang), prefs.lang)}
          onclick={() => toggle('hero')}
        >
          <span class="ic"><Icon name="diamond" /></span>
          <span class="ptile"><img src={pieceUrl(c, lo.hero)} alt="" /></span>
          <span class="nm">{hCopy.name}</span>
          <em>{s.heroUsed[c] ? tr.heroUsedShort : '1×'}</em>
        </button>
      </li>
    {/if}
    {#if lo.champ}
      {@const chCopy = champCopy(lo.champ, prefs.lang)}
      <li>
        <button
          type="button"
          class="chip champ"
          class:ready={!champWait}
          class:soon={champSoon}
          class:open={openSlot === 'champ'}
          aria-expanded={openSlot === 'champ'}
          aria-label={chipInspectAriaText(tr.slotChamp, chCopy.name, pieceName(lo.champ, prefs.lang), prefs.lang) + (champSoon ? ` · ${tr.champSoon}` : '')}
          title={champSoon ? tr.champSoon : undefined}
          onclick={() => toggle('champ')}
        >
          <span class="ic"><Icon name="crown" /></span>
          <span class="ptile"><img src={pieceUrl(c, lo.champ)} alt="" /></span>
          <span class="nm">{chCopy.name}</span>
          <em class="tnum">{champWait ? champWait : tr.champReadyShort}</em>
        </button>
      </li>
    {/if}
    {#if empty}<li class="chip none">{tr.classical}</li>{/if}
  </ul>

  {#if popInfo}
    <div class="pop {popover} {popInfo.slot}" role="region" aria-label="{popInfo.label}: {popInfo.name}">
      <CardDiagram slot={popInfo.slot} kind={popInfo.kind} color={c} size={64} />
      <div class="pop-body">
        <div class="pop-head">
          <span class="pop-tag {popInfo.slot}">{popInfo.label}</span>
          <span class="pop-piece">{pieceName(popInfo.kind, prefs.lang)}</span>
          <button type="button" class="pop-x" aria-label={tr.close} onclick={() => (openSlot = null)}>
            <Icon name="close" />
          </button>
        </div>
        <b class="pop-name">{popInfo.name}</b>
        <p class="pop-text">{popInfo.text}</p>
        {#if popInfo.cost}<p class="pop-cost"><b>{tr.drawback}</b> {popInfo.cost}</p>{/if}
        <p class="pop-status tnum">{popInfo.status}</p>
      </div>
    </div>
  {/if}
</section>

<style>
  .strip {
    display: flex; align-items: center; gap: 6px 10px; min-height: 44px; padding: 6px 10px;
    background: var(--panel); border: 1px solid var(--line); border-radius: 6px; position: relative;
  }
  .strip.active::before {
    content: ''; position: absolute; left: -1px; top: 6px; bottom: 6px; width: 3px; border-radius: 2px; background: var(--ink);
  }
  .head { display: flex; align-items: center; gap: 6px 8px; min-width: 0; flex: 1; flex-wrap: wrap; }
  .who { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 150px; }
  .muted { color: var(--muted); font-size: 13px; }
  .turn { font-size: 12px; color: var(--ink); border: 1px solid var(--line); border-radius: 99px; padding: 0 8px; white-space: nowrap; }
  .dot { flex: none; width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(241 233 218 / .45); }
  .dot.w { background: #f4efe4; } .dot.b { background: #15120f; }

  .mat { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
  .cap-pill {
    display: inline-flex; align-items: center; padding: 1px 4px; border-radius: 3px;
    background: #dfd2b8; box-shadow: inset 0 0 0 1px rgb(27 23 20 / .25);
  }
  .cap-pill img { width: 14px; height: 14px; display: block; margin-left: 1px; }
  .cap-pill img:first-child { margin-left: 0; }
  .cap-pill img.tight { margin-left: -4px; }
  .adv { font-size: 12px; font-weight: 600; color: var(--ink); }

  .react {
    font-size: 12px; line-height: 18px; padding: 0 8px; border-radius: 99px; white-space: nowrap;
    color: var(--ink); background: var(--panel-2); border: 1px solid var(--line);
    max-width: 140px; overflow: hidden; text-overflow: ellipsis;
    animation: react-fade 3.2s var(--ease) forwards;
  }
  @keyframes react-fade { 0% { opacity: 0; } 8% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; } }
  :global(.no-motion) .react { animation: none; }

  .clock {
    flex: none; font: 600 15px/1 var(--ui); color: var(--muted); padding: 6px 8px; border-radius: 4px;
    background: var(--table); border: 1px solid var(--line); min-width: 58px; text-align: center;
  }
  .clock.run { color: var(--ink); border-color: var(--muted); }
  .clock.low { color: #f6b3a8; border-color: rgb(216 67 47 / .6); background: rgb(216 67 47 / .1); }

  .slots { display: flex; gap: 5px; list-style: none; margin: 0; padding: 0; flex: none; }
  .slots li { display: flex; }
  .chip {
    display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px 0 6px;
    border-radius: 4px; background: var(--panel-2); border: 1px solid var(--line);
    font-size: 13px; white-space: nowrap; cursor: pointer; text-align: left; width: 100%;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .chip:hover, .chip.open { background: #372e26; border-color: var(--muted); }
  .ptile {
    width: 20px; height: 20px; flex: none; display: inline-flex; align-items: center; justify-content: center;
    border-radius: 3px; background: #e4d7be; box-shadow: inset 0 0 0 1px rgb(27 23 20 / .24);
  }
  .ptile img { width: 17px; height: 17px; display: block; }
  .chip .ic { width: 11px; height: 11px; flex: none; }
  .chip em { font-style: normal; font-size: 12px; color: var(--muted); }
  .chip.evo { border-left: 3px solid var(--evo); } .chip.evo .ic { color: var(--evo-hi); }
  .chip.hero { border-left: 3px solid var(--hero); } .chip.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .chip.hero.used { opacity: .58; } .chip.hero.used .nm { text-decoration: line-through; }
  .chip.champ { border-left: 3px solid var(--champ); } .chip.champ .ic { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .chip.champ.ready .ic { color: var(--champ); --icon-rim: var(--ink); } .chip.champ.ready em { color: var(--champ-hi); }
  .chip.champ.soon { border-color: rgb(178 42 64 / .75); border-left-color: var(--champ); box-shadow: 0 0 0 1px rgb(178 42 64 / .28); }
  .chip.champ.soon em { color: var(--champ-hi); }
  .chip.none { color: var(--muted); cursor: default; border-left: 1px solid var(--line); padding: 0 8px; }
  .chip.none:hover { background: var(--panel-2); border-color: var(--line); }

  /* Tap-to-Inspect Popover */
  .pop {
    position: absolute; left: 0; right: 0; z-index: 16;
    display: flex; gap: 12px; align-items: flex-start; padding: 12px;
    background: var(--panel); border: 1px solid var(--muted); border-left-width: 3px; border-radius: 6px;
    box-shadow: 0 14px 32px rgb(0 0 0 / .55);
  }
  .pop.below { top: calc(100% + 6px); }
  .pop.above { bottom: calc(100% + 6px); }
  .pop.evo { border-left-color: var(--evo); }
  .pop.hero { border-left-color: var(--hero); }
  .pop.champ { border-left-color: var(--champ); }
  .pop-body { display: grid; gap: 3px; min-width: 0; flex: 1; }
  .pop-head { display: flex; align-items: center; gap: 6px; font-size: 12px; }
  .pop-tag { font-weight: 600; text-transform: uppercase; letter-spacing: .04em; font-size: 11px; }
  .pop-tag.evo { color: var(--evo-hi); }
  .pop-tag.hero { color: var(--hero-hi); }
  .pop-tag.champ { color: var(--champ-hi); }
  .pop-piece { color: var(--muted); }
  .pop-x {
    margin-left: auto; width: 24px; height: 24px; padding: 5px; border: 0; border-radius: 4px;
    background: transparent; color: var(--muted); cursor: pointer;
  }
  .pop-x:hover { color: var(--ink); background: var(--panel-2); }
  .pop-name { font: 600 16px/1.2 var(--display); color: var(--ink); }
  .pop-text { margin: 0; font-size: 13px; line-height: 1.4; color: #ddd2c2; }
  .pop-cost { margin: 0; font-size: 12.5px; line-height: 1.38; color: var(--champ-hi); }
  .pop-status { margin: 3px 0 0; font-size: 12px; color: var(--muted); }

  /* Volle Seitenspalte (Desktop + 820×620 Querformat): Name + Material oben, Slots mit Namen darunter */
  @media (min-width: 640px) and (orientation: landscape) and (min-height: 520px) {
    .strip { flex-wrap: wrap; padding: 8px 11px; gap: 7px; }
    .head { flex: 1 1 0; justify-content: space-between; }
    .slots { width: 100%; flex-direction: column; gap: 4px; }
    .chip { gap: 6px; height: 29px; }
    .chip .nm { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  }

  /* Kompakt (Mobil hoch oder sehr flaches Querformat): Icon, Figur und Status, Popover auf Tippen */
  @media (max-width: 639px), (orientation: portrait), (max-height: 519px) {
    .chip .nm, .muted, .turn { display: none; }
    .chip { padding: 0 6px 0 5px; gap: 4px; }
    .head { flex-direction: column; align-items: flex-start; gap: 3px; }
    .name { max-width: 130px; font-size: 15px; line-height: 1.2; }
    .who { flex-wrap: wrap; row-gap: 2px; }
    .react { max-width: 110px; }
    .clock { font-size: 14px; padding: 5px 6px; min-width: 52px; }
  }
</style>
