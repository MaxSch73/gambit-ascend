<script lang="ts" module>
  // Kleine geometrische Status-Icons (16er-Raster). Keine Schachfiguren, keine Emojis.
  export type IconName =
    | 'diamond' | 'crown' | 'shield' | 'lock' | 'dots' | 'chevron'
    | 'sound' | 'mute' | 'close' | 'link' | 'share'
    | 'play' | 'puzzle' | 'learn' | 'more' | 'settings' | 'prev' | 'next' | 'first' | 'last' | 'flip' | 'eye' | 'info' | 'swap' | 'check' | 'user';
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
  {:else if name === 'play'}
    <path class="line thin" d="M5 3v10l8-5Z" />
  {:else if name === 'puzzle'}
    <path class="line thin" d="M2.5 6.5h3.2a1.6 1.6 0 1 1 3.2 0h4.6v3h-1.4a1.6 1.6 0 1 0 0 3.2h1.4v1.3H2.5Z" />
  {:else if name === 'learn'}
    <path class="line thin" d="M8 4.2C6.6 3 4.4 2.8 2.2 3.2v8.8c2.2-.4 4.4-.2 5.8 1 1.4-1.2 3.6-1.4 5.8-1V3.2c-2.2-.4-4.4-.2-5.8 1ZM8 4.2v8.6" />
  {:else if name === 'more'}
    <circle class="flat" cx="3.5" cy="8" r="1.4" /><circle class="flat" cx="8" cy="8" r="1.4" /><circle class="flat" cx="12.5" cy="8" r="1.4" />
  {:else if name === 'settings'}
    <path class="line thin" d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" /><circle class="flat" cx="10" cy="4.5" r="1.7" /><circle class="flat" cx="5.5" cy="8" r="1.7" /><circle class="flat" cx="11" cy="11.5" r="1.7" />
  {:else if name === 'prev'}
    <path class="line thin" d="M10 3.5 5.5 8 10 12.5" />
  {:else if name === 'next'}
    <path class="line thin" d="M6 3.5 10.5 8 6 12.5" />
  {:else if name === 'first'}
    <path class="line thin" d="M4.2 3.5v9M11.6 3.5 7.1 8l4.5 4.5" />
  {:else if name === 'last'}
    <path class="line thin" d="M4.4 3.5 8.9 8l-4.5 4.5M11.8 3.5v9" />
  {:else if name === 'flip'}
    <path class="line thin" d="M5 12.5v-9M2.8 5.7 5 3.5l2.2 2.2M11 3.5v9M8.8 10.3 11 12.5l2.2-2.2" />
  {:else if name === 'eye'}
    <path class="line thin" d="M1.8 8s2.4-4 6.2-4 6.2 4 6.2 4-2.4 4-6.2 4-6.2-4-6.2-4Z" />
    <circle class="flat" cx="8" cy="8" r="1.8" />
  {:else if name === 'info'}
    <circle class="line thin" cx="8" cy="8" r="6" />
    <path class="line thin" d="M8 7.5v3.3" />
    <circle class="flat" cx="8" cy="4.9" r="0.9" />
  {:else if name === 'swap'}
    <path class="line thin" d="M3 5.5h10M10.6 3.2 13 5.5l-2.4 2.3M13 10.5H3M5.4 8.2 3 10.5l2.4 2.3" />
  {:else if name === 'check'}
    <path class="line thin" d="M3.2 8.4 6.4 11.6 12.8 4.6" />
  {:else if name === 'user'}
    <circle class="line thin" cx="8" cy="5.4" r="2.6" />
    <path class="line thin" d="M2.8 13.6c.7-2.6 2.8-4 5.2-4s4.5 1.4 5.2 4" />
  {/if}
</svg>

<style>
  .icon { display: block; width: 100%; height: 100%; overflow: visible; }
  .icon :is(path, rect, circle) { fill: currentColor; stroke: var(--icon-rim, var(--ink-dark)); stroke-width: 1.4; stroke-linejoin: round; paint-order: stroke; }
  .icon .line { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  .icon .line.thin { stroke-width: 1.5; stroke-linejoin: round; }
  .icon .flat { stroke: none; }
</style>
