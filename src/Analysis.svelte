<script lang="ts">
  // Partieanalyse nach der Partie: Bewertungsleiste, Bewertungsgraph, Karteneinsätze, Einstufung des gezeigten Zugs, Wendepunkte und Schlüsselmomente.
  import type { Action, State } from './core/chess';
  import {
    MARK_GLYPH, cardEvents, evalLabel, plyInsight, resolvedMoments, stepTurning, turningPlies, winChance,
    type GameReview,
  } from './lib/analysis';
  import Icon from './lib/Icon.svelte';
  import { speakable } from './lib/ui';
  import { keyMomentLabel, t, type Lang } from './lib/i18n';
  import { prefs } from './lib/prefs.svelte';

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

  const d = $derived(t(lang));
  const markText = $derived({ inaccuracy: d.anaInaccuracy, mistake: d.anaMistake, blunder: d.anaBlunder });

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
  const fmt = (cp: number) => evalLabel(cp, lang);
  const moveNo = (ply: number) => `${Math.floor((ply - 1) / 2) + 1}${ply % 2 ? '.' : '…'}`;

  /** Gezeigter Zug: Einstufung und, falls anders gespielt, die bessere Alternative in SAN. */
  const insight = $derived(plyInsight(review, states, actions, activePly, prefs.figurines ? 'figurine' : lang, lang));
  const verdict = $derived(insight ? { mark: insight.mark, alt: insight.altSan } : null);
  /** Ansage des gezeigten Zugs: wie sichtbar, aber ohne Figurinen und andere Symbole. */
  const spoken = (ply: number) => `${moveNo(ply)} ${speakable(sans[ply - 1] ?? '', lang)}`;
  const announcement = $derived(!verdict ? '' : [
    spoken(activePly),
    verdict.mark ? markText[verdict.mark] : d.anaGood,
    verdict.mark && verdict.alt ? `${d.anaBest} ${speakable(verdict.alt, lang)}` : '',
  ].filter(Boolean).join(', '));

  const moments = $derived(resolvedMoments(review, states).filter((m) => m.idx <= plies));

  const points = $derived(review ? turningPlies(review, states) : []);
  const prevPt = $derived(stepTurning(points, activePly, -1));
  const nextPt = $derived(stepTurning(points, activePly, 1));
  const cardName = $derived({ hero: d.anaCardHero, champ: d.anaCardChamp, evo: d.anaCardEvo });
  const plays = $derived(
    review ? cardEvents(states, actions).flatMap((kind, i) => (kind && i + 1 < n ? [{ ply: i + 1, kind, color: states[i].turn }] : [])) : [],
  );

  let hover = $state<number | null>(null);
  let svg: SVGSVGElement | undefined = $state();
  function plyAt(e: MouseEvent): number {
    const r = svg!.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
  }
</script>

