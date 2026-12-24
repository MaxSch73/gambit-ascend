<script lang="ts">
  // Eigene Karten mit Kurzsatz (Gastlobby und Start der ersten Online-Partie eines Gasts).
  import type { CardInfo } from './cards';

  let { cards }: { cards: CardInfo[] } = $props();
</script>

<ul class="card-gists">
  {#each cards as c (c.slot)}<li class={c.slot}><b>{c.label} · {c.name}:</b> {c.gist}</li>{/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: var(--fs-14); line-height: 1.4; text-align: left; }
  .evo b { color: var(--evo-ink); }
  .hero b { color: var(--hero-ink); }
  .champ b { color: var(--champ-ink); }
</style>
