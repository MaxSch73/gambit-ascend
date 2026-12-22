<script lang="ts">
  // Zuschauer: Brett, Uhren, Züge und Ergebnis einer Online-Partie, schreibgeschützt (Stand aus watch.svelte.ts).
  import Game, { type ClockView } from '../Game.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { formatResultReason, gameHeading, t, winsText } from '../lib/i18n';
  import { liveView } from '../lib/watch';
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
  const live = $derived(v ? liveView(v, watch.at, now) : null);
  const clock = $derived<ClockView | null>(live?.clock ?? null);
</script>

<h1 class="sr">{gameHeading(names.w, names.b, prefs.lang)}</h1>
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
  <!-- Die Region bleibt stehen, damit Screenreader auch den späteren Inhalt ansagen -->
  <div role="status">
    {#if v.state.result}
      <p class="res">
        <b>{v.state.result.winner ? winsText(names[v.state.result.winner], prefs.lang) : tr.draw}</b> · {formatResultReason(v.state.result, prefs.lang)}
      </p>
    {:else if live?.stale}
      <p class="res">{tr.watchLost}</p>
    {/if}
  </div>
{:else}
  <section class="wait">
    <p>{tr.watchWaiting}</p>
    <button type="button" class="btn-ghost" onclick={() => leaveWatch()}>{tr.watchLeave}</button>
  </section>
{/if}

<style>
  .wait { max-width: 520px; margin: 60px auto; text-align: center; color: var(--muted); display: grid; gap: 16px; justify-items: center; }
  .res { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); width: max-content; max-width: 90vw; margin: 0; padding: 10px 18px; border-radius: var(--r-pill); background: var(--panel-2); border: 1px solid var(--line); font-size: var(--fs-15); z-index: 20; }
</style>
