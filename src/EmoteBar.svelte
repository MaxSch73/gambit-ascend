<script lang="ts">
  import { EMOTES, EMOTE_COOLDOWN_MS, emoteLabel, type EmoteId } from './lib/emotes';
  import { prefs } from './lib/prefs.svelte';
  import { t } from './lib/i18n';
  import Icon from './lib/Icon.svelte';
  import { returnFocus, takeFocus } from './lib/returnFocus';

  let {
    onsend,
    muted,
    ontoggleMute,
    cooldownMs = 0,
    disabled = false,
  }: {
    onsend: (id: EmoteId) => void;
    muted: boolean;
    ontoggleMute: () => void;
    cooldownMs?: number;
    disabled?: boolean;
  } = $props();

  let open = $state(false);
  let rootEl = $state<HTMLDivElement | undefined>(undefined);
  let localRemaining = $state(0);
  let localUntil = 0;
  let tickTimer: ReturnType<typeof setInterval> | undefined;

  const tr = $derived(t(prefs.lang));
  const activeCooldown = $derived(Math.max(cooldownMs, localRemaining));
  const cooling = $derived(activeCooldown > 0);
  const cooldownSec = $derived(Math.ceil(activeCooldown / 1000));
  const triggerDisabled = $derived(disabled || cooling);

  function startLocalCooldown() {
    localUntil = Date.now() + EMOTE_COOLDOWN_MS;
    localRemaining = EMOTE_COOLDOWN_MS;
    clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      const rem = Math.max(0, localUntil - Date.now());
      localRemaining = rem;
      if (rem <= 0) {
        clearInterval(tickTimer);
        tickTimer = undefined;
      }
    }, 120);
  }

  $effect(() => () => clearInterval(tickTimer));

  /** Am Fenster ausgerichtet statt am Knopf: der steht am Handy mittig oder in einer flachen Seitenspalte, die das Menü beschnitte. */
  function place(pop: HTMLElement) {
    const at = () => {
      const b = rootEl!.getBoundingClientRect();
      const gap = 6, edge = 8;
      const view = document.documentElement;
      pop.style.left = `${Math.max(edge, Math.min(b.right - pop.offsetWidth, view.clientWidth - pop.offsetWidth - edge))}px`;
      pop.style.top = `${Math.max(edge, Math.min(b.top - gap - pop.offsetHeight, view.clientHeight - pop.offsetHeight - edge))}px`;
    };
    at();
    addEventListener('resize', at);
    addEventListener('scroll', at, true);
    return () => {
      removeEventListener('resize', at);
      removeEventListener('scroll', at, true);
    };
  }

  function toggleOpen() {
    if (triggerDisabled) return;
    open = !open;
  }

  function pickEmote(id: EmoteId) {
    if (disabled || cooling) return;
    onsend(id);
    open = false;
    startLocalCooldown();
  }

  function onWindowPointerDown(e: PointerEvent) {
    if (!open || !rootEl) return;
    if (e.target instanceof Node && !rootEl.contains(e.target)) {
      open = false;
    }
  }

  function onWindowKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.stopPropagation(); // nur das Menü, nicht auch den Dialog darunter
      open = false;
    }
  }

  /** Verlässt der Fokus das Menü (Tab), schließt es. */
  function onFocusOut(e: FocusEvent) {
    if (e.relatedTarget instanceof Node && !rootEl?.contains(e.relatedTarget)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={onWindowKeyDown} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="emote-wrap" bind:this={rootEl} onkeydown={onWindowKeyDown} onfocusout={onFocusOut}>
  <button
    type="button"
    class="btn"
    class:open
    class:muted
    aria-disabled={triggerDisabled}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-label={tr.emotesLabel}
    title={muted ? `${tr.emotesLabel} (${tr.emotesMuted})` : tr.emotesLabel}
    onclick={toggleOpen}
  >
    <span class="glyph" aria-hidden="true">{muted ? '×' : '♔'}</span>
    <span class="lbl">
      {#if cooling}
        <span class="tnum">{cooldownSec}s</span>
      {:else}
        {tr.emotesLabel}
      {/if}
    </span>
  </button>

  {#if open}
    <div class="pop" role="dialog" aria-label={tr.emotesLabel} {@attach place}
      {@attach takeFocus('.item:not(:disabled)')} {@attach returnFocus(['.emote-wrap > button'])}>
      <div class="grid">
        {#each EMOTES as e}
          <button
            type="button"
            class="item"
            disabled={disabled || cooling}
            onclick={() => pickEmote(e.id)}
          >
            <span class="ic" aria-hidden="true">{e.icon}</span>
            <span class="tx">{emoteLabel(e.id, prefs.lang)}</span>
          </button>
        {/each}
      </div>

      <div class="foot">
        <span class="mute-lbl">
          <span class="mic"><Icon name={muted ? 'mute' : 'sound'} /></span>
          <span>{tr.emotesMuted}</span>
        </span>
        <button
          type="button"
          class="sw"
          role="switch"
          aria-checked={muted}
          aria-label={tr.emotesMuteToggle}
          onclick={ontoggleMute}
        >
          {muted ? tr.on : tr.off}
        </button>
      </div>
    </div>
  {/if}
</div>

<style>
  .emote-wrap { position: relative; display: inline-flex; }

  .btn {
    height: 36px; padding: 0 11px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel); cursor: pointer; font-size: var(--fs-14); white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    width: 100%;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  .btn:hover:not([aria-disabled='true']) { background: var(--panel-2); }
  .btn.open { border-color: var(--muted); background: var(--panel-2); }
  .btn.muted { color: var(--muted); }
  .btn[aria-disabled='true'] { opacity: .5; cursor: default; }
  .glyph { font-size: var(--fs-13); line-height: 1; color: var(--muted); }

  .pop {
    position: fixed; z-index: 35; /* Lage: place(); über der Kopfzeile, weil es im flachen Querformat bis dorthin reicht */
    width: min(296px, calc(100vw - 24px)); max-height: calc(100dvh - 16px); overflow: auto; box-sizing: border-box;
    padding: 8px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--panel); box-shadow: 0 10px 28px rgb(var(--black-rgb) / .48);
    display: grid; gap: 8px;
  }

  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); gap: 5px; }
  .item {
    display: flex; align-items: center; gap: 7px; text-align: left;
    padding: 7px 8px; border-radius: var(--r-s); border: 1px solid var(--line);
    background: var(--table); cursor: pointer; font-size: var(--fs-13); line-height: 1.25;
    min-width: 0;
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .item:hover:not(:disabled) { background: var(--panel-2); border-color: var(--muted); }
  .item:disabled { opacity: .45; cursor: default; }
  .ic {
    width: 18px; flex: none; text-align: center;
    font-weight: 600; font-size: var(--fs-12); color: var(--evo-hi);
  }
  .tx { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .foot {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding-top: 7px; border-top: 1px solid var(--line); font-size: var(--fs-13); color: var(--muted);
  }
  .mute-lbl { display: inline-flex; align-items: center; gap: 6px; }
  .mic { width: 13px; height: 13px; display: block; }
  .sw {
    height: 26px; padding: 0 9px; border-radius: var(--r-xs); border: 1px solid var(--line);
    background: transparent; cursor: pointer; font-size: var(--fs-12); color: var(--ink);
  }
  .sw:hover { background: var(--panel-2); }
  .sw[aria-checked='true'] {
    background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600;
  }
  @media (pointer: coarse) {
    .btn { height: auto; min-height: 44px; }
    .item, .sw { min-height: 44px; }
    .sw { height: auto; min-width: 44px; }
  }
</style>
