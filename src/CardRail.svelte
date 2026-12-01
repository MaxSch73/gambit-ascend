<script lang="ts">
  import { EVOS, CHAMPS, evolved, type State, type Color, type Kind } from './core/chess';
  import { champUnlockingSoon, ownTurnsUntil } from './lib/ui';
  import { pieceUrl } from './lib/pieces';
  import { prefs, toggleCardText } from './lib/prefs.svelte';
  import {
    champCopy, champReadyStatusText, champWaitStatusText, evoChargeShortText, evoChargingText, evoCopy,
    evoProgressText, heroCopy, kingOnlySuffixText, pieceName, t,
  } from './lib/i18n';
  import Icon from './lib/Icon.svelte';

  type Slot = 'evo' | 'hero' | 'champ';
  type Card = { slot: Slot; kind: Kind; label: string; name: string; text: string; cost?: string; status: string; hint?: string; on: boolean; off: boolean };

  let {
    s,
    c,
    name,
    onspot,
  }: {
    s: State;
    c: Color;
    name: string;
    /** Hover/Fokus auf eine Karte: betroffene eigene Figuren auf dem Brett hervorheben (null = aus). */
    onspot?: (spot: { slot: Slot; squares: number[] } | null) => void;
  } = $props();

  const tr = $derived(t(prefs.lang));
  const lo = $derived(s.loadout[c]);

  const cards = $derived.by(() => {
    const out: Card[] = [];
    const lang = prefs.lang;
    if (lo.evo) {
      const k = lo.evo;
      const need = EVOS[k]!.need;
      const copy = evoCopy(k, lang)!;
      const mine = s.board.filter((p) => p && p.c === c && p.k === k);
      const evCount = mine.filter((p) => p && evolved(s, p)).length;
      const maxCharge = mine.reduce((m, p) => Math.max(m, p ? Math.min(p.charge, need) : 0), 0);
      const status =
        mine.length === 0 ? tr.evoNoneLeft
        : evCount > 0 ? evoProgressText(evCount, mine.length, need, lang)
        : evoChargeShortText(maxCharge, need, lang);
      const hint = evCount === 0 && mine.length ? evoChargingText(maxCharge, need, lang) : undefined;
      out.push({ slot: 'evo', kind: k, label: tr.slotEvo, name: copy.name, text: copy.text, status, hint, on: evCount > 0, off: mine.length === 0 });
    }
    if (lo.hero) {
      const k = lo.hero;
      const copy = heroCopy(k, lang)!;
      const used = s.heroUsed[c];
      out.push({ slot: 'hero', kind: k, label: tr.slotHero, name: copy.name, text: copy.text, status: used ? tr.heroUsedStatus : tr.heroAvailStatus, on: !used, off: used });
    }
    if (lo.champ) {
      const k = lo.champ;
      const copy = champCopy(k, lang);
      const wait = ownTurnsUntil(s.ply, s.champReady[c], c);
      let status = wait ? champWaitStatusText(wait, lang) : champReadyStatusText(CHAMPS[k].cooldown, lang);
      if (k === 'q' && s.ply < s.queenLimit[c]) {
        const left = ownTurnsUntil(s.ply, s.queenLimit[c], c);
        if (left > 0) status += kingOnlySuffixText(left, lang);
      }
      const soon = !s.result && champUnlockingSoon(s, c);
      out.push({ slot: 'champ', kind: k, label: tr.slotChamp, name: copy.name, text: copy.text, cost: copy.cost, status: soon ? `${status} · ${tr.champSoon}` : status, on: !wait || soon, off: false });
    }
    return out;
  });

  function spot(card: Card | null) {
    if (!onspot) return;
    if (!card) return onspot(null);
    const squares: number[] = [];
    s.board.forEach((p, i) => { if (p && p.c === c && p.k === card.kind) squares.push(i); });
    onspot({ slot: card.slot, squares });
  }
</script>

