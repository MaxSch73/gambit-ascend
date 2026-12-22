<script lang="ts">
  import type { Color, Kind, Loadout } from './core/chess';
  import { untrack } from 'svelte';
  import { prefs } from './lib/prefs.svelte';
  import { presetLine, presetName, t, type PresetId } from './lib/i18n';
  import { cardCatalog, type CardSlot } from './lib/cards';
  import { sameLoadout } from './lib/ui';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon from './lib/Icon.svelte';
  import CardText from './lib/CardText.svelte';

  let showFull = $state(false);
  const uid = $props.id();
  // cardsFirst (Blatt am Handy): erst die Karten, Regeltext und Vorlagen darunter
  let { loadout = $bindable(), color = 'w', readonly = false, start = 'evo', cardsFirst = false }: { loadout: Loadout; color?: Color; readonly?: boolean; start?: CardSlot; cardsFirst?: boolean } = $props();

  const PRESET_DEFS: { id: PresetId; l: Loadout }[] = [
    { id: 'balanced', l: { evo: 'n', hero: 'b', champ: 'k' } },
    { id: 'attack', l: { evo: 'b', hero: 'n', champ: 'q' } },
    { id: 'fortress', l: { evo: 'r', hero: 'p', champ: 'k' } },
    { id: 'classical', l: { evo: null, hero: null, champ: null } },
  ];

  const tr = $derived(t(prefs.lang));
  const slots = $derived(cardCatalog(prefs.lang));
  const presets = $derived(PRESET_DEFS.map((p) => ({ name: presetName(p.id, prefs.lang), line: presetLine(p.id, p.l, prefs.lang), l: p.l })));

  // Schmale Ansicht: mit diesem Reiter öffnen (Startseite öffnet am angetippten Kartenplatz)
  let tab = $state<CardSlot>(untrack(() => start));
  function pick(slot: CardSlot, k: Kind | null) {
    if (readonly) return;
    loadout = { ...loadout, [slot]: k } as Loadout;
  }
  /** „Eine Karte pro Figur“: In der Freien Wahl nur ein sanfter Hinweis, Spiegel-Match und Draft erzwingen es. */
  const clash = $derived(!readonly && loadout.evo !== null && loadout.evo === loadout.hero);
  const chosen = (slot: CardSlot) => slots.find((x) => x.id === slot)!.opts.find((o) => o.kind === loadout[slot]);
</script>

