<script lang="ts">
  // Abstraktes Bot-Porträt: Farbverlauf, Ringe je Stärkegruppe, Leitfigur. Keine echten Personen.
  import type { BotPersona } from './bots';

  let { bot, size = 44 }: { bot: BotPersona; size?: number } = $props();
  const gid = $derived(`bp-${bot.id}`);
</script>

<svg class="bot-portrait" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
  <defs>
    <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color={bot.colors[0]} />
      <stop offset="1" stop-color={bot.colors[1]} />
    </linearGradient>
  </defs>
  <circle cx="24" cy="24" r="23" fill="url(#{gid})" />
  {#each { length: bot.level } as _, i}
    <circle cx="24" cy="24" r={20 - i * 3} fill="none" stroke-width="1" style="stroke: rgb(var(--paper-rgb) / .22)" />
  {/each}
  <text x="24" y="26" text-anchor="middle" dominant-baseline="middle" font-size="28" style="fill: var(--on-mech)">{bot.glyph}</text>
</svg>

<style>
  .bot-portrait {
    flex: none;
    border-radius: 50%;
    box-shadow: 0 1px 3px rgb(var(--black-rgb) / .35);
  }
</style>
