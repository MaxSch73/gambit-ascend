<script lang="ts">
  // Startseite: Gegner, Karten, Bedenkzeit, Start, andere Spielarten. Neue sehen stattdessen den Aufstieg (Ascent.svelte) mit der „Ersten Partie“, Wiederkehrende zusätzlich Weiterspielen.
  // Die Karten stehen sichtbar über dem Startknopf; Antippen öffnet die Wahl als Blatt am angetippten Platz.
  import Picker from '../Picker.svelte';
  import BottomSheet from '../lib/BottomSheet.svelte';
  import CardDiagram from '../lib/CardDiagram.svelte';
  import Icon, { type IconName } from '../lib/Icon.svelte';
  import BotPortrait from '../lib/BotPortrait.svelte';
  import { rankedShown } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { botLevelName, formatName, t, timeControlName } from '../lib/i18n';
  import { CARD_SLOTS, cardName, slotIcon, type CardSlot } from '../lib/cards';
  import type { Kind } from '../core/chess';
  import { BOTS, botById } from '../lib/bots';
  import { CHAPTERS } from '../lib/campaign';
  import { REPO_URL } from '../lib/feedback';
  import { TIME_CONTROLS } from '../lib/clock';
  import { readReturning, skipOnboarding } from '../lib/onboarding.svelte';
  import { dailyStatus, readGamesStarted } from '../lib/progress';
  import { isFirstGame } from '../lib/onboarding';
  import { app } from '../lib/session.svelte';
  import { continueSaved, quickStartBot, removeSavedGame, startFirstGame, storedGame } from '../lib/play.svelte';
  import { continueRanked } from '../lib/ranked.svelte';

  const tr = $derived(t(prefs.lang));
  let returning = $state(readReturning());
  const times = TIME_CONTROLS.filter((c) => ['none', '5+0', '10+0', '15+10'].includes(c.id));

  const daily = dailyStatus();
  const again = $derived(
    [
      daily.open && { href: '#puzzles/daily', tag: tr.modeDailyTitle, title: tr.againDailyOpen, sub: daily.streak > 0 ? tr.dailyStreak + ' ' + daily.streak : '' },
      app.campaignDone > 0 && app.campaignDone < CHAPTERS.length && {
        href: '#campaign', tag: tr.modeCampaignTitle, title: tr.againChapter + ' ' + (app.campaignDone + 1), sub: app.campaignDone + ' / ' + CHAPTERS.length,
      },
    ].filter((c) => !!c),
  );
  // Gesicherte Partie: Gegner, Zugzahl, Format; kein automatischer Sprung hinein
  const stored = storedGame();
  const resumable = stored && typeof stored !== 'string' ? stored : null;
  const saved = resumable?.game;
  // Nicht (mehr) fortsetzbar: erklären; weg kommt sie nur über den Knopf
  let savedProblem = $state(typeof stored === 'string' ? stored : null);
  const PROBLEM_TEXT = { invalid: 'savedInvalid', outdated: 'savedOutdated', unplayable: 'savedUnplayable' } as const;
  const savedVs = $derived(
    !saved ? '' : saved.campaign !== undefined ? tr.modeCampaignTitle + ' · ' + tr.againChapter + ' ' + (saved.campaign + 1)
      : saved.bot?.id ? tr.againRematchVs + ' ' + botById(saved.bot.id).name : tr.modeLocalTitle,
  );
  // Erste Partie: Format und Karten standen fest, „Freie Wahl“ wäre gelogen
  const noChoice = saved?.format === 'free' && isFirstGame(readGamesStarted());
  const savedSub = $derived(
    !saved ? '' : [tr.savedMove + ' ' + (Math.floor(saved.s.ply / 2) + 1), ...(noChoice ? [] : [formatName(saved.format, prefs.lang)]), timeControlName(saved.tc, prefs.lang), ...(resumable?.outdated ? [tr.savedOlder] : [])].join(' · '),
  );
  const rematch = $derived(app.lastBot ? botById(app.lastBot) : null);
  const hasAfter = $derived(again.length > 0 || !!rematch);

  const slots = $derived(
    CARD_SLOTS.map((id) => {
      const k = app.loadout[id];
      const title = id === 'evo' ? tr.slotEvo : id === 'hero' ? tr.slotHero : tr.slotChamp;
      return { id, title, icon: slotIcon(id), k, name: k ? cardName(id, k, prefs.lang) : null };
    }),
  );
  let sheet = $state<CardSlot | null>(null);
  function knowGame() {
    skipOnboarding();
    app.botId = 'wilma';
    returning = true;
  }
