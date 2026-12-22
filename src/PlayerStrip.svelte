<script lang="ts">
  import { other, type State, type Color } from './core/chess';
  import { materialSummary } from './lib/ui';
  import { formatClock } from './lib/clock';
  import { pieceUrl } from './lib/pieces';
  import { prefs } from './lib/prefs.svelte';
  import { botStrength, matAdvAriaText, t } from './lib/i18n';
  import BotPortrait from './lib/BotPortrait.svelte';
  import type { BotPersona } from './lib/bots';
  import type { Snippet } from 'svelte';

  let {
    s,
    c,
    name,
    active,
    clockMs = null,
    clockRunning = false,
    reaction = null,
    thinking = false,
    bot,
    children,
  }: {
    s: State;
    c: Color;
    name: string;
    active: boolean;
    /** Restzeit dieser Seite (null = ohne Bedenkzeit). */
    clockMs?: number | null;
    clockRunning?: boolean;
    /** Kurzreaktion (Emote) dieser Seite, blendet von selbst aus. */
    reaction?: { text: string; seq: number } | null;
    /** Bot rechnet gerade: sichtbares Nachdenken an der Leiste. */
    thinking?: boolean;
    /** Bot-Persönlichkeit: Porträt und Elo statt nur des Farbpunkts. */
    bot?: BotPersona;
    /** Zusatzzeile (Karten-Chips des Gegners). */
    children?: Snippet;
  } = $props();

  const tr = $derived(t(prefs.lang));
  const colorName = $derived(c === 'w' ? tr.white : tr.black);
  const mat = $derived(materialSummary(s));
  const caps = $derived(mat.captured[c]);
  const adv = $derived(mat.diff[c]);
  const capColor = $derived(other(c));
  const lowTime = $derived(clockMs !== null && clockMs < 10_000);
</script>

<section
  class="strip"
  class:active
  aria-label={name === colorName ? name : `${name}, ${colorName}`}
