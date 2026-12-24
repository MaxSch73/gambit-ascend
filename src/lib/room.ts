// Ein Raum: die Verbindung zum Gegner (plus Zuschauer) für eine Online-Partie, mit allen Netz-Nachrichten.
// Eingaben vom Netz sind fremd und kommen nur über play(), sanitizeLoadout() und die Prüfer aus protocol.ts in den Zustand.
// Ohne Svelte: Was die Oberfläche zeigt, schreibt der Raum in `view` (in der App das Objekt `app`), Spielaktionen gehen über
// den Port `game` (Partie-Sitzung, match.ts), gewertete Partien über `ranked`. Szenario-Tests mit zwei Räumen: tests/room.test.ts.
//
// Ablauf: `hello` (Commitment, Herausforderung, Partie-ID) -> beim Start `reveal-req`/`reveal-res`/`start`; beide Nonces
// ergeben über `matchStart` (protocol.ts) Partiebeginn und Partieschlüssel. Nach dem Wiederverbinden beweisen beide mit
// `resume` ihren Sitz und holen fehlende Züge per `catchup` nach; danach schickt `end` das eigene Ergebnis. Gewertet liefert
// zusätzlich der Server fehlende Züge und sein Ergebnis (`deliver`). Wer in einer laufenden Partie seinen Sitz nicht beweist,
// wird abgewiesen (`busy`) und übersprungen; gewertet vor dem ersten Zug nicht, da beginnt der Gegner die Partie vielleicht
// gerade erst vom Server.
import type { NetErrorKey } from './i18n.ts';
import { newGame, play, sanitizeLoadout, other, type Color, type Loadout } from '../core/chess.ts';
import { checkTakeover, makeReplayGuard, makeTakeover } from './handover.ts';
import { applyCatchup, checkSeatProof, cleanName, commitLoadout, isToken, makeNonce, matchStart, parseMatchRecord, parseResult, seatProof, validateRemoteAct, verifyCommit, withoutUnmoved, type MatchRecord, type MatchStart, type Seat } from './protocol.ts';
import { applyDraftMove, createDraft, draftLoadouts, isDraftComplete, isGameFormat, seatColor, type GameFormat } from './modes.ts';
import { ABANDON_TIMEOUT_MS, clockRemaining, clockStop, isTimeControlId, type TimeControlId } from './clock.ts';
import { isValidEmoteId } from './emotes.ts';
import { peerDrawOffer, peerDrawReply, resendDraw, restoreDraw, savedDraw, type DrawPeerPort } from './draw.ts';
import { readJson, readSession, recKey, writeJson, writeSession } from './storage.ts';
import { connect, type Net } from '../net.ts';
import type { App, DraftSession } from './session.svelte.ts';
import type * as Play from './play.svelte.ts';
import type { Match } from './match.ts';
import type * as Ranked from './ranked.svelte.ts';
import { actionKey } from '../core/ranked.ts';
import { startsViaServer, type RankedLog } from './rankedLog.ts';
import type { Reply } from '../core/rankedFlow.ts';

/** Ein verschicktes Commitment samt dem, was es verbirgt. */
export type Sent = { lo: Loadout; nonce: string; commit: string };
export type PendingHost = {
  id: string; hostColor: Color; name: string; mine: Sent; guestCommit: string;
  format: 'free' | 'mirror'; tc: TimeControlId; c960?: boolean;
};
export type PendingGuest = { id: string; start: MatchStart; key: string; format: 'free' | 'mirror'; tc: TimeControlId };

/** Was der Raum von der Oberfläche liest und schreibt. */
export type RoomView = Pick<App,
  | 'loadout' | 'name' | 'tr' | 'room' | 'isHost' | 'screen' | 'onlineFormat' | 'onlineTc' | 'c960' | 'hostColorPref'
  | 'game' | 'clock' | 'drawOffer' | 'draftSession' | 'ranked' | 'emotesMuted' | 'watchers' | 'disconnectedAt'
  | 'peerConnected' | 'peerGone' | 'peerName' | 'peerCommit' | 'starting' | 'draftAborted' | 'netErrorKey' | 'netKind' | 'handedOver'>;
/** Partie-Sitzung (match.ts) plus Reaktion des Gegners anzeigen. */
export type GamePort = Pick<Match, 'start' | 'reset' | 'finish' | 'remote' | 'catchup' | 'peerEnd' | 'remoteFlag' | 'verdict' | 'abandoned'> & Pick<typeof Play, 'showReaction'>;
export type RankedPort = Pick<typeof Ranked, 'log' | 'rankedLog' | 'rankedOn' | 'makeRTake' | 'checkRTake'>;
/** Nachweis aus einem Übergabe-Link: gilt bis `until`, solange der Gegner uns noch nicht angenommen hat. */
export type TakeoverClaim = { key: string; id: string; seat: Seat; until: number };

export interface RoomOpts {
  code: string; host: boolean;
  /** Protokoll- und Regelversion; Gegner mit anderer gilt als inkompatibel. */
  compat: string;
  view: RoomView; game: GamePort; ranked: RankedPort;
  /** Adresse auf #room=<code> setzen. */
  setHash(code: string): void;
  /** Gerätewechsel (gewertet): Stand ist gespeichert, Raum neu öffnen. */
  reopen(o: { rtakeUntil: number }): void;
  takeover?: TakeoverClaim | null;
  /** Gegner hat unseren Sitz angenommen: Übergabe-Nachweis nicht mehr senden. */
  takeoverDone?(): void;
  rtakeUntil?: number;
  admitMs?: number;
  startMs?: number;
  busyMs?: number;
}

export type Room = ReturnType<typeof createRoom>;

const TAKEOVER_MS = 30_000;
/** Jede `takeover`/`rtake`-Nachricht gilt nur einmal und nur frisch (Wiederholung durch Mithörer), über alle Räume. */
const freshClaim = makeReplayGuard();

/** Fehler der Verbindung als Meldung: Kommt nur die Direktverbindung nicht zustande (trystero-Code), nennt sie die Ursache. */
export function connErrorKey(err: unknown): NetErrorKey {
  const code = (err as { code?: unknown } | null)?.code;
  if (code === 'relay-trying') return 'relayTrying'; // net.ts versucht gerade TURN (lib/turn.ts)
  return code === 'peer-connect-failed' || code === 'handshake-failed' ? 'directFailed' : 'connProblem';
}

