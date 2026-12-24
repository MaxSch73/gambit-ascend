<script lang="ts" module>
  import { look } from './prefs.svelte';
  import { SPRITE, drawSprite, engrave, eyes, headOf, sprite } from './iso';
  // Jede Figur wird nur einmal gezeichnet
  const drawn = new Map<string, HTMLCanvasElement>();
</script>

<script lang="ts">
  // Bot als Schachfigur: im Ruhezustand Kupferstich (quiet), sonst farbig mit Augen. Keine echten Personen.
  import type { BotPersona } from './bots';

  let { bot, size = 44, quiet = false }: { bot: BotPersona; size?: number; quiet?: boolean } = $props();
  let canvas: HTMLCanvasElement;

  $effect(() => {
    const key = bot.id + quiet + (quiet && look.dark); // der Stich hat je Darstellung eigene Farben
    let image = drawn.get(key);
    if (!image) drawn.set(key, (image = quiet ? engrave(bot.kind, false) : sprite(bot.kind, bot.tone)));
    const px = (canvas.width = canvas.height = Math.round(size * Math.min(3, devicePixelRatio || 1)));
    const g = canvas.getContext('2d')!, unit = Math.min(px / .82, px / (headOf(bot.kind) * .82 + .62)); // jede Figur füllt ihr Feld
    g.translate(px / 2, px - .28 * unit);
    g.imageSmoothingQuality = 'high';
    drawSprite(g, image, unit);
    if (!quiet) eyes(g, bot.kind, unit, [SPRITE, -SPRITE / 4]);
  });
</script>

<canvas class="bot-portrait" bind:this={canvas} style:--s={size + 'px'} aria-hidden="true"></canvas>

<style>
  .bot-portrait { flex: none; width: var(--s); height: var(--s); }
</style>
