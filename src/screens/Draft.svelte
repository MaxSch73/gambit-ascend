<script lang="ts">
  import DraftBoard from '../DraftBoard.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { DICT, t } from '../lib/i18n';
  import { type Color } from '../core/chess';
  import { draftSeat, pairNames, seatNames } from '../lib/modes';
  import { cleanName } from '../lib/protocol';
  import { botById } from '../lib/bots';
  import { app } from '../lib/session.svelte';
  import { handleDraftBan, handleDraftPick, leaveDraft } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
    const draftNames = $derived.by<Record<Color, string>>(() => {
      const ds = app.draftSession;
      if (!ds) return { w: app.tr.white, b: app.tr.black };
      if (ds.mode === 'local') return { w: app.tr.white, b: app.tr.black };
      if (ds.mode === 'bot') return pairNames(ds.myColor, cleanName(app.name, app.tr.defaultPlayer), botById(ds.botId).name);
      return seatNames(ds.hostColor, ds.hostName, ds.guestName, [DICT.de.defaultPlayer, DICT.en.defaultPlayer], { w: app.tr.white, b: app.tr.black });
    });
    const draftMyColor = $derived(app.draftSession ? draftSeat(app.draftSession, app.isHost) : null);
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
