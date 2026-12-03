<script lang="ts">
  // Zwischenseite: der Raum entsteht erst mit „Raum erstellen“, so bleiben keine verwaisten Räume zurück.
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { app } from '../lib/session.svelte';
  import { openRoom, joinRoom } from '../lib/online.svelte';
  import { newRoomCode, parseRoom } from '../net';

  const tr = $derived(t(prefs.lang));
  let tried = $state(false);
  const code = $derived(parseRoom(app.joinInput));
</script>

<section class="on">
  <h1>{tr.modeOnlineTitle}</h1>
  <p class="muted">{tr.onlineLead}</p>
  <div class="cards">
    <div class="card">
      <h2>{tr.onlineCreate}</h2>
      <p class="muted">{tr.onlineCreateDesc}</p>
      <button type="button" class="btn" onclick={() => openRoom(newRoomCode(), true)}>{tr.onlineCreate}</button>
    </div>
    <form
      class="card"
      onsubmit={(e) => {
        e.preventDefault();
        tried = true;
        if (code) joinRoom(code);
      }}
    >
      <h2>{tr.onlineJoin}</h2>
      <p class="muted">{tr.onlineJoinDesc}</p>
      <label>{tr.joinAria}
        <input bind:value={app.joinInput} placeholder={tr.joinPlaceholder} autocomplete="off" aria-invalid={tried && !code} aria-describedby="join-err" oninput={() => (tried = false)} />
      </label>
      <p id="join-err" class="err" role="alert">{tried && !code ? tr.onlineJoinInvalid : ''}</p>
      <button type="submit" class="btn">{tr.joinBtn}</button>
    </form>
  </div>
  <button type="button" class="back" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  <p class="legal">{tr.p2pNote}</p>
</section>

<style>
  .on { max-width: 760px; margin: 0 auto; display: grid; gap: 14px; }
  h1 { font: 400 clamp(28px, 4vw, 38px)/1.15 var(--display); margin: 8px 0 0; }
  h2 { font: 400 22px/1.2 var(--display); margin: 0; }
  p { margin: 0; }
  .muted { color: var(--muted); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: stretch; }
  .card { display: grid; gap: 10px; align-content: start; padding: 20px; border-radius: var(--r-l); background: var(--panel); border: 1px solid var(--line); }
  .card label { display: grid; gap: 4px; font-size: 13px; color: var(--muted); }
  input { min-height: 44px; padding: 0 14px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--table); color: var(--ink); font-size: 16px; width: 100%; }
  input[aria-invalid='true'] { border-color: var(--champ-hi); }
  .err { min-height: 1.5em; font-size: 14px; color: var(--champ-hi); }
  .btn {
    justify-self: start; min-height: 48px; padding: 0 28px; border-radius: var(--r-pill); border: 0; background: var(--evo); color: var(--on-evo);
    font-weight: 700; font-size: 16px; cursor: pointer; box-shadow: 0 3px 0 var(--evo-edge); transition: transform var(--dur-m) var(--ease), box-shadow var(--dur-m) var(--ease);
  }
  .btn:hover { transform: translateY(-2px); box-shadow: 0 5px 0 var(--evo-edge); }
  .btn:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--evo-edge); }
  .card > .btn:last-child { margin-top: auto; }
  .back { justify-self: start; min-height: 44px; padding: 0 18px; border-radius: var(--r-pill); border: 2px solid var(--line); background: none; color: var(--ink); cursor: pointer; font-size: 15px; }
  .back:hover { background: var(--panel); }
  .legal { font-size: 13px; color: var(--muted); }
  @media (max-width: 640px) { .cards { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) { .btn { transition: none; } }
</style>
