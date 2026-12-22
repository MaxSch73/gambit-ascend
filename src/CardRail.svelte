<script lang="ts">
  import type { Action, Color, State } from './core/chess';
  import { railCards, spotSquares, type CardSlot, type RailCard } from './lib/cards';
  import { pieceUrl } from './lib/pieces';
  import { prefs, toggleCardText } from './lib/prefs.svelte';
  import { pieceName, t } from './lib/i18n';
  import Icon from './lib/Icon.svelte';
  import BottomSheet from './lib/BottomSheet.svelte';
  import CardText from './lib/CardText.svelte';
  import { coachSteps, coachText } from './lib/coach';
  import { hintDue } from './lib/onboarding';
  import { hints } from './lib/onboarding.svelte';

  let {
    s,
    c,
    name,
    legal,
    onspot,
    onuse,
    pulse = false,
    row = false,
    variant = 'full',
    hints: showHints = false,
    readonly = false,
    onhint,
  }: {
    s: State;
    c: Color;
    name: string;
    /** Bereits berechnete legale Aktionen der Stellung (spart erneute Zuggenerierung für „Einsetzen“). */
    legal?: readonly Action[];
    /** Hover/Fokus auf eine Karte: betroffene eigene Figuren auf dem Brett hervorheben (null = aus). */
    onspot?: (spot: { slot: CardSlot; squares: number[] } | null) => void;
    /** „Einsetzen“ im Karten-Sheet: Held bzw. Champion jetzt einsetzen (nur gesetzt, wenn die Seite ziehen darf). */
    onuse?: (slot: 'hero' | 'champ') => void;
    /** Punkt „bereit“ pulsiert (die ersten Partien). */
    pulse?: boolean;
    /** Unter 400 px statt Chips eine Icon-Zeile mit Kurzstatus (Gegnerleiste). */
    row?: boolean;
    /** full: Karten mit Text (Seitenspalte); chips: kompakte Chips, Details im Blatt. */
    variant?: 'full' | 'chips';
    /** Einführung: Hinweiskasten, sobald eine Karte zum ersten Mal einsetzbar ist (nur eigene Seite im Spiel). */
    hints?: boolean;
    /** Zuschauer und Replay: nur Zustände, kein „Einsetzen“. */
    readonly?: boolean;
    /** Die Figuren der Hinweiskarte leuchten auf dem Brett (null = kein Hinweis). */
    onhint?: (spot: { slot: CardSlot; squares: number[] } | null) => void;
  } = $props();
  let open = $state(false);
  /** Erklärung zu Ladung/entwickelt an der Evolution aufgeklappt (Info-Knopf am Status). */
  let why = $state(false);
  const uid = $props.id();

  const tr = $derived(t(prefs.lang));
  const cards = $derived(railCards(s, c, prefs.lang, onuse ? legal : undefined));
  // Einmal fällig, bleibt der Hinweis, bis die Karte eingesetzt ist (auch wenn sie zwischendurch nicht bereit ist)
  let latched = $state<CardSlot[]>([]);
  $effect(() => {
    if (!showHints || variant !== 'full') return;
    const due = cards.filter((x) => hintDue(hints.seen, x.slot, x.slot === 'evo' ? x.on : x.canDeploy)).map((x) => x.slot);
    if (due.some((x) => !latched.includes(x))) latched = [...new Set([...latched, ...due])];
  });
  const hint = $derived(showHints && variant === 'full' ? cards.find((x) => latched.includes(x.slot) && !hints.seen.includes(x.slot)) ?? null : null);
  $effect(() => { onhint?.(hint ? { slot: hint.slot, squares: spotSquares(s, c, hint.kind) } : null); });
  const canUse = (card: RailCard) => !!onuse && card.canDeploy;

  function spot(card: RailCard | null) {
    if (!onspot) return;
    if (!card) return onspot(null);
    onspot({ slot: card.slot, squares: spotSquares(s, c, card.kind) });
  }
</script>

