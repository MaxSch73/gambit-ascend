<script lang="ts">
  // Wartetreppe als Zeitvertreib, solange kein Gegner da ist (Lobby, Warteschlange). Reiner Schmuck, darum für Hilfstechnik unsichtbar.
  import { isStill, look, prefs } from './prefs.svelte';
  import { StairsScene, WALKERS } from './stairsScene';

  let box: HTMLElement, canvas: HTMLCanvasElement;
  let speaker = $state(0);
  let bubble = $state<[number, number] | null>(null);
  let bubbleW = $state(0), bubbleH = $state(0), width = $state(0);
  const SPEAK_S = 6;

  $effect(() => {
    void look.dark; // die Szene zeichnet ihre Figuren beim Anlegen
    const scene = new StairsScene(canvas);
    const still = isStill();
    let time = 0, last = 0, frame = 0, visible = true;
    const draw = () => { speaker = Math.floor(time / SPEAK_S) % WALKERS.length; bubble = scene.draw(time, speaker); };
    const run = (now: number) => {
      time += Math.min(.05, (now - (last || now)) / 1000);
      last = now;
      draw();
      frame = requestAnimationFrame(run);
    };
    let gone = false;
    const size = () => { if (gone) return; width = box.clientWidth; scene.layout(box.clientWidth, box.clientHeight); draw(); };
    const resize = new ResizeObserver(size);
    resize.observe(box);
    void document.fonts.ready.then(size); // Schrift an den Wänden
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !still) frame = requestAnimationFrame(run);
    });
    seen.observe(box);
    return () => { gone = true; cancelAnimationFrame(frame); resize.disconnect(); seen.disconnect(); };
  });
</script>

<div class="stairs" aria-hidden="true" bind:this={box}>
  <canvas bind:this={canvas}></canvas>
  <span class="say" class:on={bubble} bind:clientWidth={bubbleW} bind:clientHeight={bubbleH}
    style:transform={bubble ? 'translate(' + Math.min(width - bubbleW - 8, bubble[0]) + 'px,' + Math.max(6, bubble[1] - bubbleH) + 'px)' : undefined}>{WALKERS[speaker].line[prefs.lang]}</span>
</div>

<style>
  .stairs { position: relative; margin: 16px 0; height: clamp(13rem, 34vh, 20rem); border-radius: var(--r-l); overflow: hidden; background: var(--art-paper); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .say {
    position: absolute; left: 0; top: 0; width: max-content; max-width: 11rem; padding: 6px 12px; border-radius: var(--r-l); border-bottom-left-radius: 0;
    background: var(--art-cream); color: var(--art-plum); font-weight: 700; font-size: var(--fs-13); line-height: 1.25; opacity: 0; transition: opacity var(--dur-s) var(--ease);
  }
  .say.on { opacity: 1; }
</style>
