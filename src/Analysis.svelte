<script lang="ts" module>
  import type { Mark } from './lib/review';
  /** Glyphen wie im PGN-Standard (NAG ?!, ?, ??). */
  export const MARK_GLYPH: Record<Mark, string> = { inaccuracy: '?!', mistake: '?', blunder: '??' };
</script>

<script lang="ts">
  // Auswertung nach der Partie: Bewertungsleiste, Bewertungsgraph, Einstufung des gezeigten Zugs, Schlüsselmomente.
  import { play, type Action, type State } from './core/chess';
  import { displaySan } from './lib/san';
  import { MATE_CP, winChance, type GameReview } from './lib/review';
  import { keyMomentLabel, t, type Lang } from './lib/i18n';

  let {
    review,
    running,
    states,
    actions,
    sans,
    activePly,
    lang,
    onselect,
  }: {
    review: GameReview | null;
    running: boolean;
    states: State[];
    actions: Action[];
    /** Anzeige-Notation je Halbzug (wie die Zugliste). */
    sans: string[];
    activePly: number;
    lang: Lang;
    onselect: (ply: number) => void;
  } = $props();

  // ponytail: Texte lokal statt in i18n.ts, solange nur diese Komponente sie braucht
  const TX = {
    de: {
      title: 'Auswertung', running: 'Partie wird ausgewertet …', start: 'Ausgangsstellung', best: 'Besser war',
      graph: 'Bewertungsverlauf, Klick springt zum Zug', bar: 'Bewertung', white: 'Weiß', black: 'Schwarz', mate: 'Matt',
      inaccuracy: 'Ungenau', mistake: 'Fehler', blunder: 'Grober Fehler', good: 'Kein Fehler', moments: 'Wichtige Momente',
    },
    en: {
      title: 'Review', running: 'Analyzing the game…', start: 'Starting position', best: 'Better was',
      graph: 'Evaluation over time, click jumps to the move', bar: 'Evaluation', white: 'White', black: 'Black', mate: 'Mate',
      inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder', good: 'No error', moments: 'Key moments',
    },
  } as const;
  const tx = $derived(TX[lang]);

  const W = 600, H = 96;
  const plies = $derived(sans.length);
  const n = $derived(review ? Math.min(review.evals.length, plies + 1) : 0);
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * W : 0);
  const y = (cp: number) => ((1 - winChance(cp)) / 2) * H;

  const line = $derived(review ? review.evals.slice(0, n).map((e, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(e).toFixed(1)}`).join(' ') : '');
  const area = $derived(line ? `${line} L${x(n - 1).toFixed(1)} ${H} L0 ${H} Z` : '');
  const dots = $derived(
    review ? review.marks.slice(0, plies).flatMap((m, i) => (m ? [{ ply: i + 1, m, cx: x(i + 1), cy: y(review.evals[i + 1]) }] : [])) : [],
  );

  const cur = $derived(review ? review.evals[Math.min(activePly, n - 1)] ?? 0 : 0);
  const whiteShare = $derived(((winChance(cur) + 1) / 2) * 100);
  function fmt(cp: number): string {
    if (Math.abs(cp) >= MATE_CP - 100) return (cp > 0 ? '+' : '−') + tx.mate;
    const v = (cp / 100).toFixed(1);
    return cp > 0 ? '+' + v : cp < 0 ? '−' + v.slice(1) : '0.0';
  }
  const moveNo = (ply: number) => `${Math.floor((ply - 1) / 2) + 1}${ply % 2 ? '.' : '…'}`;

  /** Gezeigter Zug: Einstufung und, falls anders gespielt, die bessere Alternative in SAN. */
  const verdict = $derived.by(() => {
    if (!review || activePly < 1 || activePly > plies) return null;
    const i = activePly - 1;
    const mark = review.marks[i] ?? null;
    const best = review.best[i];
    let alt: string | null = null;
    if (mark && best && JSON.stringify(best) !== JSON.stringify(actions[i])) {
      const after = play(states[i], best);
      if (after) alt = displaySan(states[i], best, after, 'figurine', lang);
    }
    return { mark, alt };
  });

  const moments = $derived(
    review
      ? review.moments.flatMap((m) => {
          const idx = states.findIndex((s) => s.ply === m.ply);
          return idx >= 1 && idx <= plies ? [{ idx, kind: m.kind }] : [];
        })
      : [],
  );

  let hover = $state<number | null>(null);
  let svg: SVGSVGElement | undefined = $state();
  function plyAt(e: PointerEvent): number {
    const r = svg!.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
  }
</script>

<section class="ana" aria-label={tx.title}>
  {#if running && !review}
    <p class="note">{tx.running}</p>
  {:else if review && n > 1}
    <div class="bar" role="meter" aria-label={tx.bar} aria-valuemin={-1} aria-valuemax={1} aria-valuenow={winChance(cur)} aria-valuetext={fmt(cur)}>
      <span class="fill" style="width: {whiteShare}%"></span>
      <span class="val tnum" class:dark={whiteShare < 50}>{fmt(cur)}</span>
    </div>

    <div class="plot">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <svg
        bind:this={svg} viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label={tx.graph}
        onpointermove={(e) => (hover = plyAt(e))} onpointerleave={() => (hover = null)} onclick={(e) => onselect(plyAt(e))}
      >
        <path class="area" d={area} />
        <line class="zero" x1="0" x2={W} y1={H / 2} y2={H / 2} />
        <path class="line" d={line} />
        {#if activePly < n}<line class="now" x1={x(activePly)} x2={x(activePly)} y1="0" y2={H} />{/if}
        {#if hover !== null}<line class="hov" x1={x(hover)} x2={x(hover)} y1="0" y2={H} />{/if}
      </svg>
      <!-- Punkte als HTML, damit sie bei gestrecktem SVG rund bleiben -->
      {#each dots as d (d.ply)}
        <button
          type="button" class="dot {d.m}" style="left: {(d.cx / W) * 100}%; top: {(d.cy / H) * 100}%"
          aria-label="{moveNo(d.ply)} {sans[d.ply - 1]} {MARK_GLYPH[d.m]} {tx[d.m]}" onclick={() => onselect(d.ply)}
        ></button>
      {/each}
      {#if hover !== null}
        <div class="tip tnum" class:left={hover > (n - 1) / 2} style="left: {(x(hover) / W) * 100}%">
          {#if hover === 0}{tx.start}{:else}{moveNo(hover)} {sans[hover - 1]}{review.marks[hover - 1] ? ' ' + MARK_GLYPH[review.marks[hover - 1]!] : ''}{/if}
          <b>{fmt(review.evals[hover])}</b>
        </div>
      {/if}
    </div>

    {#if verdict}
      <p class="verdict" aria-live="polite">
        <span class="tnum">{moveNo(activePly)} {sans[activePly - 1]}</span>
        {#if verdict.mark}
          <span class="tag {verdict.mark}">{MARK_GLYPH[verdict.mark]} {tx[verdict.mark]}</span>
          {#if verdict.alt}<span class="alt">{tx.best} <b class="tnum">{verdict.alt}</b></span>{/if}
        {:else}
          <span class="ok">{tx.good}</span>
        {/if}
      </p>
    {/if}

    {#if moments.length}
      <div class="moments" role="group" aria-label={tx.moments}>
        {#each moments as m}
          <button type="button" class="mchip {m.kind}" class:on={activePly === m.idx} aria-pressed={activePly === m.idx} onclick={() => onselect(m.idx)}>
            <span class="tnum">{moveNo(m.idx)}</span> · {keyMomentLabel(m.kind, lang)}
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</section>

<style>
  .ana { display: grid; gap: 6px; --m-blunder: #d8432f; --m-mistake: #c98a1e; --m-inaccuracy: #4f86e8; }
  .note { margin: 0; font-size: 13px; color: var(--muted); }

  .bar { position: relative; height: 18px; border-radius: 4px; background: var(--ink-dark); border: 1px solid var(--line); overflow: hidden; }
  .fill { position: absolute; inset: 0 auto 0 0; background: var(--ink); transition: width var(--dur-m) var(--ease); }
  .val { position: absolute; left: 6px; top: 50%; transform: translateY(-50%); font-size: 11.5px; font-weight: 600; color: var(--ink-dark); }
  .val.dark { color: var(--ink); }

  .plot { position: relative; height: 72px; border-radius: 4px; background: var(--ink-dark); border: 1px solid var(--line); cursor: pointer; touch-action: pan-y; }
  svg { display: block; width: 100%; height: 100%; }
  .area { fill: var(--ink); opacity: .82; }
  .line { fill: none; stroke: var(--ink); stroke-width: 2; vector-effect: non-scaling-stroke; }
  .zero { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; opacity: .7; }
  .now { stroke: var(--evo-hi); stroke-width: 2; vector-effect: non-scaling-stroke; }
  .hov { stroke: var(--muted); stroke-width: 1; vector-effect: non-scaling-stroke; }

  .dot {
    position: absolute; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; padding: 0; border-radius: 50%;
    border: 2px solid var(--ink-dark); background: var(--c); cursor: pointer;
  }
  /* Trefferfläche größer als der Punkt */
  .dot::after { content: ''; position: absolute; inset: -8px; }
  .dot.blunder { --c: var(--m-blunder); width: 12px; height: 12px; margin: -6px 0 0 -6px; }
  .dot.mistake { --c: var(--m-mistake); }
  .dot.inaccuracy { --c: var(--m-inaccuracy); width: 8px; height: 8px; margin: -4px 0 0 -4px; }

  .tip {
    position: absolute; bottom: calc(100% + 4px); pointer-events: none; white-space: nowrap;
    padding: 3px 7px; border-radius: 4px; background: var(--panel-2); border: 1px solid var(--line); font-size: 12px; color: var(--ink);
  }
  .tip.left { transform: translateX(-100%); }
  .tip b { margin-left: 6px; }

  .verdict { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: 13.5px; }
  .tag { font-weight: 600; padding-left: 7px; border-left: 3px solid var(--c); }
  .tag.blunder { --c: var(--m-blunder); } .tag.mistake { --c: var(--m-mistake); } .tag.inaccuracy { --c: var(--m-inaccuracy); }
  .alt, .ok { color: var(--muted); }
  .alt b { color: var(--ink); font-weight: 600; }

  .moments { display: flex; flex-wrap: wrap; gap: 6px; }
  .mchip {
    height: 28px; padding: 0 9px; border-radius: 4px; border: 1px solid var(--line); border-left-width: 3px;
    background: var(--panel); font-size: 12.5px; cursor: pointer; white-space: nowrap;
  }
  .mchip:hover, .mchip.on { background: var(--panel-2); }
  .mchip.blunder { border-left-color: var(--danger); }
  .mchip.mistake { border-left-color: var(--evo); }
  .mchip.brilliant { border-left-color: var(--hero); }
  .mchip.turning { border-left-color: var(--muted); }
</style>
