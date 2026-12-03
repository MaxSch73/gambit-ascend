<script lang="ts">
  import DraftBoard from '../DraftBoard.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { t } from '../lib/i18n';
  import { other, type Color } from '../core/chess';
  import { cleanName } from '../lib/protocol';
  import { botById } from '../lib/bots';
  import { app } from '../lib/session.svelte';
  import { handleDraftBan, handleDraftPick, leaveDraft } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
    const draftNames = $derived.by<Record<Color, string>>(() => {
      const ds = app.draftSession;
      if (!ds) return { w: app.tr.white, b: app.tr.black };
      if (ds.mode === 'local') return { w: app.tr.white, b: app.tr.black };
      if (ds.mode === 'bot') {
        const botLbl = botById(ds.botId).name;
        const myLbl = cleanName(app.name, app.tr.defaultPlayer);
        return ds.myColor === 'w' ? { w: myLbl, b: botLbl } : { w: botLbl, b: myLbl };
      }
      return ds.hostColor === 'w'
        ? { w: ds.hostName, b: ds.guestName }
        : { w: ds.guestName, b: ds.hostName };
    });
    const draftMyColor = $derived.by<Color | null>(() => {
      const ds = app.draftSession;
      if (!ds || ds.mode === 'local') return null;
      if (ds.mode === 'bot') return ds.myColor;
      return app.isHost ? ds.hostColor : other(ds.hostColor);
    });
</script>

<section class="pick">
  <h1 class="sr">Gambit Ascend</h1>
  {#if app.draftSession}
  <DraftBoard
    draft={app.draftSession.state}
    myColor={draftMyColor}
    names={draftNames}
    onban={handleDraftBan}
    onpick={handleDraftPick}
  />
  {/if}
  <div class="row actions">
    <button type="button" class="ghost" onclick={leaveDraft}>{tr.back}</button>
  </div>
</section>

<style>
  button.ghost {
    border-radius: var(--r-s); padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color var(--dur-s) var(--ease), opacity var(--dur-s) var(--ease);
  }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); font-weight: 500; }
  button.ghost:hover:not(:disabled) { background: var(--panel); }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  @media (max-width: 640px) {
    .actions { padding: 8px 0; gap: 8px; }
  }
</style>
