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

<a href={feedbackIssueUrl(info)} target="_blank" rel="noopener noreferrer" class:fb-ghost={variant === 'ghost'}>{#if variant === 'menu'}<b>{tr.feedback}</b>{:else}{tr.feedback}{/if}</a>
{#if FEEDBACK_EMAIL}
  <a href={feedbackMailUrl(FEEDBACK_EMAIL, info)} class:fb-ghost={variant === 'ghost'}>{#if variant === 'menu'}<small>{tr.feedbackMail}</small>{:else}{tr.feedbackMail}{/if}</a>
{/if}

<style>
  .fb-ghost {
    display: inline-block; border-radius: var(--r-s); padding: 10px 16px; font-weight: 500; font-size: 15px; text-decoration: none;
    border: 1px solid var(--line); color: var(--ink);
  }
  .fb-ghost:hover { background: var(--panel-2); }
</style>
