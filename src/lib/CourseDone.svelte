<script lang="ts">
  // Abschlussbildschirm für Grundkurs, Kartenkurs und Kampagne: genau ein nächster Schritt im Lernpfad, Wiederholen nur bewusst.
  import Icon from './Icon.svelte';
  import SaveProgress from './SaveProgress.svelte';
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';
  import { learnProgress, readBasicsSolved, readSolved } from './progress';
  import { app } from './session.svelte';

  let { title, count, onagain }: { title: string; count: string; onagain: () => void } = $props();
  const tr = $derived(t(prefs.lang));
  // Nächster Schritt (Grundkurs, Kartenkurs, Kampagne, Tägliches Rätsel) aus dem Lernfortschritt
  const next = $derived.by(() => {
    const n = learnProgress(readSolved(), readBasicsSolved(), app.campaignDone).next;
    if (n === 'basics') return { href: '#puzzles/basics', title: tr.modeBasicsTitle, desc: tr.modeBasicsDesc };
    if (n === 'tutorial') return { href: '#puzzles/tutorial', title: tr.modeTutorialTitle, desc: tr.modeTutorialDesc };
    if (n === 'campaign') return { href: '#campaign', title: tr.modeCampaignTitle, desc: tr.modeCampaignDesc };
    return { href: '#puzzles/daily', title: tr.dailyTitle, desc: tr.modeDailyDesc };
  });
</script>

<section class="done-box" aria-labelledby="done-h">
  <h2 id="done-h">{title}</h2>
  <p class="count tnum">{count}</p>
  <div class="done-next">
    <span class="lbl">{tr.courseNext}</span>
    <a class="btn-primary" href={next.href}><span>{next.title}</span><span class="bic"><Icon name="next" /></span></a>
    <p class="rule">{next.desc}</p>
  </div>
  <SaveProgress />
  <button type="button" class="btn-ghost" onclick={onagain}>{tr.courseAgain}</button>
  <p class="rule">{tr.courseAgainNote}</p>
</section>

<style>
  .done-box { display: grid; gap: 12px; justify-items: start; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--panel); }
  .done-box h2 { margin: 0; font: 400 var(--fs-26)/1.15 var(--display); }
  .done-next { display: grid; gap: 8px; justify-items: start; }
  .count { margin: 0; font-size: var(--fs-15); line-height: 1.48; color: var(--ink); }
  .lbl { font: 700 var(--fs-12) var(--ui); letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  .rule { margin: 0; color: var(--muted); font-size: var(--fs-14); }
  .btn-primary { display: inline-flex; align-items: center; gap: 8px; text-decoration: none; }
  .bic { width: 14px; height: 14px; display: block; flex: none; }
</style>