/** Stand der laufenden Online-Partie zum Speichern oder Übergeben. */
export function currentRecord(v: Pick<RoomView, 'game' | 'clock' | 'room' | 'drawOffer'>): MatchRecord | null {
  const g = v.game;
  if (!g?.id || !g.key || !g.start || !v.room) return null;
  const c = v.clock;
  return {
    id: g.id, key: g.key, start: g.start, actions: g.actions, at: g.awayAt ?? Date.now(), seenAt: Date.now(), end: g.s.result, format: g.format, tc: g.tc,
    ...(g.unrated ? { unrated: true } : {}),
    ...(g.returnedAt !== undefined && !g.s.result ? { returnedAt: g.returnedAt } : {}),
    ...savedDraw(v, g.actions.length),
    ...(c ? { clock: { ms: c.ms, active: c.active, lastTick: c.lastTick, running: c.running, ...(c.lead ? { lead: c.lead } : {}) } } : {}),
  };
}

/** Raum-Anzeige ohne Gegner und ohne Partie (Raum betreten oder verlassen). Uhr und Remis setzt `match.reset` zurück. */
export function resetRoomView(v: RoomView) {
  clearPeer(v);
  v.peerGone = false;
  v.starting = false;
  v.draftAborted = false;
  v.netErrorKey = null;
  v.netKind = null;
  v.handedOver = false;
  v.game = null;
  v.draftSession = null;
}

/** Gegner aus der Anzeige nehmen (neue Verbindung oder Raum verlassen). */
export function clearPeer(v: RoomView) {
  v.peerConnected = false;
  v.peerName = null;
  v.peerCommit = null;
}

