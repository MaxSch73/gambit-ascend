<script lang="ts">
  import Picker from './Picker.svelte';
  import PieceView from './lib/PieceView.svelte';
  import Icon from './lib/Icon.svelte';
  import { CHAMP_FIRST_PLY, type Loadout, type Kind } from './core/chess';
  import type { PieceStatus } from './lib/ui';
  import { prefs, THEMES, setBoard, toggleMotion, toggleSound } from './lib/prefs.svelte';

  let { onclose }: { onclose: () => void } = $props();
  const NONE: Loadout = { evo: null, hero: null, champ: null };
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  let sheet: HTMLElement | undefined = $state();
  $effect(() => { sheet?.focus(); });

  const base: PieceStatus = { shield: false, frozen: false };
  const LEGEND: { k: Kind; light: boolean; st: PieceStatus; text: string }[] = [
    { k: 'n', light: true, st: { ...base, evo: { need: 3, charge: 2, full: false } }, text: 'Evolution lädt: ein Strich pro Zug, Schlagen zählt doppelt.' },
    { k: 'n', light: false, st: { ...base, evo: { need: 3, charge: 3, full: true } }, text: 'Evolution voll: goldener Rahmen, die Figur kann mehr.' },
    { k: 'b', light: true, st: { ...base, hero: true }, text: 'Blaue Raute: Helden-Fähigkeit noch nicht verbraucht.' },
    { k: 'k', light: false, st: { ...base, champ: { ready: false, wait: 3 } }, text: 'Krone mit Zahl: Champion wartet noch so viele eigene Züge.' },
    { k: 'k', light: true, st: { ...base, champ: { ready: true, wait: 0 } }, text: 'Rote Krone: Champion-Fähigkeit bereit.' },
    { k: 'q', light: false, st: { ...base, kingOnly: 2 }, text: 'Punkte: Kaiserin zieht gerade nur wie ein König.' },
    { k: 'r', light: true, st: { ...base, shield: true }, text: 'Blauer Rahmen mit Schild: kann gerade nicht geschlagen werden.' },
    { k: 'p', light: false, st: { ...base, frozen: true }, text: 'Schraffiert mit Schloss: eingefroren, darf nicht ziehen.' },
  ];
</script>

