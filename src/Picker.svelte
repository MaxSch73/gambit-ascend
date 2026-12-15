<script lang="ts">
  import { EVOS, HEROES, CHAMPS, CHAMP_FIRST_PLY, type Loadout, type Kind, type Color } from './core/chess';
  import { untrack } from 'svelte';
  import { prefs } from './lib/prefs.svelte';
  import {
    champCopy, champMetaText, evoCopy, evoMetaText, heroCopy, heroMetaText,
    pieceName, presetLine, presetName, slotChampRuleText, t, type PresetId,
  } from './lib/i18n';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon, { type IconName } from './lib/Icon.svelte';

  let { loadout = $bindable(), color = 'w', readonly = false, start = 'evo' }: { loadout: Loadout; color?: Color; readonly?: boolean; start?: 'evo' | 'hero' | 'champ' } = $props();

  type Slot = 'evo' | 'hero' | 'champ';
  type Opt = { k: Kind; name: string; meta: string; text: string; cost?: string };
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  const PRESET_DEFS: { id: PresetId; l: Loadout }[] = [
    { id: 'balanced', l: { evo: 'n', hero: 'b', champ: 'k' } },
    { id: 'attack', l: { evo: 'b', hero: 'n', champ: 'q' } },
    { id: 'fortress', l: { evo: 'r', hero: 'p', champ: 'k' } },
    { id: 'classical', l: { evo: null, hero: null, champ: null } },
  ];

  const tr = $derived(t(prefs.lang));
  const slots = $derived<{ id: Slot; title: string; icon: IconName; rule: string; opts: Opt[] }[]>([
    {
      id: 'evo',
      title: tr.slotEvo,
      icon: 'chevron',
      rule: tr.slotEvoRule,
      opts: Object.entries(EVOS).map(([k, e]) => {
        const kind = k as Kind;
        const copy = evoCopy(kind, prefs.lang)!;
        return { k: kind, name: copy.name, meta: evoMetaText(pieceName(kind, prefs.lang), e!.need, prefs.lang), text: copy.text };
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
        return { k: kind, name: copy.name, meta: heroMetaText(pieceName(kind, prefs.lang)), text: copy.text };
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
  const presets = $derived(PRESET_DEFS.map((p) => ({ name: presetName(p.id, prefs.lang), line: presetLine(p.id, p.l, prefs.lang), l: p.l })));
  const same = (a: Loadout, b: Loadout) => a.evo === b.evo && a.hero === b.hero && a.champ === b.champ;

  // Schmale Ansicht: mit diesem Reiter öffnen (Startseite öffnet am angetippten Kartenplatz)
  let tab = $state<Slot>(untrack(() => start));
  function pick(slot: Slot, k: Kind | null) {
    if (readonly) return;
    loadout = { ...loadout, [slot]: k } as Loadout;
  }
  /** „Eine Karte pro Figur“: In der Freien Wahl nur ein sanfter Hinweis, Spiegel-Match und Draft erzwingen es. */
  const clash = $derived(!readonly && loadout.evo !== null && loadout.evo === loadout.hero);
  const chosen = (slot: Slot) => slots.find((x) => x.id === slot)!.opts.find((o) => o.k === loadout[slot]);
</script>

<div class="picker-wrap">
<div class="picker" class:readonly>
  {#if !readonly}
    <div class="presets" role="group" aria-label={tr.presetsAria}>
      <span class="lbl">{tr.presetLabel}</span>
      <div class="preset-row">
        {#each presets as p}
          <button type="button" class="preset" class:on={same(p.l, loadout)} onclick={() => (loadout = { ...p.l })}><b>{p.name}</b><small>{p.line}</small></button>
        {/each}
      </div>
    </div>
  {/if}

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
        <p class="rule">{sl.rule}</p>
        <div class="opts" role={readonly ? undefined : 'radiogroup'} aria-label={readonly ? undefined : sl.title}>
          {#each sl.opts as o}
            {#if readonly}
              <div class="opt card">
                <CardDiagram slot={sl.id} kind={o.k} {color} size={56} />
                <span class="body">
                  <span class="top"><b>{o.name}</b><span class="meta tnum">{o.meta}</span></span>
                  <span class="text">{o.text}</span>
                  {#if o.cost}<span class="cost"><b>{tr.drawback}</b> {o.cost}</span>{/if}
                </span>
              </div>
            {:else}
              <button
                type="button"
                class="opt"
                role="radio"
                aria-checked={loadout[sl.id] === o.k}
                class:on={loadout[sl.id] === o.k}
                class:clash={clash && sl.id !== 'champ' && loadout[sl.id] === o.k}
                onclick={() => pick(sl.id, o.k)}
              >
                <CardDiagram slot={sl.id} kind={o.k} {color} size={56} />
                <span class="body">
                  <span class="top"><b>{o.name}</b><span class="meta tnum">{o.meta}</span></span>
                  <span class="text">{o.text}</span>
                  {#if o.cost}<span class="cost"><b>{tr.drawback}</b> {o.cost}</span>{/if}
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
      </section>
    {/each}
  </div>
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
    font-size: var(--fs-13); line-height: 1.4; color: var(--ink-2); background: rgb(217 162 58 / .08); border: 1px solid rgb(217 162 58 / .45);
  }
  .clash-note b { font-weight: 600; color: var(--evo-hi); }
  .clash-ic { width: 12px; height: 12px; flex: none; margin-top: 3px; color: var(--evo-hi); --icon-rim: var(--evo-hi); }
  .opt.clash { box-shadow: inset 0 0 0 1px rgb(217 162 58 / .55); }

  .tabs { display: none; }
  .cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .col header { display: flex; align-items: center; gap: 8px; }
  .col h2 { margin: 0; font: 400 var(--fs-18)/1.2 var(--display); }
  .col .ic, .tab .ic { width: 13px; height: 13px; flex: none; }
  .evo .ic { color: var(--evo-hi); }
  .hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .champ .ic { color: var(--champ); --icon-rim: var(--ink); }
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

  .evo .opt.on { border-color: var(--evo); background: rgb(217 162 58 / .1); }
  .hero .opt.on { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .champ .opt.on { border-color: var(--champ); background: rgb(178 42 64 / .14); }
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
    .tab.on.hero { border-bottom-color: var(--hero); }
    .tab.on.champ { border-bottom-color: var(--champ); }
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
</style>
