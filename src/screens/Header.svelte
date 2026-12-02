<script lang="ts">
  import { account, onlineEnabled } from '../lib/account.svelte';
  import Icon from '../lib/Icon.svelte';
  import { pieceUrl } from '../lib/pieces';
  import { prefs, PIECE_SETS, nextPieces, nextTheme, toggleLang, toggleSound } from '../lib/prefs.svelte';
  import { piecesAria, t, themeAria, themeName as getThemeName } from '../lib/i18n';
  import { readPuzzleCount, app } from '../lib/session.svelte';
  import { leaveReplay } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
    const curThemeName = $derived(getThemeName(prefs.board, prefs.lang));
    const curPiecesName = $derived(PIECE_SETS.find((p) => p.id === prefs.pieces)?.name ?? 'Merida');
</script>

<header class="top">
  {#if app.screen === 'game' || app.screen === 'lobby' || app.screen === 'draft'}
    <span class="logo static">{tr.brand} <span>Ascend</span></span>
  {:else}
    <button
      type="button"
      class="logo"
      onclick={() => {
        if (app.screen === 'replay') leaveReplay();
        else {
          if (app.screen === 'puzzles') app.puzzleSolved = readPuzzleCount();
          app.screen = 'home';
        }
      }}
    >
      {tr.brand} <span>Ascend</span>
    </button>
  {/if}
  <nav>
    {#if app.conn && (app.screen === 'game' || app.screen === 'draft')}
      <span
        class="conn {app.conn}"
        aria-label={app.connText}
        title={app.netKind === 'local' ? `${app.connText} · ${tr.netModeLocal}` : `${app.connText} · ${tr.netModeP2p}`}
      ><i></i><span class="lbl">{app.connText}</span></span>
    {/if}
    <button
      type="button"
      class="link"
      onclick={toggleSound}
      aria-label={prefs.sound ? tr.soundOffAria : tr.soundOnAria}
      title={prefs.sound ? tr.soundOffTitle : tr.soundOnTitle}
    >
      <span class="ico"><Icon name={prefs.sound ? 'sound' : 'mute'} /></span>
    </button>
    <button
      type="button"
      class="link"
      onclick={nextTheme}
      aria-label={themeAria(curThemeName, prefs.lang)}
      title={tr.themeTitle}
    >
      <span class="swatch" data-board={prefs.board}></span><span class="lbl">{curThemeName}</span>
    </button>
    <button
      type="button"
      class="link"
      onclick={nextPieces}
      aria-label={piecesAria(curPiecesName, prefs.lang)}
      title={tr.piecesTitle}
    >
      <img class="piece-ico" src={pieceUrl('w', 'n')} alt="" /><span class="lbl">{curPiecesName}</span>
    </button>
    <button
      type="button"
      class="link lang-btn"
      onclick={toggleLang}
      aria-label={tr.langAria}
      title={tr.langTitle}
    >
      <span class:on={prefs.lang === 'de'}>DE</span><span class="sep">/</span><span class:on={prefs.lang === 'en'}>EN</span>
    </button>
    <button type="button" class="link" onclick={() => (app.showRules = true)}>{tr.rules}</button>
    {#if onlineEnabled}
      <button type="button" class="link acct" onclick={() => (app.showAccount = true)}>
        {#if account.profile}<span class="lbl">{account.profile.name}</span> <b class="tnum">{account.profile.rating}</b>{:else}{tr.accSignIn}{/if}
      </button>
    {/if}
  </nav>
</header>

<style>
  .top {
    height: var(--bar); display: flex; justify-content: space-between; align-items: center;
    padding: 0 12px 0 16px; border-bottom: 1px solid var(--line);
  }
  .top nav { display: flex; gap: 6px; align-items: center; }
  .logo { all: unset; cursor: pointer; font: 600 20px/1 var(--display); letter-spacing: .01em; }
  .logo.static { cursor: default; }
  .logo:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; border-radius: 3px; }
  .logo span { color: var(--muted); font-weight: 400; }
  .link {
    all: unset; cursor: pointer; color: var(--muted); font-size: 14px;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-height: 36px; min-width: 36px; padding: 0 8px; border-radius: 5px;
    transition: background-color 120ms var(--ease), color 120ms var(--ease);
  }
  .link:hover { color: var(--ink); background: var(--panel); }
  .link:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .lang-btn { font-size: 12px; letter-spacing: .04em; gap: 2px; padding: 0 7px; }
  .lang-btn .on { color: var(--ink); font-weight: 600; }
  .lang-btn .sep { opacity: .45; }
  .swatch {
    width: 15px; height: 15px; border-radius: 2px; flex: none;
    background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0);
    box-shadow: 0 0 0 1px rgb(0 0 0 / .45);
  }
  .piece-ico { width: 18px; height: 18px; display: block; flex: none; }
  @media (max-width: 640px) {
    .lbl { display: none; }
  }
  @media (max-width: 560px) {
    .top { padding: 0 8px 0 14px; }
    .top nav { gap: 3px; }
    .link { min-width: 32px; padding: 0 6px; }
  }
  .acct b { margin-left: 4px; }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .ico { display: inline-block; width: 16px; height: 16px; flex: none; }
  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
</style>