<section class="ana" aria-label={d.anaTitle}>
  <p class="sr" aria-live="polite" aria-atomic="true">{announcement}</p>
  {#if running && !review}
    <p class="note">{d.analyzing}</p>
  {:else if review && n > 1}
    <div class="bar" role="meter" aria-label={d.anaBar} aria-valuemin={-1} aria-valuemax={1} aria-valuenow={winChance(cur)} aria-valuetext={fmt(cur)}>
      <span class="fill" style="width: {whiteShare}%"></span>
      <span class="val tnum" class:dark={whiteShare < 50}>{fmt(cur)}</span>
    </div>

    <div class="plot">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <svg
        bind:this={svg} viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label={d.anaGraph}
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
          aria-label="{spoken(d.ply)} {markText[d.m]}" onclick={() => onselect(d.ply)}
        ></button>
      {/each}
      <span class="side top" aria-hidden="true">{d.white}</span>
      <span class="side bot" aria-hidden="true">{d.black}</span>
      {#if hover !== null}
        <div class="tip tnum" class:left={hover > (n - 1) / 2} style="left: {(x(hover) / W) * 100}%">
          {#if hover === 0}{d.anaStart}{:else}{moveNo(hover)} {sans[hover - 1]}{review.marks[hover - 1] ? ' ' + MARK_GLYPH[review.marks[hover - 1]!] : ''}{/if}
          <b>{fmt(review.evals[hover])}</b>
        </div>
      {/if}
    </div>

    {#if verdict}
      <p class="verdict" aria-hidden="true">
        <span class="tnum">{moveNo(activePly)} {sans[activePly - 1]}</span>
        {#if verdict.mark}
          <span class="tag {verdict.mark}">{MARK_GLYPH[verdict.mark]} {markText[verdict.mark]}</span>
          {#if verdict.alt}<span class="alt">{d.anaBest} <b class="tnum">{verdict.alt}</b></span>{/if}
        {:else}
          <span class="ok">{d.anaGood}</span>
        {/if}
      </p>
    {/if}

    {#if plays.length}
      <div class="plays" role="group" aria-label={d.anaCards}>
        {#each plays as p (p.ply)}
          <button
            type="button" class="play {p.kind} {p.color}" style="left: {(x(p.ply) / W) * 100}%" onclick={() => onselect(p.ply)}
            aria-label="{spoken(p.ply)} · {p.color === 'w' ? d.white : d.black} · {cardName[p.kind]}" title={cardName[p.kind]}
          >{#if p.kind === 'hero'}<Icon name="diamond" />{:else if p.kind === 'champ'}<Icon name="crown" />{:else}<span aria-hidden="true">⚡</span>{/if}</button>
        {/each}
      </div>
    {/if}

    <div class="turns">
      <button type="button" class="mchip" disabled={prevPt === null} onclick={() => prevPt !== null && onselect(prevPt)}>{d.turnPrev}</button>
      <button type="button" class="mchip" disabled={nextPt === null} onclick={() => nextPt !== null && onselect(nextPt)}>{d.turnNext}</button>
    </div>

    {#if moments.length}
      <div class="moments" role="group" aria-label={d.keyMoments}>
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
  .ana { display: grid; gap: 6px; --m-blunder: var(--danger); --m-mistake: var(--mark-mistake); --m-inaccuracy: var(--mark-inaccuracy); }
  .note { margin: 0; font-size: var(--fs-13); color: var(--muted); }

  .bar { position: relative; height: 18px; border-radius: var(--r-xs); background: var(--side-b); border: 1px solid var(--line); overflow: hidden; }
  .fill { position: absolute; inset: 0 auto 0 0; background: var(--side-w); transition: width var(--dur-m) var(--ease); }
  .val { position: absolute; left: 6px; top: 50%; transform: translateY(-50%); font-size: var(--fs-12); font-weight: 600; color: var(--side-b); }
  .val.dark { left: auto; right: 6px; color: var(--side-w); }

  .plot { position: relative; height: 72px; border-radius: var(--r-xs); background: var(--side-b); border: 1px solid var(--line); cursor: pointer; touch-action: pan-y; }
  svg { display: block; width: 100%; height: 100%; }
  .area { fill: var(--side-w); opacity: .82; }
  .line { fill: none; stroke: var(--side-w); stroke-width: 2; vector-effect: non-scaling-stroke; }
  .zero { stroke: var(--line); stroke-width: 1; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; opacity: .7; }
  .now { stroke: var(--pick); stroke-width: 2; vector-effect: non-scaling-stroke; }
  .hov { stroke: var(--line); stroke-width: 1; vector-effect: non-scaling-stroke; }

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
    padding: 3px 7px; border-radius: var(--r-xs); background: var(--panel-2); border: 1px solid var(--line); font-size: var(--fs-12); color: var(--ink);
  }
  .tip.left { transform: translateX(-100%); }
  .tip b { margin-left: 6px; }

  .verdict { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: var(--fs-14); }
  .tag { font-weight: 600; padding-left: 7px; border-left: 3px solid var(--c); }
  .tag.blunder { --c: var(--m-blunder); } .tag.mistake { --c: var(--m-mistake); } .tag.inaccuracy { --c: var(--m-inaccuracy); }
  .alt, .ok { color: var(--muted); }
  .alt b { color: var(--ink); font-weight: 600; }

  .side { position: absolute; left: 6px; font-size: var(--fs-12); font-weight: 600; pointer-events: none; padding: 0 3px; background: var(--side-b); color: var(--side-w); }
  .side.top { top: 3px; } .side.bot { bottom: 3px; }

  .plays { position: relative; height: 22px; }
  .play {
    position: absolute; top: 0; width: 22px; height: 22px; margin-left: -11px; padding: 3px; border-radius: 50%;
    border: 1px solid var(--line); background: var(--panel); cursor: pointer; display: grid; place-items: center;
    font-size: var(--fs-12); line-height: 1; color: var(--c);
  }
  .play :global(.icon) { width: 100%; height: 100%; fill: currentColor; }
  .play.hero { --c: var(--hero-ink); } .play.champ { --c: var(--champ-ink); } .play.evo { --c: var(--evo-ink); }
  .play.b { background: var(--side-b); }
  .turns { display: flex; gap: 6px; }
  .mchip:disabled { opacity: .45; cursor: default; }

  .moments { display: flex; flex-wrap: wrap; gap: 6px; }
  .mchip {
    min-height: 28px; padding: 0 9px; border-radius: var(--r-xs); border: 1px solid var(--line);
    background: var(--panel); font-size: var(--fs-13); cursor: pointer; white-space: nowrap;
  }
  .mchip:hover, .mchip.on { background: var(--panel-2); }
  .mchip.blunder { border-color: color-mix(in srgb, var(--danger) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--danger) 10%, transparent), color-mix(in srgb, var(--danger) 10%, transparent)); }
  .mchip.mistake { border-color: var(--card-evo); background-image: linear-gradient(color-mix(in srgb, var(--card-evo) 12%, transparent), color-mix(in srgb, var(--card-evo) 12%, transparent)); }
  .mchip.turning { border-color: color-mix(in srgb, var(--muted) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--muted) 10%, transparent), color-mix(in srgb, var(--muted) 10%, transparent)); }

  @media (pointer: coarse) {
    .mchip { min-height: 44px; }
    /* Kartenmarken: eine 44 px hohe Zeile, die Marke bleibt klein */
    .plays { height: 44px; }
    .play { top: 11px; }
    .play::after { content: ''; position: absolute; inset: -12px -2px; } /* 44 px hoch; breiter verdeckte den Nachbarzug */
    /* Punkte: nur gut 24 px, sie liegen so dicht, dass größere Flächen benachbarte Züge verdecken */
    .dot::after { inset: -10px; }
  }
</style>
