<script lang="ts">
  // „Feedback geben“: GitHub-Issue (neuer Tab), dazu E-Mail, falls eine Adresse hinterlegt ist. variant: Menüeintrag oder Knopf im Dialog.
  import { FEEDBACK_EMAIL, feedbackIssueUrl, feedbackMailUrl } from './feedback';
  import { compatTag } from './protocol';
  import { prefs } from './prefs.svelte';
  import { t } from './i18n';
  import { app } from './session.svelte';

  let { variant = 'menu' }: { variant?: 'menu' | 'ghost' } = $props();
  const tr = $derived(t(prefs.lang));
  const info = $derived({ version: compatTag(__RULES_HASH__), lang: prefs.lang, screen: app.screen });
</script>

{#if variant === 'menu'}
  <a href={feedbackIssueUrl(info)} target="_blank" rel="noopener noreferrer"><b>{tr.feedback}</b></a>
  {#if FEEDBACK_EMAIL}<a href={feedbackMailUrl(FEEDBACK_EMAIL, info)}><small>{tr.feedbackMail}</small></a>{/if}
{:else}
  <!-- Im Dialog eine ruhige Textzeile statt zwei Knöpfen neben den eigentlichen Aktionen -->
  <p class="fb-line">
    <a href={feedbackIssueUrl(info)} target="_blank" rel="noopener noreferrer">{tr.feedback}</a>{#if FEEDBACK_EMAIL}<span aria-hidden="true"> · </span><a href={feedbackMailUrl(FEEDBACK_EMAIL, info)}>{tr.feedbackMailShort}</a>{/if}
  </p>
{/if}

<style>
  .fb-line { flex-basis: 100%; margin: 4px 0 0; text-align: center; font-size: var(--fs-13); color: var(--muted); }
  .fb-line a { color: inherit; text-underline-offset: 3px; display: inline-block; padding: 6px 2px; }
  .fb-line a:hover { color: var(--ink); }
  @media (pointer: coarse) { .fb-line a { padding: 12px 4px; } }
</style>
