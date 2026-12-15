<script lang="ts">
  // Startseite: Gegner, Karten, Bedenkzeit, Start, andere Spielarten. Daneben bzw. darunter Einführung (Neue) bzw. Weiterspielen (Wiederkehrende).
  // Die Karten stehen sichtbar über dem Startknopf; Antippen öffnet die Wahl als Blatt am angetippten Platz.
  import Picker from '../Picker.svelte';
  import BottomSheet from '../lib/BottomSheet.svelte';
  import CardDiagram from '../lib/CardDiagram.svelte';
  import Icon, { type IconName } from '../lib/Icon.svelte';
  import BotPortrait from '../lib/BotPortrait.svelte';
  import OnboardingHub from './OnboardingHub.svelte';
  import { onlineEnabled } from '../lib/account.svelte';
  import { prefs } from '../lib/prefs.svelte';
  import { champCopy, evoCopy, formatName, heroCopy, t, timeControlName } from '../lib/i18n';
  import type { Kind } from '../core/chess';
  import { BOTS, botById } from '../lib/bots';
  import { CHAPTERS } from '../lib/campaign';
  import { TIME_CONTROLS } from '../lib/clock';
  import { LEVELS, LEVEL_BOT, askLevel, type Level } from '../lib/onboarding';
  import { onb, setLevel, skipOnboarding } from '../lib/onboarding.svelte';
  import { tick } from 'svelte';
  import { dailyStatus } from '../lib/progress';
  import { app } from '../lib/session.svelte';
  import { continueSaved, quickStartBot, readSavedGame } from '../lib/play.svelte';
  import { continueRanked } from '../lib/ranked.svelte';

  const tr = $derived(t(prefs.lang));
  const returning = $derived(onb.skipped || onb.done);
  const recommended = $derived(!returning && onb.level ? LEVEL_BOT[onb.level] : null);
  const times = TIME_CONTROLS.filter((c) => ['none', '5+0', '10+0', '15+10'].includes(c.id));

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
  // Gesicherte Partie: Gegner, Zugzahl, Format; kein automatischer Sprung hinein
  const saved = readSavedGame()?.game;
  const savedVs = $derived(
    !saved ? '' : saved.campaign !== undefined ? tr.modeCampaignTitle + ' · ' + tr.againChapter + ' ' + (saved.campaign + 1)
      : saved.bot?.id ? tr.againRematchVs + ' ' + botById(saved.bot.id).name : tr.modeLocalTitle,
  );
  const savedSub = $derived(
    !saved ? '' : [tr.savedMove + ' ' + (Math.floor(saved.s.ply / 2) + 1), formatName(saved.format, prefs.lang), timeControlName(saved.tc, prefs.lang)].join(' · '),
  );
  const rematch = $derived(returning && app.lastBot ? botById(app.lastBot) : null);
  const hasAfter = $derived(!onb.skipped || again.length > 0 || !!rematch);

  type Slot = 'evo' | 'hero' | 'champ';
  const cardName = (slot: Slot, k: Kind) =>
    slot === 'evo' ? evoCopy(k, prefs.lang)?.name : slot === 'hero' ? heroCopy(k, prefs.lang)?.name : champCopy(k as 'k' | 'q', prefs.lang).name;
  const slots = $derived(
    ([['evo', tr.slotEvo, 'chevron'], ['hero', tr.slotHero, 'diamond'], ['champ', tr.slotChamp, 'crown']] as [Slot, string, IconName][]).map(([id, title, icon]) => {
      const k = app.loadout[id];
      return { id, title, icon, k, name: k ? cardName(id, k) ?? '' : null };
    }),
  );
  let sheet = $state<Slot | null>(null);
  let askEl = $state<HTMLElement | null>(null);
  let startBtn = $state<HTMLElement | null>(null);
  function focusOnboardingTarget(id: 'level' | 'game') {
    const el = id === 'level' ? askEl?.querySelector<HTMLElement>('button') : startBtn;
    el?.focus();
    el?.scrollIntoView({ block: 'center' });
  }

  // Erster Besuch: Spielstärke belegt den Gegner vor; bei „Neu“ folgt das Angebot Kartenkurs (nur in dieser Sitzung, Spielen geht trotzdem sofort)
  const levelText = $derived<Record<Level, string>>({ neu: tr.levelNew, regeln: tr.levelRules, erfahren: tr.levelRegular });
  let course = $state(false);
  async function pickLevel(l: Level) {
    setLevel(l);
    app.botId = LEVEL_BOT[l]; // nur Vorauswahl, der Gegner bleibt frei wählbar
    course = l === 'neu';
    await tick(); // die Frage ist weg: Fokus nicht verlieren
    (document.querySelector<HTMLElement>('.course a') ?? document.querySelector<HTMLElement>('.bot[aria-checked="true"]'))?.focus();
  }
  async function skipLevel() {
    skipOnboarding();
    await tick();
    document.querySelector<HTMLElement>('.bot[aria-checked="true"]')?.focus();
  }
