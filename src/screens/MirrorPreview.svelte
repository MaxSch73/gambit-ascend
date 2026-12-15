<script lang="ts">
  import CardDiagram from '../lib/CardDiagram.svelte';
  import { loadoutCards } from '../lib/cards';
  import { prefs } from '../lib/prefs.svelte';
  import { pieceName, t } from '../lib/i18n';
  import type { Color, Loadout } from '../core/chess';
  import { rerollMirror } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
  let { lo, color }: { lo: Loadout; color: Color } = $props();
  const cards = $derived(loadoutCards(lo, prefs.lang));
</script>

<div class="mirror-box">
  <div class="mirror-head">
    <div>
      <h2>{tr.mirrorLoadoutTitle}</h2>
      <p class="muted">{tr.formatMirrorDesc}</p>
    </div>
    <button type="button" class="btn-ghost btn-sm" onclick={rerollMirror}>{tr.rerollMirror}</button>
  </div>
  <div class="mirror-grid">
    {#each cards as c (c.slot)}
      <div class="mcard {c.slot}">
        <CardDiagram slot={c.slot} kind={c.kind} {color} size={48} />
        <div class="mbody">
          <span class="mtag {c.slot}">{c.label} · {pieceName(c.kind, prefs.lang)}</span>
          <b>{c.name}</b>
          <small>{c.text}{#if c.cost}{' '}<span class="cost"><b>{tr.drawback}:</b> {c.cost}</span>{/if}</small>
        </div>
      </div>
    {/each}
  </div>
</div>

<style>
  h2 { font: 400 var(--fs-18)/1.2 var(--display); margin: 0; }
  .muted { color: var(--muted); }
  /* Spiegel-Loadout Vorschau */
  /* Ohne eigenen Rahmen: die Karten sind die Kästen, die Überschrift gruppiert */
  .mirror-box { display: grid; gap: 12px; padding: 4px 0; }
  .mirror-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .mirror-head p { margin: 2px 0 0; font-size: var(--fs-14); }
  .mirror-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .mcard {
    display: flex; gap: 10px; align-items: flex-start; padding: 9px 10px; border-radius: var(--r-s);
    background: var(--panel); border: 1px solid var(--line);
  }
  .mcard.evo { border-color: color-mix(in srgb, var(--evo) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--evo) 10%, transparent), color-mix(in srgb, var(--evo) 10%, transparent)); }
  .mcard.hero { border-color: color-mix(in srgb, var(--hero-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--hero) 10%, transparent), color-mix(in srgb, var(--hero) 10%, transparent)); }
  .mcard.champ { border-color: color-mix(in srgb, var(--champ-hi) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--champ) 10%, transparent), color-mix(in srgb, var(--champ) 10%, transparent)); }
  .mbody { display: grid; gap: 2px; min-width: 0; }
  .mtag { font-size: var(--fs-12); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
  .mtag.evo { color: var(--evo-hi); }
  .mtag.hero { color: var(--hero-hi); }
  .mtag.champ { color: var(--champ-hi); }
  .mbody b { font-size: var(--fs-15); font-weight: 600; }
  .mbody small { font-size: var(--fs-13); color: var(--muted); line-height: 1.35; }
  @media (max-width: 760px) {
    .mirror-grid { grid-template-columns: 1fr; }
  }
</style>
