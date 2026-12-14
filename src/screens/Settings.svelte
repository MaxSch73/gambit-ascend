<script lang="ts">
  // Einstellungen: Desktop im Aufklappmenü der Kopfzeile, mobil als Seite #settings (dieselbe Komponente).
  import {
    prefs, PIECE_SETS, THEMES, setBoard, setLang, setPieces, toggleCardText, toggleFigurines, toggleFocus, toggleMotion, toggleSound, toggleVibrate,
  } from '../lib/prefs.svelte';
  import { t, themeName, type Lang, type ThemeId } from '../lib/i18n';

  let { inMenu = false }: { inMenu?: boolean } = $props();
  const tr = $derived(t(prefs.lang));
  const switches = $derived([
    [tr.settingsMotion, prefs.motion, toggleMotion],
    [tr.settingsVibrate, prefs.vibrate, toggleVibrate],
    [tr.settingsFigurines, prefs.figurines, toggleFigurines],
    [tr.settingsCardText, prefs.cardText, toggleCardText],
    [tr.settingsFocus, prefs.focus, toggleFocus],
  ] as const);
</script>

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
    <label>{tr.settingsBoard}
      <select value={prefs.board} onchange={(e) => setBoard(e.currentTarget.value as ThemeId)}>
        {#each THEMES as th}<option value={th.id}>{themeName(th.id, prefs.lang)}</option>{/each}
      </select>
    </label>
    <label>{tr.settingsPieces}
      <select value={prefs.pieces} onchange={(e) => setPieces(e.currentTarget.value as typeof prefs.pieces)}>
        {#each PIECE_SETS as p}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>
  </div>
  <ul class="switches">
    {#each switches as [label, on, toggle]}
      <li><label><input type="checkbox" role="switch" checked={on} onchange={toggle} /><span>{label}</span></label></li>
    {/each}
  </ul>
</section>

<style>
  .set { max-width: 560px; margin: 0 auto; display: grid; gap: 18px; }
  .set.inmenu { max-width: none; gap: 14px; padding: 8px; }
  h1 { font: 400 1.75rem/1.2 var(--display); margin: 8px 0 0; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .fields label { display: grid; gap: 4px; font-size: var(--fs-13); color: var(--muted); }
  select {
    min-height: 44px; padding: 0 12px; border-radius: var(--r-m); border: 2px solid var(--line); background: var(--table); color: var(--ink); font: inherit; font-size: var(--fs-15);
  }
  .switches { list-style: none; margin: 0; padding: 0; display: grid; }
  .switches label { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: var(--fs-15); cursor: pointer; }
  input[type="checkbox"] { width: 24px; height: 24px; accent-color: var(--evo); flex: none; margin: 0; }
  @media (max-width: 420px) { .fields { grid-template-columns: 1fr; } }
</style>
