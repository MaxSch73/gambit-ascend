<script lang="ts">
  // Fähigkeiten-Leiste direkt unter dem Brett: Evolution (Ladung), Held und Champion als große Knöpfe.
  // Einsetzen ist eine Aktion am Brett, keine Info in der Seitenspalte: ein Klick wählt die Figur und startet die Zielwahl
  // (bei mehreren möglichen Figuren werden sie markiert). Logik der Zustände: abilityState/deployPlan in src/lib/cards.ts.
  import type { Action, Color, State } from './core/chess';
  import { abilityState, railCards, spotSquares, type AbilityState, type CardSlot, type RailCard } from './lib/cards';
  import { prefs } from './lib/prefs.svelte';
  import { pieceName, t } from './lib/i18n';
  import Icon from './lib/Icon.svelte';
  import BottomSheet from './lib/BottomSheet.svelte';
  import CardText from './lib/CardText.svelte';

  let {
    s,
    c,
    name,
    legal,
    canAct,
    abil,
    heroHere,
    champHere,
    aimText,
    pulse = false,
    readonly = false,
    onuse,
    onhere,
    oncancel,
    onspot,
    onhover,
  }: {
    s: State;
    c: Color;
    name: string;
    /** Legale Aktionen der Stellung, nur wenn diese Seite gerade ziehen darf. */
    legal?: readonly Action[];
    canAct: boolean;
    abil: 'hero' | 'champ' | null;
    heroHere: boolean;
    champHere: boolean;
    aimText: string;
    pulse?: boolean;
    /** Zuschauer, Replay, Partieende: neutrale Zustände ohne Anrede. */
    readonly?: boolean;
    /** „Einsetzen“ ohne gewählte Figur. */
    onuse: (slot: 'hero' | 'champ') => void;
    /** „Einsetzen“ mit der gewählten Figur. */
    onhere: (slot: 'hero' | 'champ') => void;
    oncancel: () => void;
    onspot?: (spot: { slot: CardSlot; squares: number[] } | null) => void;
    /** Vorschau der Wirkung beim Überfahren (nur für die gewählte Figur). */
    onhover?: (slot: 'hero' | 'champ' | null) => void;
  } = $props();

  const tr = $derived(t(prefs.lang));
  const cards = $derived(railCards(s, c, prefs.lang, canAct ? legal : undefined));
  const stateOf = (card: RailCard): AbilityState => abilityState(card, { abil, heroHere, champHere, canAct });
  let info = $state(false);
  /** Erklärung zu Ladung/entwickelt unter der Leiste aufgeklappt (Tippen oder Enter auf die Evolution-Kachel). */
  let why = $state(false);
  const uid = $props.id();
  const evoCard = $derived(cards.find((x) => x.slot === 'evo'));

  function spot(card: RailCard | null) {
    if (!onspot) return;
    onspot(card ? { slot: card.slot, squares: spotSquares(s, c, card.kind) } : null);
  }
  function click(card: RailCard) {
    const st = stateOf(card);
    const slot = card.slot as 'hero' | 'champ';
    spot(null);
    if (st === 'armed') oncancel();
    else if (st === 'here') onhere(slot);
    else if (st === 'ready') onuse(slot);
  }
  /** Kurzer Status unter dem Namen (der volle steht im Tooltip und im Kartentext-Blatt). */
  function sub(card: RailCard, st: AbilityState): string {
    if (card.slot === 'evo') return card.status;
    if (st === 'armed') return tr.abilArmed;
    if (st === 'here') return tr.abilHere;
    if (card.off) return tr.chipUsed;
    if (card.slot === 'champ' && !card.on) return card.short; // „in 3 Zügen“
    if (!canAct) return readonly ? card.short : tr.abilNotYourTurn;
    return st === 'ready' ? tr.abilInsteadMove : tr.abilNoTarget;
  }
</script>

