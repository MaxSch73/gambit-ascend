<script lang="ts">
  // Startseite: Gegner wählen, Namen, Karten (Standardauswahl) und starten = zwei Klicks. Einführung nur für Neue, "Weiterspielen" für Wiederkehrende.
  import Picker from '../Picker.svelte';
  import BotPortrait from '../lib/BotPortrait.svelte';
  import OnboardingHub from './OnboardingHub.svelte';
  import { onlineEnabled } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { champCopy, evoCopy, heroCopy, t, timeControlName } from '../lib/i18n';
  import { sanitizeLoadout } from '../core/chess';
  import { BOTS, botById } from '../lib/bots';
  import { CHAPTERS } from '../lib/campaign';
  import { TIME_CONTROLS } from '../lib/clock';
  import { LEVEL_BOT } from '../lib/onboarding';
  import { onb } from '../lib/onboarding.svelte';
  import { dailyStatus } from '../lib/progress';
  import { app } from '../lib/session.svelte';
  import { quickStartBot } from '../lib/play.svelte';

  const tr = $derived(t(prefs.lang));
  const returning = $derived(onb.skipped || onb.done);
  const recommended = $derived(!returning && onb.level ? LEVEL_BOT[onb.level] : null);
  const times = TIME_CONTROLS.filter((c) => ['none', '5+0', '10+0', '15+10'].includes(c.id));

  // Karten der Standardauswahl (Texte aus chess.ts über i18n)
  const lo = $derived(sanitizeLoadout(app.loadout));
  const hand = $derived(
    [
      lo.evo && { k: 'evo', label: tr.slotEvo, ...evoCopy(lo.evo, prefs.lang)! },
      lo.hero && { k: 'hero', label: tr.slotHero, ...heroCopy(lo.hero, prefs.lang)! },
      lo.champ && { k: 'champ', label: tr.slotChamp, ...champCopy(lo.champ, prefs.lang) },
    ].filter((c): c is { k: string; label: string; name: string; text: string; cost?: string } => !!c),
  );

  const daily = dailyStatus();
  const again = $derived(
    returning
      ? [
          daily.open && { href: '#puzzles/daily', tag: tr.modeDailyTitle, title: tr.againDailyOpen, sub: daily.streak > 0 ? tr.dailyStreak + ' ' + daily.streak : '' },
          app.campaignDone > 0 && app.campaignDone < CHAPTERS.length && {
            href: '#campaign', tag: tr.modeCampaignTitle, title: tr.againChapter + ' ' + (app.campaignDone + 1), sub: app.campaignDone + ' / ' + CHAPTERS.length,
          },
        ].filter((c) => !!c)
      : [],
  );
  const rematch = $derived(returning && app.lastBot ? botById(app.lastBot) : null);
</script>