<div class="back" role="presentation" onclick={onclose}></div>
<aside class="sheet" bind:this={sheet} tabindex="-1" role="dialog" aria-modal="true" aria-label="Regeln" onkeydown={(e) => e.key === 'Escape' && onclose()}>
  <header>
    <h2>Regeln</h2>
    <button class="x" aria-label="Schließen" onclick={onclose}><Icon name="close" /></button>
  </header>

  <section>
    <p>Es gelten die normalen Schachregeln: Schachmatt gewinnt, Patt ist Remis, mit Rochade, en passant und Umwandlung. Dazu belegt jeder Spieler vor der Partie bis zu drei Slots.</p>
    <ul class="slots">
      <li><b class="evo">Evolution</b> passiv, für alle eigenen Figuren dieser Art. Jede lädt sich durch ihre eigenen Züge auf.</li>
      <li><b class="hero">Held</b> einmal pro Partie setzt eine Figur dieser Art statt eines Zugs ihre Fähigkeit ein.</li>
      <li><b class="champ">Champion</b> König oder Dame. Fähigkeit statt eines Zugs, erstmals im {firstMove}. Zug, danach mit Abklingzeit und einem Nachteil.</li>
    </ul>
    <p class="muted">Eine Fähigkeit darf den eigenen König nie im Schach lassen. Wähle eine Figur an: Hat sie eine Fähigkeit, erscheint der Knopf dafür neben dem Brett.</p>
  </section>

  <section>
    <h3>Zeichen auf dem Brett</h3>
    <ul class="legend">
      {#each LEGEND as l}
        <li><span class="tile" class:light={l.light} data-board={prefs.board}><PieceView c="w" k={l.k} st={l.st} /></span><span>{l.text}</span></li>
      {/each}
      <li><span class="tile mk dot" data-board={prefs.board}></span><span>Punkt: legaler Zug. Ecken: Schlagzug.</span></li>
      <li><span class="tile mk aim" data-board={prefs.board}></span><span>Raute in Blau oder Rot: Ziel einer Fähigkeit.</span></li>
    </ul>
  </section>

  <section>
    <h3>Karten</h3>
    <Picker loadout={NONE} readonly />
  </section>

  <section>
    <h3>Einstellungen</h3>
    <div class="set">
      <span>Brett</span>
      <div class="seg">
        {#each THEMES as t}<button class:on={prefs.board === t.id} onclick={() => setBoard(t.id)}><i class="sw" data-board={t.id}></i>{t.name}</button>{/each}
      </div>
    </div>
    <div class="set"><span>Ton</span><button class="toggle" role="switch" aria-checked={prefs.sound} onclick={toggleSound}>{prefs.sound ? 'An' : 'Aus'}</button></div>
    <div class="set"><span>Animationen</span><button class="toggle" role="switch" aria-checked={prefs.motion} onclick={toggleMotion}>{prefs.motion ? 'An' : 'Aus'}</button></div>
  </section>
</aside>

<style>
  .back { position: fixed; inset: 0; background: rgb(0 0 0 / .5); z-index: 20; }
  .sheet {
    position: fixed; z-index: 21; top: 0; right: 0; bottom: 0; width: min(560px, 100vw);
    background: var(--table); border-left: 1px solid var(--line); overflow: auto; outline: none;
    padding: 0 22px 32px; animation: slide-in 180ms var(--ease);
  }
  @keyframes slide-in { from { transform: translateX(24px); opacity: 0; } }
  header { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; padding: 14px 0 10px; background: var(--table); border-bottom: 1px solid var(--line); z-index: 1; }
  h2 { margin: 0; font: 600 24px/1.2 var(--display); }
  h3 { font: 600 18px/1.2 var(--display); margin: 0 0 10px; }
  section { padding: 18px 0 4px; }
  p { margin: 0 0 10px; line-height: 1.5; }
  .muted { color: var(--muted); font-size: 14px; }
  .x { width: 32px; height: 32px; padding: 8px; border: 1px solid var(--line); background: transparent; border-radius: 5px; cursor: pointer; color: var(--ink); }
  .x:hover { background: var(--panel); }
  .slots { list-style: none; padding: 0; margin: 0 0 10px; display: grid; gap: 6px; }
  .slots b { font-weight: 600; margin-right: 4px; }
  .evo { color: var(--evo-hi); } .hero { color: var(--hero-hi); } .champ { color: var(--champ-hi); }

  .legend { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  .legend li { display: flex; align-items: center; gap: 12px; font-size: 14px; line-height: 1.35; }
  .tile { position: relative; flex: none; width: 52px; height: 52px; background: var(--sq-dark); border-radius: 2px; }
  .tile.light { background: var(--sq-light); }
  .mk.dot { background: var(--sq-light); }
  .mk.dot::after { content: ''; position: absolute; inset: 36%; border-radius: 50%; background: var(--mk-move); }
  .mk.aim::after { content: ''; position: absolute; inset: 21%; transform: rotate(45deg); border-radius: 2px; border: 2px solid var(--hero); background: rgb(47 107 216 / .2); }

  .set { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 15px; }
  .seg { display: flex; gap: 4px; flex-wrap: wrap; }
  .seg button, .toggle { height: 32px; padding: 0 10px; border-radius: 5px; border: 1px solid var(--line); background: transparent; cursor: pointer; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; }
  .seg button.on, .toggle[aria-checked='true'] { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }
  .sw { width: 12px; height: 12px; border-radius: 2px; background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0); box-shadow: 0 0 0 1px rgb(0 0 0 / .4); }

  @media (max-width: 640px) {
    .sheet { top: auto; left: 0; width: 100vw; max-height: 88dvh; border-left: 0; border-top: 1px solid var(--line); border-radius: 10px 10px 0 0; padding: 0 16px 28px; animation-name: slide-up; }
    @keyframes slide-up { from { transform: translateY(32px); opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  :global(.no-motion) .sheet { animation: none; }
</style>
