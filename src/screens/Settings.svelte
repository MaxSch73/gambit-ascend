<script lang="ts">
  // Einstellungen: Desktop im Aufklappmenü der Kopfzeile, mobil als Seite #settings (dieselbe Komponente).
  import {
    prefs, SCHEMES, type Scheme, setBoard, setLang, setScheme, setPieces, toggleCardText, toggleFigurines, toggleFocus, toggleFocusKey, toggleMotion, toggleSound, toggleVibrate, pieceSet,
  } from '../lib/prefs.svelte';
  import { pieceUrl } from '../lib/pieces';
  import { hints, resetHints } from '../lib/onboarding.svelte';
  import { achCopy, t, themeName, type Lang } from '../lib/i18n';
  import { readAch } from '../lib/achievements';
  import { PIECE_SETS, THEMES } from '../lib/looks';
  import { lockedBy } from '../lib/rewards';
  import Icon from '../lib/Icon.svelte';

  let { inMenu = false }: { inMenu?: boolean } = $props();
  const tr = $derived(t(prefs.lang));
  const ach = readAch();
  const SCHEME_LABELS = { auto: 'schemeAuto', light: 'schemeLight', dark: 'schemeDark' } as const;
  const switches = $derived([
    [tr.settingsMotion, prefs.motion, toggleMotion],
    [tr.settingsVibrate, prefs.vibrate, toggleVibrate],
    [tr.settingsFigurines, prefs.figurines, toggleFigurines],
    [tr.settingsCardText, prefs.cardText, toggleCardText],
    [tr.settingsFocus, prefs.focus, toggleFocus],
    [tr.settingsFocusKey, prefs.focusKey, toggleFocusKey],
  ] as const);
</script>

<!-- Wodurch es die noch gesperrten Einträge gibt -->
{#snippet locks(list: readonly { id: string; name: string }[])}
  {#each list as e}
    {@const by = lockedBy(e.id, ach)}
    {#if by}<p class="lock"><span class="ic"><Icon name="lock" /></span><span><b>{e.name}:</b> {achCopy(by, prefs.lang).desc}</span></p>{/if}
  {/each}
{/snippet}

<section class="set" class:inmenu={inMenu}>
  {#if !inMenu}<h1>{tr.settingsTitle}</h1>{/if}
  <div class="fields">
    <label>{tr.settingsSound}
      <select value={prefs.sound ? 'on' : 'off'} onchange={(e) => { if ((e.currentTarget.value === 'on') !== prefs.sound) toggleSound(); }}>
        <option value="on">{tr.settingsOn}</option><option value="off">{tr.settingsOff}</option>
      </select>
    </label>
    <label>{tr.settingsLang}
      <select value={prefs.lang} onchange={(e) => setLang(e.currentTarget.value as Lang)}>
        <option value="de">Deutsch</option><option value="en">English</option>
      </select>
    </label>
    <label>{tr.settingsScheme}
      <select value={prefs.scheme} onchange={(e) => setScheme(e.currentTarget.value as Scheme)}>
        {#each SCHEMES as s}<option value={s}>{tr[SCHEME_LABELS[s]]}</option>{/each}
      </select>
    </label>
  </div>
  <!-- Brett und Figurensatz als Vorschau-Kacheln: Radiogruppe, Pfeiltasten über src/lib/roving.ts -->
  <div class="pick" role="radiogroup" aria-label={tr.settingsBoard}>
    {#each THEMES as th}
      <button type="button" role="radio" disabled={!!lockedBy(th, ach)} aria-checked={prefs.board === th} class:on={prefs.board === th} onclick={() => setBoard(th)}>
        <i class="sw" data-board={th}></i><span>{themeName(th, prefs.lang)}</span>
      </button>
    {/each}
  </div>
  {@render locks(THEMES.map((id) => ({ id, name: themeName(id, prefs.lang) })))}
  <div class="pick" role="radiogroup" aria-label={tr.settingsPieces}>
    {#each PIECE_SETS as p}
      <button type="button" role="radio" disabled={!!lockedBy(p.id, ach)} aria-checked={pieceSet() === p.id} class:on={pieceSet() === p.id} onclick={() => setPieces(p.id)}>
        <img src={pieceUrl('w', 'n', p.id)} alt="" /><span>{p.name}</span>
      </button>
    {/each}
  </div>
  {@render locks(PIECE_SETS)}
  <ul class="switches">
    {#each switches as [label, on, toggle]}
      <li><label><input type="checkbox" role="switch" checked={on} onchange={toggle} /><span>{label}</span></label></li>
    {/each}
  </ul>
  <button type="button" class="btn" disabled={!hints.seen.length} onclick={resetHints}>{tr.hintsReset}</button>
</section>

<style>
  .set { max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .set.inmenu { max-width: none; gap: 14px; padding: 8px; }
  h1 { font: 400 clamp(1.75rem, 1.3rem + 1.8vw, 2.8rem)/1.1 var(--display); margin: 8px 0 0; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .fields label { display: grid; gap: 4px; font-size: var(--fs-13); color: var(--muted); }
  select {
    min-height: 44px; padding: 0 12px; border-radius: var(--r-m); border: 2px solid var(--line); background: var(--table); color: var(--ink); font: inherit; font-size: var(--fs-15);
  }
  .pick { display: flex; flex-wrap: wrap; gap: 8px; }
  .pick button {
    display: grid; justify-items: center; gap: 4px; min-width: 64px; min-height: 44px; padding: 8px 10px; border-radius: var(--r-m);
    border: 2px solid var(--line); background: transparent; color: var(--ink); font: inherit; font-size: var(--fs-13); cursor: pointer;
  }
  .pick button:disabled { cursor: not-allowed; border-style: dashed; color: var(--muted); }
  .pick button:disabled :is(img, .sw) { opacity: .45; }
  .lock { display: flex; gap: 8px; align-items: baseline; margin: -10px 0 0; font-size: var(--fs-13); color: var(--muted); }
  .lock .ic { width: 12px; height: 12px; flex: none; }
  .pick button.on { border-color: var(--ink); background: var(--pick); }
  .pick button:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .pick .sw { width: 40px; height: 40px; border-radius: var(--r-s); background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0); }
  .pick img { width: 40px; height: 40px; }
  .switches { list-style: none; margin: 0; padding: 0; display: grid; }
  .switches label { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: var(--fs-15); cursor: pointer; }
  input[type="checkbox"] { width: 24px; height: 24px; accent-color: var(--go); flex: none; margin: 0; }
  @media (max-width: 420px) { .fields { grid-template-columns: 1fr; } }
  @media (max-width: 18em) { h1 { font-size: 1.3rem; } }
  select { min-width: 0; width: 100%; }
  @media (pointer: coarse) { .btn { min-height: 44px; } }
</style>