<section class="home">
  <h1>{tr.homeH1Before}<em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</h1>

  <h2 class="h2">{tr.homeChooseBot}</h2>
  <div class="bots" role="radiogroup" aria-label={tr.homeChooseBot}>
    {#each BOTS as b, i (b.id)}
      <button type="button" class="bot" style="--i:{i}" role="radio" aria-checked={app.botId === b.id} onclick={() => (app.botId = b.id)}>
        {#if recommended === b.id}<em>{tr.homeRecommended}</em>{/if}
        <BotPortrait bot={b} size={54} />
        <span class="nm">{b.name}</span>
        <span class="elo">{b.elo}</span>
      </button>
    {/each}
  </div>
  <p class="style">{botById(app.botId).style[prefs.lang]}</p>

  <div class="startrow">
    <label>{tr.yourName} <input bind:value={app.name} maxlength="20" /></label>
    <div class="time" role="radiogroup" aria-label={tr.timeControlLabel}>
      <span aria-hidden="true">{tr.timeControlLabel}</span>
      <div>
        {#each times as c}
          <button type="button" role="radio" class="tnum" aria-checked={app.botTc === c.id} onclick={() => (app.botTc = c.id)}>{timeControlName(c.id, prefs.lang)}</button>
        {/each}
      </div>
    </div>
    <button type="button" id="start-bot" class="btn" onclick={quickStartBot}>{tr.startMatch}</button>
  </div>

  <OnboardingHub />

  <details class="picks">
    <summary>
      <span>{tr.homeCards}</span>
      <span class="chips">{#each hand as c}<span class="ch {c.k}">{c.name}</span>{/each}</span>
      <span class="chg">{tr.homeChange}</span>
    </summary>
    <Picker bind:loadout={app.loadout} color="w" />
  </details>
  <p class="opts"><a href="#bot">{tr.homeMoreOptions}</a></p>

  {#if again.length || rematch}
    <div class="again">
      <h2 class="h2">{tr.homeAgain}</h2>
      <div class="rowc">
        {#each again as c}
          <a class="mini" href={c.href}><span>{c.tag}</span><b>{c.title}</b><small>{c.sub}</small></a>
        {/each}
        {#if rematch}
          <button type="button" class="mini" onclick={() => { app.botId = rematch.id; quickStartBot(); }}>
            <span>{tr.againRematch}</span><b>{tr.againRematchVs} {rematch.name}</b><small>{tr.againLast}</small>
          </button>
        {/if}
      </div>
    </div>
  {/if}

  {#if hand.length}
    <div class="fanw">
      <h2 class="h2">{tr.homeFanTitle}</h2>
      <div class="fan">
        {#each hand as c, i}
          <article class="card {c.k} f{i + 1}"><span class="kind">{c.label}</span><h3>{c.name}</h3><p>{c.text}</p>{#if c.cost}<p class="cost">{c.cost}</p>{/if}</article>
        {/each}
      </div>
    </div>
  {/if}

  <div class="more">
    <h2 class="h2">{tr.homeOther}</h2>
    <div class="list">
      <a class="li" href="#local"><b>{tr.modeLocalTitle}</b><small>{tr.modeLocalDesc}</small></a>
      <a class="li" href="#online"><b>{tr.modeOnlineTitle}</b><small>{tr.modeOnlineDesc}</small></a>
      {#if onlineEnabled}<a class="li" href="#ranked"><b>{tr.modeRankedTitle}</b><small>{tr.modeRankedDesc}</small></a>{/if}
    </div>
  </div>

  <p class="legal">
    {tr.p2pNote}
    <a href="datenschutz.html">{tr.privacy}</a> · <a href="impressum.html">{tr.imprint}</a>
  </p>
</section>

<style>
  .home { max-width: 1000px; margin: 0 auto; text-align: center; }
  h1 { font: 400 clamp(28px, 3vw, 40px)/1.1 var(--display); margin: 18px auto 22px; max-width: 22em; letter-spacing: -.01em; }
  h1 em { font-style: normal; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .h2 { font: 400 22px/1.2 var(--display); margin: 0 0 12px; }
  .bots { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 0 auto 8px; max-width: 860px; }
  .bot {
    display: grid; justify-items: center; gap: 2px; padding: 12px 6px 10px; border-radius: var(--r-l); background: var(--panel); color: var(--ink);
    border: 2px solid transparent; position: relative; cursor: pointer; min-height: 44px; transition: background-color var(--dur-m) var(--ease), border-color var(--dur-m) var(--ease), transform var(--dur-m) var(--ease);
  }
  .bot:hover { background: var(--panel-2); }
  .bot[aria-checked='true'] { border-color: var(--evo); background: var(--panel-2); }
  .bot em { position: absolute; top: -9px; font: 700 12px var(--ui); font-style: normal; padding: 2px 9px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); white-space: nowrap; }
  .nm { font-weight: 700; }
  .elo { font: 500 12px var(--mono); color: var(--muted); }
  .style { color: var(--muted); font-size: 14px; margin: 0 0 20px; min-height: 1.4em; }
  .startrow { display: flex; gap: 16px; justify-content: center; align-items: center; flex-wrap: wrap; }
  .startrow label { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--muted); }
  input { padding: 11px 14px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--panel); color: var(--ink); font: inherit; width: 160px; }
  .time { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); }
  .time div { display: flex; gap: 6px; }
  .time button, .picks :global(.chg) { cursor: pointer; }
  .time button { white-space: nowrap; min-height: 44px; padding: 0 14px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--panel); color: var(--ink); font-size: 14px; }
  .time button[aria-checked='true'] { border-color: var(--evo); background: var(--panel-2); }
  .btn {
    font: 700 18px var(--ui); padding: 15px 40px; min-height: 44px; border-radius: var(--r-pill); border: 0; background: var(--evo); color: var(--on-evo); cursor: pointer;
    box-shadow: 0 4px 0 var(--evo-edge); transition: transform var(--dur-m) var(--ease), box-shadow var(--dur-m) var(--ease);
  }
  .btn:hover { transform: translateY(-2px); box-shadow: 0 6px 0 var(--evo-edge); }
  .btn:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--evo-edge); }
  .picks { max-width: 760px; margin: 14px auto 6px; text-align: left; }
  .picks summary { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; min-height: 44px; cursor: pointer; font-size: 14px; color: var(--muted); }
  .picks summary::-webkit-details-marker { display: none; }
  .chg { margin-left: auto; color: var(--ink); text-decoration: underline; }
  .chips { display: inline-flex; gap: 6px; flex-wrap: wrap; }
  .ch { font: 700 12px var(--ui); padding: 3px 10px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); }
  .ch.hero { background: var(--hero); color: var(--on-mech); }
  .ch.champ { background: var(--champ); color: var(--on-mech); }
  .opts { margin: 0 0 26px; font-size: 14px; }
  .opts a { color: var(--muted); }
  .again { max-width: 860px; margin: 0 auto 26px; text-align: left; }
  .rowc { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .mini {
    all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 2px; padding: 12px 16px; border-radius: var(--r-m); background: var(--panel);
    border: 1px solid var(--line); min-height: 64px; color: var(--ink);
  }
  .mini { transition: background-color var(--dur-m) var(--ease); }
  .mini:hover { background: var(--panel-2); }
  .mini:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; }
  .mini b { font-weight: 600; }
  .mini small { color: var(--muted); font-size: 13px; }
  .mini span { font: 700 12px var(--ui); color: var(--evo-hi); }
  /* Fächer der Standardauswahl; schmal als Stapel */
  .fanw { margin-top: 20px; }
  .fan { position: relative; height: 215px; margin: 0 0 56px; display: flex; justify-content: center; align-items: flex-end; overflow-x: clip; }
  .card {
    --c1: #f0c25a; --c2: #d9a23a; --fg: var(--on-evo); --fg2: #33230a; position: absolute; bottom: 0; width: 280px; min-height: 170px; box-sizing: border-box; cursor: default; padding: 14px 16px; border-radius: var(--r-l); color: var(--fg);
    text-align: left; transform: translate(var(--x, 0), var(--y, 0)) rotate(var(--rot, 0deg)); transition: transform var(--dur-m) var(--ease); animation: deal .9s var(--ease) backwards;
  }
  .card::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: var(--r-l); background: linear-gradient(170deg, var(--c1), var(--c2)); box-shadow: 0 0 0 1px #0004, 0 24px 28px -16px #000c; }
  .card.hero { --c1: var(--hero); --c2: #1b43a0; --fg: #fff; --fg2: #eaf0ff; }
  .card.champ { --c1: #c4304c; --c2: #7e1527; --fg: #fff; --fg2: #ffe9ed; }
  .card .kind { font: 700 12px var(--ui); color: var(--fg2); }
  .card h3 { margin: 8px 0 6px; font: 400 24px/1.05 var(--display); }
  .card p { margin: 0; font-size: 13.5px; line-height: 1.42; }
  .card .cost { margin-top: 6px; font-size: 12.5px; color: var(--fg2); opacity: .85; }
  .f1 { --x: -292px; --y: 18px; --rot: -4deg; }
  .f2 { z-index: 2; animation-delay: .5s; }
  .f3 { --x: 292px; --y: 18px; --rot: 4deg; animation-delay: .62s; }
  .f1 { animation-delay: .38s; }
  /* Hover hebt die Karte samt Text an (nur transform). Einblenden mit `backwards`: `both` hielte transform fest, der Hover spränge. */
  .card:hover { z-index: 3; --y: -10px; }
  @keyframes deal { from { opacity: 0; transform: translate(0, 60px) scale(.9); } }
  /* Auftritt der Startseite: Blöcke steigen nacheinander auf, Bots einzeln */
  .home > :is(h1, .h2, .style, .startrow, .picks, .opts, .again, .more) { animation: rise .6s var(--ease) backwards; }
  .home > .h2 { animation-delay: .08s; }
  .home > .style { animation-delay: .22s; }
  .home > .startrow { animation-delay: .26s; }
  .home > :is(.picks, .opts) { animation-delay: .32s; }
  .home > :is(.again, .more) { animation-delay: .36s; }
  .bot { animation: rise .5s var(--ease) backwards; animation-delay: calc(.1s + var(--i, 0) * 45ms); }
  .bot:hover { transform: translateY(-3px); }
  .bot :global(svg), .bot :global(img) { transition: transform var(--dur-m) var(--ease); }
  .bot:hover :global(svg), .bot:hover :global(img), .bot[aria-checked='true'] :global(svg) { transform: scale(1.08) rotate(-4deg); }
  h1 em { display: inline-block; animation: pop .7s var(--ease) backwards; }
  h1 .evo { animation-delay: .15s; }
  h1 .hero { animation-delay: .27s; }
  h1 .champ { animation-delay: .39s; }
  .btn { animation: rise .6s var(--ease) .26s backwards, glow 2.4s var(--ease) 1.2s 2; }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  @keyframes pop { from { opacity: 0; transform: translateY(.35em) scale(.85); } }
  @keyframes glow { 50% { transform: scale(1.04); } }
  :global(.no-motion) :is(.home > *, .bot, .card, h1 em, .btn) { animation: none; }
  @media (prefers-reduced-motion: reduce) { :is(.home > *, .bot, .card, h1 em, .btn) { animation: none; } .btn, .card, .bot, .bot :global(*) { transition: none; } }
  .more { display: none; text-align: left; max-width: 760px; margin: 26px auto 0; }
  .list { display: grid; border-top: 1px solid var(--line); }
  .li { display: grid; gap: 2px; align-items: center; padding: 14px 8px; min-height: 72px; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); }
  .li { transition: background-color var(--dur-m) var(--ease); }
  .li:hover { background: var(--panel-2); }
  .li b { font-weight: 600; font-size: 17px; }
  .li small { color: var(--muted); font-size: 14px; line-height: 1.35; }
  .legal { margin: 30px 0 0; font-size: 13px; color: var(--muted); text-align: center; }
  .legal a { color: inherit; display: inline-block; padding: 6px 4px; margin-left: 2px; }
  .opts a { display: inline-block; padding: 8px 0; }
  @media (max-width: 899px) {
    .more { display: block; }
    .fan { height: auto; display: grid; gap: 10px; margin: 0 auto 10px; max-width: 420px; }
    .card { position: relative; width: auto; min-height: 0; --x: 0; --y: 0; --rot: 0deg; }
    .card:hover { --y: 0; }
  }
  @media (max-width: 720px) {
    h1 { font-size: 28px; margin: 4px auto 16px; }
    .bots { grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .startrow { flex-direction: column; gap: 12px; }
    .startrow label, .time { width: 100%; max-width: 340px; justify-content: space-between; }
    .startrow .btn { width: 100%; max-width: 340px; }
    .time { flex-wrap: wrap; }
    .time div { gap: 4px; flex: 1; justify-content: flex-end; }
    .time button { padding: 0 9px; }
    .rowc { grid-template-columns: 1fr; gap: 8px; }
  }
</style>
