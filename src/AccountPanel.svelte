<script lang="ts">
  import { account, ratingLabel, type AccResult, deleteAccount, downloadMyData, rename, resetPassword, signIn, signInGoogle, signOut, signUp } from './lib/account.svelte';
  import { prefs } from './lib/prefs.svelte';
  import { t } from './lib/i18n';
  import { accountErrorKey } from './lib/accountError';

  let { onclose }: { onclose: () => void } = $props();

  const tr = $derived(t(prefs.lang));
  let mode = $state<'in' | 'up'>('in');
  let email = $state('');
  let password = $state('');
  let name = $state('');
  let msg = $state<string | null>(null);
  let busy = $state(false);
  let newName = $state('');
  let confirmDelete = $state(false);
  // Profil kann nach dem Öffnen nachladen (Login im selben Fenster)
  $effect(() => {
    const n = account.profile?.name;
    if (n && !newName) newName = n;
  });

  async function run(fn: () => Promise<AccResult>, okMsg: string | null = null) {
    busy = true;
    msg = null;
    try {
      const err = await fn();
      msg = err === 'confirm' ? tr.accConfirmMail : err ? tr[err] : okMsg;
    } catch (e) {
      msg = tr[accountErrorKey(e)];
    }
    busy = false;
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
    const show = () => {
      widget = ts()!.render(box, {
        sitekey: SITEKEY, theme: 'dark', language: prefs.lang,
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

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (mode === 'up') void run(() => withCaptcha((tok) => signUp(email.trim(), password, name.trim(), tok)));
    else void run(() => withCaptcha((tok) => signIn(email.trim(), password, tok)));
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="panel" role="dialog" aria-modal="true" aria-label={tr.accTitle}>
  <button type="button" class="x" aria-label={tr.close} onclick={onclose}>×</button>
  {#if account.profile}
    {@const p = account.profile}
    <h2>{p.name}</h2>
    <p class="muted">{account.email}</p>
    <div class="stats tnum">
      <div><b title={tr.ratingProvisional}>{ratingLabel(p, tr.ratingProvisionalWord)}</b><small>{tr.onlineScore}</small></div>
      <div><b>{p.games}</b><small>{tr.accGames}</small></div>
      <div><b>{p.wins} / {p.draws} / {p.losses}</b><small>{tr.accWdl}</small></div>
    </div>
    <form class="row" onsubmit={(e) => { e.preventDefault(); void run(() => rename(newName.trim()), tr.accSaved); }}>
      <input bind:value={newName} minlength="2" maxlength="20" aria-label={tr.yourName} />
      <button type="submit" class="ghost" disabled={busy || newName.trim().length < 2}>{tr.accRename}</button>
    </form>
    <button type="button" class="ghost" onclick={() => void signOut()}>{tr.accSignOut}</button>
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
  {:else}
    <h2>{mode === 'in' ? tr.accSignIn : tr.accSignUp}</h2>
    <p class="muted">{tr.accWhy}</p>
    {#if GOOGLE}
      <button type="button" class="google" disabled={busy} onclick={() => void run(signInGoogle)}>{tr.accGoogle}</button>
      <div class="or"><span>{tr.accOr}</span></div>
    {/if}
    <form onsubmit={submit}>
      {#if mode === 'up'}
        <label>{tr.yourName}<input bind:value={name} required minlength="2" maxlength="20" autocomplete="nickname" /></label>
      {/if}
      <label>{tr.accEmail}<input type="email" bind:value={email} required autocomplete="email" /></label>
      <label>{tr.accPassword}<input type="password" bind:value={password} required minlength="6" autocomplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>
      {#if SITEKEY}<div class="captcha" bind:this={captchaBox}></div>{/if}
      <button type="submit" class="primary" disabled={busy || needCaptcha}>{mode === 'in' ? tr.accSignIn : tr.accSignUp}</button>
    </form>
    <div class="links">
      <button type="button" class="txt" onclick={() => { mode = mode === 'in' ? 'up' : 'in'; msg = null; }}>
        {mode === 'in' ? tr.accToSignUp : tr.accToSignIn}
      </button>
      {#if mode === 'in'}
        <button type="button" class="txt" disabled={!email.includes('@') || busy || needCaptcha} onclick={() => void run(() => withCaptcha((tok) => resetPassword(email.trim(), tok)), tr.accResetSent)}>{tr.accForgot}</button>
      {/if}
    </div>
  {/if}
  {#if msg}<p class="msg" role="status">{msg}</p>{/if}
</div>

<style>
  .backdrop { position: fixed; inset: 0; background: rgb(var(--black-rgb) / .5); z-index: 40; }
  .panel {
    position: fixed; z-index: 41; top: 50%; left: 50%; transform: translate(-50%, -50%);
    width: min(400px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto;
    background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-m); padding: 22px; display: grid; gap: 12px;
  }
  h2 { margin: 0; font: 400 var(--fs-22)/1.2 var(--display); }
  .muted { color: var(--muted); margin: 0; font-size: var(--fs-14); }
  .x { position: absolute; top: 8px; right: 10px; background: none; border: 0; color: var(--muted); font-size: var(--fs-22); cursor: pointer; }
  form { display: grid; gap: 10px; }
  form.row { display: flex; gap: 8px; }
  form.row input { flex: 1; min-width: 0; }
  label { display: grid; gap: 4px; font-size: var(--fs-13); color: var(--muted); }
  input { background: var(--table, var(--panel-2)); border: 1px solid var(--line); border-radius: var(--r-s); padding: 9px 11px; font-size: var(--fs-15); color: var(--ink); }
  button { cursor: pointer; border-radius: var(--r-s); padding: 9px 14px; font-size: var(--fs-15); }
  .primary { background: var(--ink); color: var(--table); border: 0; font-weight: 600; }
  .ghost { background: none; border: 1px solid var(--line); color: var(--ink); }
  .danger { background: none; border: 1px solid var(--danger); color: var(--danger-ink); font-weight: 600; }
  div.row { display: flex; gap: 8px; }
  .google { background: var(--on-mech); color: var(--ink-dark); border: 1px solid var(--line); font-weight: 600; }
  .or { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: var(--fs-12); }
  .or::before, .or::after { content: ''; flex: 1; border-top: 1px solid var(--line); }
  .links { display: flex; justify-content: space-between; gap: 8px; }
  .txt { background: none; border: 0; padding: 0; color: var(--muted); text-decoration: underline; font-size: var(--fs-13); }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stats div { display: grid; text-align: center; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-s); }
  .stats b { font-size: var(--fs-18); }
  .stats small { color: var(--muted); font-size: var(--fs-12); }
  .captcha { min-height: 65px; }
  .msg { margin: 0; font-size: var(--fs-14); color: var(--ink); background: var(--panel-2); padding: 8px 10px; border-radius: var(--r-s); }
</style>
