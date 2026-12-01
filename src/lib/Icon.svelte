<script lang="ts" module>
  // Kleine geometrische Status-Icons (16er-Raster). Keine Schachfiguren, keine Emojis.
  export type IconName = 'diamond' | 'crown' | 'shield' | 'lock' | 'dots' | 'chevron' | 'sound' | 'mute' | 'close' | 'link' | 'share';
</script>

<script lang="ts">
  let { name, class: cls = '' }: { name: IconName; class?: string } = $props();
</script>

<svg class="icon {cls}" viewBox="0 0 16 16" aria-hidden="true">
  {#if name === 'diamond'}
    <path d="M8 1.6 14.4 8 8 14.4 1.6 8Z" />
  {:else if name === 'crown'}
    <path d="M2.6 12.8 1.6 4.8 5.1 7.6 8 2.4 10.9 7.6 14.4 4.8 13.4 12.8Z" />
  {:else if name === 'shield'}
    <path d="M8 1.5 13.6 3.6V8c0 3-2.4 5.4-5.6 6.5C4.8 13.4 2.4 11 2.4 8V3.6Z" />
  {:else if name === 'lock'}
    <path class="line" d="M5.2 7.2V5.3a2.8 2.8 0 0 1 5.6 0v1.9" />
    <rect x="3.2" y="7" width="9.6" height="7.2" rx="1.6" />
  {:else if name === 'dots'}
    {#each [4, 8, 12] as y}{#each [4, 8, 12] as x}<circle cx={x} cy={y} r={x === 8 && y === 8 ? 2.2 : 1.5} />{/each}{/each}
  {:else if name === 'chevron'}
    <path class="line" d="M3 10.5 8 5.5 13 10.5" />
  {:else if name === 'sound' || name === 'mute'}
    <path class="flat" d="M2.5 6h2.6L8.6 3v10L5.1 10H2.5Z" />
    {#if name === 'sound'}<path class="line thin" d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.8a6 6 0 0 1 0 8.4" />
    {:else}<path class="line thin" d="M11 6l3.4 4M14.4 6 11 10" />{/if}
  {:else if name === 'close'}
    <path class="line thin" d="M4 4l8 8M12 4l-8 8" />
  {:else if name === 'link'}
    <path class="line thin" d="M6.8 9.2l2.4-2.4M7.6 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.4 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1" />
  {:else if name === 'share'}
    <path class="line thin" d="M8 10V2.5M5 5.2 8 2.3l3 2.9M3.5 8.5v4.5h9V8.5" />
  {/if}
</svg>

<style>
  .icon { display: block; width: 100%; height: 100%; overflow: visible; }
  .icon :is(path, rect, circle) { fill: currentColor; stroke: var(--icon-rim, var(--ink-dark)); stroke-width: 1.4; stroke-linejoin: round; paint-order: stroke; }
  .icon .line { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  .icon .line.thin { stroke-width: 1.5; stroke-linejoin: round; }
  .icon .flat { stroke: none; }
</style>
