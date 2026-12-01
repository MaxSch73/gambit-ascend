<script lang="ts">
  import { EVOS, HEROES, CHAMPS, NAMES, CHAMP_FIRST_PLY, type Loadout, type Kind, type Color } from './core/chess';
  import { pieceUrl } from './lib/pieces';
  import Icon, { type IconName } from './lib/Icon.svelte';

  let { loadout = $bindable(), color = 'w', readonly = false }: { loadout: Loadout; color?: Color; readonly?: boolean } = $props();

  type Slot = 'evo' | 'hero' | 'champ';
  type Opt = { k: Kind; name: string; meta: string; text: string; cost?: string };
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  const SLOTS: { id: Slot; title: string; icon: IconName; rule: string; opts: Opt[] }[] = [
    {
      id: 'evo', title: 'Evolution', icon: 'chevron', rule: 'Passiv. Lädt sich durch eigene Züge auf, Schlagen zählt doppelt.',
      opts: Object.entries(EVOS).map(([k, e]) => ({ k: k as Kind, name: e!.name, meta: NAMES[k as Kind] + ' · ab ' + e!.need + ' Zügen', text: e!.text })),
    },
    {
      id: 'hero', title: 'Held', icon: 'diamond', rule: 'Aktiv, einmal pro Partie, statt eines Zugs.',
      opts: Object.entries(HEROES).map(([k, h]) => ({ k: k as Kind, name: h!.name, meta: NAMES[k as Kind] + ' · 1×', text: h!.text })),
    },
    {
      id: 'champ', title: 'Champion', icon: 'crown', rule: `Aktiv, ab dem ${firstMove}. Zug, danach mit Abklingzeit.`,
      opts: Object.entries(CHAMPS).map(([k, c]) => ({ k: k as Kind, name: c.name, meta: NAMES[k as Kind] + ' · alle ' + c.cooldown + ' Züge', text: c.text, cost: c.cost })),
    },
  ];
  const PRESETS: { name: string; l: Loadout }[] = [
    { name: 'Ausgewogen', l: { evo: 'n', hero: 'b', champ: 'k' } },
    { name: 'Angriff', l: { evo: 'b', hero: 'n', champ: 'q' } },
    { name: 'Festung', l: { evo: 'r', hero: 'p', champ: 'k' } },
    { name: 'Klassisch', l: { evo: null, hero: null, champ: null } },
  ];
  const same = (a: Loadout, b: Loadout) => a.evo === b.evo && a.hero === b.hero && a.champ === b.champ;

  let tab = $state<Slot>('evo');
  function pick(slot: Slot, k: Kind | null) {
    if (readonly) return;
    loadout = { ...loadout, [slot]: k } as Loadout;
  }
  const chosen = (slot: Slot) => SLOTS.find((x) => x.id === slot)!.opts.find((o) => o.k === loadout[slot]);
</script>