export function createRoom(o: RoomOpts) {
  const { code, host, view: v, game, ranked } = o;
  const ADMIT_MS = o.admitMs ?? 8000;
  const START_MS = o.startMs ?? 5000;
  const BUSY_MS = o.busyMs ?? 2000;
  let busyTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let net: Net | null = null;
  let nonce = makeNonce();
  let helloSeq = 0;
  let sent: Sent[] = []; // die letzten zwei verschickten Commitments
  let pendingHost: PendingHost | null = null;
  let pendingGuest: PendingGuest | null = null;
  let revealedUnstarted = false; // Gast hat aufgedeckt, aber die Partie begann nicht
  let takeover = o.takeover ?? null;
  const rtakeUntil = o.rtakeUntil ?? 0;
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  // Pro Verbindung (neu bei jedem Beitritt eines Peers)
  let connSeq = 0;
  let myChal = '';
  let peerChal = '';
  let replied = false;
  let seatShown = false; // Gegner weiß, dass wir in der aktuellen Partie sitzen
  let peerN: number | null = null; // Aktionsanzahl des Gegners laut `resume`
  let proven = false; // Brett neu vom Server geholt, die Sitze sind auf dieser Verbindung schon bewiesen
  let awayMs = 0; // so lange fehlte die Verbindung vor dem letzten `resume`
  // Beim letzten `resume` waren wir selbst gerade lange weg gewesen: gilt nur für die nächste Ergebnis-Meldung in dieser
  // Partie und nur bis zum ersten neuen Zug (`ply`: so weit reicht das Nachholen)
  let cameBack: { id: string; ply: number } | null = null;
  let admitTimer: ReturnType<typeof setTimeout> | undefined;
  // Nacheinander abarbeiten: Signaturprüfung ist asynchron, ein Zug darf den nächsten nicht überholen
  let actQueue = Promise.resolve();
  /** Hinten anstellen. Ein gescheiterter Schritt meldet sich beim Aufrufer, die Reihe läuft weiter. */
  function queue(step: () => unknown): Promise<void> {
    const run = actQueue.then(step).then(() => {});
    actQueue = run.catch((e) => console.error(e));
    return run;
  }

  // Merker im Tab: Stirbt die Seite während der Kartenwahl (Neuladen), erklärt das die neu geladene
  const draftKey = 's27:draft:' + code + (host ? ':h' : ':g');
  function markDraft(running: boolean) {
    writeSession(draftKey, running ? '1' : '');
    if (running) v.draftAborted = false;
  }

  // Lobby-Einstellungen des Gastgebers überstehen das Neuladen (gewertet kommen sie aus der Partie)
  const cfgKey = 's27:lobby:' + code;
  function keepCfg() {
    if (closed || !v.isHost || v.ranked) return;
    writeSession(cfgKey, JSON.stringify({ format: v.onlineFormat, tc: v.onlineTc, c960: v.c960, color: v.hostColorPref }));
  }
  /** Was nicht lesbar oder fremd ist, ergibt die Vorgabe. */
  function restoreCfg() {
    const raw = readSession(cfgKey);
    if (!host || v.ranked || raw === null) return;
    let d: Partial<Record<'format' | 'tc' | 'c960' | 'color', unknown>> = {};
    try {
      d = JSON.parse(raw) ?? {};
    } catch {
      // kein JSON: alles Vorgaben
    }
    v.onlineFormat = isGameFormat(d.format) ? d.format : 'mirror';
    v.onlineTc = isTimeControlId(d.tc) ? d.tc : 'none';
    v.c960 = d.c960 === true;
    v.hostColorPref = d.color === 'w' || d.color === 'b' ? d.color : 'random';
  }

  const canSend = () => !closed && v.peerConnected && seatShown;
  const open = () => !closed && !!net && !net.closed;

  async function sendHello() {
    const cur = net;
    if (closed || !cur || cur.closed) return;
    const seq = ++helloSeq;
    const lo = sanitizeLoadout(v.loadout);
    const n = nonce;
    const commit = await commitLoadout(lo, n);
    if (closed || net !== cur || cur.closed || seq !== helloSeq) return;
    if (sent.at(-1)?.commit !== commit) sent = [...sent.slice(-1), { lo, nonce: n, commit }];
    cur.send('hello', { v: o.compat, name: cleanName(v.name, v.tr.defaultPlayer), commit, chal: myChal, match: v.game?.id ?? null, host: v.isHost });
    if (v.isHost && v.screen === 'lobby') sendLobbyCfg(cur);
  }

  function sendLobbyCfg(cur: Net) {
    cur.send('lobby-cfg', { format: v.onlineFormat, tc: v.onlineTc, c960: v.c960 });
  }

  function resetConn() {
    connSeq++;
    clearTimeout(admitTimer);
    myChal = makeNonce();
    peerChal = '';
    replied = false;
    seatShown = false;
    proven = false;
    peerN = null;
    clearPeer(v);
  }

  function sendResume(cur: Net) {
    const g = v.game;
    if (!g?.id || !g.key || !peerChal || seatShown) return;
    const c = v.clock;
    cur.send('resume', {
      match: g.id, n: g.actions.length, proof: seatProof(g.key, peerChal, v.isHost ? 'h' : 'g'),
      ...(c && c.tc !== 'none' ? { ms: clockRemaining(c, c.active, Date.now()) } : {}),
    });
    seatShown = true;
    maybeCatchup(cur);
    sendOutcome(cur);
  }

  /** Nach den Zügen: eigenes Ergebnis und offenes Remis-Angebot oder offene Zusage. */
  function sendOutcome(cur: Net) {
    sendEnd(cur);
    resendDraw(draw);
  }

  /** Eigenes Ergebnis, erst wenn beide Sitze bewiesen sind und nach `resume` und den Zügen, die er zum Prüfen braucht. */
  function sendEnd(cur: Net) {
    const g = v.game;
    if (g?.id && g.s.result && v.peerConnected && seatShown) cur.send('end', { match: g.id, end: g.s.result });
  }

  /** Schickt dem Gegner die Aktionen, die ihm laut `resume` fehlen. */
  function maybeCatchup(cur: Net) {
    const g = v.game;
    if (!g?.id || !v.peerConnected || !seatShown || peerN === null || g.actions.length <= peerN) return;
    const from = peerN;
    const actions = g.actions.slice(from);
    const sigs = ranked.log(g).sigs(from, actions);
    cur.send('catchup', sigs.some(Boolean) ? { match: g.id, from, actions, sigs } : { match: g.id, from, actions });
    peerN = g.actions.length;
  }

  const draw: DrawPeerPort = {
    view: v, log: ranked.log, finish: game.finish, confirm: () => sendEnd(net!),
    send: {
      drawOffer: (p) => { if (canSend()) net?.send('draw-offer', p); },
      drawReply: (p) => { if (canSend()) net?.send('draw-reply', p); },
    },
  };

  /** Wer seinen Gegner hat, sagt allen weiteren im Raum, dass er voll ist. */
  function turnAway(cur: Net) {
    if (v.peerConnected) for (const id of cur.others()) cur.sendTo(id, 'busy', {});
  }

  /** „Raum ist voll“ erst nach kurzer Frist: Ein neu ladender Gast hört das auch, solange der Gastgeber noch die alte
   *  Verbindung hält. */
  function roomFull() {
    clearTimeout(busyTimer);
    busyTimer = setTimeout(() => {
      if (!closed && !v.peerConnected && v.netErrorKey !== 'versionMismatch') v.netErrorKey = 'roomBusy';
    }, BUSY_MS);
  }

  /** Gegner ist weg: in laufender Partie beginnt die Abbruch-Frist (einmal, nicht bei jedem Abgang neu). */
  function peerLost() {
    resetConn();
    v.peerGone = true;
    if (v.game?.id && !v.game.s.result && v.disconnectedAt === null) v.disconnectedAt = Date.now();
    if (v.game?.id && v.game.awayAt === undefined) v.game = { ...v.game, awayAt: Date.now() };
  }

  function rejectPeer(cur: Net) {
    cur.send('busy', {});
    peerLost();
    if (v.netErrorKey !== 'versionMismatch') v.netErrorKey = 'intruder';
    cur.skip();
  }

  /** Bewiesener Sitzanspruch eines Peers: eigener Sitz = wir sind das alte Gerät (stumm schalten), sonst wechselt der Gegner das Gerät. */
  function claimSeat(cur: Net, peerId: string, mine: boolean) {
    if (mine) supersede();
    else cur.switchTo(peerId);
  }

  /** Dieses Gerät wurde abgelöst: Verbindung schließen, nichts mehr senden, Hinweis zeigen. */
  function supersede() {
    close(); // verlässt auch die Verbindung `cur`
    v.handedOver = true;
    v.netErrorKey = 'handedOver';
    if (v.ranked) v.ranked = { ...v.ranked, key: undefined }; // gewertet: nichts mehr signieren oder einreichen
    v.peerConnected = false;
    v.drawOffer = 'none';
    v.disconnectedAt = null;
    if (v.clock) v.clock = clockStop(v.clock, Date.now());
  }

  /** Neue Partie mit dem gerade verbundenen Gegner: er kennt unseren Sitz schon. */
  function begin(start: MatchStart, id: string, key: string, format: GameFormat, tc: TimeControlId) {
    markDraft(false);
    v.draftAborted = false;
    game.start(start, newGame(start.w.loadout, start.b.loadout, start.p960), [], id, key, format, tc);
    seatShown = true;
    peerN = 0;
  }

  /** Abwechselnd wählen (online) fertig: beide Seiten bilden denselben Partiebeginn aus beiden Nonces. */
  function finishDraft(ds: DraftSession) {
    if (startsViaServer(v.ranked)) return; // gewertet legt der Server die Karten fest
    if (ds.mode !== 'online' || !isDraftComplete(ds.state) || !ds.hostNonce || !ds.guestNonce) return;
    const los = draftLoadouts(ds.state);
    const { start, key } = matchStart({
      matchId: ds.matchId, hostColor: ds.hostColor, mirror: false, c960: !!ds.c960,
      host: { name: ds.hostName, loadout: ds.hostColor === 'w' ? los.w : los.b, nonce: ds.hostNonce },
      guest: { name: ds.guestName, loadout: ds.hostColor === 'w' ? los.b : los.w, nonce: ds.guestNonce },
    });
    v.draftSession = null;
    begin(start, ds.matchId, key, 'draft', ds.tc);
  }

  function hostStart(hostColor: Color) {
    // Gewertet beginnt die Partie nur über den Server (startFromServer)
    if (!open() || !v.isHost || !v.peerConnected || v.peerGone || v.starting || v.ranked?.resuming || startsViaServer(v.ranked)) return;
    if (v.game?.id && !v.game.s.result) return;
    keepCfg();
    if (v.onlineFormat === 'draft') {
      const matchId = makeNonce();
      const hostNonce = makeNonce();
      const myName = cleanName(v.name, v.tr.defaultPlayer);
      v.draftSession = {
        mode: 'online', state: createDraft(), tc: v.onlineTc, matchId, hostColor,
        hostName: myName, guestName: v.peerName ?? v.tr.defaultOpponent, hostNonce, guestNonce: '', c960: v.c960,
      };
      v.netErrorKey = null;
      markDraft(true);
      net!.send('draft-start', { matchId, hostColor, tc: v.onlineTc, name: myName, nonce: hostNonce, c960: v.c960 });
      v.screen = 'draft';
      return;
    }

    const mine = sent.at(-1);
    if (!v.peerCommit || !mine) return;
    const matchId = makeNonce();
    const myName = cleanName(v.name, v.tr.defaultPlayer);
    const fmt: 'free' | 'mirror' = v.onlineFormat === 'mirror' ? 'mirror' : 'free';
    // Commitment des Gasts jetzt einfrieren: Ein später geschicktes (Konter-Loadout) zählt nicht.
    pendingHost = { id: matchId, hostColor, name: myName, mine, guestCommit: v.peerCommit, format: fmt, tc: v.onlineTc, c960: v.c960 };
    v.starting = true;
    v.netErrorKey = null;
    clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      // Knöpfe wieder freigeben; eine späte, gültige Antwort startet die Partie trotzdem.
      if (pendingHost?.id === matchId) {
        v.starting = false;
        v.netErrorKey = 'startTimeout';
      }
    }, START_MS);
    net!.send('reveal-req', {
      matchId, hostColor, name: myName, loadout: mine.lo, nonce: mine.nonce, expect: v.peerCommit, format: fmt, tc: v.onlineTc, c960: v.c960,
    });
    nonce = makeNonce();
    void sendHello();
  }

  /** Züge des Gegners auf dem Nachhol-Weg einspielen (nach dem Wiederverbinden oder vom Server): über play(), gewertet
   *  nur der signierte Anfang (ungewertet gilt alles). */
  async function takeOver(g: NonNullable<RoomView['game']>, log: RankedLog, raw: unknown, sigs: unknown) {
    if (!g.me) return;
    // Nach einem Ende ohne Zug prüfen, ob die Züge des Gegners selbst zu einem Ergebnis führen (match.catchup)
    const s = withoutUnmoved(g.s);
    let actions = raw;
    if (Array.isArray(raw)) {
      const all = applyCatchup(s, g.me, raw).actions;
      const n = await log.catchup(s, all, sigs);
      if (v.game !== g) return;
      actions = all.slice(0, n);
    }
    game.catchup(applyCatchup(s, g.me, actions).actions);
  }

  /** Antwort des Servers zur gewerteten Partie `match`: fehlende Züge des Gegners einspielen, dann sein Ergebnis. */
  async function onDelivery(match: string, reply: Reply) {
    const log = ranked.rankedLog();
    if (closed || !log || v.ranked?.id !== match) return;
    if (reply.status !== 'active') {
      v.ranked = { ...v.ranked, outcome: { status: reply.status === 'done' ? 'done' : 'abandoned', result: reply.result, reason: reply.reason } };
      // Ende während der Kartenwahl: zurück in die Lobby, dort steht der Grund
      if (v.draftSession) { v.draftSession = null; v.screen = 'lobby'; }
    } else if (!v.ranked.gameId || v.game?.id !== v.ranked.gameId) await startFromServer(reply, log);
    const g = v.game;
    if (closed || !g?.id || g.id !== v.ranked?.gameId || !g.me) return;
    // Beim Server gilt ein anderer Zug als auf diesem Brett (Gerätewechsel zwischen Senden und Speichern): Brett verwerfen,
    // der nächste Abruf beginnt die Partie neu aus seinen Daten
    if (reply.status === 'active' && reply.records.some((r) => r.action && r.ply < g.actions.length && actionKey(r.action) !== actionKey(g.actions[r.ply]))) {
      proven = v.peerConnected && seatShown;
      v.game = null;
      v.ranked = { ...v.ranked, gameId: undefined };
      writeJson(recKey(code, host), null);
      return;
    }
    // Weitere Arten von Einträgen bekommen hier ihren eigenen Zweig
    const acts = reply.records.filter((r) => r.kind === 'act' && r.by !== g.me && r.ply >= g.s.ply);
    if (acts.length) await takeOver(g, log, acts.map((r) => r.action), acts.map((r) => r.sig));
    if (v.game?.id !== g.id) return;
    if (reply.status === 'done' && reply.result) game.verdict(reply.result, reply.reason);
    else if (reply.status !== 'active') game.abandoned();
  }

  /** Gewertete Partie allein aus den Daten des Servers beginnen oder wiederherstellen, mit oder ohne Direktverbindung:
   *  Karten und Nonces beider Seiten, ihre signierten Züge, die Restzeiten. Solange die Karten beim Abwechselnd-Wählen
   *  noch offen sind, öffnet oder aktualisiert sich die Wahl. */
  async function startFromServer(reply: Reply, log: RankedLog) {
    const r = v.ranked!, cards = reply.cards;
    if (!cards) return;
    const me = cleanName(v.name, v.tr.defaultPlayer), opp = cleanName(r.opponent.name, v.tr.defaultOpponent);
    const [white, black] = r.color === 'w' ? [me, opp] : [opp, me];
    const matchId = r.id.replaceAll('-', '');
    if (!cards.loadout) {
      v.draftSession = {
        mode: 'online', state: log.draftState(), tc: v.onlineTc, matchId, hostColor: 'w',
        hostName: white, guestName: black, hostNonce: cards.nonce.w, guestNonce: cards.nonce.b, c960: false,
      };
      v.screen = 'draft';
      return;
    }
    // Die Seite am Brett ist Weiß = Gastgeber; beide bilden daraus denselben Beginn und Sitzschlüssel
    const { start, key } = matchStart({
      matchId, hostColor: 'w', mirror: false, c960: false,
      host: { name: white, loadout: sanitizeLoadout(cards.loadout.w), nonce: cards.nonce.w },
      guest: { name: black, loadout: sanitizeLoadout(cards.loadout.b), nonce: cards.nonce.b },
    });
    const acts = reply.records.flatMap((x) => (x.kind === 'act' && x.action ? [{ ply: x.ply, action: x.action, sig: x.sig }] : []))
      .sort((x, y) => x.ply - y.ply);
    let state = newGame(start.w.loadout, start.b.loadout, start.p960);
    const n = await log.catchup(state, acts.map((x) => x.action), acts.map((x) => x.sig));
    if (closed || v.ranked?.id !== r.id || v.game?.id === matchId) return;
    const actions = acts.slice(0, n).map((x) => x.action);
    for (const a of actions) state = play(state, a) ?? state;
    v.draftSession = null;
    v.ranked = { ...v.ranked, gameId: matchId, resuming: false };
    game.start(start, state, actions, matchId, key, v.onlineFormat, v.onlineTc);
    if (v.clock && reply.clock) v.clock = { ...v.clock, ms: reply.clock, active: state.turn, running: actions.length > 0 && !state.result, lastTick: Date.now() };
    if (proven) return void (proven = false);
    // Der Gegner kennt unseren Sitz noch nicht: verbunden gilt erst wieder nach dem Sitznachweis
    v.peerConnected = false;
    v.peerGone = !peerChal;
    v.disconnectedAt = null;
    seatShown = false;
    peerN = null;
    // Erst `hello` mit der Partie, dann der Nachweis: daran erkennt ein schon begonnener Gegner, dass er seinen
    // noch einmal schicken muss
    if (peerChal && net) {
      await sendHello();
      if (net) sendResume(net);
    }
  }

  function close() {
    closed = true;
    markDraft(false); // bewusst verlassen, kein Abbruch
    clearTimeout(admitTimer);
    clearTimeout(startTimer);
    clearTimeout(busyTimer);
    net?.leave();
  }

  // ---------- Raum betreten ----------
  v.room = code;
  v.isHost = host;
  resetConn();
  resetRoomView(v);
  game.reset('none');
  if (host) writeSession('s27:host:' + code, '1');
  o.setHash(code);
  v.screen = 'lobby';
  v.draftAborted = readSession(draftKey) === '1';
  restoreCfg();
  keepCfg(); // auch was schon beim Betreten gilt, übersteht das Neuladen
  writeSession(draftKey, '');

  // Eigene gespeicherte Partie in diesem Raum fortsetzen (komplett über play() geprüft).
  const rec = readJson(recKey(code, host), null, parseMatchRecord);
  if (rec) {
    game.start(rec.start, rec.state, rec.actions, rec.id, rec.key, rec.format, rec.tc, undefined, rec.unrated);
    if (v.clock && rec.clock) {
      v.clock = { ...v.clock, ...rec.clock, running: rec.state.result ? false : rec.clock.running, flagged: null, stopped: !!rec.state.result };
    }
    restoreDraw(v, rec);
    // Bei laufender Partie kann keine Wahl abgebrochen sein: Der Merker stammt dann aus einem duplizierten Tab (#130)
    if (!rec.state.result) v.draftAborted = false;
    v.peerGone = true;
    if (!rec.state.result) v.disconnectedAt = Date.now();
    // Selbst lange weg war, wessen Tab so lange nicht lief (ältere Stände kennen das nicht)
    const gone = !rec.state.result && (rec.returnedAt !== undefined || (rec.seenAt !== undefined && Date.now() - rec.seenAt >= ABANDON_TIMEOUT_MS));
    v.game = { ...v.game!, awayAt: rec.at || Date.now(), ...(gone ? { returnedAt: Date.now() } : {}) };
  }

  const ready = connect(code).then((connNet) => {
    if (closed) return connNet.leave();
    net = connNet;
    v.netKind = connNet.kind;
    listen(connNet);
  });

  function listen(connNet: Net) {
    const sendTakeover = () => {
      if (closed || !takeover || Date.now() > takeover.until || v.peerConnected) return;
      connNet.sendAll('takeover', makeTakeover(takeover.key, takeover.id, takeover.seat));
    };
    connNet.onPeer = () => {
      sendTakeover();
      turnAway(connNet);
    };
    sendTakeover();

    // Gewertete Partie auf neuem Gerät: Sitz mit dem neuen Server-Schlüssel beweisen, bis die Partie läuft und der Gegner uns hat
    const rtakePump = async () => {
      if (closed || !(v.ranked?.resuming || (Date.now() < rtakeUntil && !v.peerConnected))) return;
      const m = await ranked.makeRTake();
      if (m && !closed) connNet.sendAll('rtake', m);
      setTimeout(rtakePump, 3000);
    };
    void rtakePump();

    connNet.onError = (err) => {
      if (closed) return;
      const key = connErrorKey(err);
      if ((key === 'directFailed' || key === 'relayTrying') && v.peerConnected) return; // ein Dritter kam nicht durch: die Partie steht
      v.netErrorKey = key;
    };

    connNet.onJoin = () => {
      if (closed) return;
      resetConn();
      v.netErrorKey = null;
      if (v.game?.id) {
        // Laufende oder beendete Partie: Neuer Peer muss sich rechtzeitig ausweisen.
        const seq = connSeq;
        admitTimer = setTimeout(() => {
          // Gewertet vor dem ersten Zug: Der Gegner kann noch dabei sein, die Partie vom Server zu beginnen
          if (ranked.rankedOn(v.game) && !v.game!.actions.length) return;
          if (!closed && seq === connSeq && net === connNet && !v.peerConnected) rejectPeer(connNet);
        }, ADMIT_MS);
      } else {
        v.peerGone = false;
      }
      void sendHello();
    };

    connNet.onLeave = () => {
      if (closed) return;
      peerLost();
      v.starting = false;
      pendingHost = null;
      clearTimeout(startTimer);
      // Gewertet läuft die Wahl über den Server weiter
      if (v.draftSession?.mode === 'online' && !startsViaServer(v.ranked)) {
        markDraft(false);
        v.draftAborted = true;
        v.draftSession = null;
        v.screen = 'lobby';
      }
    };

    connNet.on('hello', (d) => {
      if (closed || !d || typeof d !== 'object') return;
      if (!replied) {
        replied = true;
        void sendHello();
      }
      if (d.v !== o.compat) {
        v.peerConnected = false;
        v.netErrorKey = 'versionMismatch';
        return;
      }
      if (!isToken(d.commit, 64) || !isToken(d.chal, 32) || (peerChal && d.chal !== peerChal)) return;
      const first = !peerChal;
      // Beide kamen als Gast über einen Link, den niemand erstellt hat (z. B. Gastgeber-Tab geschlossen): ohne Partie
      // wird der mit der kleineren Herausforderung Gastgeber, sonst warten beide ewig. Einen vorhandenen Gastgeber
      // verdrängt das nie, weil nur Gäste wechseln.
      if (!v.isHost && d.host === false && !v.game && !v.draftSession && !v.ranked && myChal < d.chal) {
        v.isHost = true;
        writeSession('s27:host:' + code, '1');
        void sendHello();
      }
      peerChal = d.chal;
      v.peerName = cleanName(d.name, '') || null;
      v.peerCommit = d.commit;
      if (v.netErrorKey === 'versionMismatch' || v.netErrorKey === 'roomBusy') v.netErrorKey = null;

      // Verbindung brach nach dem Aufdecken ab: Hat der Gastgeber die Partie begonnen, steigen wir ein.
      if (first && pendingGuest) {
        const pg = pendingGuest;
        pendingGuest = null;
        if (d.match === pg.id) {
          revealedUnstarted = false;
          begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
          seatShown = false;
          peerN = null;
        }
      }

      const g = v.game;
      if (g?.id && d.match === g.id) {
        // Über den Server begonnen: Unser Nachweis kann ihn vor seinem eigenen Beginn erreicht haben
        if (!v.peerConnected && ranked.rankedOn(g)) seatShown = false;
        sendResume(connNet);
      }
      // In einer Partie zählt nur der Sitz-Nachweis (`resume`). Laufende Partie ohne Nachweis: Zeitlimit aus onJoin.
      if (v.peerConnected || (g?.id && (d.match === g.id || !g.s.result))) return;
      v.peerConnected = true;
      v.peerGone = false;
      v.disconnectedAt = null;
      if (v.isHost && v.screen === 'lobby') sendLobbyCfg(connNet);
      turnAway(connNet);
    });

    connNet.on('watchers', (d) => {
      if (closed || v.isHost || !d || typeof d !== 'object') return;
      v.watchers = Number.isInteger(d.n) ? Math.max(0, Math.min(d.n, 999)) : 0;
    });

    connNet.on('lobby-cfg', (d) => {
      if (closed || v.isHost || !d || typeof d !== 'object') return;
      if (isGameFormat(d.format)) v.onlineFormat = d.format;
      if (isTimeControlId(d.tc)) v.onlineTc = d.tc;
      v.c960 = d.c960 === true;
    });

    connNet.on('resume', (d) => {
      const g = v.game;
      if (closed || v.peerConnected || !g?.id || !g.key || !d || d.match !== g.id) return;
      if (!checkSeatProof(g.key, myChal, v.isHost ? 'g' : 'h', d.proof)) return rejectPeer(connNet);
      clearTimeout(admitTimer);
      const viaLink = !!takeover;
      takeover = null;
      o.takeoverDone?.();
      v.peerConnected = true;
      v.peerGone = false;
      v.disconnectedAt = null;
      v.netErrorKey = null;
      peerN = Number.isInteger(d.n) && d.n >= 0 ? d.n : g.actions.length;
      const { awayAt, returnedAt, ...rest } = g;
      cameBack = returnedAt !== undefined ? { id: g.id, ply: Math.max(g.actions.length, peerN ?? 0) } : null;
      awayMs = awayAt === undefined ? 0 : Date.now() - awayAt;
      // Übergabe-Link: Wie lange er unterwegs war, weiß nur der Gegner sicher (die Geräteuhren können verschieden gehen).
      // Seine Restzeit zählt bei gleichem Stand, begrenzt auf den Abstand zwischen Link-Zeitstempel und eigener Uhr.
      // Der enthält deren Versatz: geht die eigene Uhr nach, bleibt etwas zu viel Restzeit; geht sie vor, ist die Grenze weiter.
      if (viaLink && v.clock?.running && peerN === g.actions.length && typeof d.ms === 'number' && Number.isFinite(d.ms)) {
        const late = clockRemaining(v.clock, v.clock.active, Date.now()) - Math.max(0, d.ms);
        v.clock = { ...v.clock, lastTick: v.clock.lastTick - Math.max(0, Math.min(late, awayMs)) };
      }
      v.game = rest;
      const shown = seatShown;
      sendResume(connNet);
      maybeCatchup(connNet);
      if (shown) sendOutcome(connNet);
      turnAway(connNet);
    });

    connNet.on('end', (d) => { void queue(() => onEnd(d)); });
    function onEnd(d: any) {
      const g = v.game;
      if (closed || !v.peerConnected || !g?.id || d?.match !== g.id) return;
      const result = parseResult(d.end);
      if (!result) return;
      const back = cameBack?.id === g.id && g.actions.length <= cameBack.ply;
      cameBack = null;
      // Aus seinem Sieg wurde hier Remis: Er muss es erfahren
      if (game.peerEnd(result, awayMs, back)) sendEnd(connNet);
    }

    // Gewertete Partie, Gerätewechsel: Wer mit dem beim Server gültigen Schlüssel unseres Gegners (oder unseres Sitzes) signiert,
    // ist dessen neues Gerät. Hat es die Partie noch nicht, bekommt es den Stand (`rrec`); hat es sie, löst es das alte ab.
    connNet.onAny('rtake', async (d, peerId) => {
      const g = v.game, r = v.ranked;
      if (closed || !r?.key || !g?.id || g.s.result || !ranked.rankedOn(g)) return;
      const who = await ranked.checkRTake(d);
      if (!who || closed || v.game !== g || !v.ranked?.key) return;
      const mine = who.seat === r.color;
      if (mine && who.key === v.ranked.key.pub) return; // Echo unseres eigenen Schlüssels
      if (!freshClaim(d.nonce, d.at, Date.now())) return;
      if (d.game !== g.id) {
        // Der Stand enthält den Partieschlüssel: nur an den Anfragenden, nicht an alle im Raum
        const rec = currentRecord(v);
        if (rec) connNet.sendTo(peerId, 'rrec', { match: r.id, rec, sigs: ranked.log(g).sigs(0, rec.actions) });
      } else claimSeat(connNet, peerId, mine);
    });

    connNet.onAny('rrec', async (d) => {
      const r = v.ranked;
      if (closed || !r?.key || !r.resuming || v.game || !d || d.match !== r.id) return;
      const rec = parseMatchRecord(d.rec);
      if (!rec || rec.state.result || rec.start.hostColor === undefined) return;
      if (seatColor(rec.start.hostColor, v.isHost) !== r.color) return;
      if (!(await ranked.rankedLog()?.trusted(rec, d.sigs)) || closed || v.game || !v.ranked?.resuming) return;
      const { state: _state, ...plain } = rec;
      writeJson(recKey(v.room, v.isHost), plain);
      v.ranked = { ...v.ranked, resuming: false, gameId: rec.id };
      o.reopen({ rtakeUntil: Date.now() + TAKEOVER_MS }); // liest den Stand wie nach einem Neuladen
    });

    // Übergabe: Wer den Sitz-Schlüssel kennt, löst das Gerät desselben Sitzes ab. Gleicher Sitz = wir sind das alte Gerät
    // (stumm schalten); anderer Sitz = der Gegner wechselt das Gerät (neuestes Gerät übernehmen).
    connNet.onAny('takeover', (d, peerId) => {
      const g = v.game;
      if (closed || !g?.id || !g.key || g.s.result || ranked.rankedOn(g)) return; // gewertet: nur `rtake` (Server-Schlüssel), nicht der Partieschlüssel des Gegners
      const seat = checkTakeover(g.key, g.id, d);
      if (!seat || !freshClaim(d.nonce, d.at, Date.now())) return;
      claimSeat(connNet, peerId, seat === (v.isHost ? 'h' : 'g'));
    });

    connNet.on('catchup', (d) => { void queue(() => onCatchup(d)); });
    async function onCatchup(d: any) {
      const g = v.game;
      if (closed || !v.peerConnected || !g?.id || !g.me || !d || d.match !== g.id || d.from !== g.actions.length) return;
      await takeOver(g, ranked.log(g), d.actions, d.sigs);
    }

    // Voller Raum: Beide Spieler melden das auch einem Dritten, mit dem sie nicht verbunden sind (turnAway)
    connNet.onAny('busy', () => {
      // Nicht beim Gerätewechsel (der Gegner hält noch kurz das alte Gerät) und nicht mit eigener Partie: Wer
      // zurückkehrt, hat seinen Sitz, und jeder im Raum könnte die Meldung schicken.
      if (closed || v.peerConnected || v.game?.id || takeover || v.ranked?.resuming) return;
      roomFull();
    });

    connNet.on('busy', () => {
      if (closed || v.game?.id) return;
      v.peerConnected = false;
      roomFull();
    });

    connNet.on('reveal-req', async (d) => {
      if (closed || startsViaServer(v.ranked) || v.isHost || !d || !isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b')) return;
      const refuse = (reason: string, key: NetErrorKey | null) => {
        if (key && v.netErrorKey !== 'versionMismatch') v.netErrorKey = key;
        connNet.send('reveal-err', { matchId: d.matchId, reason });
      };
      if (!v.peerConnected || !v.peerCommit) return refuse('missing-commit', 'missingHostCommit');
      if (v.game?.id && !v.game.s.result) return refuse('in-game', null);
      // Nach einem abgebrochenen Start nicht sofort wieder aufdecken: Der Gastgeber kennt das Loadout schon.
      if (revealedUnstarted) {
        revealedUnstarted = false;
        return refuse('reveal-pending', 'revealedAborted');
      }
      // Genau das Commitment aufdecken, das der Gastgeber beim Klick eingefroren hat.
      const mine = sent.find((c) => c.commit === d.expect);
      if (!mine) return refuse('commit-mismatch', 'startAborted');
      const hostCommit = v.peerCommit;
      const hostLo = sanitizeLoadout(d.loadout);
      const hostNonce = isToken(d.nonce, 32) ? d.nonce : '';
      const ok = hostNonce !== '' && (await verifyCommit(hostLo, hostNonce, hostCommit));
      if (closed || !v.peerConnected) return;
      if (!ok) return refuse('commit-mismatch', 'hostCommitMismatch');
      const fmt: 'free' | 'mirror' = d.format === 'mirror' ? 'mirror' : 'free';
      const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
      const myName = cleanName(v.name, v.tr.defaultPlayer);
      const { start, key } = matchStart({
        matchId: d.matchId, hostColor: d.hostColor === 'w' ? 'w' : 'b', mirror: fmt === 'mirror', c960: d.c960 === true,
        host: { name: cleanName(d.name, v.peerName ?? v.tr.defaultOpponent), loadout: hostLo, nonce: hostNonce },
        guest: { name: myName, loadout: mine.lo, nonce: mine.nonce },
      });
      pendingGuest = { id: d.matchId, start, key, format: fmt, tc };
      revealedUnstarted = true;
      v.netErrorKey = null;
      connNet.send('reveal-res', { matchId: d.matchId, name: myName, loadout: mine.lo, nonce: mine.nonce });
      // Aufgedeckte Nonce nie wiederverwenden, sonst wäre ein neues Loadout durchprobierbar.
      nonce = makeNonce();
      void sendHello();
    });

    connNet.on('reveal-res', async (d) => {
      const pm = pendingHost;
      if (closed || !v.isHost || !pm || !d || d.matchId !== pm.id) return;
      pendingHost = null;
      v.starting = false;
      clearTimeout(startTimer);
      const guestLo = sanitizeLoadout(d.loadout);
      const guestNonce = isToken(d.nonce, 32) ? d.nonce : '';
      // Gegen das beim Klick eingefrorene Commitment prüfen, nicht gegen ein später geschicktes.
      const ok = guestNonce !== '' && (await verifyCommit(guestLo, guestNonce, pm.guestCommit));
      if (closed || !v.peerConnected) return;
      if (!ok) {
        v.netErrorKey = 'peerCommitMismatch';
        connNet.send('reveal-err', { matchId: pm.id, reason: 'commit-mismatch' });
        return;
      }
      const { start, key } = matchStart({
        matchId: pm.id, hostColor: pm.hostColor, mirror: pm.format === 'mirror', c960: !!pm.c960,
        host: { name: pm.name, loadout: pm.mine.lo, nonce: pm.mine.nonce },
        guest: { name: cleanName(d.name, v.peerName ?? v.tr.defaultOpponent), loadout: guestLo, nonce: guestNonce },
      });
      connNet.send('start', { matchId: pm.id });
      v.netErrorKey = null;
      begin(start, pm.id, key, pm.format, pm.tc);
    });

    connNet.on('start', (d) => {
      const pg = pendingGuest;
      if (closed || v.isHost || !pg || !d || d.matchId !== pg.id) return;
      pendingGuest = null;
      revealedUnstarted = false;
      v.netErrorKey = null;
      begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
    });

    connNet.on('reveal-err', (d) => {
      if (closed || !d) return;
      if (pendingHost && d.matchId === pendingHost.id) {
        pendingHost = null;
        v.starting = false;
        clearTimeout(startTimer);
        v.netErrorKey = 'startUnconfirmed';
      }
      if (pendingGuest && d.matchId === pendingGuest.id) {
        pendingGuest = null;
        v.netErrorKey = 'revealedAborted';
      }
    });

    // Abwechselnd wählen (online)
    connNet.on('draft-start', (d) => {
      if (closed || startsViaServer(v.ranked) || v.isHost || !v.peerConnected || !d) return;
      if (v.game?.id && !v.game.s.result) return;
      if (!isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b') || !isToken(d.nonce, 32)) return;
      const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
      const myName = cleanName(v.name, v.tr.defaultPlayer);
      const hostName = cleanName(d.name, v.peerName ?? v.tr.defaultOpponent);
      const guestNonce = makeNonce();
      v.onlineFormat = 'draft';
      v.onlineTc = tc;
      v.draftSession = {
        mode: 'online', state: createDraft(), tc, matchId: d.matchId, hostColor: d.hostColor,
        hostName, guestName: myName, hostNonce: d.nonce, guestNonce, c960: d.c960 === true,
      };
      v.netErrorKey = null;
      markDraft(true);
      connNet.send('draft-ready', { matchId: d.matchId, name: myName, nonce: guestNonce });
      v.screen = 'draft';
    });

    connNet.on('draft-ready', (d) => {
      const ds = v.draftSession;
      if (closed || !v.isHost || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
      if (!isToken(d.nonce, 32)) return;
      const updated: DraftSession = { ...ds, guestName: cleanName(d.name, ds.guestName), guestNonce: d.nonce };
      v.draftSession = updated;
      finishDraft(updated);
    });

    const onDraftStep = (phase: 'ban' | 'pick') => (d: any) => {
      const ds = v.draftSession;
      if (closed || !v.peerConnected || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
      if (d.step !== ds.state.step) return;
      const move = { phase, slot: d.slot, kind: d.kind };
      const next = applyDraftMove(ds.state, other(seatColor(ds.hostColor, v.isHost)), move); // Zug des Gegners
      if (!next) return;
      const take = () => {
        const updated = { ...ds, state: next };
        v.draftSession = updated;
        finishDraft(updated);
      };
      if (!startsViaServer(v.ranked)) return take();
      // Gewertet nur mit gültiger Signatur; derselbe Schritt kann schon über den Server gekommen sein
      void queue(async () => {
        if (await ranked.rankedLog()?.draftForeign(ds.state.step, move, d.sig) && v.draftSession === ds) take();
      });
    };
    connNet.on('draft-ban', onDraftStep('ban'));
    connNet.on('draft-pick', onDraftStep('pick'));

    connNet.on('act', (d) => { void queue(() => onRemoteAct(d)); });
    async function onRemoteAct(d: any) {
      const g = v.game;
      if (closed || !v.peerConnected || !g?.id || !g.me) return;
      const res = validateRemoteAct(g.s, g.me, d?.a, d?.ply);
      // Gewertet: nur mit gültiger Signatur (ungewertet nimmt das Protokoll alles an)
      if (res.ok && (!(await ranked.log(g).foreign(g.s, res.action, d?.sig)) || v.game !== g)) return;
      // War die Zeit des Gegners hier schon um, endet die Partie auf Zeit und er bekommt die Flagge (match.ts)
      if (res.ok) game.remote(res.action, res.next, typeof d?.ms === 'number' ? d.ms : undefined);
    }

    connNet.on('flag', (d) => {
      const g = v.game;
      if (closed || !v.peerConnected || !g?.id || g.s.result || !v.clock || v.clock.tc === 'none') return;
      if (!d || d.match !== g.id || (d.c !== 'w' && d.c !== 'b')) return;
      game.remoteFlag(d.c); // nur innerhalb der P2P-Toleranz
    });

    // In der Reihe der Züge: ein Angebot gilt nur für den Halbzug, auf den es folgt
    connNet.on('draw-offer', (d) => { void queue(async () => { if (!closed && v.peerConnected) await peerDrawOffer(draw, d); }); });
    connNet.on('draw-reply', (d) => { void queue(async () => { if (!closed && v.peerConnected) await peerDrawReply(draw, d); }); });

    connNet.on('emote', (d) => {
      const g = v.game;
      if (closed || !v.peerConnected || v.emotesMuted || !g?.id || !g.me || !d || d.match !== g.id) return;
      if (!isValidEmoteId(d.id)) return;
      game.showReaction(other(g.me), d.id);
    });
  }

  return {
    ready,
    /** In der Reihe der Züge vom Gegner: Signaturprüfung ist asynchron, nichts darf sich überholen. */
    deliver(match: string, reply: Reply): Promise<void> {
      return queue(() => onDelivery(match, reply));
    },
    get closed() { return closed; },
    close,
    canSend,
    supersede,
    /** Gemessene Laufzeit zum Gegner (net.ts). */
    latency: () => net?.latency() ?? 0,
    hostStart,
    begin,
    finishDraft,
    hello: sendHello,
    /** Karten in der Lobby geändert: neue Nonce, damit das alte Commitment nicht wiederverwendbar ist. */
    renewNonce() { nonce = makeNonce(); },
    lobbyCfg() {
      if (v.screen !== 'lobby') return;
      keepCfg();
      if (open() && v.isHost && v.peerConnected) sendLobbyCfg(net!);
    },
    /** Alles, was Partie, Draft und Zuschauer an den Gegner senden. Wann gesendet werden darf, steht nur hier. */
    send: {
      /** Eigener Zug; nur, solange diese Partie noch läuft (das Signieren davor ist asynchron). */
      act(gameId: string, payload: object) { if (v.game?.id === gameId && canSend()) net?.send('act', payload); },
      flag(match: string, c: Color) { if (canSend()) net?.send('flag', { match, c }); },
      emote(match: string, id: string) { if (canSend()) net?.send('emote', { match, id }); },
      /** offerDraw prüft Verbindung und Sitz schon vor dem Signieren. */
      drawOffer(payload: object) { net?.send('draw-offer', payload); },
      drawReply(payload: object) { if (canSend()) net?.send('draw-reply', payload); },
      draftBan(payload: object) { net?.send('draft-ban', payload); },
      draftPick(payload: object) { net?.send('draft-pick', payload); },
      watchers(n: number) { if (open() && v.isHost && v.peerConnected) net!.send('watchers', { n }); },
    },
  };
}
