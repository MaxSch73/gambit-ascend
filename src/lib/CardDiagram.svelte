<script lang="ts" module>
  let uid = 0;
</script>

<script lang="ts">
  // Schachbuch-Miniaturdiagramm für jede Karte (5×5, bzw. 7×7 beim Kamel-Sprung).
  import { other, type Color, type Kind } from '../core/chess';
  import { pieceUrl } from './pieces';
  import { prefs } from './prefs.svelte';

  let {
    slot,
    kind,
    color = 'w',
    size = 64,
  }: {
    slot: 'evo' | 'hero' | 'champ';
    kind: Kind;
    color?: Color;
    size?: number;
  } = $props();

  const id = 'cd-' + (++uid);
  const S = 20;
  const enemy = $derived(other(color));
  const isCamel = $derived(slot === 'evo' && kind === 'n');
  const grid = $derived(isCamel ? 7 : 5);
  const view = $derived(grid * S);

  const cells = $derived.by(() => {
    const out: { c: number; r: number; light: boolean }[] = [];
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) out.push({ c, r, light: (c + r) % 2 === 0 });
    }
    return out;
  });

  const cx = (c: number) => c * S + S / 2;
  const cy = (r: number) => r * S + S / 2;

  const KNIGHT_7 = [[2, 1], [4, 1], [5, 2], [5, 4], [4, 5], [2, 5], [1, 4], [1, 2]] as const;
  const CAMEL_7 = [[2, 0], [4, 0], [6, 2], [6, 4], [4, 6], [2, 6], [0, 4], [0, 2]] as const;
  const ORTHO_5 = [[2, 1], [3, 2], [2, 3], [1, 2]] as const;
  const KNIGHT_5 = [[1, 0], [3, 0], [4, 1], [4, 3], [3, 4], [1, 4], [0, 3], [0, 1]] as const;
  const RAY1_5 = [[2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [1, 2], [1, 1]] as const;
  const RAY2_5 = [[2, 0], [4, 0], [4, 2], [4, 4], [2, 4], [0, 4], [0, 2], [0, 0]] as const;
</script>

<svg
  class="diag"
  data-board={prefs.board}
  viewBox="0 0 {view} {view}"
  width={size}
  height={size}
  aria-hidden="true"
>
  <defs>
    <clipPath id="{id}-clip">
      <rect x="0" y="0" width={view} height={view} rx={isCamel ? 4 : 3} />
    </clipPath>
    <pattern id="{id}-frost" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="var(--hero-hi)" stroke-width="2.1" stroke-opacity="0.65" />
    </pattern>
  </defs>

  <g clip-path="url(#{id}-clip)">
    <!-- Brett-Raster in den aktiven Theme-Farben -->
    {#each cells as sq}
      <rect x={sq.c * S} y={sq.r * S} width={S} height={S} class={sq.light ? 'sq-l' : 'sq-d'} />
    {/each}

    <!-- ==================== EVOLUTIONEN ==================== -->
    {#if slot === 'evo' && kind === 'p'}
      <!-- Veteran: 1 Feld seitwärts -->
      <rect x={1 * S} y={2 * S} width={S} height={S} class="tint-evo" />
      <rect x={3 * S} y={2 * S} width={S} height={S} class="tint-evo" />
      <circle cx={cx(2)} cy={cy(1)} r="2.6" class="dot-base" />
      <path d="M40 50H32M60 50H68" class="halo-dark" stroke-width="4.4" />
      <path d="M40 50H32M60 50H68" class="stroke-evo" stroke-width="2.4" />
      <circle cx={cx(1)} cy={cy(2)} r="4.4" class="dot-evo" />
      <circle cx={cx(3)} cy={cy(2)} r="4.4" class="dot-evo" />
      <image href={pieceUrl(color, 'p')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />

    {:else if slot === 'evo' && kind === 'n'}
      <!-- Wilder Sprung: 3+1 Kamel-Sprung (7×7) -->
      {#each CAMEL_7 as [c, r]}
        <rect x={c * S} y={r * S} width={S} height={S} class="tint-evo" />
      {/each}
      {#each KNIGHT_7 as [c, r]}
        <circle cx={cx(c)} cy={cy(r)} r="3.2" class="dot-base" />
      {/each}
      {#each CAMEL_7 as [c, r]}
        <circle cx={cx(c)} cy={cy(r)} r="5.3" class="dot-evo" stroke-width="2" />
      {/each}
      <image href={pieceUrl(color, 'n')} x={3 * S - 2} y={3 * S - 2} width="24" height="24" />

    {:else if slot === 'evo' && kind === 'b'}
      <!-- Farbwechsler: 1 Feld gerade auf ein leeres Feld (ohne Schlagen) -->
      {#each ORTHO_5 as [c, r]}
        <rect x={c * S} y={r * S} width={S} height={S} class="tint-evo" />
      {/each}
      <path d="M10 10 90 90M90 10 10 90" class="guide" stroke-dasharray="3.2 3.2" />
      <path d="M50 40V33M60 50H67M50 60V67M40 50H33" class="halo-dark" stroke-width="4" />
      <path d="M50 40V33M60 50H67M50 60V67M40 50H33" class="stroke-evo" stroke-width="2.1" />
      {#each ORTHO_5 as [c, r]}
        <circle cx={cx(c)} cy={cy(r)} r="4.3" class="dot-evo" />
      {/each}
      <image href={pieceUrl(color, 'b')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />

    {:else if slot === 'evo' && kind === 'r'}
      <!-- Rammbock: springt über genau eine eigene Figur -->
      <rect x={3 * S} y={2 * S} width={S} height={S} class="tint-evo" />
      <rect x={4 * S} y={2 * S} width={S} height={S} class="tint-evo" />
      <circle cx={cx(1)} cy={cy(2)} r="2.6" class="dot-base" />
      <image href={pieceUrl(color, 'p')} x={2 * S + 1.5} y={2 * S + 1.5} width="17" height="17" opacity="0.92" />
      <path d="M15 41 Q45 11 70 40" class="halo-dark" stroke-width="5" />
      <path d="M15 41 Q45 11 70 40" class="stroke-evo" stroke-width="2.7" />
      <path d="M65.5 39.5 70.8 41.2 70.5 35.6" class="stroke-evo" stroke-width="2.4" />
      <path d="M74 50H86" class="halo-dark" stroke-width="4" />
      <path d="M74 50H86" class="stroke-evo" stroke-width="2.1" />
      <circle cx={cx(3)} cy={cy(2)} r="4.2" class="dot-evo" />
      <circle cx={cx(4)} cy={cy(2)} r="4.2" class="dot-evo" />
      <image href={pieceUrl(color, 'r')} x={0 * S + 1} y={2 * S + 1} width="18" height="18" />

    <!-- ==================== HELDEN ==================== -->
    {:else if slot === 'hero' && kind === 'p'}
      <!-- Schildträger: schützt sich (2 Züge) und die Nachbarn links & rechts (1 Zug) -->
      <rect x={1 * S} y={2 * S} width={3 * S} height={S} class="tint-hero" />
      <rect x="21.5" y="41.5" width="57" height="17" rx="3" class="halo-light" stroke-width="4.4" />
      <rect x="21.5" y="41.5" width="57" height="17" rx="3" class="stroke-hero" stroke-width="2.5" />
      <image href={pieceUrl(color, 'p')} x={1 * S + 1.5} y={2 * S + 1.5} width="17" height="17" opacity="0.9" />
      <image href={pieceUrl(color, 'p')} x={3 * S + 1.5} y={2 * S + 1.5} width="17" height="17" opacity="0.9" />
      <image href={pieceUrl(color, 'p')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />
      <!-- Kleines Schildzeichen über der Mitte -->
      <path d="M50 18 56 20.4V25c0 3.2-2.5 5.6-6 6.8-3.5-1.2-6-3.6-6-6.8v-4.6Z" class="fill-hero" />

    {:else if slot === 'hero' && kind === 'n'}
      <!-- Kundschafter: Platztausch mit eigenem Turm, Läufer oder Springer in Springer-Reichweite -->
      <rect x={1 * S} y={3 * S} width={S} height={S} class="tint-hero" />
      <rect x={3 * S} y={2 * S} width={S} height={S} class="tint-hero" />
      <rect x="21.2" y="61.2" width="17.6" height="17.6" rx="2.5" class="stroke-hero" stroke-width="2" />
      <rect x="61.2" y="41.2" width="17.6" height="17.6" rx="2.5" class="stroke-hero" stroke-width="2" />
      <!-- Doppelter Tauschbogen -->
      <path d="M34 57 Q44 37 62 42" class="halo-light" stroke-width="4.6" />
      <path d="M34 57 Q44 37 62 42" class="stroke-hero" stroke-width="2.5" />
      <path d="M57.5 39 63 42.3 58.6 46.2" class="stroke-hero" stroke-width="2.3" />
      <path d="M66 63 Q56 83 38 78" class="halo-light" stroke-width="4.6" />
      <path d="M66 63 Q56 83 38 78" class="stroke-hero" stroke-width="2.5" />
      <path d="M42.5 81 37 77.7 41.4 73.8" class="stroke-hero" stroke-width="2.3" />
      <image href={pieceUrl(color, 'n')} x={1 * S + 1} y={3 * S + 1} width="18" height="18" />
      <image href={pieceUrl(color, 'r')} x={3 * S + 1.5} y={2 * S + 1.5} width="17" height="17" opacity="0.96" />

    {:else if slot === 'hero' && kind === 'b'}
      <!-- Seher: Versteinerung (Stasis) – erste gegnerische Figur auf Diagonale eingefroren & unschlagbar -->
      <rect x={3 * S} y={1 * S} width={S} height={S} fill="url(#{id}-frost)" />
      <rect x={3 * S} y={1 * S} width={S} height={S} class="tint-hero" />
      <path d="M38 62 61 39" class="halo-light" stroke-width="4.6" stroke-dasharray="4.5 3.5" />
      <path d="M38 62 61 39" class="stroke-hero" stroke-width="2.6" stroke-dasharray="4.5 3.5" />
      <image href={pieceUrl(enemy, 'r')} x={3 * S + 1.5} y={1 * S + 1.5} width="17" height="17" opacity="0.8" />
      <!-- Frost-Kreuz (unbeweglich) -->
      <path d="M64.5 24.5 75.5 35.5M75.5 24.5 64.5 35.5" class="halo-dark" stroke-width="3.6" />
      <path d="M64.5 24.5 75.5 35.5M75.5 24.5 64.5 35.5" class="stroke-frost" stroke-width="1.8" />
      <!-- Kobalt-Schildring + kleines Schildzeichen (unschlagbar / Stasis) -->
      <circle cx={cx(3)} cy={cy(1)} r="9.4" class="halo-light" stroke-width="3.8" />
      <circle cx={cx(3)} cy={cy(1)} r="9.4" class="stroke-hero" stroke-width="2.2" />
      <path d="M70 9.5 74.8 11.4V14.8c0 2.4-1.9 4.2-4.8 5.1-2.9-.9-4.8-2.7-4.8-5.1v-3.4Z" class="fill-hero" />
      <image href={pieceUrl(color, 'b')} x={1 * S + 1} y={3 * S + 1} width="18" height="18" />

    {:else if slot === 'hero' && kind === 'r'}
      <!-- Bollwerk: 2 Züge unschlagbar, 1 Zug unbeweglich -->
      <rect x={2 * S} y={2 * S} width={S} height={S} fill="url(#{id}-frost)" />
      <rect x={2 * S} y={2 * S} width={S} height={S} class="tint-hero" />
      <!-- Äußere Bastions-Klammern -->
      <path
        d="M36 44V36H44M56 36H64V44M64 56V64H56M44 64H36V56"
        class="halo-light" stroke-width="4.4"
      />
      <path
        d="M36 44V36H44M56 36H64V44M64 56V64H56M44 64H36V56"
        class="stroke-hero" stroke-width="2.4"
      />
      <rect x="41.2" y="41.2" width="17.6" height="17.6" rx="2.5" class="stroke-hero" stroke-width="2.2" />
      <image href={pieceUrl(color, 'r')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />
      <!-- Schild + Schloss-Akzent -->
      <path d="M35 20 40 22V25.6c0 2.6-2 4.6-5 5.6-3-1-5-3-5-5.6V22Z" class="fill-hero" />
      <g transform="translate(59 19)">
        <path d="M2.6 5.2V3.6a2.4 2.4 0 0 1 4.8 0v1.6" fill="none" stroke="var(--ink-dark)" stroke-width="3" stroke-linecap="round" />
        <path d="M2.6 5.2V3.6a2.4 2.4 0 0 1 4.8 0v1.6" fill="none" stroke="var(--hero-hi)" stroke-width="1.7" stroke-linecap="round" />
        <rect x="1" y="5" width="8" height="6.2" rx="1.4" fill="var(--hero-hi)" stroke="var(--ink-dark)" stroke-width="1.3" />
      </g>

    <!-- ==================== CHAMPIONS ==================== -->
    {:else if slot === 'champ' && kind === 'k'}
      <!-- Monarch: gleitet bis zu 2 Felder gerade oder diagonal (ohne zu springen) -->
      {#each RAY1_5 as [c, r]}
        <rect x={c * S} y={r * S} width={S} height={S} class="tint-champ" />
      {/each}
      {#each RAY2_5 as [c, r]}
        <rect x={c * S} y={r * S} width={S} height={S} class="tint-champ" />
      {/each}
      {#each RAY2_5 as [c, r]}
        <line x1={cx(2)} y1={cy(2)} x2={cx(c)} y2={cy(r)} class="halo-light" stroke-width="3.8" />
      {/each}
      {#each RAY2_5 as [c, r]}
        <line x1={cx(2)} y1={cy(2)} x2={cx(c)} y2={cy(r)} class="stroke-champ" stroke-width="2" />
      {/each}
      {#each RAY1_5 as [c, r]}
        <circle cx={cx(c)} cy={cy(r)} r="2.7" class="dot-champ-soft" />
      {/each}
      {#each RAY2_5 as [c, r]}
        <rect
          x={cx(c) - 3.6} y={cy(r) - 3.6} width="7.2" height="7.2" rx="0.9"
          transform="rotate(45 {cx(c)} {cy(r)})"
          class="dia-champ"
        />
      {/each}
      <image href={pieceUrl(color, 'k')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />

    {:else if slot === 'champ' && kind === 'q'}
      <!-- Kaiserin: springt wie ein Springer (ohne Schach) -->
      {#each KNIGHT_5 as [c, r]}
        <rect x={c * S} y={r * S} width={S} height={S} class="tint-champ" />
      {/each}
      <path d="M53 41 Q67 28 69 15" class="halo-light" stroke-width="4.2" stroke-dasharray="4 3" />
      <path d="M53 41 Q67 28 69 15" class="stroke-champ" stroke-width="2.2" stroke-dasharray="4 3" />
      {#each KNIGHT_5 as [c, r]}
        <rect
          x={cx(c) - 3.8} y={cy(r) - 3.8} width="7.6" height="7.6" rx="1"
          transform="rotate(45 {cx(c)} {cy(r)})"
          class="dia-champ"
        />
      {/each}
      <image href={pieceUrl(color, 'q')} x={2 * S + 1} y={2 * S + 1} width="18" height="18" />

    {:else}
      <!-- Fallback -->
      <image href={pieceUrl(color, kind)} x={Math.floor(grid / 2) * S + 1} y={Math.floor(grid / 2) * S + 1} width="18" height="18" />
    {/if}
  </g>

  <!-- Feiner Buchdruck-Rahmen -->
  <rect x="0.75" y="0.75" width={view - 1.5} height={view - 1.5} rx={isCamel ? 4 : 3} class="frame" />
</svg>

<style>
  .diag { display: block; flex: none; border-radius: var(--r-xs); }
  .diag image { filter: drop-shadow(0 0 .8px rgb(var(--paper-rgb) / .4)); }
  .sq-l { fill: var(--sq-light); }
  .sq-d { fill: var(--sq-dark); }
  .frame { fill: none; stroke: rgb(var(--shade-rgb) / .65); stroke-width: 1.5; }

  .tint-evo { fill: rgb(var(--evo-rgb) / .24); }
  .tint-hero { fill: rgb(var(--hero-rgb) / .22); }
  .tint-champ { fill: rgb(var(--champ-rgb) / .2); }

  .guide { fill: none; stroke: rgb(var(--shade-rgb) / .34); stroke-width: 1.8; stroke-linecap: round; }
  .dot-base { fill: rgb(var(--shade-rgb) / .4); }
  .dot-evo { fill: var(--evo-hi); stroke: var(--ink-dark); stroke-width: 1.6; }
  .dot-champ-soft { fill: var(--champ); fill-opacity: 0.55; }

  .halo-dark { fill: none; stroke: var(--ink-dark); stroke-opacity: 0.72; stroke-linecap: round; stroke-linejoin: round; }
  .halo-light { fill: none; stroke: var(--ink); stroke-opacity: 0.78; stroke-linecap: round; stroke-linejoin: round; }
  .stroke-evo { fill: none; stroke: var(--evo-hi); stroke-linecap: round; stroke-linejoin: round; }
  .stroke-hero { fill: none; stroke: var(--hero); stroke-linecap: round; stroke-linejoin: round; }
  .stroke-frost { fill: none; stroke: var(--hero-hi); stroke-linecap: round; stroke-linejoin: round; }
  .stroke-champ { fill: none; stroke: var(--champ); stroke-linecap: round; stroke-linejoin: round; }

  .fill-hero { fill: var(--hero); stroke: var(--ink); stroke-width: 1.3; stroke-linejoin: round; paint-order: stroke; }
  .dia-champ { fill: var(--champ); stroke: var(--ink); stroke-width: 1.3; stroke-linejoin: round; paint-order: stroke; }
</style>
