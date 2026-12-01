<script lang="ts">
  import { EVOS, HEROES, CHAMPS, NAMES, type State, type Color } from './core/chess';
  import { ownTurnsUntil } from './lib/ui';
  import { pieceUrl } from './lib/pieces';
  import Icon from './lib/Icon.svelte';

  let { s, c, name, active }: { s: State; c: Color; name: string; active: boolean } = $props();

  const lo = $derived(s.loadout[c]);
  const colorName = $derived(c === 'w' ? 'Weiß' : 'Schwarz');
  const champWait = $derived(ownTurnsUntil(s.ply, s.champReady[c], c));
  const empty = $derived(!lo.evo && !lo.hero && !lo.champ);
</script>

<section class="strip" class:active aria-label={name === colorName ? name : `${name}, ${colorName}`}>
  <div class="who">
    <span class="dot {c}"></span>
    <b class="name">{name}</b>
    {#if name !== colorName}<span class="muted">{colorName}</span>{/if}
    {#if active}<span class="turn">am Zug</span>{/if}
  </div>
  <ul class="slots">
    {#if lo.evo}
      {@const e = EVOS[lo.evo]!}
      <li class="chip evo" title="Evolution {e.name} ({NAMES[lo.evo]}, ab {e.need} Zügen): {e.text}">
        <span class="ic"><Icon name="chevron" /></span><img src={pieceUrl(c, lo.evo)} alt="" />
        <span class="nm">{e.name}</span><em class="tnum">{e.need}</em>
      </li>
    {/if}
    {#if lo.hero}
      {@const h = HEROES[lo.hero]!}
      <li class="chip hero" class:used={s.heroUsed[c]} title="Held {h.name} ({NAMES[lo.hero]}, 1×): {h.text}">
        <span class="ic"><Icon name="diamond" /></span><img src={pieceUrl(c, lo.hero)} alt="" />
        <span class="nm">{h.name}</span><em>{s.heroUsed[c] ? 'weg' : '1×'}</em>
      </li>
    {/if}
    {#if lo.champ}
      {@const ch = CHAMPS[lo.champ]}
      <li class="chip champ" class:ready={!champWait} title="Champion {ch.name} (alle {ch.cooldown} Züge): {ch.text} Nachteil: {ch.cost}">
        <span class="ic"><Icon name="crown" /></span><img src={pieceUrl(c, lo.champ)} alt="" />
        <span class="nm">{ch.name}</span><em class="tnum">{champWait ? champWait : 'bereit'}</em>
      </li>
    {/if}
    {#if empty}<li class="chip none">Klassisch</li>{/if}
  </ul>
</section>

<style>
  .strip { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; position: relative; }
  .strip.active::before { content: ''; position: absolute; left: -1px; top: 6px; bottom: 6px; width: 3px; border-radius: 2px; background: var(--ink); }
  .who { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
  .name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .muted { color: var(--muted); font-size: 13px; }
  .turn { font-size: 12px; color: var(--ink); border: 1px solid var(--line); border-radius: 99px; padding: 0 8px; white-space: nowrap; }
  .dot { flex: none; width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(241 233 218 / .4); }
  .dot.w { background: #f4efe4; } .dot.b { background: #15120f; }
  .slots { display: flex; gap: 6px; list-style: none; margin: 0; padding: 0; flex: none; }
  .chip { display: flex; align-items: center; gap: 4px; height: 28px; padding: 0 8px 0 6px; border-radius: 4px; background: var(--panel-2); border: 1px solid var(--line); font-size: 13px; white-space: nowrap; cursor: help; }
  .chip img { width: 20px; height: 20px; }
  .chip .ic { width: 11px; height: 11px; }
  .chip em { font-style: normal; font-size: 12px; color: var(--muted); }
  .chip.evo { border-left: 3px solid var(--evo); } .chip.evo .ic { color: var(--evo-hi); }
  .chip.hero { border-left: 3px solid var(--hero); } .chip.hero .ic { color: var(--hero); --icon-rim: var(--ink); }
  .chip.hero.used { opacity: .55; } .chip.hero.used .nm { text-decoration: line-through; }
  .chip.champ { border-left: 3px solid var(--champ); } .chip.champ .ic { color: var(--ink-dark); --icon-rim: var(--champ-hi); }
  .chip.champ.ready .ic { color: var(--champ); --icon-rim: var(--ink); } .chip.champ.ready em { color: var(--champ-hi); }
  .chip.none { color: var(--muted); cursor: default; }
  /* Desktop-Seitenspalte: Name oben, Slots darunter mit Namen */
  @media (min-width: 900px) and (orientation: landscape) and (min-height: 560px) {
    .strip { flex-wrap: wrap; padding: 8px 12px; }
    .slots { width: 100%; flex-direction: column; gap: 4px; }
    .chip { gap: 6px; }
    .chip .nm { flex: 1; }
  }
  /* Mobil: nur Icon, Figur und Zustand */
  @media (max-width: 899px), (orientation: portrait), (max-height: 559px) { .chip .nm, .muted, .turn { display: none; } }
</style>