{#snippet list()}
  <!-- Fokus auf einen Knopf der Karte oder Zeigen auf die Karte hebt ihre Figuren auf dem Brett hervor -->
  <ul aria-label="{tr.cardsHeading}: {name}">
    {#each cards as card (card.slot)}
      <li
        class="card {card.slot}" class:on={card.on} class:off={card.off} class:hinted={hint?.slot === card.slot} aria-describedby={card.hint ? `${uid}-why` : undefined}
        onmouseenter={() => spot(card)} onmouseleave={() => spot(null)}
        onfocusin={() => spot(card)} onfocusout={() => spot(null)}
      >
        <div class="top">
          <span class="ic"><Icon name={card.icon} /></span>
          <span class="ptile"><img src={pieceUrl(c, card.kind)} alt="" /></span>
          <b class="nm">{card.name}</b>
          <span class="meta">{card.label} · {pieceName(card.kind, prefs.lang)}</span>
        </div>
        {#if prefs.cardText || variant === 'chips' || hint?.slot === card.slot}
          <div class="tx"><CardText {card} /></div>
        {/if}
        {#if hint?.slot === card.slot}
          <!-- Einführung: erster Einsatz dieser Karte, die Schritte des Kartenkurses; die Figur leuchtet auf dem Brett -->
          <p class="hl">{tr.hintTitle}</p>
          <ol class="steps">{#each coachSteps(card.slot, card.kind) as key}<li>{coachText(tr[key], card.name, pieceName(card.kind, prefs.lang))}</li>{/each}</ol>
        {/if}
        <p class="st tnum">
          {card.status}
          {#if card.hint}
            <button type="button" class="why" aria-expanded={why} aria-controls="{uid}-why" aria-label={tr.termInfoEvo} onclick={() => (why = !why)}><Icon name="info" /></button>
          {/if}
        </p>
        {#if card.hint}<p id="{uid}-why" class="whytx" hidden={!why}>{card.hint}</p>{/if}
        {#if variant === 'full'}
          <!-- Desktop-Kartenspalte (nur dort sichtbar, Regeln und Breakpoint in Game.svelte): Zustandsbalken und „Einsetzen“ über denselben Weg wie die Fähigkeitenleiste -->
          <div class="gauge" role="progressbar" aria-label={card.status} aria-valuemin={0} aria-valuemax={card.bar.of} aria-valuenow={card.bar.n}>
            <i style:width="{(100 * card.bar.n) / card.bar.of}%"></i>
          </div>
          {#if card.slot !== 'evo' && !readonly}
            <button type="button" class="use big" class:lit={canUse(card)} disabled={!canUse(card)} onclick={() => { spot(null); onuse!(card.slot as 'hero' | 'champ'); }}>{tr.deploy}</button>
          {/if}
        {:else if card.slot !== 'evo' && canUse(card)}
          <button type="button" class="use" onclick={() => { open = false; spot(null); onuse!(card.slot as 'hero' | 'champ'); }}>{tr.deploy}</button>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#if variant === 'chips'}
  {#if cards.length}
    {#if row}
      <!-- Schmal: Gegnerkarten als eine Zeile aus Icon und Kurzstatus, Tipp öffnet die Details -->
      <button
        type="button" class="icons" aria-haspopup="dialog"
        aria-label="{cards.map((x) => `${x.name}, ${x.label}, ${x.short}`).join('; ')}. {tr.cardsOfAria}"
        onclick={() => (open = true)}
      >
        <!-- Kurzstatus als Pseudo-Inhalt: als sichtbarer Text müsste der Name ihn an einem Stück wiederholen -->
        {#each cards as card (card.slot)}
          <span class="ir {card.slot}" class:on={card.on}><Icon name={card.icon} /><span class="tnum" data-c={card.short}></span></span>
        {/each}
      </button>
    {/if}
    <div class="chips" class:row role="group" aria-label="{tr.cardsHeading}: {name}">
      {#each cards as card (card.slot)}
        <button
          type="button" class="chip {card.slot}" class:on={card.on} aria-haspopup="dialog"
          onclick={() => (open = true)}
          onmouseenter={() => spot(card)} onmouseleave={() => spot(null)}
          onfocus={() => spot(card)} onblur={() => spot(null)}
        >
          <span class="cn"><Icon name={card.icon} /><span class="cnt">{card.name}</span><span class="sr">, {card.label}, </span></span>
          <span class="cs tnum">
            {#if card.seg}<span class="seg" aria-hidden="true">{#each { length: card.seg.of } as _, i}<i class:f={i < card.seg.n}></i>{/each}</span>{/if}
            <span class="pt" aria-hidden="true" class:pulse={pulse && card.slot !== 'evo' && canUse(card)}>{card.on ? '●' : '○'}</span> <span class="sh">{card.short}</span><span class="ti">{card.tiny ?? card.short}</span>
          </span>
          <span class="sr">. {tr.cardsOfAria}</span>
        </button>
      {/each}
    </div>
    {#if open}
      <BottomSheet title="{tr.cardsHeading}: {name}" onclose={() => { open = false; spot(null); }}>
        <div class="in-sheet">{@render list()}</div>
      </BottomSheet>
    {/if}
  {/if}
{:else}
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
    {@render list()}
  {/if}
</section>
{/if}

<style>
  .rail { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 5px; min-width: 0; min-height: 0; }
  .card.hinted { border-width: 2px; box-shadow: 0 0 0 2px color-mix(in srgb, var(--hc) 35%, transparent); }
  .card.evo { --hc: var(--evo-hi); } .card.hero { --hc: var(--hero-hi); } .card.champ { --hc: var(--champ-hi); }
  .card.hinted { border-color: var(--hc); }
  .hl { margin: 0; font: 600 var(--fs-12)/1.2 var(--ui); letter-spacing: .06em; text-transform: uppercase; color: var(--hc); }
  .steps { margin: 0; padding-left: 1.3em; display: grid; gap: 2px; font-size: var(--fs-13); line-height: 1.35; color: var(--ink-2); }
  .rh { display: flex; align-items: center; gap: 7px; font-size: var(--fs-13); color: var(--muted); min-width: 0; }
  .who { font-weight: 600; letter-spacing: .04em; text-transform: uppercase; min-width: 0; line-height: 1.2; overflow-wrap: anywhere; }
  .dot { flex: none; width: 10px; height: 10px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(var(--paper-rgb) / .45); }
  .dot.w { background: var(--ink); } .dot.b { background: var(--table); }
  .tg {
    margin-left: auto; flex: none; width: 28px; height: 28px; padding: 5px; border: 0; border-radius: var(--r-xs);
    background: transparent; color: var(--muted); cursor: pointer;
  }
  .tg :global(svg) { transform: rotate(90deg); transition: transform var(--dur-s) var(--ease); }
  .tg[aria-pressed='true'] :global(svg) { transform: rotate(-90deg); }
  .tg:hover { color: var(--ink); background: var(--panel-2); }
  @media (pointer: coarse) {
    .tg { position: relative; }
    .tg::after { content: ''; position: absolute; inset: -8px; } /* Tippfläche 44 px */
  }
  .none { margin: 0; font-size: var(--fs-14); color: var(--muted); }

  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; align-content: start; overflow: auto; min-height: 0; }
  .card {
    display: grid; gap: 2.5px; padding: 6px 10px 7px; border-radius: var(--r-s); min-width: 0;
    background: var(--panel); border: 1px solid var(--line);
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .card:hover, .card:focus-within { background: var(--panel-2); border-right-color: var(--muted); border-top-color: var(--muted); border-bottom-color: var(--muted); }
  .card.evo { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); } .card.evo .ic { color: var(--evo-hi); }
  .card.hero { border-color: color-mix(in srgb, var(--hero-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); } .card.hero .ic { color: var(--hero-hi); }
  .card.champ { border-color: color-mix(in srgb, var(--champ-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); } .card.champ .ic { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .card.champ.on .ic { color: var(--champ-hi); }
  .card.off { opacity: .6; } .card.off .nm { text-decoration: line-through; }

  .top { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .ic { width: 13px; height: 13px; flex: none; }
  .ptile {
    width: 24px; height: 24px; flex: none; display: inline-flex; align-items: center; justify-content: center;
    border-radius: var(--r-xs); background: var(--tile); box-shadow: inset 0 0 0 1px rgb(var(--shade-rgb) / .24);
  }
  .ptile img { width: 20px; height: 20px; display: block; }
  .nm { font-weight: 600; font-size: var(--fs-15); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { margin-left: auto; font-size: var(--fs-12); color: var(--muted); white-space: nowrap; }
  .tx, .st { margin: 0; font-size: var(--fs-14); line-height: 1.38; }
  .tx { color: var(--ink-2); }
  .cost { color: var(--champ-hi); }
  .st { font-size: var(--fs-13); line-height: 1.3; color: var(--muted); }
  .card.evo.on .st { color: var(--evo-hi); }
  .why {
    position: relative; display: inline-grid; place-items: center; width: 22px; height: 22px; margin-left: 2px; padding: 4px; vertical-align: middle;
    border: 0; border-radius: var(--r-xs); background: transparent; color: var(--muted); cursor: pointer;
  }
  .why::after { content: ''; position: absolute; inset: -11px; } /* Tippfläche 44 px */
  .why:hover, .why[aria-expanded='true'] { color: var(--ink); background: var(--panel-2); }
  .whytx { margin: 0; font-size: var(--fs-13); line-height: 1.38; color: var(--ink-2); }
  .card.hero.on .st { color: var(--hero-hi); }
  .card.champ.on .st { color: var(--champ-hi); }

  /* Chips: Farbe je Slot, Zustand als Text plus ●/○, Ladung als Segmente */
  .chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .chip {
    --c: var(--evo); --f: var(--on-evo); position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; justify-items: start; text-align: left;
    min-height: 44px; padding: 4px 10px; border-radius: var(--r-m); border: 2px solid var(--c); background: transparent; color: var(--ink); cursor: pointer; min-width: 0;
  }
  .chip.hero { --c: var(--hero); --f: var(--on-mech); } .chip.champ { --c: var(--champ); --f: var(--on-mech); }
  .chip.on { background: var(--c); color: var(--f); }
  .chip:hover { filter: brightness(1.1); }
  .cn { display: inline-flex; align-items: center; gap: 4px; font: 600 var(--fs-13)/1.2 var(--ui); hyphens: auto; overflow-wrap: break-word; max-width: 100%; }
  .cnt { min-width: 0; overflow: hidden; text-overflow: ellipsis; overflow-wrap: normal; } /* eigener Knoten: ein zu langes Wort endet mit „…“, statt am Chiprand abgeschnitten zu werden */
  .cn :global(svg) { width: 12px; height: 12px; flex: none; }
  .cs { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0 5px; font-size: var(--fs-12); line-height: 1.2; }
  .seg { display: inline-flex; gap: 2px; }
  .seg i { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid currentColor; box-sizing: border-box; }
  .seg i.f { background: currentColor; }
  /* Nur für den Namen des Chips. Links oben und gestaucht, damit der unsichtbare Text nicht über den Chip hinausreicht */
  .chip .sr { left: 0; top: 0; scale: .02; transform-origin: 0 0; }
  .use { justify-self: start; min-height: 44px; padding: 0 16px; border-radius: var(--r-m); border: 2px solid var(--c, var(--line)); background: transparent; color: var(--ink); font: 600 var(--fs-14)/1 var(--ui); cursor: pointer; }
  .card.hero .use { --c: var(--hero); } .card.champ .use { --c: var(--champ); }
  .use:hover { background: var(--panel-2); }
  .gauge, .use.big { display: none; } /* Desktop-Kartenspalte: Game.svelte blendet sie ein */
  .pt.pulse { display: inline-block; animation: pt-pulse var(--dur-loop) ease-in-out infinite; }
  @keyframes pt-pulse { 50% { transform: scale(1.5); opacity: .6; } }
  .icons, .ti { display: none; }
  /* Unter 400 px: eigene Chips einzeilig (Icon, Name mit „…“, Kurzstatus), Gegnerkarten als Icon-Zeile */
  @media (max-width: 399px) {
    .chips.row { display: none; }
    .icons {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; width: 100%; min-height: 44px; padding: 0 2px; border: 0; background: none; color: var(--muted); cursor: pointer;
      font: 600 var(--fs-12)/1 var(--ui); white-space: nowrap;
    }
    .ir { display: inline-flex; align-items: center; gap: 4px; }
    .ir .tnum::after { content: attr(data-c); }
    .ir :global(svg) { width: 12px; height: 12px; flex: none; }
    .ir.evo :global(svg) { color: var(--evo-hi); } .ir.hero :global(svg) { color: var(--hero-hi); } .ir.champ :global(svg) { color: var(--champ-hi); }
    .ir.on.evo { color: var(--evo-hi); } .ir.on.hero { color: var(--hero-hi); } .ir.on.champ { color: var(--champ-hi); }
    .chips { display: flex; flex-wrap: nowrap; }
    .chip { flex: 1 1 auto; display: flex; align-items: center; gap: 4px; padding: 0 6px; white-space: nowrap; }
    .cn { flex: 1 1 auto; min-width: 0; overflow: hidden; }
    .cnt { white-space: nowrap; }
    .cs { flex: none; flex-wrap: nowrap; gap: 0 3px; }
    .seg, .sh, .pt:not(.pulse) { display: none; } /* Zustand zeigen Füllung und Text; der Puls der ersten Partien bleibt */
    .ti { display: inline; }
  }
  .in-sheet ul { overflow: visible; }
  .in-sheet .card { cursor: default; }
  @media (max-width: 639px), (orientation: portrait) {
    .chips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .chip { padding: 5px 6px; }
    .cn { font-size: var(--fs-13); gap: 3px; }
  }

  /* Große Monitore (z. B. Full HD 1920×1080): noch etwas großzügigere Lesbarkeit */
  @media (min-width: 1600px) and (min-height: 960px) {
    ul { gap: 7px; }
    .card { gap: 3px; padding: 7px 12px 8px; }
    .nm { font-size: var(--fs-16); }
    .meta { font-size: var(--fs-13); }
    .tx { font-size: var(--fs-14); line-height: 1.42; }
    .st { font-size: var(--fs-13); }
  }
  @media (min-width: 2200px) and (min-height: 1200px) {
    .nm { font-size: var(--fs-18); }
    .meta { font-size: var(--fs-14); }
    .tx { font-size: var(--fs-16); }
    .st { font-size: var(--fs-15); }
  }

  /* Kompaktere Höhe auf 1366×768 oder im schmalen Seitenstreifen, damit 2×3 Karten ohne Scrollbalken sitzen */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 820px),
         (min-width: 640px) and (orientation: landscape) and (max-width: 1199px) {
    .rail { gap: 3px; }
    .rh { font-size: var(--fs-13); }
    ul { gap: 4.5px; }
    .card { gap: 1.5px; padding: 4.5px 9px 5.5px; }
    .ptile { width: 22px; height: 22px; }
    .ptile img { width: 18px; height: 18px; }
    .nm { font-size: var(--fs-15); }
    .tx { font-size: var(--fs-13); line-height: 1.34; }
    .st { font-size: var(--fs-12); }
  }

  /* Hochformat/Tablet: Karten nebeneinander, wenn Platz ist */
  @media (max-width: 639px), (orientation: portrait) {
    ul { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); overflow: visible; }
  }
  /* Im Blatt ist Platz nach unten: Namen brechen um, statt bei großer Schrift zu verschwinden */
  .in-sheet .top { flex-wrap: wrap; }
  .in-sheet .nm { white-space: normal; overflow-wrap: break-word; min-width: 0; }
</style>
