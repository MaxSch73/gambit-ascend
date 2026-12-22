<script lang="ts">
  import Picker from './Picker.svelte';
  import PieceView from './lib/PieceView.svelte';
  import Icon from './lib/Icon.svelte';
  import { CHAMP_FIRST_PLY, EVOS, type Loadout, type Kind } from './core/chess';
  import type { PieceStatus } from './lib/ui';
  import { pieceUrl } from './lib/pieces';
  import { readAch } from './lib/achievements';
  import { isUnlocked } from './lib/rewards';
  import { PIECE_SETS, THEMES } from './lib/looks';
  import { prefs, pieceSet, setPieces, setBoard, setLang, toggleMotion, toggleSound, toggleVibrate, toggleFigurines } from './lib/prefs.svelte';
  const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  import { formatDesc, formatName, glossaryTerms, rulesChampDescText, t, themeName } from './lib/i18n';
  import { FORMATS } from './lib/modes';

  let { onclose }: { onclose: () => void } = $props();
  const NONE: Loadout = { evo: null, hero: null, champ: null };
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  const tr = $derived(t(prefs.lang));
  const ach = readAch();
  let sheet: HTMLDivElement | undefined = $state();
  let top = $state(0);

  // Der Drawer beginnt unter der Kopfzeile; sie ist abgedunkelt und inert, ihre Knöpfe bleiben unberührt
  $effect(() => {
    const head = document.querySelector<HTMLElement>('header.top');
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Nie über dem Fenster: bei gescrollter Seite (klein oder stark vergrößert) liegt die Kopfzeile schon darüber
    top = head ? Math.max(0, Math.round(head.getBoundingClientRect().bottom)) : 0;
    if (head) head.inert = true;
    sheet?.focus();
    return () => {
      if (head) head.inert = false;
      if (opener && opener.isConnected) opener.focus();
    };
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
      return;
    }
    if (e.key !== 'Tab' || !sheet) return;
    const focusables = Array.from(
      sheet.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (!focusables.length) {
      e.preventDefault();
      sheet.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || active === sheet || !sheet.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !sheet.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  const base: PieceStatus = { shield: 0, frozen: 0 };
  const nNeed = EVOS.n!.need;
  const legend = $derived<{ k: Kind; light: boolean; st: PieceStatus; text: string }[]>([
    { k: 'n', light: true, st: { ...base, evo: { need: nNeed, charge: nNeed - 1, full: false, near: true } }, text: tr.legendEvoCharge },
    { k: 'n', light: false, st: { ...base, evo: { need: nNeed, charge: nNeed, full: true, near: false } }, text: tr.legendEvoFull },
    { k: 'b', light: true, st: { ...base, hero: true }, text: tr.legendHero },
    { k: 'k', light: false, st: { ...base, champ: { ready: false, wait: 3 } }, text: tr.legendChampWait },
    { k: 'k', light: true, st: { ...base, champ: { ready: true, wait: 0 } }, text: tr.legendChampReady },
    { k: 'q', light: false, st: { ...base, kingOnly: 2 }, text: tr.legendKingOnly },
    { k: 'p', light: true, st: { ...base, shield: 2 }, text: tr.legendShield },
    { k: 'b', light: false, st: { ...base, frozen: 2 }, text: tr.legendFrozen },
    { k: 'r', light: true, st: { ...base, shield: 2, frozen: 2 }, text: tr.legendBulwark },
  ]);
</script>

<div class="back" role="presentation" onclick={onclose}></div>
<div class="sheet" style:--top="{top}px" bind:this={sheet} tabindex="-1" role="dialog" aria-modal="true" aria-label={tr.rules} onkeydown={onKey}>
  <header>
    <h2>{tr.rules}</h2>
    <button type="button" class="x" aria-label={tr.close} onclick={onclose}><Icon name="close" /></button>
  </header>

  <section>
    <h3>{tr.rulesHeadBasics}</h3>
    <p>{tr.rulesIntro}</p>
    <p>{tr.rulesPick}</p>
  </section>

  <section>
    <h3>{tr.rulesHeadCards}</h3>
    <ul class="slots">
      <li><b class="evo">{tr.slotEvo}</b> {tr.rulesEvoDesc}</li>
      <li><b class="hero">{tr.slotHero}</b> {tr.rulesHeroDesc}</li>
      <li><b class="champ">{tr.slotChamp}</b> {rulesChampDescText(firstMove, prefs.lang)}</li>
    </ul>
    <p>{tr.rulesTip}</p>
  </section>

  <section>
    <h3>{tr.glossaryHeading}</h3>
    <dl class="formats">
      {#each glossaryTerms(prefs.lang) as g}
        <div><dt>{g.term}</dt><dd>{g.text}</dd></div>
      {/each}
    </dl>
  </section>

  <section>
    <h3>{tr.rulesHeadLimits}</h3>
    <p>{tr.rulesNote}</p>
    <p>{tr.evoHeroConflict}</p>
  </section>

  <section>
    <h3>{tr.formatLabel}</h3>
    <dl class="formats">
      {#each FORMATS as f}
        <div><dt>{formatName(f, prefs.lang)}</dt><dd>{formatDesc(f, prefs.lang)}</dd></div>
      {/each}
    </dl>
  </section>

  <section>
    <h3>{tr.legendHeading}</h3>
    <ul class="legend">
      {#each legend as l}
        <li><span class="tile" class:light={l.light} data-board={prefs.board}><PieceView c="w" k={l.k} st={l.st} /></span><span>{l.text}</span></li>
      {/each}
      <li><span class="tile mk dot" data-board={prefs.board}></span><span>{tr.legendMoveDot}</span></li>
      <li><span class="tile mk cap" data-board={prefs.board}></span><span>{tr.legendCapture}</span></li>
      <li><span class="tile mk evo-dot" data-board={prefs.board}></span><span>{tr.legendEvoMove}</span></li>
      <li><span class="tile mk aim" data-board={prefs.board}></span><span>{tr.legendAim}</span></li>
    </ul>
  </section>

  <section>
    <h3>{tr.cardsHeading}</h3>
    <Picker loadout={NONE} readonly />
  </section>

  <section>
    <h3>{tr.settingsHeading}</h3>
    <div class="set">
      <span>{tr.settingLanguage}</span>
      <div class="seg" role="group" aria-label={tr.settingLanguage}>
        <button type="button" class:on={prefs.lang === 'de'} aria-pressed={prefs.lang === 'de'} onclick={() => setLang('de')}>Deutsch</button>
        <button type="button" class:on={prefs.lang === 'en'} aria-pressed={prefs.lang === 'en'} onclick={() => setLang('en')}>English</button>
      </div>
    </div>
    <div class="set">
      <span>{tr.settingBoard}</span>
      <div class="seg" role="group" aria-label={tr.settingBoard}>
        {#each THEMES.filter((e) => isUnlocked(e, ach)) as th}<button type="button" class:on={prefs.board === th} aria-pressed={prefs.board === th} onclick={() => setBoard(th)}><i class="sw" data-board={th}></i>{themeName(th, prefs.lang)}</button>{/each}
      </div>
    </div>
    <div class="set">
      <span>{tr.settingPieces}</span>
      <div class="seg" role="group" aria-label={tr.settingPieces}>
        {#each PIECE_SETS.filter((e) => isUnlocked(e.id, ach)) as ps}<button type="button" class:on={pieceSet() === ps.id} aria-pressed={pieceSet() === ps.id} onclick={() => setPieces(ps.id)}><img class="pc" src={pieceUrl('w', 'n', ps.id)} alt="" />{ps.name}</button>{/each}
      </div>
    </div>
    <div class="set"><span>{tr.settingSound}</span><button type="button" class="toggle" role="switch" aria-checked={prefs.sound} onclick={toggleSound}>{prefs.sound ? tr.on : tr.off}</button></div>
    <div class="set"><span>{tr.settingMotion}</span><button type="button" class="toggle" role="switch" aria-checked={prefs.motion} onclick={toggleMotion}>{prefs.motion ? tr.on : tr.off}</button></div>
    <div class="set"><span>{tr.settingFigurines}</span><button type="button" class="toggle" role="switch" aria-checked={prefs.figurines} onclick={toggleFigurines}>{prefs.figurines ? tr.on : tr.off}</button></div>
    {#if canVibrate}<div class="set"><span>{tr.settingVibrate}</span><button type="button" class="toggle" role="switch" aria-checked={prefs.vibrate} onclick={toggleVibrate}>{prefs.vibrate ? tr.on : tr.off}</button></div>{/if}
  </section>
</div>

<style>
  .back { position: fixed; inset: 0; background: rgb(var(--black-rgb) / .55); z-index: 35; }
  .sheet {
    position: fixed; z-index: 36; top: var(--top, 0); right: 0; bottom: 0; width: min(560px, 100vw);
    background: var(--table); border-left: 1px solid var(--line); overflow: auto; outline: none;
    padding: 0 22px 32px; animation: slide-in var(--dur-s) var(--ease);
  }
  @keyframes slide-in { from { transform: translateX(24px); opacity: 0; } }
  .sheet > header { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; padding: 14px 0 10px; background: var(--table); border-bottom: 1px solid var(--line); z-index: 2; }
  h2 { margin: 0; font: 400 var(--fs-26)/1.2 var(--display); }
  h3 { font: 400 var(--fs-18)/1.2 var(--display); margin: 0 0 10px; }
  section { padding: 18px 0 4px; }
  p { margin: 0 0 10px; line-height: 1.5; }
  .x { width: 36px; height: 36px; padding: 9px; border: 1px solid var(--line); background: transparent; border-radius: var(--r-s); cursor: pointer; color: var(--ink); }
  .x:hover { background: var(--panel); }
  .slots { list-style: none; padding: 0; margin: 0 0 10px; display: grid; gap: 6px; }
  .slots b { font-weight: 600; margin-right: 4px; }
  .evo { color: var(--evo-hi); } .hero { color: var(--hero-hi); } .champ { color: var(--champ-hi); }

  .formats { margin: 0 0 10px; display: grid; gap: 6px; }
  .formats div { display: grid; grid-template-columns: 9.5em 1fr; gap: 10px; align-items: baseline; font-size: var(--fs-15); line-height: 1.4; }
  .formats dt { font-weight: 600; }
  .formats dd { margin: 0; color: var(--muted); }
  @media (max-width: 420px) { .formats div { grid-template-columns: 1fr; gap: 0; } }

  .legend { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  .legend li { display: flex; align-items: center; gap: 12px; font-size: var(--fs-14); line-height: 1.35; }
  .tile { position: relative; flex: none; width: 52px; height: 52px; background: var(--sq-dark); border-radius: var(--r-xs); overflow: hidden; }
  .tile.light { background: var(--sq-light); }
  .mk.dot { background: var(--sq-light); }
  .mk.dot::after { content: ''; position: absolute; inset: 36%; border-radius: 50%; background: var(--mk-move); box-shadow: 0 0 0 2px var(--mk-move-ring); }
  .mk.cap { background: var(--sq-light); }
  .mk.cap::after {
    content: ''; position: absolute; inset: 0;
    background:
      linear-gradient(135deg, var(--mk-move) 18%, transparent 18%),
      linear-gradient(225deg, var(--mk-move) 18%, transparent 18%),
      linear-gradient(315deg, var(--mk-move) 18%, transparent 18%),
      linear-gradient(45deg, var(--mk-move) 18%, transparent 18%);
  }
  .mk.evo-dot { background: var(--sq-dark); }
  .mk.evo-dot::after {
    content: ''; position: absolute; inset: 31%; border-radius: 50%; background: var(--evo);
    box-shadow: inset 0 0 0 1.5px var(--evo-hi), 0 0 0 1.5px rgb(var(--shade-rgb) / .65);
  }
  .mk.aim { background: var(--sq-dark); }
  .mk.aim::after { content: ''; position: absolute; inset: 21%; transform: rotate(45deg); border-radius: var(--r-xs); border: 2px solid var(--hero); background: rgb(var(--hero-rgb) / .2); }

  .set { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: var(--fs-15); }
  .seg { display: flex; gap: 4px; flex-wrap: wrap; }
  .seg button, .toggle { height: 34px; padding: 0 10px; border-radius: var(--r-s); border: 1px solid var(--line); background: transparent; cursor: pointer; font-size: var(--fs-14); display: inline-flex; align-items: center; gap: 6px; }
  .seg button.on, .toggle[aria-checked='true'] { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
  .pc { width: 20px; height: 20px; }
  .sw { width: 12px; height: 12px; border-radius: var(--r-xs); background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0); box-shadow: 0 0 0 1px rgb(var(--black-rgb) / .4); }

  @media (max-width: 640px) {
    .sheet { top: auto; left: 0; width: 100vw; max-height: min(88dvh, calc(100dvh - var(--top, 0px))); border-left: 0; border-top: 1px solid var(--line); border-radius: var(--r-m) var(--r-m) 0 0; padding: 0 16px 28px; animation-name: slide-up; }
    @keyframes slide-up { from { transform: translateY(32px); opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  :global(.no-motion) .sheet { animation: none; }
  /* Über der Tab-Leiste, sonst verdeckt sie das Ende der Regeln */
  @media (max-width: 720px) { .back { z-index: 41; } .sheet { z-index: 42; } }
  @media (pointer: coarse) {
    .x { width: 44px; height: 44px; padding: 13px; }
    .seg button, .toggle { height: auto; min-height: 44px; min-width: 44px; justify-content: center; }
  }
</style>
