<script lang="ts">
  // Meldung nach einem Erfolg: was er freischaltet, mit Weg zu den Einstellungen. Ohne Belohnung leer.
  import type { AchId } from './achievements';
  import { rewardName, t } from './i18n';
  import { prefs } from './prefs.svelte';
  import { rewardsFor } from './rewards';

  let { ach }: { ach: readonly AchId[] } = $props();
  const tr = $derived(t(prefs.lang));
  const won = $derived(rewardsFor(ach));
</script>

{#if won.length}
  <p class="reward"><b>{tr.rewardNew}</b> {won.map((id) => rewardName(id, prefs.lang)).join(', ')} <a href="#settings">{tr.settingsTitle}</a></p>
{/if}

<style>
  .reward { margin: 10px 0 0; font-size: var(--fs-14); color: var(--ink-2); }
  b { color: var(--evo-hi); }
  a { color: var(--muted); margin-left: 6px; }
</style>
