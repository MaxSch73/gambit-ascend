<script lang="ts">
  import { untrack } from 'svelte';
  import {
    account, accountStartMode, keepName, provisionalRating, ratingLabel, type AccResult, deleteAccount, downloadMyData, rename, resendConfirm, resetPassword,
    signIn, signInGoogle, signOut, signUp,
  } from './lib/account.svelte';
  import { look, prefs } from './lib/prefs.svelte';
  import { DICT, t } from './lib/i18n';
  import { RANKED_OPEN } from './lib/rankedOpen';
  import { accountErrorKey } from './lib/accountError';
  import { checkAccountForm, isValidName, suggestName, NAME_MAX, PW_MIN, type AccField, type AccMode } from './lib/accountForm';
  import { app } from './lib/session.svelte';
  import Icon from './lib/Icon.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const tr = $derived(t(prefs.lang));
  // Schließen heißt bei offener Namenswahl auch überspringen
  function close() {
    if (account.namePending) void keepName();
    onclose();
  }
  // Einstieg gibt den Reiter vor (z. B. „Konto erstellen“), sonst nach Gerät: wer hier noch nie ein Konto hatte, registriert sich meist
  let mode = $state<AccMode>(untrack(() => app.accountMode) ?? accountStartMode());
  let email = $state('');
  let password = $state('');
  let showPw = $state(false);
  let name = $state(suggestName(untrack(() => app.name), [DICT.de.defaultPlayer, DICT.en.defaultPlayer]));
  let msg = $state<string | null>(null);
  let busy = $state(false);
  /** Nach erfolgreicher Registrierung ohne Sitzung: Hinweis auf die Bestätigungsmail statt Formular. */
  let sentTo = $state<string | null>(null);
  let newName = $state('');
  let renameTried = $state(false);
  // Der unveränderte Name gilt immer: ältere Namen müssen die Regel nicht erfüllen
  const renameBad = $derived(newName.trim() !== account.profile?.name && !isValidName(newName.trim()));
  const renameErr = $derived(renameTried && renameBad ? tr.accErrName : null);
  let confirmDelete = $state(false);
  let tried = $state(false);
  let touched = $state<Partial<Record<AccField, boolean>>>({});
  let wasSignedIn = untrack(() => !!account.profile);
  let welcome = $state(false);

  // Profil kann nach dem Öffnen nachladen (Login im selben Fenster). Nur bei neuem Profilnamen vorbelegen,
  // nicht bei jeder Eingabe: sonst ließe sich das Feld nicht leeren (es sprang auf den alten Namen zurück).
  $effect(() => {
    const n = account.profile?.name;
    if (n) untrack(() => (newName = n));
  });
  // Gerade angemeldet bzw. registriert: kurz begrüßen
  $effect(() => {
    if (account.profile && !wasSignedIn) { welcome = true; wasSignedIn = true; msg = null; sentTo = null; }
  });

  const problems = $derived(checkAccountForm(mode, { name, email, password }));
  const show = (f: AccField) => ((tried || touched[f]) && problems[f] ? tr[problems[f]!] : null);
  const nameErr = $derived(show('name'));
  const emailErr = $derived(show('email'));
  const pwErr = $derived(show('password'));
  /** Letzter Fehler vom Server: bei „Konto gibt es schon“ direkt zur Anmeldung anbieten. */
  let lastErr = $state<AccResult | 'thrown'>(null);

  async function run(fn: () => Promise<AccResult>, okMsg: string | null = null): Promise<AccResult | 'thrown'> {
    busy = true;
    msg = null;
    let err: AccResult | 'thrown' = null;
    try {
      err = await fn();
      msg = err === 'confirm' ? tr.accConfirmMail : err ? tr[err] : okMsg;
    } catch (e) {
      err = 'thrown';
      msg = tr[accountErrorKey(e)];
    }
    busy = false;
    lastErr = err;
    return err;
  }

  // Captcha (Cloudflare Turnstile) nur, wenn ein Site-Key eingetragen ist; Einrichtung in docs/ONLINE.md
  const SITEKEY = (import.meta.env?.VITE_TURNSTILE_SITEKEY as string | undefined) ?? '';
  // Google erst zeigen, wenn der Anbieter in Supabase eingeschaltet ist (docs/ONLINE.md, Schritt 5).
  const GOOGLE = import.meta.env?.VITE_GOOGLE_LOGIN === '1';
  type Turnstile = { render(el: HTMLElement, o: object): string; reset(id: string): void; remove(id: string): void };
  let captcha = $state<string | undefined>(undefined);
  let captchaBox = $state<HTMLDivElement | null>(null);
  let widget: string | null = null;
  const ts = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
  $effect(() => {
    const box = captchaBox;
    if (!SITEKEY || !box) return;
    const lang = prefs.lang, theme = look.dark ? 'dark' : 'light';
    const show = () => {
      widget = ts()!.render(box, {
        sitekey: SITEKEY, theme, language: lang,
        callback: (tok: string) => (captcha = tok), 'expired-callback': () => (captcha = undefined),
      });
    };
    if (ts()) show();
    else {
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true;
      sc.onload = show;
      document.head.append(sc);
    }
    return () => { if (widget) ts()?.remove(widget); widget = null; };
  });
  /** Ein Token gilt nur einmal: nach jedem Versuch neu holen. */
  async function withCaptcha(fn: (tok?: string) => Promise<AccResult>): Promise<AccResult> {
    try {
      return await fn(captcha);
    } finally {
      captcha = undefined;
      if (widget) ts()?.reset(widget);
    }
  }
  const needCaptcha = $derived(!!SITEKEY && !captcha);

  let panel = $state<HTMLDivElement | null>(null);
  // Fokus ins Fenster, beim Schließen zurück zum Auslöser
  $effect(() => {
    const prev = document.activeElement as HTMLElement | null;
    queueMicrotask(() => panel?.querySelector<HTMLElement>('input, [role="tab"][aria-selected="true"], button:not(.x)')?.focus());
    return () => prev?.focus?.();
  });
  /** Tab bleibt im Fenster (aria-modal). */
  function trap(e: KeyboardEvent) {
    if (e.key !== 'Tab' || !panel) return;
    const els = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href], iframe')].filter((x) => x.offsetParent !== null);
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function switchMode(m: AccMode) {
    mode = m;
    msg = null;
    lastErr = null;
    tried = false;
    touched = {};
  }

  function submitRename(e: SubmitEvent) {
    e.preventDefault();
    renameTried = true;
    if (renameBad) { msg = null; return; }
    void run(() => rename(newName.trim()), tr.accSaved);
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (Object.keys(problems).length) {
      const f = (['name', 'email', 'password'] as AccField[]).find((k) => problems[k]);
      document.getElementById(`field-${f}`)?.focus();
      return;
    }
    if (mode === 'up') {
      const addr = email.trim();
      const r = await run(() => withCaptcha((tok) => signUp(addr, password, name.trim(), tok)));
      if (r === 'confirm') { sentTo = addr; msg = null; password = ''; }
    } else {
      await run(() => withCaptcha((tok) => signIn(email.trim(), password, tok)));
    }
  }

  function forgot() {
    touched = { ...touched, email: true };
    if (problems.email) {
      msg = tr.accForgotNeedMail;
      document.getElementById('field-email')?.focus();
      return;
    }
    void run(() => withCaptcha((tok) => resetPassword(email.trim(), tok)), tr.accResetSent);
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="backdrop" role="presentation" onclick={close}></div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="panel" role="dialog" aria-modal="true" aria-labelledby="acc-h" bind:this={panel} onkeydown={trap} tabindex="-1">
  <button type="button" class="x" aria-label={tr.close} onclick={close}>×</button>
  {#if account.profile && account.namePending}
    <h2 id="acc-h">{tr.accPickTitle}</h2>
    <p class="muted">{tr.accPickIntro.replace('{name}', account.profile.name)}</p>
    <form onsubmit={submitRename} novalidate>
      <label for="field-pick">{tr.yourName}</label>
      <input id="field-pick" bind:value={newName} maxlength={NAME_MAX} autocomplete="nickname" onfocus={(e) => e.currentTarget.select()}
        aria-invalid={!!renameErr} aria-describedby="acc-rename-d" />
      <small id="acc-rename-d" class:err={!!renameErr}>{renameErr ?? (RANKED_OPEN ? tr.accNameHint : tr.accNameHintPaused)}</small>
      <button type="submit" class="primary" disabled={busy}>{tr.accPickSave}</button>
    </form>
    <button type="button" class="ghost" onclick={close}>{tr.accPickSkip}</button>
  {:else if account.profile}
    {@const p = account.profile}
    {#if welcome}<p class="welcome" role="status">{tr.accWelcome.replace('{name}', p.name)}</p>{/if}
    <h2 id="acc-h">{p.name}</h2>
    <p class="muted">{account.email}</p>
    <div class="stats tnum">
      <div><b title={provisionalRating(p) ? tr.ratingProvisional : undefined}>{ratingLabel(p, tr.ratingProvisionalWord)}</b><small>{tr.onlineScore}</small></div>
      <div><b>{p.games}</b><small>{tr.accGames}</small></div>
      <div><b>{p.wins} / {p.draws} / {p.losses}</b><small>{tr.accWdl}</small></div>
    </div>
    <form class="row" onsubmit={submitRename} novalidate>
      <input bind:value={newName} maxlength={NAME_MAX} aria-label={tr.yourName} aria-invalid={!!renameErr} aria-describedby="acc-rename-d" />
      <button type="submit" class="ghost" disabled={busy}>{tr.accRename}</button>
    </form>
    <small id="acc-rename-d" class:err={!!renameErr}>{renameErr ?? (RANKED_OPEN ? tr.accNameHint : tr.accNameHintPaused)}</small>
    <button type="button" class="ghost" onclick={() => void run(async () => (await signOut(), null))}>{tr.accSignOut}</button>
    <button type="button" class="ghost" disabled={busy} onclick={() => void run(downloadMyData)}>{tr.accExport}</button>
    {#if confirmDelete}
      <p class="muted">{tr.accDeleteAsk}</p>
      <div class="row">
        <button type="button" class="ghost" disabled={busy} onclick={() => (confirmDelete = false)}>{tr.cancel}</button>
        <button type="button" class="danger" disabled={busy} onclick={() => void run(deleteAccount)}>{tr.accDeleteYes}</button>
      </div>
    {:else}
      <button type="button" class="txt" onclick={() => (confirmDelete = true)}>{tr.accDelete}</button>
    {/if}
  {:else if sentTo}
    <!-- Registrierung angenommen, Konto wartet auf die Bestätigung per Mail -->
    <div class="sent">
      <span class="sent-ic" aria-hidden="true"><Icon name="check" /></span>
      <h2 id="acc-h">{tr.accMailTitle}</h2>
      <p>{tr.accMailSent.replace('{email}', sentTo)}</p>
      <p class="muted">{tr.accMailSpam}</p>
    </div>
    <button type="button" class="ghost" disabled={busy || needCaptcha} onclick={() => void run(() => withCaptcha((tok) => resendConfirm(sentTo!, tok)), tr.accResent)}>{tr.accResend}</button>
    {#if SITEKEY}<div class="captcha" bind:this={captchaBox}></div>{/if}
    <button type="button" class="txt" onclick={() => { sentTo = null; switchMode('in'); }}>{tr.accBackToSignIn}</button>
  {:else}
    <div class="tabs" role="tablist" aria-label={tr.accTabsAria}>
      <button type="button" role="tab" id="tab-up" aria-selected={mode === 'up'} aria-controls="acc-form" onclick={() => switchMode('up')}>{tr.accSignUp}</button>
      <button type="button" role="tab" id="tab-in" aria-selected={mode === 'in'} aria-controls="acc-form" onclick={() => switchMode('in')}>{tr.accSignIn}</button>
    </div>
    <h2 id="acc-h">{mode === 'up' ? tr.accUpTitle : tr.accInTitle}</h2>
    {#if !RANKED_OPEN}
      <p class="muted">{tr.rankedPaused}</p>
    {:else if mode === 'up'}
      <ul class="perks">
        <li><span class="pi"><Icon name="check" /></span>{tr.accPerk1}</li>
        <li><span class="pi"><Icon name="check" /></span>{tr.accPerk2}</li>
        <li><span class="pi"><Icon name="check" /></span>{tr.accPerk3}</li>
      </ul>
    {:else}
      <p class="muted">{tr.accWhy}</p>
    {/if}
    {#if GOOGLE}
      <button type="button" class="google" disabled={busy} onclick={() => void run(signInGoogle)}>{tr.accGoogle}</button>
      <div class="or"><span>{tr.accOr}</span></div>
    {/if}
    <div id="acc-form" role="tabpanel" aria-labelledby={mode === 'up' ? 'tab-up' : 'tab-in'}>
    <form onsubmit={submit} novalidate>
      {#if mode === 'up'}
        <label for="field-name">{tr.yourName}</label>
        <input id="field-name" bind:value={name} maxlength={NAME_MAX} autocomplete="nickname" aria-invalid={!!nameErr} aria-describedby="acc-name-d"
          onblur={() => (touched = { ...touched, name: true })} />
        <small id="acc-name-d" class:err={!!nameErr}>{nameErr ?? (RANKED_OPEN ? tr.accNameHint : tr.accNameHintPaused)}</small>
      {/if}
      <label for="field-email">{tr.accEmail}</label>
      <input id="field-email" type="email" bind:value={email} autocomplete="email" inputmode="email" aria-invalid={!!emailErr} aria-describedby={emailErr ? 'acc-email-d' : undefined}
        onblur={() => (touched = { ...touched, email: !!email })} />
      {#if emailErr}<small id="acc-email-d" class="err">{emailErr}</small>{/if}
      <label for="field-password">{tr.accPassword}</label>
      <div class="pw">
        <input id="field-password" type={showPw ? 'text' : 'password'} bind:value={password} minlength={mode === 'up' ? PW_MIN : undefined}
          autocomplete={mode === 'up' ? 'new-password' : 'current-password'} aria-invalid={!!pwErr} aria-describedby={mode === 'up' || pwErr ? 'acc-pw-d' : undefined}
          onblur={() => (touched = { ...touched, password: !!password })} />
        <button type="button" class="eye" class:on={showPw} aria-pressed={showPw} aria-label={tr.accShowPw} title={showPw ? tr.accHidePw : tr.accShowPw} onclick={() => (showPw = !showPw)}>
          <Icon name="eye" />
        </button>
      </div>
      {#if pwErr}<small id="acc-pw-d" class="err">{pwErr}</small>
      {:else if mode === 'up'}<small id="acc-pw-d" class:ok={password.length >= PW_MIN}>{tr.accPwHint}</small>{/if}
      {#if mode === 'in'}
        <button type="button" class="txt forgot" disabled={busy || needCaptcha} onclick={forgot}>{tr.accForgot}</button>
      {/if}
      {#if SITEKEY}<div class="captcha" bind:this={captchaBox}></div>{/if}
      <button type="submit" class="primary" disabled={busy || needCaptcha}>{mode === 'in' ? tr.accSignIn : tr.accCreate}</button>
    </form>
    </div>
    {#if lastErr === 'accErrExists' && mode === 'up'}
      <button type="button" class="ghost" onclick={() => switchMode('in')}>{tr.accBackToSignIn}</button>
    {/if}
    {#if mode === 'up'}<p class="note">{tr.accNoNeed}</p>{/if}
  {/if}
  {#if msg}<p class="msg" role="status">{msg}</p>{/if}
</div>

<style>
  .backdrop { position: fixed; inset: 0; background: rgb(var(--black-rgb) / .5); z-index: 40; }
  .panel {
    position: fixed; z-index: 41; top: 50%; left: 50%; transform: translate(-50%, -50%);
    width: min(420px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto; box-sizing: border-box;
    background: var(--panel); border: 2px solid var(--ink); border-radius: var(--r-m); padding: 22px; display: grid; gap: 12px;
    grid-template-columns: minmax(0, 1fr);
  }
  .panel:focus { outline: none; }
  h2 { margin: 0; padding-right: 32px; /* nicht unter das × */ font: 400 var(--fs-22)/1.2 var(--display); }
  h2, p { overflow-wrap: anywhere; } /* Name und E-Mail ohne Leerzeichen brechen um */
  .muted { color: var(--muted); margin: 0; font-size: var(--fs-14); }
  .x {
    position: absolute; top: 6px; right: 6px; width: 44px; height: 44px; display: grid; place-items: center;
    background: none; border: 0; border-radius: var(--r-pill); color: var(--muted); font-size: var(--fs-22); cursor: pointer; padding: 0;
  }
  .x:hover { color: var(--ink); background: var(--panel-2); }
  /* Reiter Registrieren | Anmelden: gleichwertig sichtbar statt kleinem Link unter dem Formular */
  .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin-right: 40px; border-radius: var(--r-s); background: var(--table, var(--panel-2)); border: 1px solid var(--line); }
  .tabs button { min-height: 40px; border: 0; border-radius: var(--r-xs); background: none; color: var(--muted); font: 600 var(--fs-14) var(--ui); padding: 0 12px; }
  .tabs button[aria-selected='true'] { background: var(--pick); color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .tabs button:hover { color: var(--ink); }
  .perks { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: var(--fs-14); }
  .perks li { display: flex; gap: 8px; align-items: flex-start; line-height: 1.35; }
  .pi { width: 16px; height: 16px; flex: none; margin-top: 1px; color: var(--ink); }
  form { display: grid; gap: 4px; }
  form.row { display: flex; gap: 8px; }
  form.row input { flex: 1; min-width: 0; }
  label { font-size: var(--fs-13); color: var(--muted); margin-top: 6px; }
  label:first-child { margin-top: 0; }
  input {
    background: var(--table, var(--panel-2)); border: 1px solid var(--line); border-radius: var(--r-s); padding: 11px 12px; min-height: 44px; box-sizing: border-box;
    font-size: var(--fs-16); color: var(--ink); width: 100%;
  }
  input:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
  input[aria-invalid='true'] { border-color: var(--danger); }
  small { font-size: var(--fs-12); color: var(--muted); line-height: 1.35; }
  small.err { color: var(--danger-ink); }
  small.ok { color: var(--ok); }
  .pw { position: relative; }
  .pw input { padding-right: 48px; }
  .eye { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); width: 42px; height: 40px; display: grid; place-items: center; padding: 10px; background: none; border: 0; color: var(--muted); }
  .eye:hover { color: var(--ink); }
  .eye.on { color: var(--ink); }
  button { cursor: pointer; border-radius: var(--r-s); padding: 9px 14px; font-size: var(--fs-15); }
  button:disabled { opacity: .5; cursor: not-allowed; }
  .primary {
    margin: 10px 0 6px 6px; min-height: 48px; border: 0; border-radius: 0; font: 700 var(--fs-16) var(--ui);
    background: var(--go); color: var(--on-go); box-shadow: var(--block);
  }
  .primary:hover:not(:disabled) { transform: translate(1px, -1px); }
  .primary:active:not(:disabled) { transform: translate(-3px, 3px); }
  .ghost { min-height: 44px; background: none; border: 2px solid var(--ink); color: var(--ink); border-radius: var(--r-s); }
  .ghost:hover:not(:disabled) { background: var(--panel-2); }
  .danger { background: none; border: 1px solid var(--danger); color: var(--danger-ink); font-weight: 600; }
  div.row { display: flex; gap: 8px; }
  .google { min-height: 44px; background: var(--on-mech); color: var(--ink); border: 1px solid var(--line); font-weight: 600; border-radius: var(--r-s); }
  .or { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: var(--fs-12); }
  .or::before, .or::after { content: ''; flex: 1; border-top: 1px solid var(--line); }
  .txt { background: none; border: 0; padding: 6px 0; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; font-size: var(--fs-13); justify-self: start; }
  .txt:hover:not(:disabled) { color: var(--ink); }
  .forgot { margin-top: 2px; }
  .note { margin: 0; font-size: var(--fs-13); color: var(--muted); text-align: center; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stats div { display: grid; text-align: center; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-s); }
  .stats b { font-size: var(--fs-18); }
  .stats small { color: var(--muted); font-size: var(--fs-12); }
  .captcha { min-height: 65px; }
  .msg { margin: 0; font-size: var(--fs-14); color: var(--ink); background: var(--panel-2); padding: 8px 10px; border-radius: var(--r-s); }
  .welcome { margin: 0 40px 0 0; font-weight: 600; color: var(--ink); }
  .sent { display: grid; gap: 8px; justify-items: center; text-align: center; padding: 8px 0 4px; }
  .sent p { margin: 0; line-height: 1.45; }
  .sent-ic { width: 44px; height: 44px; padding: 11px; box-sizing: border-box; border-radius: 50%; background: var(--ok); color: var(--on-ok); }
  @media (pointer: coarse) {
    .tabs button, .txt, .danger { min-height: 44px; }
    .eye { width: 44px; height: 44px; }
  }
</style>