<div class="picker" class:readonly>
  {#if !readonly}
    <div class="presets" role="group" aria-label="Vorlagen">
      <span class="lbl">Vorlage</span>
      {#each PRESETS as p}
        <button class="preset" class:on={same(p.l, loadout)} onclick={() => (loadout = { ...p.l })}>{p.name}</button>
      {/each}
    </div>
  {/if}

  <div class="tabs" role="tablist">
    {#each SLOTS as sl}
      {@const c = chosen(sl.id)}
      <button class="tab {sl.id}" role="tab" aria-selected={tab === sl.id} class:on={tab === sl.id} onclick={() => (tab = sl.id)}>
        <span class="ic"><Icon name={sl.icon} /></span>
        <span class="tt">{sl.title}</span>
        {#if !readonly}<span class="cv">{c ? c.name : 'leer'}</span>{/if}
      </button>
    {/each}
  </div>

  <div class="cols">
    {#each SLOTS as sl}
      <section class="col {sl.id}" class:show={tab === sl.id} aria-label={sl.title}>
        <header><span class="ic"><Icon name={sl.icon} /></span><h3>{sl.title}</h3></header>
        <p class="rule">{sl.rule}</p>
        <div class="opts" role="radiogroup" aria-label={sl.title}>
          {#each sl.opts as o}
            <button class="opt" role="radio" aria-checked={loadout[sl.id] === o.k} class:on={!readonly && loadout[sl.id] === o.k} disabled={readonly} onclick={() => pick(sl.id, o.k)}>
              <img src={pieceUrl(color, o.k)} alt="" />
              <span class="body">
                <span class="top"><b>{o.name}</b><span class="meta tnum">{o.meta}</span></span>
                <span class="text">{o.text}</span>
                {#if o.cost}<span class="cost"><b>Nachteil</b> {o.cost}</span>{/if}
              </span>
            </button>
          {/each}
          {#if !readonly}
            <button class="opt empty" role="radio" aria-checked={loadout[sl.id] === null} class:on={loadout[sl.id] === null} onclick={() => pick(sl.id, null)}>
              <span class="body"><b>Leer lassen</b></span>
            </button>
          {/if}
        </div>
      </section>
    {/each}
  </div>
</div>

<style>
  .picker { display: grid; gap: 14px; }
  .presets { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .lbl { color: var(--muted); font-size: 13px; margin-right: 4px; }
  .preset { height: 32px; padding: 0 12px; border-radius: 99px; border: 1px solid var(--line); background: transparent; cursor: pointer; font-size: 14px; }
  .preset:hover { background: var(--panel); }
  .preset.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }

  .tabs { display: none; }
  .cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; align-items: start; }
  .col header { display: flex; align-items: center; gap: 8px; }
  .col h3 { margin: 0; font: 600 18px/1.2 var(--display); }
  .col .ic, .tab .ic { width: 13px; height: 13px; flex: none; }
  .evo .ic { color: var(--evo-hi); }
  .hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .champ .ic { color: var(--champ); --icon-rim: var(--ink); }
  .rule { margin: 4px 0 10px; color: var(--muted); font-size: 13px; line-height: 1.4; }
  .opts { display: grid; gap: 6px; }

  .opt {
    display: flex; gap: 10px; align-items: flex-start; text-align: left; width: 100%;
    padding: 10px 12px 10px 10px; border-radius: 6px; border: 1px solid var(--line); border-left-width: 3px;
    background: var(--panel); cursor: pointer;
  }
  .opt:hover:not(:disabled) { background: var(--panel-2); }
  .opt:disabled { cursor: default; color: inherit; }
  .opt img { width: 34px; height: 34px; flex: none; }
  .body { display: grid; gap: 2px; min-width: 0; }
  .top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; }
  .top b { font-weight: 600; font-size: 15px; }
  .meta { color: var(--muted); font-size: 12px; }
  .text { font-size: 13px; line-height: 1.4; color: #d7ccbb; }
  .cost { font-size: 13px; line-height: 1.4; color: var(--champ-hi); }
  .cost b { font-weight: 600; margin-right: 2px; }
  .opt.empty { padding: 8px 12px; color: var(--muted); }
  .opt.empty b { font-weight: 500; font-size: 14px; }
  .evo .opt.on { border-color: var(--evo); background: rgb(217 162 58 / .1); }
  .hero .opt.on { border-color: var(--hero); background: rgb(47 107 216 / .12); }
  .champ .opt.on { border-color: var(--champ); background: rgb(178 42 64 / .14); }
  .opt.empty.on { border-color: var(--muted); background: var(--panel-2); color: var(--ink); }

  /* Schmal: Slots als Tabs, eine Spalte sichtbar */
  @media (max-width: 760px) {
    .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .tab { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 0 6px; padding: 8px 10px; text-align: left; border-radius: 6px; border: 1px solid var(--line); border-bottom-width: 3px; background: var(--panel); cursor: pointer; min-width: 0; }
    .tab .tt { font-weight: 600; font-size: 14px; }
    .tab .cv { grid-column: 1 / -1; font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tab.on.evo { border-bottom-color: var(--evo); } .tab.on.hero { border-bottom-color: var(--hero); } .tab.on.champ { border-bottom-color: var(--champ); }
    .tab:not(.on) { opacity: .75; }
    .cols { grid-template-columns: 1fr; }
    .col { display: none; } .col.show { display: block; }
    .col header { display: none; }
    .rule { margin-top: 0; }
    .readonly .tabs { display: none; }
    .readonly .col { display: block; }
    .readonly .col header { display: flex; margin-top: 8px; }
  }
</style>