<section class="rail" aria-label="{tr.cardsHeading}: {name}">
  <div class="rh">
    <span class="dot {c}"></span>
    <span class="who">{name}</span>
    <button
      type="button" class="tg" aria-pressed={prefs.cardText}
      title={prefs.cardText ? tr.hideCardText : tr.showCardText}
      aria-label={prefs.cardText ? tr.hideCardText : tr.showCardText}
      onclick={toggleCardText}
    ><Icon name="chevron" /></button>
  </div>
  {#if cards.length === 0}
    <p class="none">{tr.classical}</p>
  {:else}
    <ul>
      {#each cards as card (card.slot)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <li
          class="card {card.slot}" class:on={card.on} class:off={card.off} tabindex="0"
          onmouseenter={() => spot(card)} onmouseleave={() => spot(null)}
          onfocus={() => spot(card)} onblur={() => spot(null)}
        >
          <div class="top">
            <span class="ic"><Icon name={card.slot === 'evo' ? 'chevron' : card.slot === 'hero' ? 'diamond' : 'crown'} /></span>
            <span class="ptile"><img src={pieceUrl(c, card.kind)} alt="" /></span>
            <b class="nm">{card.name}</b>
            <span class="meta">{card.label} · {pieceName(card.kind, prefs.lang)}</span>
          </div>
          {#if prefs.cardText}
            <p class="tx">{card.text}{#if card.cost}{' '}<span class="cost"><b>{tr.drawback}:</b> {card.cost}</span>{/if}</p>
          {/if}
          <p class="st tnum" title={card.hint}>{card.status}</p>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .rail { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 3px; min-width: 0; min-height: 0; }
  .rh { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--muted); min-width: 0; }
  .who { font-weight: 600; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(241 233 218 / .45); }
  .dot.w { background: #f4efe4; } .dot.b { background: #15120f; }
  .tg {
    margin-left: auto; flex: none; width: 20px; height: 20px; padding: 5px; border: 0; border-radius: 4px;
    background: transparent; color: var(--muted); cursor: pointer;
  }
  .tg :global(svg) { transform: rotate(90deg); transition: transform 120ms var(--ease); }
  .tg[aria-pressed='true'] :global(svg) { transform: rotate(-90deg); }
  .tg:hover { color: var(--ink); background: var(--panel-2); }
  .none { margin: 0; font-size: 13px; color: var(--muted); }

  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; overflow: auto; min-height: 0; }
  .card {
    display: grid; gap: 1px; padding: 4px 9px 5px; border-radius: 5px; min-width: 0;
    background: var(--panel); border: 1px solid var(--line); border-left: 3px solid;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .card:hover, .card:focus-visible { background: var(--panel-2); outline: none; border-right-color: var(--muted); border-top-color: var(--muted); border-bottom-color: var(--muted); }
  .card.evo { border-left-color: var(--evo); } .card.evo .ic { color: var(--evo-hi); }
  .card.hero { border-left-color: var(--hero); } .card.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .card.champ { border-left-color: var(--champ); } .card.champ .ic { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .card.champ.on .ic { color: var(--champ); --icon-rim: var(--ink); }
  .card.off { opacity: .6; } .card.off .nm { text-decoration: line-through; }

  .top { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ic { width: 11px; height: 11px; flex: none; }
  .ptile {
    width: 20px; height: 20px; flex: none; display: inline-flex; align-items: center; justify-content: center;
    border-radius: 3px; background: #e4d7be; box-shadow: inset 0 0 0 1px rgb(27 23 20 / .24);
  }
  .ptile img { width: 17px; height: 17px; display: block; }
  .nm { font-weight: 600; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { margin-left: auto; font-size: 11.5px; color: var(--muted); white-space: nowrap; }
  .tx, .st { margin: 0; font-size: 12px; line-height: 1.32; }
  .tx { color: #ddd2c2; }
  .cost { color: var(--champ-hi); }
  .st { font-size: 11.5px; color: var(--muted); }
  .card.evo.on .st { color: var(--evo-hi); }
  .card.hero.on .st { color: var(--hero-hi); }
  .card.champ.on .st { color: var(--champ-hi); }

  /* Hochformat/Tablet: Karten nebeneinander, wenn Platz ist */
  @media (max-width: 639px), (orientation: portrait) {
    ul { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); overflow: visible; }
  }
</style>
