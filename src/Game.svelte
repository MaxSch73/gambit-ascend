<script lang="ts" module>
  import type { Color as SideColor } from './core/chess';
  import type { EmoteId } from './lib/emotes';

  export type ClockView = { ms: Record<SideColor, number>; active: SideColor; running: boolean };
  export type DrawControl = {
    incoming: boolean;
    outgoing: boolean;
    accepted: boolean;
    canOffer: boolean;
    onoffer: () => void;
    onreply: (accept: boolean) => void;
  };
  export type EmoteControl = { muted: boolean; onsend: (id: EmoteId) => void; ontoggleMute: () => void };
  export type Reaction = { text: string; seq: number };
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import Board from './Board.svelte';
  import PlayerStrip from './PlayerStrip.svelte';
  import CardRail from './CardRail.svelte';
  import AbilityBar from './AbilityBar.svelte';
  import type { BotPersona } from './lib/bots';
  import MoveList from './MoveList.svelte';
  import EmoteBar from './EmoteBar.svelte';
  import Icon from './lib/Icon.svelte';
  import BottomSheet from './lib/BottomSheet.svelte';
  import { legalActions, inCheck, newGame, replayStates, evolved, type State, type Action, type Color, type Kind } from './core/chess';
  import { abilityClick, abilityHint, gameEvents, lastActionKind, moveAnnouncement, premoveTargets, resolvePremove, sameLoadout, selection, opponentAbility, opponentEvolution, otherGist } from './lib/ui';
  import { cardInfo, deployPlan, type CardSlot } from './lib/cards';
  import { markHintSeen } from './lib/onboarding.svelte';
  import { prefs, toggleFocus } from './lib/prefs.svelte';
  import { cardUnlockedText, cardUsedText, forfeitCountdownText, forfeitSelfText, moveOfText, nameToMoveText, t, tapMarkedText } from './lib/i18n';
  import { play as sfx } from './lib/sound';
  import { encodeReplay, formatS27Pgn, REPLAY_HASH_PREFIX } from './lib/replay';
  import Analysis from './Analysis.svelte';
  import { analysisJump, markedSans, MIN_ANALYSIS_PLIES, plyInsight, type GameReview } from './lib/analysis';
  import { sanList } from './lib/san';
  import { detectOpening } from './lib/openings';


  let {
    s,
    actions,
    me,
    names,
    flipped,
    onact: onactProp,
    onflip,
    onhandover,
    onleave,
    leaveLabel,
    saved = false,
    peerGone = false,
    notice = null,
    onnewgame,
    onshowresult,
    clock = null,
    botThinking = false,
    replay = false,
    replayLabel,
    replayNote,
    rulesHash,
    draw = null,
    emotes = null,
    reactions = {},
    forfeitSecs = null,
    forfeitMine = false,
    peerNote = null,
    serverHint = null,
    analyze,
    bots = {},
    pulse = false,
  }: {
    s: State;
    actions: Action[];
    me: Color | null;
    names: Record<Color, string>;
    flipped: boolean;
    onact: (a: Action) => void;
    onflip?: () => void;
    /** Online ohne Konto: Übergabe-Link für ein anderes Gerät erzeugen. */
    onhandover?: () => void;
    onleave: () => void;
    leaveLabel: string;
    /** Lokale, Bot- oder Kampagnen-Partie: Verlassen lässt sie gesichert (Gesicherte Partie). */
    saved?: boolean;
    peerGone?: boolean;
    /** Netzhinweis (z. B. abgewiesener Fremder), wird unter dem Status gezeigt. */
    notice?: string | null;
    /** Neue Partie mit denselben Einstellungen. */
    onnewgame?: () => void;
    onshowresult?: () => void;
    /** Schachuhr (null = ohne Bedenkzeit). */
    clock?: ClockView | null;
    botThinking?: boolean;
    /** Schreibgeschützte Wiedergabe eines geteilten Replays. */
    replay?: boolean;
    /** Statt „Wiedergabe“ (z. B. „Zuschauer“). */
    replayLabel?: string;
    /** Hinweis zur Wiedergabe (ältere Regelversion). */
    replayNote?: string;
    /** Fingerabdruck eines Replays aus anderer Regelversion, zum Weiterteilen. */
    rulesHash?: string;
    draw?: DrawControl | null;
    emotes?: EmoteControl | null;
    reactions?: Partial<Record<Color, Reaction>>;
    /** Sekunden, bis die Partie durch Verbindungsabbruch endet. */
    forfeitSecs?: number | null;
    /** Die Frist läuft gegen uns selbst (lange weg gewesen), sonst gegen den Gegner. */
    forfeitMine?: boolean;
    /** Statt „Gegner nicht verbunden“, wenn die Partie ohne ihn weitergeht. */
    peerNote?: string | null;
    /** Kurzer Hinweis, worauf gerade gewartet wird. */
    serverHint?: string | null;
    /** Partieanalyse asynchron (Web Worker, src/lib/review.ts). */
    analyze?: (states: State[]) => Promise<GameReview | null>;
    /** Bot-Persönlichkeit je Seite (Porträt und Elo in der Spielerleiste). */
    bots?: Partial<Record<Color, BotPersona>>;
    /** Puls am Punkt „bereit“ in den ersten zwei gestarteten Partien. */
    pulse?: boolean;
  } = $props();

  let sel = $state<number | null>(null);
  let abil = $state<'hero' | 'champ' | null>(null);
  let hoverAbil = $state<'hero' | 'champ' | null>(null);
  let spot = $state<{ slot: 'evo' | 'hero' | 'champ'; squares: number[] } | null>(null);
  /** Nach „Einsetzen“ mit mehreren Figuren: markierte Felder, bis eine gewählt wird oder der Zug fällt. */
  /** Hinweise: der erste Einsatz einer Karte macht ihren Hinweis überflüssig (Held, Champion, Zug einer entwickelten Evolutionsfigur). */
  function onact(a: Action) {
    const p = a.t === 'move' ? s.board[a.from] : null;
    if (a.t === 'hero' || a.t === 'champ') markHintSeen(a.t);
    else if (p && p.k === s.loadout[p.c].evo && evolved(s, p)) markHintSeen('evo');
    onactProp(a);
  }
  let cardHint = $state<{ slot: CardSlot; squares: number[] } | null>(null);
  let deployMark = $state<{ slot: 'hero' | 'champ'; squares: number[]; kind: Kind } | null>(null);
  let viewPly = $state<number | null>(null);
  let sheet = $state(false);
  let confirmResign = $state(false);
  let resignTimer: ReturnType<typeof setTimeout> | undefined;
  let confirmLeave = $state(false);
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let copied = $state<'link' | 'pgn' | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let rev = $state<GameReview | null>(null);
  let analysis = $state<'idle' | 'running' | 'done'>('idle');
  let analyzeGen = 0;
  /** Hat der Nutzer in dieser Auswertung schon selbst einen Zug gewählt? Dann springt die Analyse nicht mehr von allein. */
  let navigated = false;

  const states = $derived(replayStates(s.loadout.w, s.loadout.b, actions, s.c960?.n) ?? [newGame(s.loadout.w, s.loadout.b, s.c960?.n)]);
  const activePly = $derived(viewPly === null ? s.history.length : Math.min(viewPly, s.history.length));
  const viewingHistory = $derived(viewPly !== null && viewPly < s.history.length);
  const display = $derived(viewingHistory && states[activePly] ? states[activePly] : s);
  const sans = $derived(sanList(states, actions, prefs.figurines ? 'figurine' : prefs.lang, prefs.lang));
  // Ansage ohne Figurinen, damit Screenreader „Sf3“ statt eines Symbols vorlesen
  const spoken = $derived(moveAnnouncement(prefs.figurines ? sanList(states, actions, prefs.lang, prefs.lang) : sans, s.turn, !!s.result, prefs.lang));
  const marked = $derived(markedSans(sans, rev));
  // Eröffnungsname bis zur ersten Fähigkeit (detectOpening hält dort an)
  const opening = $derived(detectOpening(actions.slice(0, activePly)));
  /** Beste Alternative zu einem markierten Fehler als Pfeil (Kreis bei Fähigkeit ohne Ziel). */
  const hint = $derived(plyInsight(rev, states, actions, activePly, prefs.figurines ? 'figurine' : prefs.lang, prefs.lang)?.hintArrow ?? null);

  const legal = $derived(legalActions(s));
  /** Nichts mehr einzusetzen (Zuschauer, Replay, Partieende): Karten zeigen neutrale Zustände. */
  const readonly = $derived(replay || !!s.result);
  const canAct = $derived(!replay && !s.result && !botThinking && (me === null || me === s.turn));
  // Prämove: während der Gegner am Zug ist, einen eigenen Zug vormerken (nur normale Züge, wie auf chess.com)
  let premove = $state<Extract<Action, { t: 'move' }> | null>(null);
  const canPremove = $derived(!replay && !s.result && me !== null && me !== s.turn && !viewingHistory);
  const premoveLegal = $derived(
    canPremove ? premoveTargets(s, me!) : [],
  );
  $effect(() => {
    if (s.result) premove = null;
    if (!premove || !canAct) return;
    const p = premove;
    premove = null;
    const a = resolvePremove(legal, p);
    if (a) onact(a);
  });
  // Auswahl, Evolutionsfelder, Vorschau und Zieltext: gemeinsam mit dem Rätsel (selection in src/lib/ui.ts). Im Rückblick keine Auswahl.
  const pick = $derived(selection(display, legal, viewingHistory ? null : sel, abil, hoverAbil));
  const { heroHere, champHere, selKind, evoMoves, preview } = $derived(pick);
  const top = $derived<Color>(flipped ? 'w' : 'b');
  const bottom = $derived<Color>(flipped ? 'b' : 'w');
  // Spiegelpartie: beide Seiten haben dieselben Karten, also jede Karte nur einmal zeigen
  const mirror = $derived(sameLoadout(s.loadout.w, s.loadout.b));
  const check = $derived(!display.result && inCheck(display, display.turn));
  /** Wessen Fähigkeiten unter dem Brett stehen: online die eigenen, zu zweit am Gerät die der Seite am Zug. */
  const actor = $derived<Color>(me ?? (viewingHistory || s.result || replay ? bottom : s.turn));
  /** Seite der Kartenspalte: eigene Seite; in der Spiegelpartie die ziehende, damit „Einsetzen“ ihre Karten trifft. */
  const railC = $derived<Color>(mirror ? actor : bottom);
  const barLegal = $derived(canAct && !viewingHistory && actor === s.turn ? legal : undefined);

  const tr = $derived(t(prefs.lang));
  const hintMsg = $derived(!viewingHistory && canAct && sel !== null && !abil ? abilityHint(display, sel, legal, prefs.lang) : null);
  const lastKind = $derived(lastActionKind(display));

  const status = $derived.by(() => {
    if (s.result) return tr.gameOver;
    if (botThinking) return tr.botThinking;
    if (me === null) return s.turn === 'w' ? tr.whiteToMove : tr.blackToMove;
    return me === s.turn ? tr.yourTurn : nameToMoveText(names[s.turn], prefs.lang);
  });

  // Kartenmeldungen statt der Statuszeile: was der Gegner eben eingesetzt hat oder was sich bei ihm verwandelt hat,
  // und der Hinweis, wo keine Kartenspalte steht (siehe CSS)
  // Eine Verwandlung, die beim Öffnen schon auf dem Brett stand (Neuladen), gilt als gemeldet
  const openedAt = untrack(() => s.history.join());
  const used = $derived.by(() => {
    if (viewingHistory || replay) return null;
    const u = opponentAbility(display, me) ?? (s.history.join() === openedAt ? null : opponentEvolution(display, me));
    if (!u) return null;
    const text = u.slot === 'evo' ? cardUnlockedText : cardUsedText;
    const card = cardInfo(u.slot, u.kind, prefs.lang);
    return { slot: u.slot, card, title: text(names[u.by], card.name, prefs.lang) };
  });
  const due = $derived.by(() => {
    if (!cardHint || !canAct || viewingHistory || actor !== railC) return null;
    const kind = s.loadout[railC][cardHint.slot];
    return kind ? cardInfo(cardHint.slot, kind, prefs.lang) : null;
  });

  /** Kurzes Handy hochkant: die Statuszeile liegt unter dem Bildschirmrand, die Meldung nimmt dort den Platz der Gegnerkarten ein. */
  const shortPhone = new MediaQuery('(max-width: 639px) and (orientation: portrait) and (max-height: 759px)');

  // Bei neuem Zug oder Partieende automatisch zurück zum aktuellen Stand
  let lastLiveKey = '';
  $effect(() => {
    const k = `${s.ply}:${s.history.length}:${s.result ? 1 : 0}`;
    if (lastLiveKey && lastLiveKey !== k) {
      viewPly = null;
      confirmResign = false;
      confirmLeave = false;
    }
    lastLiveKey = k;
  });

  $effect(() => {
    void sel;
    void abil;
    void viewingHistory;
    hoverAbil = null;
  });

  // Klänge: aus dem Unterschied zum vorigen Zustand, nicht beim ersten Anzeigen
  let prev: State | null = null;
  $effect(() => {
    const cur = s;
    if (prev) {
      const ev = gameEvents(prev, cur);
      ev.forEach((e, i) => sfx(e, i * 0.08));
      // Mobil: kurzer Impuls beim Schlag, Doppelimpuls bei Schach
      if (prefs.vibrate && typeof navigator !== 'undefined' && navigator.vibrate) {
        if (ev.includes('check')) navigator.vibrate([30, 50, 30]);
        else if (ev.includes('capture')) navigator.vibrate(25);
      }
    }
    prev = cur;
  });

  $effect(() => () => {
    clearTimeout(resignTimer);
    clearTimeout(leaveTimer);
    clearTimeout(copyTimer);
  });

  // Analyse nach Partieende (ab 6 Halbzügen) oder im Replay, asynchron im Web Worker
  $effect(() => {
    const st = states;
    const fn = analyze;
    const done = !!s.result || replay;
    const gen = ++analyzeGen;
    rev = null;
    navigated = false;
    if (!done || !fn || st.length < MIN_ANALYSIS_PLIES + 1) {
      analysis = 'idle';
      return;
    }
    analysis = 'running';
    fn(st).then(
      (r) => {
        if (gen !== analyzeGen) return;
        rev = r;
        analysis = 'done';
        const to = analysisJump(r, st, navigated);
        if (to !== null) viewPly = to >= s.history.length ? null : to;
      },
      () => {
        if (gen === analyzeGen) analysis = 'done';
      },
    );
  });

  async function copyText(text: string, kind: 'link' | 'pgn') {
    clearTimeout(copyTimer);
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // Fallback ohne Clipboard-API (z. B. ohne sicheren Kontext)
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    copied = ok ? kind : null;
    copyTimer = setTimeout(() => (copied = null), 1800);
  }

  const replayUrl = () => location.origin + location.pathname + REPLAY_HASH_PREFIX + encodeReplay({ w: s.loadout.w, b: s.loadout.b, names, actions, p960: s.c960?.n, h: rulesHash });
  const pgnText = () => formatS27Pgn({ w: s.loadout.w, b: s.loadout.b, names, finalState: s, actions, lang: prefs.lang });
  const copyReplay = () => void copyText(replayUrl(), 'link');
  const copyPgn = () => void copyText(pgnText(), 'pgn');

  let shareMenu = $state(false);
  /** „Teilen“: natives Teilen-Menü (Link und PGN), wo es das gibt, sonst kleines Menü zum Kopieren. */
  async function shareGame() {
    if (typeof navigator.share !== 'function') { shareMenu = !shareMenu; return; }
    try {
      await navigator.share({ title: tr.title, text: pgnText(), url: replayUrl() });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') shareMenu = true; // abgelehnt: dann zum Kopieren
    }
  }

  /** Was bei der Zielwahl anzuklicken ist. */
  const aimText = $derived(pick.aim ? tr[pick.aim] : '');

  function selectPly(ply: number) {
    navigated = true;
    const clamped = Math.max(0, Math.min(s.history.length, ply));
    viewPly = clamped >= s.history.length ? null : clamped;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && premove) premove = null;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t) {
      if (t.isContentEditable) return;
      const tag = t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((t.closest('.board') && t.matches(':focus-visible')) || t.closest('dialog, [role="dialog"]')) return;
    }
    if (prefs.focusKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); toggleFocus(); return; }
    if (s.history.length === 0) return;
    // wie chess.com: links/rechts ein Zug, oben/unten Anfang/Ende
    if (e.key === 'ArrowLeft') { e.preventDefault(); selectPly(activePly - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); selectPly(activePly + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'Home') { e.preventDefault(); selectPly(0); }
    else if (e.key === 'ArrowDown' || e.key === 'End') { e.preventDefault(); selectPly(s.history.length); }
  }

  /** „Partie analysieren“: zum größten Schlüsselmoment, falls die Bewertung schon fertig ist. */
  export function review() {
    const to = analysisJump(rev, states, false);
    if (to !== null) selectPly(to); // sonst läuft die Bewertung noch: der Sprung folgt von allein
  }

  $effect(() => { void s.ply; deployMark = null; });
  // Nach „Einsetzen“ mit mehreren Figuren: Antippen einer markierten Figur startet die Fähigkeit gleich mit (Absicht ist klar)
  $effect(() => {
    if (sel === null) return;
    const m = untrack(() => deployMark);
    deployMark = null;
    if (!m || !m.squares.includes(sel)) return;
    const from = sel;
    const acts = untrack(() => legal).filter((a) => a.t === m.slot && a.from === from);
    // Held ohne Ziel nicht sofort auslösen: nur wählen, erst der Knopf „Einsetzen“ spielt ihn
    if (acts.length && !('act' in abilityClick(acts, m.slot, null))) untrack(() => useAbility(acts, m.slot));
  });

  /** „Einsetzen“ in der Leiste: eine mögliche Figur wird gewählt und die Fähigkeit gestartet, mehrere werden markiert. */
  function deploy(c: Color, slot: 'hero' | 'champ') {
    abil = null;
    if (viewingHistory) return;
    const plan = deployPlan(display, c, slot, legal);
    if (!plan) return;
    if ('mark' in plan) { sel = null; deployMark = { slot, squares: plan.mark, kind: plan.kind }; return; }
    deployMark = null;
    sel = plan.from;
    if (!('act' in abilityClick(plan.acts, slot, null))) useAbility(plan.acts, slot); // Held ohne Ziel: erst der zweite Klick spielt ihn
  }

  function useAbility(list: Action[], kind: 'hero' | 'champ') {
    hoverAbil = null;
    const r = abilityClick(list, kind, abil);
    if ('act' in r) { sel = null; onact(r.act); } else abil = r.abil;
  }

  /** Zweitklick-Bestätigung (Aufgeben, Verlassen): lang genug für Tastatur, Screenreader und zittrige Finger (WCAG 2.2.1) */
  const CONFIRM_MS = 8000;

  function resign() {
    // Nach der Remis-Zusage wäre Aufgeben wirkungslos (match.own)
    if (s.result || replay || draw?.accepted) return;
    if (!confirmResign) {
      confirmLeave = false;
      clearTimeout(leaveTimer);
      confirmResign = true;
      clearTimeout(resignTimer);
      resignTimer = setTimeout(() => (confirmResign = false), CONFIRM_MS);
      return;
    }
    closeSheet();
    onact({ t: 'resign', c: me ?? s.turn });
  }

  function closeSheet() {
    sheet = false;
    confirmResign = false;
    confirmLeave = false;
    clearTimeout(resignTimer);
    clearTimeout(leaveTimer);
  }

  /** Auch für den Zurück-Knopf des Browsers (App.svelte): öffnet das Sheet mit scharfer Rückfrage, beim zweiten Klick wird verlassen. */
  export function leaveClick() {
    if (s.result || replay) {
      closeSheet();
      onleave();
      return;
    }
    if (!confirmLeave) {
      sheet = true;
      confirmResign = false;
      clearTimeout(resignTimer);
      confirmLeave = true;
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => (confirmLeave = false), CONFIRM_MS);
      return;
    }
    closeSheet();
    onleave();
  }