</script>

<section class="home" class:two={hasAfter}>
  <!-- Satzzeichen mit dem Wort zusammen (nowrap), sonst beginnt eine Zeile mit dem Komma -->
  <h1>{tr.homeH1Before}<span class="nw"><em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid.trimEnd()}</span>{tr.homeH1Mid.slice(tr.homeH1Mid.trimEnd().length)}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<span class="nw"><em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</span></h1>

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
    {#if askLevel(onb)}
      <div class="ask" role="group" aria-labelledby="ask-level" bind:this={askEl}>
        <div class="ahead">
          <h2 class="lbl" id="ask-level">{tr.levelAsk}</h2>
          <button type="button" class="skip" onclick={skipLevel}>{tr.hubSkip}</button>
        </div>
        <div class="lvls">
          {#each LEVELS as l}<button type="button" onclick={() => pickLevel(l)}>{levelText[l]}</button>{/each}
        </div>
      </div>
    {:else if course}
      <p class="course">{tr.levelCourse} <a href="#puzzles/tutorial">{tr.modeTutorialTitle} →</a></p>
    {/if}
    <h2 class="h2">{tr.homeChooseBot}</h2>
    <div class="bots" role="radiogroup" aria-label={tr.homeChooseBot}>
      {#each BOTS as b, i (b.id)}
        <button type="button" class="bot" style="--i:{i}" role="radio" aria-checked={app.botId === b.id} onclick={() => (app.botId = b.id)}>
          {#if recommended === b.id}<em>{tr.homeRecommended}</em>{/if}
          <BotPortrait bot={b} size={44} />
          <span class="nm">{b.name}</span>
          <span class="elo">{b.elo}</span>
        </button>
      {/each}
    </div>
    <p class="style">{botById(app.botId).style[prefs.lang]}</p>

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
      <button type="button" id="start-bot" class="btn" bind:this={startBtn} onclick={quickStartBot}>{tr.startMatch}</button>
      <a class="btn-ghost more" href="#bot">{tr.homeMoreOptions}</a>
    </div>

    <div class="alt">
      <h2 class="lbl">{tr.homeOther}</h2>
      <div class="list">
        <a class="li" href="#online"><b>{tr.modeOnlineTitle}</b><small>{tr.modeOnlineDesc}</small></a>
        <a class="li" href="#local"><b>{tr.modeLocalTitle}</b><small>{tr.modeLocalDesc}</small></a>
        {#if onlineEnabled}<a class="li" href="#ranked"><b>{tr.modeRankedTitle}</b><small>{tr.modeRankedDesc}</small></a>{/if}
      </div>    </div>
  </div>

  {#if hasAfter}
    <div class="after">
      <OnboardingHub onfocusStep={focusOnboardingTarget} />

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
      <label class="nameb">{tr.yourName} <input bind:value={app.name} maxlength="20" /></label>
      <Picker bind:loadout={app.loadout} color="w" start={sheet} />
    </BottomSheet>
  {/if}

  <p class="legal">
    {tr.p2pNote}
    <span class="nw"><a href={tr.privacyUrl}>{tr.privacy}</a> · <a href={tr.imprintUrl}>{tr.imprint}</a></span>
  </p>
</section>

<style>
  .home { max-width: 1000px; margin: 0 auto; text-align: center; }
  /* Breit: Start links, Einführung bzw. Nochmal rechts. Ohne zweiten Block bleibt eine Spalte. */
  .home.two { max-width: 1120px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 48px; }
  .home.two > :is(h1, .opt, .legal) { grid-column: 1 / -1; }
  .after { text-align: left; }
  .after :global(.hub) { margin: 0 auto 18px; max-width: none; }
  .after :global(.steps) { grid-template-columns: 1fr; }
  h1 { font: 400 clamp(1.75rem, 3vw, 2.5rem)/1.1 var(--display); margin: 18px auto 22px; max-width: 22em; letter-spacing: -.01em; }
  h1 em { font-style: normal; }
  .nw { white-space: nowrap; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .h2 { font: 400 var(--fs-22)/1.2 var(--display); margin: 0 0 12px; }
  .ask { max-width: 520px; margin: 0 auto 18px; text-align: left; }
  .ahead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .ask .lbl { font: 600 var(--fs-16) var(--ui); color: var(--ink); }
  .lvls { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .lvls button {
    min-height: 44px; padding: 6px 10px; border-radius: var(--r-pill); border: 1px solid var(--line); background: var(--panel); color: var(--ink);
    font: 600 var(--fs-14) var(--ui); white-space: nowrap; cursor: pointer; transition: background-color var(--dur-m) var(--ease);
  }
  .lvls button:hover { background: var(--panel-2); }
  .skip { all: unset; cursor: pointer; display: inline-flex; align-items: center; min-height: 44px; padding: 0 4px; font-size: var(--fs-14); color: var(--muted); }
  .skip:hover { color: var(--ink); }
  .skip:focus-visible { outline: 2px solid var(--evo-hi); outline-offset: 2px; border-radius: var(--r-s); }
  .course { max-width: 520px; margin: 0 auto 18px; padding: 10px 14px; border-radius: var(--r-m); background: var(--panel); font-size: var(--fs-14); }
  .course a { color: var(--evo-hi); font-weight: 600; text-decoration: none; white-space: nowrap; display: inline-flex; align-items: center; min-height: 44px; padding: 0 2px; }
  .course a:hover { color: var(--ink); }
  .bots { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin: 0 auto 8px; max-width: 860px; }
  .two .bots { grid-template-columns: repeat(3, 1fr); max-width: 520px; }
  .bot {
    display: grid; justify-items: center; gap: 2px; padding: 10px 6px 8px; border-radius: var(--r-l); background: var(--panel); color: var(--ink);
    border: 2px solid transparent; position: relative; cursor: pointer; min-height: 44px; transition: background-color var(--dur-m) var(--ease), border-color var(--dur-m) var(--ease), transform var(--dur-m) var(--ease);
  }
  .bot:hover { background: var(--panel-2); }
  .bot[aria-checked='true'] { border-color: var(--evo); background: var(--panel-2); }
  .bot em { position: absolute; top: -9px; font: 700 var(--fs-12) var(--ui); font-style: normal; padding: 2px 9px; border-radius: var(--r-pill); background: var(--evo); color: var(--on-evo); white-space: nowrap; }
  .nm { font-weight: 700; }
  .elo { font: 500 var(--fs-12) var(--mono); color: var(--muted); }
  .style { color: var(--muted); font-size: var(--fs-14); margin: 0 0 18px; min-height: 1.4em; }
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
  .opt { max-width: 760px; margin: 10px auto 0; text-align: left; }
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
  .home :is(h1, .h2, .style, .loadout, .startrow, .alt, .opt, .again) { animation: rise var(--dur-xl) var(--ease) backwards; }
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
  .legal a { color: inherit; display: inline-block; padding: 6px 4px; margin-left: 2px; }
  @media (pointer: coarse) { .legal a { padding: 12px 4px; } }
  /* Einspaltig: Einführung bzw. Weiterspielen mit Luft unter den Spielarten */
  @media (max-width: 899px) { .after { margin-top: 36px; } }
  @media (min-width: 900px) {
    .home.two { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); align-items: start; }
    .home.two > .start { grid-column: 1; }
    .home.two > .after { grid-column: 2; padding-top: 4px; }
  }
  @media (max-width: 720px) {
    h1 { font-size: var(--fs-22); margin: 2px auto 10px; }
    .h2 { font-size: var(--fs-18); margin-bottom: 8px; }
    .bots { grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .style { margin-bottom: 10px; font-size: var(--fs-13); }
    .startrow { flex-direction: column; gap: 10px; }
    .time { width: 100%; max-width: 340px; flex-direction: column; align-items: stretch; gap: 4px; }
    .time div { gap: 4px; justify-content: space-between; }
    .time button { padding: 0 9px; flex: 1; }
    .startrow :is(.btn, .more) { width: 100%; max-width: 340px; }
    .startrow .btn { padding: 13px 40px; }
    .loadout, .alt, .ask, .course { max-width: 340px; }
    .lvls { gap: 6px; }
    .lvls button { padding: 6px 4px; font-size: var(--fs-13); }
    .loadout { margin-bottom: 14px; }
    .slots { gap: 6px; }
    .slot { min-height: 56px; }
  }
  /* Niedrige Bildschirme: kompakte Bot-Kacheln, damit der Start ohne Scrollen sichtbar bleibt */
  @media (max-height: 699px) {
    .bot { grid-template-columns: auto 1fr; justify-items: start; align-items: center; column-gap: 8px; padding: 6px 8px; }
    .bot :global(svg), .bot :global(img) { grid-row: 1 / 3; width: 32px; height: 32px; }
    .bot .nm, .bot .elo { text-align: left; }
    .bot em { top: -8px; left: 6px; }
    .style { margin-bottom: 6px; min-height: 0; }
    .ask { margin-bottom: 8px; }
    .ask + .h2 { display: none; } /* die Frage steht schon über den Gegnern */
    h1 { margin: 0 auto 6px; }
    .btn { padding-block: 10px; }
  }
</style>