{#snippet presetBlock()}
  <div class="presets" role="group" aria-label={tr.presetsAria}>
    <span class="lbl">{tr.presetLabel}</span>
    <div class="preset-row">
      {#each presets as p}
        <button type="button" class="preset" class:on={sameLoadout(p.l, loadout)} onclick={() => (loadout = { ...p.l })}><b>{p.name}</b><small>{p.line}</small></button>
      {/each}
    </div>
  </div>
{/snippet}

<!-- Evolution: die Regel nennt die Ladung; die Karten verweisen per aria-describedby darauf -->
{#snippet ruleText(sl: (typeof slots)[number])}
  <p class="rule" id={sl.id === 'evo' ? `${uid}-evo-rule` : undefined}>{sl.rule}</p>
{/snippet}

<div class="picker-wrap">
<div class="picker" class:readonly>
  {#if !readonly && !cardsFirst}{@render presetBlock()}{/if}

  {#if clash}
    <p class="clash-note" role="status">
      <span class="clash-ic"><Icon name="diamond" /></span>
      <span><b>{tr.oneCardPerPiece}</b> · {tr.evoHeroConflict}</span>
    </p>
  {/if}

  {#if !readonly}
    <div class="tabs" role="tablist">
      {#each slots as sl}
        {@const c = chosen(sl.id)}
        <button type="button" class="tab {sl.id}" role="tab" aria-selected={tab === sl.id} class:on={tab === sl.id} onclick={() => (tab = sl.id)}>
          <span class="ic"><Icon name={sl.icon} /></span>
          <span class="tt">{sl.title}</span>
          <span class="cv">{c ? c.name : tr.emptySlot}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="cols">
    {#each slots as sl}
      <section class="col {sl.id}" class:show={tab === sl.id} aria-label={sl.title}>
        <header><span class="ic"><Icon name={sl.icon} /></span><h2>{sl.title}</h2></header>
        {#if !cardsFirst}{@render ruleText(sl)}{/if}
        <button type="button" class="btn-ghost btn-sm" aria-pressed={showFull} onclick={() => (showFull = !showFull)}>{showFull ? tr.cardGistOnly : tr.cardFullRuleAll}</button>
        <div class="opts" role={readonly ? undefined : 'radiogroup'} aria-label={readonly ? undefined : sl.title}>
          {#each sl.opts as o}
            {#if readonly}
              <div class="opt card">
                <CardDiagram slot={sl.id} kind={o.kind} {color} size={56} />
                <span class="body">
                  <span class="top"><b>{o.name}</b><span class="meta tnum">{o.meta}</span></span>
                  <span class="text"><CardText card={o} /></span>
                </span>
              </div>
            {:else}
              <button
                type="button"
                class="opt"
                role="radio"
                aria-checked={loadout[sl.id] === o.kind}
                class:on={loadout[sl.id] === o.kind}
                class:clash={clash && sl.id !== 'champ' && loadout[sl.id] === o.kind}
                aria-describedby={sl.id === 'evo' ? `${uid}-evo-rule` : undefined}
                onclick={() => pick(sl.id, o.kind)}
              >
                <CardDiagram slot={sl.id} kind={o.kind} {color} size={56} />
                <span class="body">
                  <span class="top"><b>{o.name}</b><span class="meta tnum">{o.meta}</span></span>
                  <span class="text">{showFull ? o.text : o.gist}</span>
                  {#if showFull && o.cost}<span class="cost"><b>{tr.drawback}</b> {o.cost}</span>{/if}
                </span>
              </button>
            {/if}
          {/each}
          {#if !readonly}
            <button
              type="button"
              class="opt empty"
              role="radio"
              aria-checked={loadout[sl.id] === null}
              class:on={loadout[sl.id] === null}
              onclick={() => pick(sl.id, null)}
            >
              <span class="body"><b>{tr.leaveEmpty}</b></span>
            </button>
          {/if}
        </div>
        {#if cardsFirst}{@render ruleText(sl)}{/if}
      </section>
    {/each}
  </div>
  {#if !readonly && cardsFirst}{@render presetBlock()}{/if}
</div>
</div>

<style>
  .picker-wrap { container-type: inline-size; }
  .picker { display: grid; gap: 14px; padding-bottom: 12px; }
  .presets { display: grid; gap: 6px; }
  .lbl { color: var(--muted); font-size: var(--fs-13); }
  .preset-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 6px; }
  .preset {
    display: grid; gap: 1px; align-content: start; text-align: left; padding: 7px 12px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: transparent; cursor: pointer; font-size: var(--fs-14);
  }
  .preset small { font-size: var(--fs-12); color: var(--muted); line-height: 1.35; }
  .preset:hover { background: var(--panel); }
  .preset.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); }
  .preset.on small { color: inherit; opacity: .8; }

  .clash-note {
    margin: 0; display: flex; gap: 8px; align-items: flex-start; padding: 8px 11px; border-radius: var(--r-s);
    font-size: var(--fs-13); line-height: 1.4; color: var(--ink-2); background: rgb(var(--evo-rgb) / .08); border: 1px solid rgb(var(--evo-rgb) / .45);
  }
  .clash-note b { font-weight: 600; color: var(--evo-hi); }
  .clash-ic { width: 12px; height: 12px; flex: none; margin-top: 3px; color: var(--evo-hi); --icon-rim: var(--evo-hi); }
  .opt.clash { box-shadow: inset 0 0 0 1px rgb(var(--evo-rgb) / .55); }

  .tabs { display: none; }
  .cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .col header { display: flex; align-items: center; gap: 8px; }
  .col h2 { margin: 0; font: 400 var(--fs-18)/1.2 var(--display); }
  .col .ic, .tab .ic { width: 13px; height: 13px; flex: none; }
  .evo .ic { color: var(--evo-hi); }
  .hero .ic { color: var(--hero-hi); }
  .champ .ic { color: var(--champ-hi); }
  .rule { margin: 4px 0 10px; color: var(--muted); font-size: var(--fs-13); line-height: 1.4; min-height: 2.8em; }
  .opts { display: grid; gap: 7px; }

  .opt {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 9px 11px 9px 9px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel); cursor: pointer; transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .opt.card { cursor: default; }
  .opt:not(.card):hover { background: var(--panel-2); }
  .body { display: grid; gap: 2px; min-width: 0; flex: 1; }
  .top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; }
  .top b { font-weight: 600; font-size: var(--fs-15); line-height: 1.25; }
  .meta { color: var(--muted); font-size: var(--fs-12); }
  .text { font-size: var(--fs-13); line-height: 1.38; color: var(--ink-2); }
  .cost { font-size: var(--fs-13); line-height: 1.38; color: var(--champ-hi); }
  .cost b { font-weight: 600; margin-right: 2px; }
  .opt.empty { padding: 9px 12px; color: var(--muted); }
  .opt.empty b { font-weight: 500; font-size: var(--fs-14); }

  .evo .opt.on { border-color: var(--evo); background: rgb(var(--evo-rgb) / .1); }
  .hero .opt.on { border-color: var(--hero-hi); background: rgb(var(--hero-rgb) / .12); }
  .champ .opt.on { border-color: var(--champ-hi); background: rgb(var(--champ-rgb) / .14); }
  .opt.empty.on { border-color: var(--muted); background: var(--panel-2); color: var(--ink); }

  /* Readonly (z. B. im Regelblatt): immer sauber einspaltig, nie gequetscht */
  .readonly { padding-bottom: 0; }
  .readonly .cols { grid-template-columns: 1fr; gap: 18px; }
  .readonly .rule { min-height: 0; }

  /* Container-Query: bei schmalem Container Slots als Tabs, eine Spalte sichtbar */
  @container (max-width: 720px) {
    .picker:not(.readonly) .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .tab {
      display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 0 6px;
      padding: 8px 10px; text-align: left; border-radius: var(--r-s); border: 1px solid var(--line);
      border-bottom-width: 3px; background: var(--panel); cursor: pointer; min-width: 0;
    }
    .tab .tt { font-weight: 600; font-size: var(--fs-14); }
    .tab .cv { grid-column: 1 / -1; font-size: var(--fs-12); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tab.on.evo { border-bottom-color: var(--evo); }
    .tab.on.hero { border-bottom-color: var(--hero-hi); }
    .tab.on.champ { border-bottom-color: var(--champ-hi); }
    .tab:not(.on) { opacity: .75; }
    .cols { grid-template-columns: 1fr; }
    .picker:not(.readonly) .col { display: none; }
    .picker:not(.readonly) .col.show { display: block; }
    .picker:not(.readonly) .col header { display: none; }
    .rule { min-height: 0; margin-top: 0; }
  }

  /* Schmale Ansicht (z. B. 390px): ausgewogenes 2×2-Raster statt einsamer "Klassisch"-Zeile */
  @container (max-width: 460px) {
    .preset-row { grid-template-columns: minmax(0, 1fr); }
  }
  .col > .btn-sm { margin-bottom: 8px; }
  /* Große Schrift: die Reiter stehen untereinander */
  @container (max-width: 17rem) { .picker:not(.readonly) .tabs { grid-template-columns: minmax(0, 1fr); } }
</style>
