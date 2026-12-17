<script lang="ts">
  // Einträge des Lernen-Menüs (Kopf und Tab-Leiste): alles zum Üben an einer Stelle. Gehören in ein NavMenu.
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';
  import { app } from './session.svelte';

  const tr = $derived(t(prefs.lang));
  const items = $derived([
    { href: '#puzzles/basics', title: tr.modeBasicsTitle, desc: tr.modeBasicsDesc, cur: app.screen === 'puzzles' && app.puzzleMode === 'basics' },
    { href: '#puzzles/tutorial', title: tr.modeTutorialTitle, desc: tr.modeTutorialDesc, cur: app.screen === 'puzzles' && app.puzzleMode === 'tutorial' },
    { href: '#campaign', title: tr.modeCampaignTitle, desc: tr.modeCampaignDesc, cur: app.screen === 'campaign' },
    { href: '#puzzles/daily', title: tr.modeDailyTitle, desc: tr.modeDailyDesc, cur: app.screen === 'puzzles' && app.puzzleMode === 'daily' },
    { href: '#puzzles/rush', title: tr.modeRushTitle, desc: tr.modeRushDesc, cur: app.screen === 'puzzles' && app.puzzleMode === 'rush' },
  ]);
</script>

{#each items as it}
  <a href={it.href} aria-current={it.cur ? 'page' : undefined}><b>{it.title}</b><small>{it.desc}</small></a>
{/each}
