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

<section class="page on">
  <h1>{tr.modeOnlineTitle}</h1>
  <p class="muted">{tr.onlineLead}</p>
  <div class="cards">
    <div class="card">
      <h2>{tr.onlineCreate}</h2>
      <p class="muted">{tr.onlineCreateDesc}</p>
      <button type="button" class="btn-primary" onclick={() => openRoom(newRoomCode(), true)}>{tr.onlineCreate}</button>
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
      <button type="submit" class="btn-ghost">{tr.joinBtn}</button>
    </form>
  </div>
  <button type="button" class="btn-ghost back" onclick={() => (app.screen = 'home')}>{tr.back}</button>
  <p class="legal">{tr.p2pNote}</p>
</section>

<style>
  .on { max-width: 760px; }
  h2 { font: 400 var(--fs-22)/1.2 var(--display); margin: 0; }
  p { margin: 0; }
  .muted { color: var(--muted); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: stretch; }
  .card { display: flex; flex-direction: column; gap: 10px; padding: 20px; border-radius: var(--r-l); background: var(--panel); border: 1px solid var(--line); }
  .card label { display: grid; gap: 4px; font-size: var(--fs-13); color: var(--muted); }
  input { min-height: 44px; padding: 0 14px; border-radius: var(--r-pill); border: 2px solid var(--muted); background: var(--table); color: var(--ink); font-size: var(--fs-16); width: 100%; }
  input[aria-invalid='true'] { border-color: var(--champ-hi); }
  .err { min-height: 1.5em; font-size: var(--fs-14); color: var(--champ-hi); }
  /* Beide Karten: Knopf unten bündig, nur „Raum erstellen“ ist die Hauptaktion der Seite */
  .card > :is(.btn-primary, .btn-ghost) { align-self: flex-start; }
  .card > :is(.btn-primary, .btn-ghost):last-child { margin-top: auto; }
  .back { justify-self: start; }
  .legal { font-size: var(--fs-13); color: var(--muted); }
  @media (max-width: 640px) { .cards { grid-template-columns: 1fr; } }
</style>
