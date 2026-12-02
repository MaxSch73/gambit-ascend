<script lang="ts">
  // Zuschauer: Brett, Uhren, Züge und Ergebnis einer Online-Partie, schreibgeschützt (Stand aus watch.svelte.ts).
  import Game, { type ClockView } from '../Game.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatResultReason, t, winsText } from '../lib/i18n';
  import { watch, leaveWatch } from '../lib/watch.svelte';

  const tr = $derived(t(prefs.lang));
  let flipped = $state(false);
  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 200);
    return () => clearInterval(id);
  });
  const v = $derived(watch.view);
  const names = $derived(v ? { w: v.names.w || tr.white, b: v.names.b || tr.black } : { w: tr.white, b: tr.black });
  const clock = $derived.by<ClockView | null>(() => {
    const c = v?.clock;
    if (!c) return null;
    const ms = { ...c.ms };
    if (c.running) ms[c.active] = Math.max(0, ms[c.active] - (now - watch.at));
    return { ms, active: c.active, running: c.running };
  });
</script>

<h1 class="sr">Gambit Ascend</h1>
{#if v}
  <Game
    s={v.state}
    actions={v.actions}
    me={null}
    {names}
    {flipped}
    onact={() => {}}
    {clock}
    replay={true}
    replayLabel={tr.watchTag}
    onflip={() => (flipped = !flipped)}
    onleave={() => leaveWatch()}
    leaveLabel={tr.watchLeave}
  />
  {#if v.state.result}
    <p class="res" role="status">
      <b>{v.state.result.winner ? winsText(names[v.state.result.winner], prefs.lang) : tr.draw}</b> · {formatResultReason(v.state.result, prefs.lang)}
    </p>
  {/if}
{:else}
  <section class="wait">
    <p>{tr.watchWaiting}</p>
    <button type="button" class="ghost" onclick={() => leaveWatch()}>{tr.watchLeave}</button>
  </section>
{/if}

<style>
  .wait { max-width: 520px; margin: 60px auto; text-align: center; color: var(--muted); display: grid; gap: 16px; justify-items: center; }
  .ghost { min-height: 44px; padding: 0 18px; border-radius: var(--r-pill); border: 1px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer; font: 600 15px var(--ui); }
  .res { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); margin: 0; padding: 10px 18px; border-radius: var(--r-pill); background: var(--panel-2); border: 1px solid var(--line); font-size: 15px; z-index: 20; }
</style>
