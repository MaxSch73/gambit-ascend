<script lang="ts">
  import { EVOS, HEROES, CHAMPS, NAMES, type Loadout, type Kind } from './core/chess';
  let { loadout = $bindable() }: { loadout: Loadout } = $props();
  const GLYPH: Record<Kind, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const evos = Object.entries(EVOS) as [Kind, NonNullable<(typeof EVOS)[Kind]>][];
  const heroes = Object.entries(HEROES) as [Kind, NonNullable<(typeof HEROES)[Kind]>][];
  const champs = Object.entries(CHAMPS) as ['k' | 'q', (typeof CHAMPS)['k']][];
</script>

{#snippet row(title: string, cls: string, slot: 'evo' | 'hero' | 'champ', items: [Kind, { name: string; text: string; need?: number; cost?: string; cooldown?: number }][], sub: string)}
  <h3 class={cls}>{title} <small>{sub}</small></h3>
  <div class="cards">
    <button class="card none" class:on={loadout[slot] === null} onclick={() => (loadout = { ...loadout, [slot]: null })}><b>Leer</b><small>Slot frei lassen</small></button>
    {#each items as [k, c]}
      <button class="card {cls}" class:on={loadout[slot] === k} onclick={() => (loadout = { ...loadout, [slot]: k })}>
        <span class="g">{GLYPH[k]}&#xFE0E;</span>
        <b>{c.name}</b><span class="kind">{NAMES[k]}{c.need ? ' · ab ' + c.need + ' Zügen' : ''}{c.cooldown ? ' · alle ' + c.cooldown + ' Züge' : ''}</span>
        <small>{c.text}{c.cost ? ' Nachteil: ' + c.cost : ''}</small>
      </button>
    {/each}
  </div>
{/snippet}

{@render row('Evolution', 'evo', 'evo', evos, 'passiv · lädt sich durch Ziehen auf, Schlagen zählt doppelt')}
{@render row('Held', 'hero', 'hero', heroes, 'aktiv · einmal pro Partie, statt eines Zugs')}
{@render row('Champion', 'champ', 'champ', champs, 'aktiv · Abklingzeit, erstmals ab dem 6. Zug')}

<style>
  h3 { margin: 18px 0 8px; font: 700 15px var(--ui); text-transform: uppercase; letter-spacing: .08em; }
  h3 small { text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--muted); margin-left: 6px; }
  h3.evo { color: var(--gold); } h3.hero { color: var(--violet); } h3.champ { color: #ff7a59; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
  .card { position: relative; text-align: left; background: var(--card); color: var(--text); border: 1px solid #ffffff1a; border-radius: 12px; padding: 12px; cursor: pointer; font: 14px var(--ui); display: grid; gap: 3px; transition: transform .12s, border-color .12s; }
  .card:hover { transform: translateY(-2px); }
  .card b { font-size: 16px; }
  .card small { color: var(--muted); line-height: 1.35; }
  .card .kind { font-size: 12px; color: var(--muted); }
  .card .g { position: absolute; right: 10px; top: 6px; font-size: 30px; opacity: .35; font-family: 'Segoe UI Symbol', 'Noto Sans Symbols 2', serif; }
  .card.on { border-color: var(--text); box-shadow: 0 0 0 2px var(--text) inset; }
  .card.evo.on { border-color: var(--gold); box-shadow: 0 0 0 2px var(--gold) inset, 0 0 24px #e2b04a33; }
  .card.hero.on { border-color: var(--violet); box-shadow: 0 0 0 2px var(--violet) inset, 0 0 24px #8b6cff33; }
  .card.champ.on { border-color: #ff7a59; box-shadow: 0 0 0 2px #ff7a59 inset, 0 0 24px #ff7a5933; }
  .card.none { opacity: .8; }
</style>