>
  {#if bot}<BotPortrait {bot} size={34} />{/if}
  <div class="head">
    <div class="who">
      <span class="dot {c}"></span>
      <b class="name">{name}</b>
      {#if bot}<span class="muted tnum strength">{botStrength(bot, prefs.lang)}</span>
      {:else if name !== colorName}<span class="muted">{colorName}</span>{/if}
      {#if thinking}<span class="think" role="status" aria-label={tr.botThinking}><i></i><i></i><i></i></span>
      {:else if active}<span class="turn">{tr.toMoveBadge}</span>{/if}
      {#if reaction}{#key reaction.seq}<span class="react" role="status">{reaction.text}</span>{/key}{/if}
    </div>
    {#if caps.length || adv > 0}
      <div class="mat" aria-label={adv > 0 ? matAdvAriaText(adv, prefs.lang) : tr.capturedAria}>
        {#if caps.length}
          <span class="cap-pill">
            {#each caps as k, i}
              <img
                src={pieceUrl(capColor, k)}
                alt=""
                class:tight={i > 0 && caps[i - 1] === k}
              />
            {/each}
          </span>
        {/if}
        {#if adv > 0}<span class="adv tnum">+{adv}</span>{/if}
      </div>
    {/if}
  </div>

  {#if clockMs !== null}
    <span class="clock tnum" class:run={clockRunning} class:low={lowTime} role="timer" aria-label="{tr.timeControlLabel}: {formatClock(clockMs)}">
      {formatClock(clockMs)}
    </span>
  {/if}
  {@render children?.()}
</section>

<style>
  .strip {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-height: 48px; padding: 6px 10px; box-sizing: border-box;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-s); position: relative; transition: border-color var(--dur-s) var(--ease);
  }
  .strip.active { border-color: color-mix(in srgb, var(--ink) 70%, var(--line)); }
  .head { display: flex; align-items: center; gap: 4px 8px; min-width: 0; flex: 1 1 0; flex-wrap: wrap; }
  .who { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 9.375rem; }
  .muted { color: var(--muted); font-size: var(--fs-13); }
  /* Reicht die Breite nicht, rückt die Bot-Stärke unter den Namen, statt ihn zu kürzen */
  .who:has(.strength) { flex-wrap: wrap; row-gap: 0; }
  .strength { white-space: nowrap; }
  .turn { font-size: var(--fs-12); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-pill); padding: 0 8px; white-space: nowrap; }
  /* Bot denkt: drei Punkte laufen nacheinander auf */
  .think { display: inline-flex; gap: 3px; align-items: center; height: 18px; padding: 0 8px; border-radius: var(--r-pill); background: var(--panel-2); border: 1px solid var(--line); }
  .think i { width: 5px; height: 5px; border-radius: 50%; background: var(--ink); opacity: .3; animation: think var(--dur-loop) var(--ease-io) infinite; }
  .think i:nth-child(2) { animation-delay: .15s; } .think i:nth-child(3) { animation-delay: .3s; }
  @keyframes think { 30% { opacity: 1; translate: 0 -2px; } 60% { opacity: .3; translate: 0 0; } }
  :global(.no-motion) .think i { animation: none; opacity: .8; }
  @media (prefers-reduced-motion: reduce) { .think i { animation: none; opacity: .8; } }
  .dot { flex: none; width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(var(--paper-rgb) / .45); }
  .dot.w { background: var(--ink); } .dot.b { background: var(--table); }

  .mat { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
  .cap-pill {
    display: inline-flex; align-items: center; padding: 1px 4px; border-radius: var(--r-xs);
    background: var(--tile); box-shadow: inset 0 0 0 1px rgb(var(--shade-rgb) / .25);
  }
  .cap-pill img { width: 14px; height: 14px; display: block; margin-left: 1px; }
  .cap-pill img:first-child { margin-left: 0; }
  .cap-pill img.tight { margin-left: -4px; }
  .adv { font-size: var(--fs-12); font-weight: 600; color: var(--ink); }

  .react {
    font-size: var(--fs-12); line-height: 1.5; padding: 0 8px; border-radius: var(--r-pill);
    color: var(--ink); background: var(--panel-2); border: 1px solid var(--line);
    max-width: 8.75rem;
    animation: react-fade var(--dur-hold) var(--ease) forwards;
  }
  @keyframes react-fade { 0% { opacity: 0; } 8% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; } }
  :global(.no-motion) .react { animation: none; }
  /* ohne Animation bliebe die Blase im Endzustand des Ausblendens (unsichtbar): stehen lassen */
  @media (prefers-reduced-motion: reduce) { .react { animation: none; } }

  .clock {
    flex: none; font: 600 var(--fs-15)/1 var(--ui); color: var(--muted); padding: 6px 8px; border-radius: var(--r-xs);
    background: var(--table); border: 1px solid var(--line); min-width: 58px; text-align: center;
  }
  .clock.run { color: var(--ink); border-color: var(--muted); }
  .clock.low { color: var(--danger-ink); border-color: rgb(var(--danger-rgb) / .6); background: rgb(var(--danger-rgb) / .1); }

  /* Schmal (Mobil hoch oder flaches Querformat): Farbname weg, Rest bleibt einzeilig */
  @media (max-width: 639px), (orientation: portrait), (max-height: 519px) {
    .strip { padding: 4px 8px; gap: 6px 8px; }
    .think { height: 14px; padding: 0 5px; }
    .name { max-width: 6.875rem; font-size: var(--fs-15); }
    .react { max-width: 5.625rem; }
    .clock { font-size: var(--fs-14); padding: 5px 6px; min-width: 52px; }
  }
  /* Große Schrift (em folgt der Browser-Schrift): Name bricht um, statt gekürzt zu werden */
  @media (max-width: 18em) { .name { max-width: 100%; white-space: normal; overflow-wrap: anywhere; } .who { flex-wrap: wrap; } }
</style>
