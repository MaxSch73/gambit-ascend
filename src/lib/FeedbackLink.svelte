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

<a href={feedbackIssueUrl(info)} target="_blank" rel="noopener noreferrer" class:btn-ghost={variant === 'ghost'} class:fb-ghost={variant === 'ghost'}>{#if variant === 'menu'}<b>{tr.feedback}</b>{:else}{tr.feedback}{/if}</a>
{#if FEEDBACK_EMAIL}
  <a href={feedbackMailUrl(FEEDBACK_EMAIL, info)} class:btn-ghost={variant === 'ghost'} class:fb-ghost={variant === 'ghost'}>{#if variant === 'menu'}<small>{tr.feedbackMail}</small>{:else}{tr.feedbackMail}{/if}</a>
{/if}

<style>
  /* Aussehen aus .btn-ghost (app.css); ein Link braucht nur Ausrichtung und keine Unterstreichung */
  .fb-ghost { display: inline-flex; align-items: center; text-decoration: none; }
</style>