</script>

{#snippet title()}
  <!-- Satzzeichen mit dem Wort zusammen (nowrap), sonst beginnt eine Zeile mit dem Komma -->
  <h1>{tr.homeH1Before}<span class="nw"><em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid.trimEnd()}</span>{tr.homeH1Mid.slice(tr.homeH1Mid.trimEnd().length)}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<span class="nw"><em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</span></h1>
{/snippet}

<section class="home" class:new={!returning} class:two={returning && hasAfter}>
  {#if returning}{@render title()}{/if}

  {#if savedProblem}
    <div class="opt problem" role="alert">
      <p>{tr[PROBLEM_TEXT[savedProblem]]}</p>
      <button type="button" class="btn-ghost" onclick={() => { removeSavedGame(); savedProblem = null; }}>{tr.savedRemove}</button>
    </div>
  {/if}

  {#if !returning}
    {#await import('./Ascent.svelte')}
      <div class="ascent wait"></div>
    {:then { default: Ascent }}
      <Ascent onknow={() => (returning = true)} />
    {:catch}
      <!-- Aufstieg nicht geladen (Netz weg): der Einstieg geht trotzdem -->
      {@render title()}
      <p class="lead">{tr.firstLead} {tr.firstChosen}</p>
      <button type="button" id="first-game" class="btn big" onclick={startFirstGame}>{tr.firstGame}</button>
      <p class="links">
        <a href="#puzzles/basics">{tr.firstBasics}</a>
        <button type="button" class="link" onclick={knowGame}>{tr.firstKnow}</button>
      </p>
    {/await}
  {:else}
    {#if saved}
      <div class="opt">
        <button type="button" class="mini" onclick={continueSaved}><span>{tr.continueSaved}</span><b>{savedVs}</b><small>{savedSub}</small></button>
      </div>
    {/if}
    {#if app.ongoing}
      <div class="opt">
        <button type="button" class="mini" onclick={continueRanked}><span>{tr.modeRankedTitle}</span><b>{tr.continueRanked}</b><small>{tr.continueRankedSub}</small></button>
      </div>
    {/if}

    <div class="start">
      <h2 class="h2">{tr.homeChooseBot}</h2>
      <div class="bots" role="radiogroup" aria-label={tr.homeChooseBot}>
        {#each BOTS as b, i (b.id)}
          <button type="button" class="bot" style="--i:{i}" role="radio" aria-checked={app.botId === b.id} onclick={() => (app.botId = b.id)}>
            <BotPortrait bot={b} size={44} />
            <span class="nm">{b.name}</span>
            <span class="elo"><span class="lvl">{botLevelName(b.level, prefs.lang)}</span><span class="num">{b.elo}</span></span>
          </button>
        {/each}
      </div>
      <p class="style">{botById(app.botId).style[prefs.lang]}</p>
      <p class="scale">{tr.botScaleNote}</p>

      <div class="loadout" role="group" aria-labelledby="home-cards">
        <div class="lhead">
          <span class="lbl" id="home-cards">{tr.homeCards}</span>
          <button type="button" class="edit" onclick={() => (sheet = 'evo')}>{tr.homeCardsEdit}</button>
        </div>
        <div class="slots">
          {#each slots as s (s.id)}
            <button type="button" class="slot {s.id}" class:empty={!s.k} aria-label="{s.title}: {s.name ?? tr.emptySlot}" onclick={() => (sheet = s.id)}>
              {#if s.k}<span class="dg" aria-hidden="true"><CardDiagram slot={s.id} kind={s.k} size={32} /></span>{/if}
              <span class="st"><span class="ic"><Icon name={s.icon} /></span>{s.title}</span>
              <b>{s.name ?? tr.emptySlot}</b>
            </button>
          {/each}
        </div>
      </div>

      <div class="startrow">
        <div class="time" role="radiogroup" aria-label={tr.timeControlLabel}>
          <span aria-hidden="true">{tr.timeControlLabel}</span>
          <div>
            {#each times as c}
              <button type="button" role="radio" class="tnum" aria-checked={app.botTc === c.id} onclick={() => (app.botTc = c.id)}>{timeControlName(c.id, prefs.lang)}</button>
            {/each}
          </div>
        </div>
        <button type="button" id="start-bot" class="btn" onclick={quickStartBot}>{tr.startMatch}</button>
        <a class="btn-ghost more" href="#bot">{tr.homeMoreOptions}</a>
      </div>

      <div class="alt">
        <h2 class="lbl">{tr.homeOther}</h2>
        <div class="list">
          <a class="li" href="#online"><b>{tr.modeOnlineTitle}</b><small>{tr.modeOnlineDesc}</small></a>
          <a class="li" href="#local"><b>{tr.modeLocalTitle}</b><small>{tr.modeLocalDesc}</small></a>
          {#if rankedShown}<a class="li" href="#ranked"><b>{tr.modeRankedTitle}</b><small>{tr.modeRankedDesc}</small></a>{/if}
          <a class="li" href="#ascent"><b>{tr.ascentTitle}</b><small>{tr.ascentDesc}</small></a>
        </div>
      </div>
    </div>

    {#if hasAfter}
      <div class="after">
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
      </div>
    {/if}

    {#if sheet}
      <BottomSheet title={tr.homeCardsName} onclose={() => (sheet = null)}>
        <Picker bind:loadout={app.loadout} color="w" start={sheet} cardsFirst />
        <label class="nameb">{tr.yourName} <input bind:value={app.name} maxlength="20" /></label>
      </BottomSheet>
    {/if}

  {/if}

  <p class="legal">
    {tr.p2pNote}
    <span class="nw"><a href={tr.privacyUrl}>{tr.privacy}</a> · <a href={tr.imprintUrl}>{tr.imprint}</a></span> · <a class="nw" href={REPO_URL}>{tr.sourceCode}</a>
  </p>
</section>

<style>
  .home { max-width: 1000px; margin: 0 auto; text-align: center; }
  /* Breit: Start links, Nochmal rechts. Ohne zweiten Block bleibt eine Spalte. */
  .home.new { max-width: none; }
  .ascent.wait { min-height: calc(100dvh - var(--bar)); background: var(--art-paper); }
  .home.two { max-width: 1120px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 48px; }
  .home.two > :is(h1, .opt, .legal) { grid-column: 1 / -1; }
  .after { text-align: left; }
  h1 { font: 400 clamp(1.75rem, 3vw, 2.5rem)/1.1 var(--display); margin: 18px auto 22px; max-width: 22em; letter-spacing: -.01em; }
  h1 em { font-style: normal; }
  .nw { white-space: nowrap; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .h2 { font: 400 var(--fs-22)/1.2 var(--display); margin: 0 0 12px; }
  .bots { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 0 auto 8px; max-width: 860px; }
  .two .bots { grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 520px; }
  .bot {
    min-width: 0; display: grid; justify-items: center; gap: 2px; padding: 10px 6px 8px; border-radius: var(--r-l); background: var(--panel); color: var(--ink);
    border: 2px solid transparent; position: relative; cursor: pointer; min-height: 44px; transition: background-color var(--dur-m) var(--ease), border-color var(--dur-m) var(--ease), transform var(--dur-m) var(--ease);
  }
  .bot:hover { background: var(--panel-2); }
  .bot[aria-checked='true'] { border-color: var(--evo); background: var(--panel-2); }
  .nm { font-weight: 700; }
  .elo { display: grid; justify-items: center; font: 500 var(--fs-12)/1.3 var(--mono); color: var(--muted); }
  .style { color: var(--muted); font-size: var(--fs-14); margin: 0; min-height: 1.4em; }
  .scale { color: var(--muted); font-size: var(--fs-12); margin: 0 0 18px; }
  /* Deine Karten: drei Plätze in den Mechanik-Farben, direkt über dem Start */
  .lbl { font: 600 var(--fs-13) var(--ui); color: var(--muted); margin: 0; }
  .loadout { max-width: 520px; margin: 0 auto 18px; text-align: left; }
  .lhead { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
  .edit { all: unset; cursor: pointer; font-size: var(--fs-13); color: var(--muted); text-decoration: underline; text-underline-offset: 3px; padding: 10px 2px; margin: -10px -2px; }
  .edit:hover { color: var(--ink); }
  @media (pointer: coarse) { .edit { padding: 12px 6px; margin: -12px -6px; } }
  .edit:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; border-radius: var(--r-s); }
  .slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .loadout { container-type: inline-size; }
  .slot {
    display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; column-gap: 8px; row-gap: 1px;
    min-height: 60px; padding: 8px 10px 8px 8px; text-align: left; cursor: pointer; color: var(--ink);
    border-radius: var(--r-m); border: 1px solid var(--line); background: var(--panel);
    transition: background-color var(--dur-s) var(--ease), border-color var(--dur-s) var(--ease);
  }
  .slot:hover { background: var(--panel-2); }
  .slot .dg { grid-row: 1 / 3; display: grid; }
  .slot.empty { border-style: dashed; padding-left: 12px; grid-template-columns: minmax(0, 1fr); }
  .slot .st { display: flex; align-items: center; gap: 5px; font: 700 var(--fs-12) var(--ui); }
  .slot .ic { width: 11px; height: 11px; flex: none; }
  .slot.evo .st { color: var(--evo-hi); }
  .slot.hero .st { color: var(--hero-hi); }
  .slot.champ .st { color: var(--champ-hi); }
  .slot.hero .ic, .slot.champ .ic { --icon-rim: currentColor; }
  .slot b { font-weight: 600; font-size: var(--fs-14); line-height: 1.25; hyphens: auto; overflow-wrap: break-word; }
  /* Zu schmal für Diagramm und Namen nebeneinander: nur Platz und Name */
  @container (max-width: 439px) {
    .slot { grid-template-columns: minmax(0, 1fr); padding: 8px 10px; }
    .slot .dg { display: none; }
    .slot b { font-size: var(--fs-13); }
  }
  .slot.empty b { font-weight: 500; color: var(--muted); }
  .startrow { display: flex; gap: 16px; justify-content: center; align-items: center; flex-wrap: wrap; }
  .nameb { display: flex; gap: 8px; align-items: center; font-size: var(--fs-14); color: var(--muted); margin: 4px 0 10px; }
  input { padding: 11px 14px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--panel-2); color: var(--ink); font: inherit; font-size: var(--fs-16); width: 180px; }
  .time { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; font-size: var(--fs-14); color: var(--muted); }
  .time div { display: flex; flex-wrap: wrap; gap: 6px; }
  .time button { cursor: pointer; }
  .time button { white-space: nowrap; min-height: 44px; padding: 0 14px; border-radius: var(--r-pill); border: 2px solid var(--line); background: var(--panel); color: var(--ink); font-size: var(--fs-14); }
  .time button[aria-checked='true'] { border-color: var(--evo); background: var(--panel-2); }
  .btn {
    font: 700 var(--fs-18) var(--ui); padding: 15px 40px; min-height: 44px; border-radius: var(--r-pill); border: 0; background: var(--evo); color: var(--on-evo); cursor: pointer;
    box-shadow: 0 4px 0 var(--evo-edge); transition: transform var(--dur-m) var(--ease), box-shadow var(--dur-m) var(--ease);
  }
  .btn:hover { transform: translateY(-2px); box-shadow: 0 6px 0 var(--evo-edge); }
  .btn:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--evo-edge); }
  .more { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; font-size: var(--fs-14); font-weight: 500; color: var(--muted); }
  /* Einführung: ruhige Startseite für Neue */
  .lead { max-width: 30em; margin: 0 auto 28px; font-size: var(--fs-18); line-height: 1.45; color: var(--muted); }
  .btn.big { font-size: var(--fs-22); padding: 20px 64px; }
  .links { display: flex; flex-direction: column; align-items: center; gap: 2px; margin: 18px 0 0; }
  .links :is(a, .link) { all: unset; cursor: pointer; display: inline-flex; align-items: center; min-height: 44px; padding: 0 8px; font-size: var(--fs-14); color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }
  .links :is(a, .link):hover { color: var(--ink); }
  .links :is(a, .link):focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; border-radius: var(--r-s); }
  .opt { width: 100%; max-width: 520px; margin: 10px auto 18px; text-align: left; }
  .opt .mini { width: 100%; }
  .problem { display: grid; justify-items: start; gap: 8px; padding: 12px 16px; margin-bottom: 18px; border-radius: var(--r-m); background: var(--panel); border: 1px solid var(--line); }
  .problem p { margin: 0; }
  .again { margin: 0 0 18px; text-align: left; }
  .rowc { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
  .mini {
    all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 2px; padding: 12px 16px; border-radius: var(--r-m); background: var(--panel);
    border: 1px solid var(--line); min-height: 64px; color: var(--ink);
  }
  .mini { transition: background-color var(--dur-m) var(--ease); }
  .mini:hover { background: var(--panel-2); }
  .mini:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; }
  .mini b { font-weight: 600; }
  .mini small { color: var(--muted); font-size: var(--fs-13); }
  .mini span { font: 700 var(--fs-12) var(--ui); color: var(--evo-hi); }
  /* Auftritt der Startseite: Blöcke steigen nacheinander auf, Bots einzeln */
  .home :is(h1, .h2, .style, .loadout, .startrow, .alt, .opt, .again, .lead, .links) { animation: rise var(--dur-xl) var(--ease) backwards; }
  .home .h2 { animation-delay: .08s; }
  .home .style { animation-delay: .22s; }
  .home .loadout { animation-delay: .24s; }
  .home .startrow { animation-delay: .28s; }
  .home :is(.alt, .opt) { animation-delay: .32s; }
  .home .again { animation-delay: .36s; }
  .bot { animation: rise var(--dur-xl) var(--ease) backwards; animation-delay: calc(.1s + var(--i, 0) * 45ms); }
  .bot:hover { transform: translateY(-3px); }
  .bot :global(svg), .bot :global(img) { transition: transform var(--dur-m) var(--ease); }
  .bot:hover :global(svg), .bot:hover :global(img), .bot[aria-checked='true'] :global(svg) { transform: scale(1.08) rotate(-4deg); }
  h1 em { display: inline-block; animation: pop var(--dur-xl) var(--ease) backwards; }
  h1 .evo { animation-delay: .15s; }
  h1 .hero { animation-delay: .27s; }
  h1 .champ { animation-delay: .39s; }
  .btn { animation: rise var(--dur-xl) var(--ease) backwards; animation-delay: .28s; }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  @keyframes pop { from { opacity: 0; transform: translateY(.35em) scale(.85); } }
  :global(.no-motion) :is(.home *, .bot, h1 em, .btn) { animation: none; }
  @media (prefers-reduced-motion: reduce) { :is(.home *, .bot, h1 em, .btn) { animation: none; } .btn, .bot, .bot :global(*) { transition: none; } }
  /* Andere Spielarten: auf allen Breiten direkt unter dem Start, ruhiger als der Startblock */
  .alt { text-align: left; max-width: 520px; margin: 30px auto 0; }
  .alt .lbl { margin-bottom: 6px; }
  .list { display: grid; border-top: 1px solid var(--line); }
  .li { display: grid; gap: 2px; align-items: center; padding: 12px 8px; min-height: 60px; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); }
  .li { transition: background-color var(--dur-m) var(--ease); }
  .li:hover { background: var(--panel-2); }
  .li b { font-weight: 600; font-size: var(--fs-16); }
  .li small { color: var(--muted); font-size: var(--fs-14); line-height: 1.35; }
  .legal { margin: 30px 0 0; font-size: var(--fs-13); color: var(--muted); text-align: center; }
  .new .legal { margin: 24px 14px; }
  .legal a { color: inherit; display: inline-block; padding: 6px 4px; margin-left: 2px; }
  @media (pointer: coarse) { .legal a { padding: 12px 4px; } }
  /* Einspaltig: alle Blöcke in derselben Spalte, Weiterspielen mit Luft unter den Spielarten */
  @media (max-width: 899px) {
    .start, .after { width: 100%; max-width: 520px; margin-inline: auto; }
    .after { margin-top: 36px; }
  }
  @media (min-width: 900px) {
    .home.two { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); align-items: start; }
    .home.two > .opt { max-width: none; }
    .home.two > .start { grid-column: 1; }
    .home.two > .after { grid-column: 2; padding-top: 4px; }
  }
  @media (max-width: 720px) {
    h1 { font-size: var(--fs-22); margin: 2px auto 10px; }
    .h2 { font-size: var(--fs-18); margin-bottom: 8px; }
    .bots { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .style { font-size: var(--fs-13); }
    .scale { margin-bottom: 10px; }
    .startrow { flex-direction: column; gap: 10px; }
    .time { width: 100%; flex-direction: column; align-items: stretch; gap: 4px; }
    .time div { gap: 4px; justify-content: space-between; }
    .time button { padding: 0 9px; flex: 1; }
    .startrow :is(.btn, .more) { width: 100%; }
    .startrow .btn { padding: 13px 40px; }
    .loadout { margin-bottom: 14px; }
    .slots { gap: 6px; }
    .slot { min-height: 56px; }
  }
  /* Niedrige Bildschirme und Handys (dort steht oft noch „Weiterspielen“ darüber): kompakte Bot-Kacheln, damit der Start ohne Scrollen sichtbar bleibt */
  @media (max-height: 699px), (max-width: 720px) and (max-height: 899px) {
    .bot { grid-template-columns: auto minmax(0, 1fr); justify-items: start; align-items: center; column-gap: 6px; padding: 6px 4px; }
    .bot :global(svg), .bot :global(img) { width: 32px; height: 32px; }
    .bot .nm { text-align: left; }
    /* Stufe und Zahl brauchen die ganze Kachelbreite */
    .bot .elo { grid-column: 1 / -1; justify-self: center; text-align: center; }
    @media (max-width: 360px) {
      .bot { column-gap: 4px; }
      .bot :global(svg), .bot :global(img) { width: 28px; height: 28px; }
      .bot .nm { font-size: var(--fs-13); }
    }
    .style { min-height: 0; }
    .scale { margin-bottom: 6px; }
    h1 { margin: 0 auto 6px; }
    .btn { padding-block: 10px; }
  }
  /* Schriftgröße des Browsers zählt (rem): bei 200 % stehen die Kartenplätze untereinander */
  @container (max-width: 18rem) { .slots { grid-template-columns: minmax(0, 1fr); } }
  /* 320 px: Porträt wieder über dem Namen, sonst ragt die dritte Kachel hinaus */
  @media (max-width: 359px) {
    .bot { grid-template-columns: minmax(0, 1fr); justify-items: center; }
    .bot :global(svg), .bot :global(img) { grid-row: auto; }
    .bot .nm, .bot .elo { text-align: center; }
  }
  /* em in der Abfrage folgt der Browser-Schrift: trifft bei 200 %, nicht am normalen Handy */
  @media (max-width: 18em) { .bots, .two .bots { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>