</script>

<svelte:window onkeydown={onWindowKey} />

{#snippet news()}
  <div class="news" class:check aria-live="polite">
    {#if used}
      <p class={used.slot}><span class="ic"><Icon name={used.card.icon} /></span><b>{check ? tr.checkPrefix : ''}{used.title}.</b> {otherGist(used.card.gist, prefs.lang)}</p>
    {/if}
    <!-- Nur eine Meldung zugleich, am Handy ist nicht mehr Platz; die Meldung über den Gegner geht vor -->
    {#if due && !used}
      <p class="due {due.slot}"><span class="ic"><Icon name={due.icon} /></span><b>{check ? tr.checkPrefix : ''}{tr.hintTitle}: {due.name}.</b> {due.gist}</p>
    {/if}
  </div>
{/snippet}

<div class="game" class:mirror class:focus={prefs.focus}>
  {#if prefs.focus}
    <button type="button" class="focus-exit" title={prefs.focusKey ? tr.focusExitTitle : tr.focusExit} onclick={toggleFocus}>{tr.focusExit}{#if prefs.focusKey} <kbd>F</kbd>{/if}</button>
  {/if}
  <div class="a-opp" class:has-news={shortPhone.current && !!(used || due)}>
    <PlayerStrip
      s={display}
      c={top}
      name={names[top]}
      bot={bots[top]}
      active={!display.result && display.turn === top}
      clockMs={clock ? clock.ms[top] : null}
      clockRunning={!!clock?.running && clock.active === top && !s.result}
      reaction={reactions[top] ?? null}
      thinking={botThinking && s.turn === top}
    >
      {#if !mirror}
        <div class="oc"><CardRail variant="chips" row s={display} c={top} name={names[top]} onspot={(x) => (spot = x)} /></div>
      {/if}
      {#if shortPhone.current}<div class="opp-news">{@render news()}</div>{/if}
    </PlayerStrip>
  </div>
  <div class="a-board">
    <Board
      s={display}
      legal={viewingHistory ? [] : canPremove ? premoveLegal : legal}
      canAct={(canAct || canPremove) && !viewingHistory}
      mover={canPremove ? me : null}
      premove={premove}
      {flipped}
      bind:sel
      bind:abil
      onact={canPremove ? (a) => { if (a.t === 'move') premove = a; } : onact}
      {evoMoves}
      {preview}
      {lastKind}
      {viewingHistory}
      spot={spot ?? deployMark ?? cardHint}
      hint={viewingHistory || s.result || replay ? hint : null}
    />
  </div>
  <div class="a-me">
    <PlayerStrip
      s={display}
      c={bottom}
      name={names[bottom]}
      bot={bots[bottom]}
      active={!display.result && display.turn === bottom}
      clockMs={clock ? clock.ms[bottom] : null}
      clockRunning={!!clock?.running && clock.active === bottom && !s.result}
      reaction={reactions[bottom] ?? null}
      thinking={botThinking && s.turn === bottom}
    >
    </PlayerStrip>
  </div>
  <div class="a-abil">
    <AbilityBar
      s={display}
      c={actor}
      name={mirror ? tr.bothSides : names[actor]}
      legal={barLegal}
      canAct={!!barLegal}
      {readonly}
      {abil}
      heroHere={heroHere.length > 0}
      champHere={champHere.length > 0}
      {aimText}
      {pulse}
      onuse={(slot) => deploy(actor, slot)}
      onhere={(slot) => useAbility(slot === 'hero' ? heroHere : champHere, slot)}
      oncancel={() => (abil = null)}
      onspot={(x) => (spot = x)}
      onhover={(x) => (hoverAbil = x)}
    />
  </div>

  <div class="a-side">
  <div class="a-right">
  <div class="a-moves">
    {#if opening}<p class="opening" title={opening.eco}><span class="tnum">{opening.eco}</span> {opening.name[prefs.lang]}</p>{/if}
    <MoveList history={marked} {activePly} onselect={selectPly} />
    <p class="sr" aria-live="polite" aria-atomic="true">{spoken}</p>
  </div>
  <div class="a-actions">
    <div class="abil">
      {#if draw?.incoming && !s.result}
        <div class="offer" role="alert">
          <span class="offer-msg">{tr.drawOfferIncoming}</span>
          <span class="offer-btns">
            <button type="button" class="btn sm" onclick={() => draw?.onreply(false)}>{tr.decline}</button>
            <button type="button" class="btn sm primary" onclick={() => draw?.onreply(true)}>{tr.accept}</button>
          </span>
        </div>
      {/if}
      {#if viewingHistory}
        <div class="hist-bar">
          <span class="tnum">{moveOfText(activePly, s.history.length, prefs.lang)}</span>
          <button type="button" class="hist-live" onclick={() => (viewPly = null)}>{tr.toLive}</button>
        </div>
      {:else}
        <p class="status" class:check class:covered={!!used} class:hinting={!!due}>{check ? tr.checkPrefix : ''}{status}</p>
        {#if hintMsg}<p class="ab-hint">{hintMsg}</p>{:else if deployMark}<p class="ab-hint">{tapMarkedText(deployMark.kind, prefs.lang)}</p>{/if}
      {/if}
      {#if !shortPhone.current}{@render news()}{/if}
      {#if replayNote}<p class="ab-hint" role="note">{replayNote}</p>{/if}
      {#if draw?.outgoing && !s.result}<p class="ab-hint">{tr.drawOffered}</p>{/if}
      {#if draw?.accepted && !s.result}<p class="ab-hint" role="status">{tr.drawAccepted}</p>{/if}
      {#if serverHint && !s.result}<p class="ab-hint" role="status">{serverHint}</p>{/if}
      {#if peerGone && !s.result}
        <p class="warn">{forfeitSecs !== null ? (forfeitMine ? forfeitSelfText : forfeitCountdownText)(forfeitSecs, prefs.lang) : peerNote ?? tr.peerDisconnected}</p>
      {/if}
      {#if notice}<p class="warn" role="alert">{notice}</p>{/if}
    </div>

    {#if s.result || replay}
      <div class="post">
        {#if analysis !== 'idle'}
          <Analysis review={rev} running={analysis === 'running'} {states} {actions} {sans} {activePly} lang={prefs.lang} onselect={selectPly} />
        {/if}
        <div class="share">
          <button type="button" class="btn sm ib" aria-expanded={shareMenu} onclick={shareGame}>
            <span class="bic"><Icon name="share" /></span><span>{tr.share}</span>
          </button>
          {#if shareMenu}
            <button type="button" class="btn sm ib" onclick={copyReplay}>
              <span class="bic"><Icon name={copied === 'link' ? 'check' : 'link'} /></span>
              <span>{copied === 'link' ? tr.linkCopied : tr.replayLink}</span>
            </button>
            <button type="button" class="btn sm ib" onclick={copyPgn}>
              {#if copied === 'pgn'}<span class="bic"><Icon name="check" /></span>{/if}
              <span>{copied === 'pgn' ? tr.pgnCopied : tr.copyPgn}</span>
            </button>
          {/if}
        </div>
      </div>
    {/if}

    <div class="ctl">
      {#if replay}
        <span class="replay-tag"><i></i>{replayLabel ?? tr.replayMode}</span>
      {:else if s.result}
        {#if onnewgame}<button type="button" class="btn primary" disabled={peerGone} onclick={onnewgame}>{tr.newGame}</button>{/if}
        {#if onshowresult}<button type="button" class="btn" onclick={onshowresult}>{tr.resultBtn}</button>{/if}
      {:else if draw}
        <button type="button" class="btn" disabled={!draw.canOffer || draw.outgoing || draw.incoming || draw.accepted} onclick={draw.onoffer}>
          {tr.offerDraw}
        </button>
      {/if}
      {#if emotes && !replay}
        <EmoteBar muted={emotes.muted} onsend={emotes.onsend} ontoggleMute={emotes.ontoggleMute} />
      {/if}
      {#if onflip}
        <button type="button" class="btn icon" onclick={onflip} title={tr.flipBoardTitle} aria-label={tr.flipBoardTitle}>
          <span class="bic"><Icon name="flip" /></span>
        </button>
      {/if}
      <button type="button" class="btn menu-open" aria-haspopup="dialog" onclick={() => (sheet = true)}>{tr.gameMenu}</button>
    </div>
  </div>
  </div>

  <div class="a-cards">
    <div class="own-full"><CardRail {readonly} hints={!replay} onhint={(x) => (cardHint = x)} s={display} c={railC} name={mirror ? tr.bothSides : names[bottom]} legal={barLegal} onuse={barLegal && actor === railC ? (slot) => deploy(actor, slot) : undefined} onspot={(x) => (spot = x)} /></div>
    {#if mirror}<p class="mirror-note">{tr.bothSidesHint}</p>
    {:else}<div class="opp-flat"><CardRail variant="chips" s={display} c={top} name={names[top]} onspot={(x) => (spot = x)} /></div>{/if}
  </div>
  </div>
</div>

{#if sheet}
  <BottomSheet title={tr.gameMenuTitle} onclose={closeSheet}>
    <div class="sheet-actions">
      {#if onhandover && !s.result && !replay}
        <button type="button" class="btn" onclick={() => { closeSheet(); onhandover?.(); }}>{tr.handoverBtn}</button>
      {/if}
      {#if !s.result && !replay}
        <button type="button" class="btn" class:danger={confirmResign && !draw?.accepted} disabled={draw?.accepted} onclick={resign}>
          {confirmResign ? tr.confirmResign : tr.resign}
        </button>
      {/if}
      <button type="button" class="btn" class:danger={confirmLeave && !s.result && !replay} onclick={leaveClick}>
        {confirmLeave && !s.result && !replay ? tr.confirmLeave : leaveLabel}
      </button>
      {#if saved && !s.result && !replay}<p class="ab-hint">{tr.leaveSavedNote}</p>{/if}
    </div>
  </BottomSheet>
{/if}

<style>
  /* Mobil/Hochformat: Gegnerleiste, Brett, eigene Leiste, Status/Fähigkeit, eigene Chips, Knöpfe, Züge: alles im ersten Bildschirm */
  .game {
    --oppH: 94px; --meH: 48px; --abH: 56px;
    --bs: min(100vw, max(240px, 100dvh - var(--bar) - var(--oppH) - var(--meH) - var(--abH) - 152px));
    display: grid; justify-content: center; align-content: start; gap: 6px; padding: 6px 0 14px;
    min-height: calc(100dvh - var(--bar));
    grid-template-columns: var(--bs);
    grid-template-areas: 'opp' 'board' 'me' 'abil' 'actions' 'cards' 'moves';
  }
  .game.mirror { --oppH: 50px; }
  .a-opp { grid-area: opp; } .a-moves { grid-area: moves; } .a-board { grid-area: board; }
  .a-me { grid-area: me; } .a-abil { grid-area: abil; min-width: 0; } .a-actions { grid-area: actions; } .a-cards { grid-area: cards; }
  .a-side, .a-right { display: contents; }
  .a-opp, .a-me, .a-abil, .a-moves, .a-actions, .a-cards { padding: 0 8px; min-width: 0; }
  .a-cards { display: grid; gap: 6px; min-height: 0; }
  .own-full, .opp-flat { display: none; }
  .oc { flex: 1 0 100%; order: 9; min-width: 0; }
  .opp-news { flex: 1 0 100%; order: 10; min-width: 0; }
  .opp-news:not(:has(p)) { position: absolute; }
  .opp-news .news:has(p) { min-height: 44px; align-content: center; } /* so hoch wie die Kartenzeile, die sie ersetzt */
  .opp-news .news p { font-size: var(--fs-13); }
  /* nur die Kartenzeile selbst: ein offenes Kartenblatt darin bleibt bedienbar */
  .has-news .oc :global(:is(.icons, .chips)) { display: none; }
  .mirror-note { margin: 0; font-size: var(--fs-13); color: var(--muted); }
  .a-board { width: var(--bs); }
  /* Handy hochkant: Brett randlos in voller Breite, der Rest darf darunter scrollen */
  @media (max-width: 639px) and (orientation: portrait) { .game { --bs: 100vw; } }
  /* Kurzes Handy: enger, damit die Fähigkeiten-Leiste im Bild bleibt (Breakpoint wie shortPhone) */
  @media (max-width: 639px) and (orientation: portrait) and (max-height: 759px) { .game { gap: 4px; padding-top: 4px; } }

  .a-actions { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
  .abil { display: grid; gap: 5px; min-width: 0; }
  .ctl { display: flex; gap: 6px; flex-wrap: wrap; }
  .ctl .btn { flex: 1; }

  .status { margin: 0; color: var(--muted); font-size: var(--fs-14); }
  .status:is(.covered, .hinting) { display: none; }
  .news { display: grid; gap: 5px; }
  .news:not(:has(p)) { position: absolute; } /* leer: kein Abstand, die Live-Region bleibt aber bestehen */
  .news p { margin: 0; font-size: var(--fs-14); line-height: 1.35; color: var(--ink-2); }
  /* Kartenart am Symbol, in derselben Farbe wie in der Fähigkeiten-Leiste */
  .news .ic { display: inline-block; width: 13px; height: 13px; margin-right: 6px; vertical-align: -2px; }
  .news .evo .ic { color: var(--evo-ink); } .news .hero .ic { color: var(--hero-ink); } .news .champ .ic { color: var(--champ-ink); --icon-rim: var(--champ-ink); }
  .news b { color: var(--ink); }
  .news.check b { color: var(--danger-ink); }
  .status.check { color: var(--danger-ink); font-weight: 600; }
  .ab-hint { margin: 0; color: var(--muted); font-size: var(--fs-13); line-height: 1.35; }
  .warn { margin: 0; color: var(--danger-ink); font-size: var(--fs-13); line-height: 1.35; }

  .hist-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 10px; border-radius: var(--r-s); background: var(--panel); border: 1px solid var(--muted);
    font-size: var(--fs-14);
  }
  .hist-live {
    border: 1px solid var(--ink); background: var(--ink); color: var(--on-solid);
    border-radius: var(--r-xs); padding: 3px 9px; font-size: var(--fs-13); font-weight: 600; cursor: pointer; white-space: nowrap;
  }
  .hist-live:hover { opacity: .92; }

  kbd { font: 500 var(--fs-12) var(--ui); border: 1px solid var(--line); border-radius: var(--r-xs); padding: 1px 4px; }

  /* Gleiche Familie wie .btn-ghost.btn-sm und .btn-primary (app.css), nur flacher für die enge Seitenspalte; auf Touch 44 px */
  .btn {
    min-height: 36px; padding: 0 14px; border-radius: var(--r-s); border: 1.5px solid var(--ink);
    background: var(--panel); color: var(--ink); cursor: pointer; font-size: var(--fs-14); font-weight: 600; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:hover:not(:disabled) { background: var(--panel-2); }
  .btn:disabled { opacity: .45; cursor: not-allowed; }
  .btn.icon { flex: none; padding: 0 10px; }
  .sheet-actions { display: grid; gap: 8px; }
  .sheet-actions .btn { min-height: 44px; }
  .btn.sm { min-height: 30px; padding: 0 10px; font-size: var(--fs-13); flex: none; }

  .offer {
    display: flex; align-items: center; justify-content: space-between; gap: 8px 10px; flex-wrap: wrap;
    padding: 7px 8px 7px 11px; border-radius: var(--r-s); background: var(--panel); border: 1px solid var(--muted);
    border-color: color-mix(in srgb, var(--ink) 60%, var(--line)); background-image: linear-gradient(color-mix(in srgb, var(--ink) 10%, transparent), color-mix(in srgb, var(--ink) 10%, transparent)); font-size: var(--fs-14);
  }
  .offer-msg { font-weight: 600; min-width: 0; }
  .offer-btns { display: flex; gap: 6px; }

  .post { display: grid; gap: 8px; padding-top: 2px; }
  .opening { margin: 0 0 4px; font-size: var(--fs-13); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .opening .tnum { font-weight: 600; margin-right: 4px; }
  .share { display: flex; gap: 6px; flex-wrap: wrap; }
  .share .btn { flex: 1; }

  .replay-tag {
    flex: 1; display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 2px;
    font-size: var(--fs-13); font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); white-space: nowrap;
  }
  .replay-tag i { width: 7px; height: 7px; border-radius: 50%; background: var(--go); flex: none; }
  .btn.primary { background: var(--go); color: var(--on-go); border: 0; border-radius: 0; margin: 0 0 6px 6px; font-weight: 700; box-shadow: var(--block); }
  .btn.primary:hover:not(:disabled) { background: var(--go); transform: translate(1px, -1px); }
  .btn.primary:active:not(:disabled) { transform: translate(-3px, 3px); }
  .btn.danger { border-color: var(--danger); color: var(--danger-ink); }
  .bic { width: 14px; height: 14px; display: block; flex: none; }


  /* Desktop & Querformat (>= 640px): Spalte aus Gegnerleiste, Brett, eigener Leiste; rechts Seitenspalte */
  @media (min-width: 640px) and (orientation: landscape) and (min-height: 520px) {
    .game {
      --side: clamp(270px, 34vw, 400px); --oppH: 102px; --meH: 50px; --abH: 60px;
      --bs: min(max(240px, 100dvh - var(--bar) - 32px - var(--oppH) - var(--meH) - var(--abH) - 30px), calc(100vw - var(--side) - 52px));
      gap: 10px 22px; padding: 16px; align-content: safe center;
      grid-template-columns: var(--bs) var(--side);
      grid-template-rows: auto auto auto auto;
      grid-template-areas: 'opp side' 'board side' 'me side' 'abil side';
      height: calc(var(--bs) + var(--oppH) + var(--meH) + var(--abH) + 62px); min-height: 0;
    }
    .a-me { margin-bottom: -4px; } /* Leiste und Fähigkeiten gehören zusammen */
    .game.mirror { --oppH: 50px; }
    .a-opp, .a-me, .a-abil, .a-moves, .a-actions, .a-cards { padding: 0; }
    .a-side { grid-area: side; display: flex; flex-direction: column; gap: 10px; min-height: 0; min-width: 0; }
    .game.focus .a-side { padding-top: 52px; } /* darüber liegt „Fokus beenden“ */
    /* Fokus: --oppH und --meH sind geschätzt. Brauchen die Leisten mehr (lange Namen), gibt die Brettzeile nach, nicht die Fähigkeiten.
       contain: die Seitenspalte bestimmt keine Zeilenhöhe mit. */
    .game.focus { height: calc(100dvh - var(--bar)); grid-template-rows: auto minmax(240px, var(--bs)) auto auto; }
    .game.focus .a-board { container-type: size; }
    .game.focus .a-board :global(.board) { width: min(100%, 100cqh); margin-inline: auto; }
    .game.focus .a-side { contain: size; }
    /* Eröffnungszeile und Zugliste teilen sich die Höhe: die Liste nimmt den Rest, damit die Zugnavigation unten sichtbar bleibt */
    .a-moves { flex: 1 1 0; min-height: 48px; display: flex; flex-direction: column; overflow: hidden; }
    .a-moves .opening { flex: none; }
    .a-moves :global(.movelist) { flex: 1 1 0; height: auto; }
    .a-actions, .a-cards { flex: none; }
    .a-cards { display: block; max-height: 62%; overflow: auto; }
    .own-full { display: block; }
    /* Hier steht der Hinweis an der Karte selbst */
    .game:not(.focus) .due { display: none; }
    /* und neben der Seitenspalte ist Platz: die Statuszeile bleibt */
    .game:not(.focus) .status { display: block; }
  }
  /* Breiter Desktop (ab 1100 px): drei Spalten, links eigene Karten, Mitte Brett, rechts Zugliste und Menü; Fokus-Modus bleibt zweispaltig */
  @media (min-width: 1100px) and (orientation: landscape) and (min-height: 520px) {
    .game:not(.focus) {
      --lcol: clamp(240px, 20vw, 360px);
      --bs: min(max(240px, 100dvh - var(--bar) - 32px - var(--oppH) - var(--meH) - var(--abH) - 30px), calc(100vw - var(--lcol) - var(--side) - 80px));
      grid-template-columns: var(--lcol) var(--bs) var(--side);
      grid-template-areas: 'cards opp side' 'cards board side' 'cards me side' 'cards abil side';
    }
    .game:not(.focus) .a-side { display: contents; }
    .game:not(.focus) .a-right { grid-area: side; display: flex; flex-direction: column; gap: 10px; min-height: 0; min-width: 0; }
    .game:not(.focus) .a-cards { max-height: none; min-height: 0; align-content: start; overflow: auto; }
    /* Karten in der linken Spalte (CardRail): großes Bild, Kurzsatz, Zustandsbalken, „Einsetzen“; der Breakpoint steht nur hier */
    .own-full :global(.rail .card) { gap: 6px; padding: 10px 12px 12px; }
    .own-full :global(.rail .ptile) { width: 64px; height: 64px; }
    .own-full :global(.rail .ptile img) { width: 54px; height: 54px; }
    .own-full :global(.rail .nm) { font-size: var(--fs-16); }
    .own-full :global(.rail .top) { display: grid; grid-template-columns: auto auto minmax(0, 1fr); grid-template-rows: auto auto; align-items: center; column-gap: 10px; }
    .own-full :global(.rail .top :is(.ic, .ptile)) { grid-row: 1 / 3; }
    .own-full :global(.rail .top .nm) { grid-column: 3; align-self: end; }
    .own-full :global(.rail .top .meta) { grid-column: 3; margin-left: 0; align-self: start; white-space: normal; }
    .own-full :global(.rail .gauge) { display: block; height: 8px; border-radius: var(--r-pill); background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; }
    .own-full :global(.rail .gauge i) { display: block; height: 100%; border-radius: inherit; background: var(--muted); transition: width var(--dur-m) var(--ease); }
    .own-full :global(.rail .card.evo .gauge i) { background: var(--evo-ink); } .own-full :global(.rail .card.hero .gauge i) { background: var(--hero-ink); } .own-full :global(.rail .card.champ .gauge i) { background: var(--champ-ink); }
    .own-full :global(.rail .use.big) { display: block; justify-self: stretch; min-height: 40px; }
    .own-full :global(.rail .use.big:disabled) { opacity: .45; cursor: not-allowed; }
    .own-full :global(.rail .use.big.lit) { background: var(--c); color: var(--on-ink); box-shadow: var(--drop); }
  }
  /* Sehr breite Monitore (ab 2200 px, z. B. 2560×1440): Seiten- und Kartenspalte wachsen mit dem Brett */
  @media (min-width: 2200px) and (orientation: landscape) and (min-height: 1200px) {
    .game { --side: 500px; }
    .game:not(.focus) { --lcol: 420px; }
  }

  /* Sehr flaches Querformat (z. B. 844×390): Brett volle Höhe, Leisten und Chips beider Seiten in der Seitenspalte */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 519px) {
    .game {
      --side: clamp(270px, 40vw, 420px); --oppH: 50px; --meH: 50px; --abH: 50px;
      --bs: min(max(240px, 100dvh - var(--bar) - 16px), calc(100vw - var(--side) - 40px));
      gap: 6px 14px; padding: 8px 12px; align-content: center;
      grid-template-columns: var(--bs) var(--side);
      grid-template-rows: auto minmax(0, 1fr) auto auto;
      grid-template-areas: 'board opp' 'board side' 'board me' 'board abil';
      height: calc(var(--bs) + 16px); min-height: 0;
    }
    .a-opp, .a-me, .a-abil, .a-moves, .a-actions, .a-cards { padding: 0; }
    .a-side { grid-area: side; display: flex; flex-direction: column; gap: 6px; min-height: 0; min-width: 0; overflow: auto; }
    .a-moves { flex: none; max-height: 72px; overflow: auto; }
    .a-moves :global(.movelist) { flex: none; }
    .a-actions, .a-cards { flex: none; }
    .opp-flat { display: block; }
    .oc { display: none; }
    .btn { min-height: 32px; font-size: var(--fs-13); padding: 0 8px; }
    /* Status und Knöpfe nebeneinander: mit 44 px hohen Tippflächen blieben die Gegnerkarten sonst unter dem Rand */
    .a-side, .a-actions { gap: 4px 8px; }
    .a-moves { max-height: none; }
    .a-actions { flex-direction: row; flex-wrap: wrap; align-items: center; }
    .abil { flex: 1 1 8rem; }
    .ctl { flex: 1 1 auto; }
  }

  /* Fokus-Modus: nur Brett, Spielerleisten, Karten-Chips, Zugliste; Fähigkeiten, Hinweise und Angebote bleiben bedienbar */
  .game.focus :is(.ctl, .opening, .mirror-note, .own-full) { display: none; }
  .game.focus .a-cards { max-height: none; overflow: visible; }
  .focus-exit {
    position: fixed; top: 8px; right: 10px; z-index: 30; display: inline-flex; gap: 8px; align-items: center; min-height: 36px; padding: 0 12px;
    border-radius: var(--r-pill); border: 1px solid var(--line); background: var(--panel); color: var(--muted); font: 600 var(--fs-13) var(--ui); cursor: pointer; opacity: .75;
  }
  /* Handy hochkant: eigene Zeile für „Fokus beenden“, sonst läge der Knopf über der Gegnerleiste */
  @media (orientation: portrait) { .game.focus { padding-top: 52px; } }
  /* Handy quer: nur die Seitenspalte weicht aus, das Brett behält seine Höhe */
  @media (min-width: 640px) and (orientation: landscape) and (max-height: 519px) { .game.focus .a-opp { padding-top: 44px; } }
  .focus-exit:hover, .focus-exit:focus-visible { opacity: 1; color: var(--ink); }
  .focus-exit kbd { font: 600 var(--fs-12) var(--mono); padding: 1px 6px; border-radius: var(--r-xs); border: 1px solid var(--line); }
  @media (pointer: coarse) { .btn, .btn.sm, .focus-exit, .hist-live { min-height: 44px; } }
</style>
