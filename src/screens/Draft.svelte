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

<section class="page wide">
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
  <div class="page-actions">
    <button type="button" class="btn-ghost" onclick={leaveDraft}>{tr.back}</button>
  </div>
</section>

<style>
</style>