{#if cards.length}
  <div class="bar" role="group" aria-label="{readonly ? tr.abilBarWatchAria : tr.abilBarAria}: {name}">
    {#each cards as card (card.slot)}
      {@const st = stateOf(card)}
      {#if card.slot === 'evo'}
        <!-- Evolution wirkt von selbst (Ladung durch Züge): der Knopf klappt nur die Erklärung zu Ladung/entwickelt auf -->
        <button
          type="button" class="tile evo" class:on={card.on} class:off={card.off}
          aria-expanded={why} aria-controls="{uid}-why" aria-describedby="{uid}-why"
          onclick={() => (why = !why)}
          onmouseenter={() => spot(card)} onmouseleave={() => spot(null)}
          onfocus={() => spot(card)} onblur={() => spot(null)}
        >
          <span class="hd"><span class="ic"><Icon name={card.icon} /></span><b>{card.name}</b><span class="why" aria-hidden="true"><Icon name="info" /></span></span>
          <span class="sb tnum">
            {#if card.seg && !card.on && !card.off}<span class="seg" aria-hidden="true">{#each { length: card.seg.of } as _, i}<i class:f={i < card.seg.n}></i>{/each}</span>{/if}
            {card.status}
          </span>
        </button>
      {:else}
        <button
          type="button" class="tile {card.slot} {st}" class:pulse={pulse && st === 'ready'}
          aria-disabled={st === 'wait' || st === 'used'} aria-pressed={st === 'armed'}
          title="{card.status}. {card.text}"
          onclick={() => click(card)}
          onmouseenter={() => { if (st === 'here') onhover?.(card.slot as 'hero' | 'champ'); else spot(card); }}
          onmouseleave={() => { onhover?.(null); spot(null); }}
          onfocus={() => { if (st === 'here') onhover?.(card.slot as 'hero' | 'champ'); }}
          onblur={() => onhover?.(null)}
        >
          <span class="hd">
            <span class="ic"><Icon name={card.icon} /></span>
            <b>{st === 'ready' || st === 'here' ? tr.abilUse.replace('{name}', card.name) : card.name}</b>
          </span>
          <span class="sb">{sub(card, st)}</span>
          {#if st === 'armed'}<span class="esc" aria-hidden="true">{tr.cancel}</span>{/if}
        </button>
      {/if}
    {/each}
    <button type="button" class="more" aria-label={tr.abilInfo} title={tr.abilInfo} aria-haspopup="dialog" onclick={() => (info = true)}>
      <Icon name="info" />
    </button>
  </div>
  {#if abil && aimText}<p class="aim {abil}" role="status">{aimText}</p>{/if}
  {#if evoCard}<p id="{uid}-why" class="aim evo" hidden={!why}>{evoCard.hint ?? tr.chargeRule}</p>{/if}
  {#if info}
    <BottomSheet title="{tr.cardsHeading}: {name}" onclose={() => (info = false)}>
      <ul class="texts">
        {#each cards as card (card.slot)}
          <li class={card.slot}>
            <b><span class="ic"><Icon name={card.icon} /></span>{card.name} <small>{card.label} · {pieceName(card.kind, prefs.lang)}</small></b>
            <p><CardText {card} /></p>
            <p class="st tnum">{card.status}</p>
          </li>
        {/each}
      </ul>
    </BottomSheet>
  {/if}
{/if}

<style>
  .bar { display: flex; gap: 6px; min-width: 0; container-type: inline-size; }
  .bar > .tile { flex: 1 1 0; }
  .bar > .more { flex: none; }
  .tile {
    --c: var(--card-evo); --hi: var(--evo-ink); --f: var(--on-ink);
    position: relative; display: grid; align-content: center; gap: 2px; min-width: 0; min-height: 56px; padding: 7px 12px; box-sizing: border-box;
    border-radius: var(--r-m); border: 2px solid color-mix(in srgb, var(--c) 55%, var(--line)); background: var(--panel); color: var(--ink);
    text-align: left; font: inherit; transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease), transform var(--dur-s) var(--ease);
  }
  .tile.hero { --c: var(--card-hero); --hi: var(--hero-ink); --f: var(--on-ink); }
  .tile.champ { --c: var(--card-champ); --hi: var(--champ-ink); --f: var(--on-ink); }
  .hd { display: flex; align-items: center; gap: 6px; min-width: 0; }
  /* Namen und Status werden nie gekürzt: sie brechen um, die Kachel wächst mit */
  .hd b { font: 700 var(--fs-15)/1.2 var(--ui); min-width: 0; overflow-wrap: anywhere; hyphens: auto; }
  .ic { width: 14px; height: 14px; flex: none; color: var(--hi); }
  .tile.champ .ic { --icon-rim: var(--champ-ink); }
  .sb { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; min-width: 0; font-size: var(--fs-13); line-height: 1.25; color: var(--muted); overflow-wrap: anywhere; }
  .seg { display: inline-flex; gap: 3px; flex: none; }
  .seg i { width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid var(--hi); box-sizing: border-box; }
  .seg i.f { background: var(--hi); }
  .tile.evo.on { background: color-mix(in srgb, var(--c) 14%, var(--panel)); }
  .tile.evo.on .sb { color: var(--hi); }
  .tile.off { opacity: .55; }
  button.tile { cursor: pointer; }
  /* Einsetzbar: deutlich als Knopf in der Kartenfarbe */
  button.tile.ready { border-color: var(--c); background: color-mix(in srgb, var(--c) 16%, var(--panel)); }
  button.tile.ready .sb { color: var(--ink-2); }
  button.tile.ready:hover { background: color-mix(in srgb, var(--c) 26%, var(--panel)); transform: translateY(-1px); }
  /* Die gewählte Figur kann es jetzt: gefüllt, wie die Hauptaktion */
  button.tile.here { border-color: var(--c); background: var(--c); color: var(--f); box-shadow: var(--drop); }
  button.tile.here .ic, button.tile.here .sb { color: inherit; }
  button.tile.here:hover { filter: brightness(1.08); }
  button.tile.armed { border-color: var(--hi); background: color-mix(in srgb, var(--c) 22%, var(--panel)); box-shadow: inset 0 0 0 1px var(--hi); }
  button.tile.armed .sb { color: var(--hi); }
  button.tile:is(.wait, .used) { cursor: default; border-color: var(--line); }
  button.tile:is(.wait, .used) .ic { opacity: .7; }
  button.tile.used b { text-decoration: line-through; color: var(--muted); }
  .esc { position: absolute; top: 6px; right: 10px; font-size: var(--fs-12); color: var(--muted); text-decoration: underline; }
  .pulse { animation: tile-pulse var(--dur-loop) ease-in-out infinite; }
  @keyframes tile-pulse { 50% { box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 40%, transparent); } }
  :global(.no-motion) .pulse { animation: none; }
  @media (prefers-reduced-motion: reduce) { .pulse { animation: none; } .tile { transition: none; } }
  .more {
    width: 44px; min-height: 56px; display: grid; place-items: center; padding: 14px 12px; box-sizing: border-box;
    border-radius: var(--r-m); border: 1px solid var(--line); background: var(--panel); color: var(--muted); cursor: pointer;
  }
  .more:hover { color: var(--ink); background: var(--panel-2); }
  .aim { margin: 6px 0 0; padding: 7px 10px; border-radius: var(--r-s); font-size: var(--fs-14); line-height: 1.35; border: 1px solid; }
  .aim.hero { border-color: var(--hero-ink); background: color-mix(in srgb, var(--card-hero) 12%, transparent); }
  .aim.champ { border-color: var(--champ-ink); background: color-mix(in srgb, var(--card-champ) 14%, transparent); }
  .aim.evo { border-color: var(--evo-ink); background: color-mix(in srgb, var(--card-evo) 10%, transparent); }
  .hd .why { margin-left: auto; width: 12px; height: 12px; flex: none; color: var(--muted); }
  .texts { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  .texts li { display: grid; gap: 4px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
  .texts li:last-child { border-bottom: 0; }
  .texts b { display: flex; align-items: center; gap: 6px; font-weight: 600; }
  .texts small { color: var(--muted); font-weight: 400; font-size: var(--fs-13); }
  .texts p { margin: 0; font-size: var(--fs-14); line-height: 1.4; color: var(--ink-2); }
  .texts .st { color: var(--muted); font-size: var(--fs-13); }
  .texts .cost { color: var(--champ-ink); }
  .texts .ic { color: inherit; }
  .texts .evo .ic { color: var(--evo-ink); } .texts .hero .ic { color: var(--hero-ink); } .texts .champ .ic { color: var(--champ-ink); }
  /* Handy: kompakter, damit das Brett groß bleibt */
  @media (max-width: 639px), (orientation: portrait), (max-height: 519px) {
    .bar { gap: 5px; }
    .tile { min-height: 50px; padding: 5px 8px; }
    .hd b { font-size: var(--fs-13); }
    .sb { font-size: var(--fs-12); }
    .more { min-height: 50px; width: 40px; padding: 12px 10px; }
    .esc { display: none; }
  }
  /* Schmale Kacheln: die Symbole sitzen auf dem Rand, damit Name und Status die ganze Breite bekommen.
     Nach der Breite der Leiste, nicht des Fensters: in der Seitenspalte (Handy quer) ist sie viel schmaler. */
  @container (max-width: 559px) {
    .tile { padding: 3px; gap: 0; }
    .sb { line-height: 1.2; }
    .hd .ic, .hd .why { position: absolute; top: -7px; width: 12px; height: 12px; margin: 0; padding: 1px; box-sizing: content-box; border-radius: var(--r-pill); background: var(--panel); }
    .hd .ic { left: 6px; }
    .hd .why { right: 6px; }
    button.tile.here .hd .ic { background: var(--c); }
  }
  @container (max-width: 383px) {
    .seg { display: none; }
    .hd b { font-size: var(--fs-12); }
  }
  /* Große Schrift (em folgt der Browser-Schrift): Kacheln untereinander, damit Namen nicht mitten im Wort brechen */
  @media (max-width: 18em) {
    .bar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 5px; }
    .bar > .tile { grid-column: 1; }
    .bar > .more { grid-column: 2; grid-row: 1 / span 3; }
  }
</style>
