// Online-Ablauf: Lobby, Commit-Reveal-Handshake, Wiederaufnahme und alle Netz-Nachrichten.
// Eingaben vom Netz sind fremd und kommen nur über play(), sanitizeLoadout() und die Prüfer aus protocol.ts in den Zustand.
import type { RankedRecord } from '../core/ranked';
import type { NetErrorKey } from './i18n';
import { play, sanitizeLoadout, other, type Color } from '../core/chess';
import { decodeHandover, encodeHandover, HANDOVER_HASH_PREFIX, checkTakeover, makeReplayGuard, makeTakeover } from './handover';
import { applyCatchup, checkSeatProof, cleanName, commitLoadout, compatTag, deriveMatchKey, isToken, makeNonce, parseMatchRecord, seatProof, validateRemoteAct, verifyCommit, type MatchRecord, type MatchStart, type PlayerSide } from './protocol';
import { combineMirrorSeed, seed960, createDraft, draftBan, draftPick, draftProgress, rollMirrorLoadout, type GameFormat } from './modes';
import { clockAdvanceMove, clockRemaining, clockStop, isTimeControlId, P2P_CLOCK_TOLERANCE_MS, timeoutResult, type TimeControlId } from './clock';
import { isValidEmoteId } from './emotes';
import { readJson, readSession, readText, writeJson, writeSession } from './storage';
import { connect, type Net } from '../net';
import { type Sent, type PendingHost, type PendingGuest, type DraftSession, recKey, app } from './session.svelte';
import { resetMatchExtras, cancelBot, finishGame, showReaction, finishDraftIfDone, applyStart, begin } from './play.svelte';
import { rankedOn, checkRec, addRecs, sigFor, makeRTake, checkRTake, recordTrusted } from './ranked.svelte';
const COMPAT = compatTag(__RULES_HASH__);
const ADMIT_MS = 8000;

function isGameFormat(x: unknown): x is GameFormat {
  return x === 'mirror' || x === 'draft' || x === 'free';
}

// Ablauf: `hello` (Commitment, Herausforderung, Partie-ID) -> beim Start `reveal-req`/`reveal-res`/`start`.
// Im Spiegel-Match nutzen beide Nonces aus demselben Commit-Reveal-Handshake für `combineMirrorSeed`.
// Nach dem Wiederverbinden beweisen beide mit `resume` ihren Sitz und holen fehlende Züge per `catchup` nach.
// Wer in einer laufenden Partie seinen Sitz nicht beweist, wird abgewiesen (`busy`) und übersprungen.
let roomGen = 0;
let nonce = makeNonce();
let lastLoKey = '';
let helloSeq = 0;
let sent: Sent[] = []; // die letzten zwei verschickten Commitments
let pendingHost: PendingHost | null = null;
let pendingGuest: PendingGuest | null = null;
let revealedUnstarted = false; // Gast hat aufgedeckt, aber die Partie begann nicht
// Pro Verbindung (neu bei jedem Beitritt eines Peers)
let connSeq = 0;
let myChal = '';
let peerChal = '';
let replied = false;
// Auf diesem Gerät per Übergabe-Link geöffnet: beweist den Sitz per `takeover`, bis der Gegner uns übernommen hat.
let takeover: { key: string; id: string; seat: 'h' | 'g' } | null = null;
// Jede `takeover`/`rtake`-Nachricht gilt nur einmal und nur frisch (Wiederholung durch Mithörer)
const freshClaim = makeReplayGuard();
let takeoverUntil = 0;
const TAKEOVER_MS = 30_000;
// Gewertet, Gerätewechsel: bis dahin schickt das neue Gerät `rtake` (siehe ranked.svelte.ts)
let rtakeUntil = 0;

// ---------- Online (online-hardening 100% bewahrt) ----------
// Ablauf: `hello` (Commitment, Herausforderung, Partie-ID) -> beim Start `reveal-req`/`reveal-res`/`start`.
// Im Spiegel-Match nutzen beide Nonces aus demselben Commit-Reveal-Handshake für `combineMirrorSeed`.
// Nach dem Wiederverbinden beweisen beide mit `resume` ihren Sitz und holen fehlende Züge per `catchup` nach.
// Wer in einer laufenden Partie seinen Sitz nicht beweist, wird abgewiesen (`busy`) und übersprungen.

export async function sendHello() {
  const cur = app.net;
  if (!cur || cur.closed) return;
  const seq = ++helloSeq;
  const lo = sanitizeLoadout(app.loadout);
  const n = nonce;
  const commit = await commitLoadout(lo, n);
  if (app.net !== cur || cur.closed || seq !== helloSeq) return;
  if (sent.at(-1)?.commit !== commit) sent = [...sent.slice(-1), { lo, nonce: n, commit }];
  cur.send('hello', {
    v: COMPAT,
    name: cleanName(app.name, app.tr.defaultPlayer),
    commit,
    chal: myChal,
    match: app.game?.id ?? null,
  });
  if (app.isHost && app.screen === 'lobby') {
    cur.send('lobby-cfg', { format: app.onlineFormat, tc: app.onlineTc, c960: app.c960 });
  }
}

export function resetConn() {
  connSeq++;
  clearTimeout(app.admitTimer);
  myChal = makeNonce();
  peerChal = '';
  replied = false;
  app.seatShown = false;
  app.peerN = null;
  app.peerConnected = false;
  app.peerName = null;
  app.peerCommit = null;
}

export function sendResume(cur: Net) {
  const g = app.game;
  if (!g?.id || !g.key || !peerChal || app.seatShown) return;
  cur.send('resume', { match: g.id, n: g.actions.length, proof: seatProof(g.key, peerChal, app.isHost ? 'h' : 'g') });
  app.seatShown = true;
  maybeCatchup(cur);
}

/** Schickt dem Gegner die Aktionen, die ihm laut `resume` fehlen. */
export function maybeCatchup(cur: Net) {
  const g = app.game;
  if (!g?.id || !app.peerConnected || !app.seatShown || app.peerN === null || g.actions.length <= app.peerN) return;
  const from = app.peerN;
  const actions = g.actions.slice(from);
  cur.send('catchup', rankedOn(g)
    ? { match: g.id, from, actions, sigs: actions.map((a, i) => sigFor(from + i, a)) }
    : { match: g.id, from, actions });
  app.peerN = g.actions.length;
}

export function rejectPeer(cur: Net) {
  cur.send('busy', {});
  resetConn();
  app.peerGone = true;
  if (app.game?.id && !app.game.s.result && app.disconnectedAt === null) app.disconnectedAt = Date.now();
  if (app.netErrorKey !== 'versionMismatch') app.netErrorKey = 'intruder';
  cur.skip();
}

/** Raum per Link oder Code betreten. Ohne Tab-Merker zählt als Gastgeber, wer hier nur die Gastgeber-Partie gespeichert hat
 *  (Tab geschlossen und Link neu geöffnet). */
export function joinRoom(code: string) {
  const hostTab = readSession('s27:host:' + code) === '1';
  const hostRec = readText(recKey(code, true), '') !== '' && readText(recKey(code, false), '') === '';
  void openRoom(code, hostTab || hostRec);
}

export async function openRoom(code: string, host: boolean) {
  app.net?.leave();
  app.net = null;
  clearTimeout(app.startTimer);
  const gen = ++roomGen;
  pendingHost = null;
  pendingGuest = null;
  revealedUnstarted = false;
  app.draftSession = null;
  sent = [];
  nonce = makeNonce();
  lastLoKey = JSON.stringify(app.loadout);

  app.room = code;
  app.isHost = host;
  resetConn();
  app.peerGone = false;
  app.starting = false;
  app.netErrorKey = null;
  app.netKind = null;
  app.handedOver = false;
  app.game = null;
  resetMatchExtras('none');

  if (host) writeSession('s27:host:' + code, '1');
  if (location.hash !== '#room=' + code) history.pushState(null, '', '#room=' + code);
  app.screen = 'lobby';

  // Eigene gespeicherte Partie in diesem Raum fortsetzen (komplett über play() geprüft).
  const rec = readJson(recKey(code, host), null, parseMatchRecord);
  if (rec) {
    applyStart(rec.start, rec.state, rec.actions, rec.id, rec.key, rec.format, rec.tc);
    if (app.clock && rec.clock) {
      app.clock = {
        ...app.clock,
        ...rec.clock,
        running: rec.state.result ? false : rec.clock.running,
        flagged: null,
        stopped: !!rec.state.result,
      };
    }
    app.peerGone = true;
    if (!rec.state.result) app.disconnectedAt = Date.now();
  }

  const connNet = await connect(code);
  if (gen !== roomGen) {
    connNet.leave();
    return;
  }
  app.net = connNet;
  app.netKind = connNet.kind;

  const sendTakeover = () => {
    if (gen !== roomGen || !takeover || Date.now() > takeoverUntil || app.peerConnected) return;
    connNet.sendAll('takeover', makeTakeover(takeover.key, takeover.id, takeover.seat));
  };
  connNet.onPeer = sendTakeover;
  sendTakeover();

  // Gewertete Partie auf neuem Gerät: Sitz mit dem neuen Server-Schlüssel beweisen, bis die Partie läuft und der Gegner uns hat
  const rtakePump = async () => {
    if (gen !== roomGen || !(app.ranked?.resuming || (Date.now() < rtakeUntil && !app.peerConnected))) return;
    const m = await makeRTake();
    if (m && gen === roomGen) connNet.sendAll('rtake', m);
    setTimeout(rtakePump, 3000);
  };
  void rtakePump();

  connNet.onError = () => {
    if (gen !== roomGen) return;
    app.netErrorKey = 'connProblem';
  };

  connNet.onJoin = () => {
    if (gen !== roomGen) return;
    resetConn();
    app.netErrorKey = null;
    if (app.game?.id) {
      // Laufende oder beendete Partie: Neuer Peer muss sich rechtzeitig ausweisen.
      const seq = connSeq;
      app.admitTimer = setTimeout(() => {
        if (gen === roomGen && seq === connSeq && app.net === connNet && !app.peerConnected) rejectPeer(connNet);
      }, ADMIT_MS);
    } else {
      app.peerGone = false;
    }
    void sendHello();
  };

  connNet.onLeave = () => {
    if (gen !== roomGen) return;
    resetConn();
    app.peerGone = true;
    app.starting = false;
    pendingHost = null;
    clearTimeout(app.startTimer);
    if (app.game?.id && !app.game.s.result && app.disconnectedAt === null) app.disconnectedAt = Date.now();
    if (app.draftSession?.mode === 'online') {
      app.draftSession = null;
      app.screen = 'lobby';
    }
  };

  connNet.on('hello', (d) => {
    if (gen !== roomGen || !d || typeof d !== 'object') return;
    if (!replied) {
      replied = true;
      void sendHello();
    }
    if (d.v !== COMPAT) {
      app.peerConnected = false;
      app.netErrorKey = 'versionMismatch';
      return;
    }
    if (!isToken(d.commit, 64) || !isToken(d.chal, 32) || (peerChal && d.chal !== peerChal)) return;
    const first = !peerChal;
    peerChal = d.chal;
    app.peerName = cleanName(d.name, '') || null;
    app.peerCommit = d.commit;
    if (app.netErrorKey === 'versionMismatch') app.netErrorKey = null;

    // Verbindung brach nach dem Aufdecken ab: Hat der Gastgeber die Partie begonnen, steigen wir ein.
    if (first && pendingGuest) {
      const pg = pendingGuest;
      pendingGuest = null;
      if (d.match === pg.id) {
        revealedUnstarted = false;
        begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
        app.seatShown = false;
        app.peerN = null;
      }
    }

    const g = app.game;
    if (g?.id && d.match === g.id) sendResume(connNet);
    // In einer Partie zählt nur der Sitz-Nachweis (`resume`). Laufende Partie ohne Nachweis: Zeitlimit aus onJoin.
    if (app.peerConnected || (g?.id && (d.match === g.id || !g.s.result))) return;
    app.peerConnected = true;
    app.peerGone = false;
    app.disconnectedAt = null;
    if (app.isHost && app.screen === 'lobby') {
      connNet.send('lobby-cfg', { format: app.onlineFormat, tc: app.onlineTc, c960: app.c960 });
    }
  });

  connNet.on('watchers', (d) => {
    if (gen !== roomGen || app.isHost || !d || typeof d !== 'object') return;
    app.watchers = Number.isInteger(d.n) ? Math.max(0, Math.min(d.n, 999)) : 0;
  });

  connNet.on('lobby-cfg', (d) => {
    if (gen !== roomGen || app.isHost || !d || typeof d !== 'object') return;
    if (isGameFormat(d.format)) app.onlineFormat = d.format;
    if (isTimeControlId(d.tc)) app.onlineTc = d.tc;
    app.c960 = d.c960 === true;
  });

  connNet.on('resume', (d) => {
    const g = app.game;
    if (gen !== roomGen || app.peerConnected || !g?.id || !g.key || !d || d.match !== g.id) return;
    if (!checkSeatProof(g.key, myChal, app.isHost ? 'g' : 'h', d.proof)) return rejectPeer(connNet);
    clearTimeout(app.admitTimer);
    takeover = null;
    app.peerConnected = true;
    app.peerGone = false;
    app.disconnectedAt = null;
    app.netErrorKey = null;
    app.peerN = Number.isInteger(d.n) && d.n >= 0 ? d.n : g.actions.length;
    sendResume(connNet);
    maybeCatchup(connNet);
  });

  // Gewertete Partie, Gerätewechsel: Wer mit dem beim Server gültigen Schlüssel unseres Gegners (oder unseres Sitzes) signiert,
  // ist dessen neues Gerät. Hat es die Partie noch nicht, bekommt es den Stand (`rrec`); hat es sie, löst es das alte ab.
  connNet.onAny('rtake', async (d, peerId) => {
    const g = app.game, r = app.ranked;
    if (gen !== roomGen || !r?.key || !g?.id || g.s.result || !rankedOn(g)) return;
    const who = await checkRTake(d);
    if (!who || gen !== roomGen || app.game !== g || !app.ranked?.key) return;
    const mine = who.seat === r.color;
    if (mine && who.key === app.ranked.key.pub) return; // Echo unseres eigenen Schlüssels
    if (!freshClaim(d.nonce, d.at, Date.now())) return;
    if (d.game !== g.id) {
      // Der Stand enthält den Partieschlüssel: nur an den Anfragenden, nicht an alle im Raum
      const rec = currentRecord();
      if (rec) connNet.sendTo(peerId, 'rrec', { match: r.id, rec, sigs: rec.actions.map((a, i) => sigFor(i, a)) });
    } else claimSeat(connNet, peerId, mine);
  });

  connNet.onAny('rrec', async (d) => {
    const r = app.ranked;
    if (gen !== roomGen || !r?.key || !r.resuming || app.game || !d || d.match !== r.id) return;
    const rec = parseMatchRecord(d.rec);
    if (!rec || rec.state.result || rec.start.hostColor === undefined) return;
    if ((app.isHost ? rec.start.hostColor : other(rec.start.hostColor)) !== r.color) return;
    if (!(await recordTrusted(rec, d.sigs)) || gen !== roomGen || app.game || !app.ranked?.resuming) return;
    const { state: _state, ...plain } = rec;
    writeJson(recKey(app.room, app.isHost), plain);
    app.ranked = { ...app.ranked, resuming: false, gameId: rec.id };
    rtakeUntil = Date.now() + TAKEOVER_MS;
    void openRoom(app.room, app.isHost); // liest den Stand wie nach einem Neuladen
  });

  // Übergabe: Wer den Sitz-Schlüssel kennt, löst das Gerät desselben Sitzes ab. Gleicher Sitz = wir sind das alte Gerät
  // (stumm schalten); anderer Sitz = der Gegner wechselt das Gerät (neuestes Gerät übernehmen).
  connNet.onAny('takeover', (d, peerId) => {
    const g = app.game;
    if (gen !== roomGen || !g?.id || !g.key || g.s.result || rankedOn(g)) return; // gewertet: nur `rtake` (Server-Schlüssel), nicht der Partieschlüssel des Gegners
    const seat = checkTakeover(g.key, g.id, d);
    if (!seat || !freshClaim(d.nonce, d.at, Date.now())) return;
    claimSeat(connNet, peerId, seat === (app.isHost ? 'h' : 'g'));
  });

  connNet.on('catchup', (d) => { actQueue = actQueue.then(() => onCatchup(d)); });
  async function onCatchup(d: any) {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || !g?.id || !g.me || !d || d.match !== g.id || d.from !== g.actions.length) return;
    let raw: unknown = d.actions;
    if (rankedOn(g) && Array.isArray(raw)) {
      // Gewertet: nur der signierte Anfang zählt
      const all = applyCatchup(g.s, g.me, raw).actions;
      const recs: RankedRecord[] = [];
      let s = g.s;
      for (const [i, a] of all.entries()) {
        const rec: RankedRecord = { ply: s.ply, kind: 'act', by: a.t === 'resign' ? a.c : s.turn, action: a, sig: String(d.sigs?.[i] ?? '') };
        if (!(await checkRec(rec))) break;
        recs.push(rec);
        s = play(s, a) ?? s;
      }
      if (app.game !== g) return;
      addRecs(recs);
      raw = all.slice(0, recs.length);
    }
    const res = applyCatchup(g.s, g.me, raw);
    if (res.actions.length) {
      app.drawOffer = 'none';
      app.game = { ...g, s: res.state, actions: [...g.actions, ...res.actions] };
      if (app.clock && res.state.result) app.clock = clockStop(app.clock, Date.now());
    }
  }

  connNet.on('busy', () => {
    if (gen !== roomGen) return;
    app.peerConnected = false;
    if (app.netErrorKey !== 'versionMismatch') app.netErrorKey = 'roomBusy';
  });

  connNet.on('reveal-req', async (d) => {
    if (gen !== roomGen || app.isHost || !d || !isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b')) return;
    const refuse = (reason: string, key: NetErrorKey | null) => {
      if (key && app.netErrorKey !== 'versionMismatch') app.netErrorKey = key;
      connNet.send('reveal-err', { matchId: d.matchId, reason });
    };
    if (!app.peerConnected || !app.peerCommit) return refuse('missing-commit', 'missingHostCommit');
    if (app.game?.id && !app.game.s.result) return refuse('in-game', null);
    // Nach einem abgebrochenen Start nicht sofort wieder aufdecken: Der Gastgeber kennt das Loadout schon.
    if (revealedUnstarted) {
      revealedUnstarted = false;
      return refuse('reveal-pending', 'revealedAborted');
    }
    // Genau das Commitment aufdecken, das der Gastgeber beim Klick eingefroren hat.
    const mine = sent.find((c) => c.commit === d.expect);
    if (!mine) return refuse('commit-mismatch', 'startAborted');
    const hostCommit = app.peerCommit;
    const hostLo = sanitizeLoadout(d.loadout);
    const hostNonce = isToken(d.nonce, 32) ? d.nonce : '';
    const ok = hostNonce !== '' && (await verifyCommit(hostLo, hostNonce, hostCommit));
    if (gen !== roomGen || !app.peerConnected) return;
    if (!ok) return refuse('commit-mismatch', 'hostCommitMismatch');
    const fmt: 'free' | 'mirror' = d.format === 'mirror' ? 'mirror' : 'free';
    const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
    const myName = cleanName(app.name, app.tr.defaultPlayer);
    const finalHostLo = fmt === 'mirror' ? rollMirrorLoadout(combineMirrorSeed(hostNonce, mine.nonce)) : hostLo;
    const finalGuestLo = fmt === 'mirror' ? finalHostLo : mine.lo;
    const hostSide: PlayerSide = { name: cleanName(d.name, app.peerName ?? app.tr.defaultOpponent), loadout: finalHostLo };
    const guestSide: PlayerSide = { name: myName, loadout: finalGuestLo };
    const start: MatchStart =
      d.hostColor === 'w'
        ? { w: hostSide, b: guestSide, hostColor: 'w' }
        : { w: guestSide, b: hostSide, hostColor: 'b' };
    if (d.c960 === true) start.p960 = seed960(hostNonce, mine.nonce);
    pendingGuest = { id: d.matchId, start, key: deriveMatchKey(d.matchId, hostNonce, mine.nonce), format: fmt, tc };
    revealedUnstarted = true;
    app.netErrorKey = null;
    connNet.send('reveal-res', { matchId: d.matchId, name: myName, loadout: mine.lo, nonce: mine.nonce });
    // Aufgedeckte Nonce nie wiederverwenden, sonst wäre ein neues Loadout durchprobierbar.
    nonce = makeNonce();
    void sendHello();
  });

  connNet.on('reveal-res', async (d) => {
    const pm = pendingHost;
    if (gen !== roomGen || !app.isHost || !pm || !d || d.matchId !== pm.id) return;
    pendingHost = null;
    app.starting = false;
    clearTimeout(app.startTimer);
    const guestLo = sanitizeLoadout(d.loadout);
    const guestNonce = isToken(d.nonce, 32) ? d.nonce : '';
    // Gegen das beim Klick eingefrorene Commitment prüfen, nicht gegen ein später geschicktes.
    const ok = guestNonce !== '' && (await verifyCommit(guestLo, guestNonce, pm.guestCommit));
    if (gen !== roomGen || !app.peerConnected) return;
    if (!ok) {
      app.netErrorKey = 'peerCommitMismatch';
      connNet.send('reveal-err', { matchId: pm.id, reason: 'commit-mismatch' });
      return;
    }
    const finalHostLo = pm.format === 'mirror' ? rollMirrorLoadout(combineMirrorSeed(pm.mine.nonce, guestNonce)) : pm.mine.lo;
    const finalGuestLo = pm.format === 'mirror' ? finalHostLo : guestLo;
    const hostSide: PlayerSide = { name: pm.name, loadout: finalHostLo };
    const guestSide: PlayerSide = { name: cleanName(d.name, app.peerName ?? app.tr.defaultOpponent), loadout: finalGuestLo };
    const start: MatchStart =
      pm.hostColor === 'w'
        ? { w: hostSide, b: guestSide, hostColor: 'w' }
        : { w: guestSide, b: hostSide, hostColor: 'b' };
    if (pm.c960) start.p960 = seed960(pm.mine.nonce, guestNonce);
    connNet.send('start', { matchId: pm.id });
    app.netErrorKey = null;
    begin(start, pm.id, deriveMatchKey(pm.id, pm.mine.nonce, guestNonce), pm.format, pm.tc);
  });

  connNet.on('start', (d) => {
    const pg = pendingGuest;
    if (gen !== roomGen || app.isHost || !pg || !d || d.matchId !== pg.id) return;
    pendingGuest = null;
    revealedUnstarted = false;
    app.netErrorKey = null;
    begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
  });

  connNet.on('reveal-err', (d) => {
    if (gen !== roomGen || !d) return;
    if (pendingHost && d.matchId === pendingHost.id) {
      pendingHost = null;
      app.starting = false;
      clearTimeout(app.startTimer);
      app.netErrorKey = 'startUnconfirmed';
    }
    if (pendingGuest && d.matchId === pendingGuest.id) {
      pendingGuest = null;
      app.netErrorKey = 'revealedAborted';
    }
  });

  // Online Offener Draft
  connNet.on('draft-start', (d) => {
    if (gen !== roomGen || app.isHost || !app.peerConnected || !d) return;
    if (app.game?.id && !app.game.s.result) return;
    if (!isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b') || !isToken(d.nonce, 32)) return;
    const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
    const myName = cleanName(app.name, app.tr.defaultPlayer);
    const hostName = cleanName(d.name, app.peerName ?? app.tr.defaultOpponent);
    const guestNonce = makeNonce();
    app.onlineFormat = 'draft';
    app.onlineTc = tc;
    app.draftSession = {
      mode: 'online',
      state: createDraft(),
      tc,
      matchId: d.matchId,
      hostColor: d.hostColor,
      hostName,
      guestName: myName,
      hostNonce: d.nonce,
      guestNonce,
      c960: d.c960 === true,
    };
    app.netErrorKey = null;
    connNet.send('draft-ready', { matchId: d.matchId, name: myName, nonce: guestNonce });
    app.screen = 'draft';
  });

  connNet.on('draft-ready', (d) => {
    const ds = app.draftSession;
    if (gen !== roomGen || !app.isHost || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
    if (!isToken(d.nonce, 32)) return;
    const updated: DraftSession = {
      ...ds,
      guestName: cleanName(d.name, ds.guestName),
      guestNonce: d.nonce,
    };
    app.draftSession = updated;
    finishDraftIfDone(updated);
  });

  connNet.on('draft-ban', (d) => {
    const ds = app.draftSession;
    if (gen !== roomGen || !app.peerConnected || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
    if (d.step !== ds.state.step) return;
    const prog = draftProgress(ds.state);
    const oppColor = app.isHost ? other(ds.hostColor) : ds.hostColor;
    if (prog.phase !== 'ban' || prog.actor !== oppColor) return;
    const next = draftBan(ds.state, d.slot, d.kind);
    if (!next) return;
    const updated = { ...ds, state: next };
    app.draftSession = updated;
    finishDraftIfDone(updated);
  });

  connNet.on('draft-pick', (d) => {
    const ds = app.draftSession;
    if (gen !== roomGen || !app.peerConnected || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
    if (d.step !== ds.state.step) return;
    const prog = draftProgress(ds.state);
    const oppColor = app.isHost ? other(ds.hostColor) : ds.hostColor;
    if (prog.phase !== 'pick' || prog.actor !== oppColor) return;
    const next = draftPick(ds.state, d.slot, d.kind ?? null);
    if (!next) return;
    const updated = { ...ds, state: next };
    app.draftSession = updated;
    finishDraftIfDone(updated);
  });

  // Nacheinander abarbeiten: Signaturprüfung ist asynchron, ein Zug darf den nächsten nicht überholen
  let actQueue = Promise.resolve();
  connNet.on('act', (d) => { actQueue = actQueue.then(() => onRemoteAct(d)); });
  async function onRemoteAct(d: any) {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || !g?.id || !g.me) return;
    const res = validateRemoteAct(g.s, g.me, d?.a, d?.ply);
    if (res.ok && rankedOn(g)) {
      const rec: RankedRecord = {
        ply: g.s.ply, kind: 'act', by: res.action.t === 'resign' ? res.action.c : g.s.turn, action: res.action,
        sig: typeof d?.sig === 'string' ? d.sig : '',
      };
      if (!(await checkRec(rec)) || app.game !== g) return;
      addRecs([rec]);
    }
    if (res.ok) {
      app.drawOffer = 'none';
      const now = Date.now();
      if (app.clock && app.clock.tc !== 'none') {
        const adv =
          res.action.t === 'resign'
            ? clockStop(app.clock, now)
            : clockAdvanceMove(app.clock, other(g.me), now, typeof d?.ms === 'number' ? d.ms : undefined);
        app.clock = res.next.result ? clockStop(adv, now) : adv;
      }
      app.game = { ...g, s: res.next, actions: [...g.actions, res.action] };
    }
  }

  connNet.on('flag', (d) => {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || !g?.id || g.s.result || !app.clock || app.clock.tc === 'none') return;
    if (!d || d.match !== g.id || (d.c !== 'w' && d.c !== 'b')) return;
    const now = Date.now();
    // Nur akzeptieren, wenn die Uhr auch lokal innerhalb der P2P-Toleranz abgelaufen ist.
    if (clockRemaining(app.clock, d.c, now) <= P2P_CLOCK_TOLERANCE_MS) {
      app.clock = clockStop({ ...app.clock, flagged: d.c, ms: { ...app.clock.ms, [d.c]: 0 } }, now);
      finishGame(timeoutResult(g.s, d.c));
    }
  });

  /** Gewertet: Remis-Signatur des Gegners für den aktuellen Halbzug prüfen und aufheben. */
  async function oppDrawOk(g: NonNullable<typeof app.game>, sig: unknown): Promise<boolean> {
    if (!rankedOn(g) || !g.me) return true;
    const rec: RankedRecord = { ply: g.s.ply, kind: 'draw', by: other(g.me), sig: typeof sig === 'string' ? sig : '' };
    if (!(await checkRec(rec)) || app.game !== g) return false;
    addRecs([rec]);
    return true;
  }

  connNet.on('draw-offer', async (d) => {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || !g?.id || g.s.result || !d || d.match !== g.id) return;
    if (!(await oppDrawOk(g, d.sig))) return;
    if (app.drawOffer === 'none') app.drawOffer = 'incoming';
  });

  connNet.on('draw-reply', async (d) => {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || !g?.id || g.s.result || !d || d.match !== g.id) return;
    if (app.drawOffer !== 'outgoing') return;
    if (d.accept === true && !(await oppDrawOk(g, d.sig))) return;
    app.drawOffer = 'none';
    if (d.accept === true) finishGame({ winner: null, reason: 'agreement' });
  });

  connNet.on('emote', (d) => {
    const g = app.game;
    if (gen !== roomGen || !app.peerConnected || app.emotesMuted || !g?.id || !g.me || !d || d.match !== g.id) return;
    if (!isValidEmoteId(d.id)) return;
    showReaction(other(g.me), d.id);
  });
}

/** Bewiesener Sitzanspruch eines Peers: eigener Sitz = wir sind das alte Gerät (stumm schalten), sonst wechselt der Gegner das Gerät. */
function claimSeat(cur: Net, peerId: string, mine: boolean) {
  if (mine) supersede(cur);
  else cur.switchTo(peerId);
}

/** Dieses Gerät wurde abgelöst: Verbindung schließen, nichts mehr senden, Hinweis zeigen. */
function supersede(cur: Net) {
  roomGen++;
  clearTimeout(app.admitTimer);
  clearTimeout(app.startTimer);
  cur.leave();
  app.net = null;
  app.handedOver = true;
  app.netErrorKey = 'handedOver';
  if (app.ranked) app.ranked = { ...app.ranked, key: undefined }; // gewertet: nichts mehr signieren oder einreichen
  app.peerConnected = false;
  app.drawOffer = 'none';
  app.disconnectedAt = null;
  if (app.clock) app.clock = clockStop(app.clock, Date.now());
}

const currentRecord = (): MatchRecord | null => {
  const g = app.game;
  if (!g?.id || !g.key || !g.start || !app.room) return null;
  const c = app.clock;
  return {
    id: g.id, key: g.key, start: g.start, actions: g.actions, at: Date.now(), end: g.s.result, format: g.format, tc: g.tc,
    ...(c ? { clock: { ms: c.ms, active: c.active, lastTick: c.lastTick, running: c.running } } : {}),
  };
};

/** Übergabe-Link der laufenden Online-Partie; nur ohne Konto (nicht gewertet) und solange die Partie läuft. */
export function createHandoverLink(): string | null {
  const g = app.game;
  const rec = currentRecord();
  if (!rec || !g || g.s.result || rankedOn(g) || app.handedOver) return null;
  return location.origin + location.pathname + location.search + HANDOVER_HASH_PREFIX + encodeHandover(rec, app.room, app.isHost, Date.now());
}

/** Übergabe-Link öffnen: Stand komplett über play() prüfen, lokal speichern, dann mit dem Sitznachweis dem Raum beitreten. */
export function acceptHandover(hash: string): boolean {
  const res = decodeHandover(hash, Date.now());
  if (!res.ok) {
    app.handoverError = ({ invalid: 'handoverInvalid', version: 'handoverVersion', stale: 'handoverStale', ended: 'handoverEnded' } as const)[res.error];
    history.replaceState(null, '', location.pathname + location.search);
    return false;
  }
  app.handoverError = null;
  const { room, host, rec } = res;
  // Ein längerer eigener Stand auf diesem Gerät geht vor (Link geöffnet, obwohl hier schon weitergespielt wurde)
  const own = readJson(recKey(room, host), null, parseMatchRecord);
  if (!(own && own.id === rec.id && own.actions.length >= rec.actions.length)) {
    const { state: _state, ...plain } = rec;
    writeJson(recKey(room, host), plain);
  }
  if (host) writeSession('s27:host:' + room, '1');
  takeover = { key: rec.key, id: rec.id, seat: host ? 'h' : 'g' };
  takeoverUntil = Date.now() + TAKEOVER_MS;
  history.replaceState(null, '', location.pathname + location.search + '#room=' + room);
  joinRoom(room);
  return true;
}

export function hostStart(hostColor: Color) {
  if (!app.isHost || !app.peerConnected || app.peerGone || app.starting || !app.net || app.ranked?.resuming) return;
  if (app.game?.id && !app.game.s.result) return;
  if (app.onlineFormat === 'draft') {
    const matchId = makeNonce();
    const hostNonce = makeNonce();
    const myName = cleanName(app.name, app.tr.defaultPlayer);
    app.draftSession = {
      mode: 'online',
      state: createDraft(),
      tc: app.onlineTc,
      matchId,
      hostColor,
      hostName: myName,
      guestName: app.peerName ?? app.tr.defaultOpponent,
      hostNonce,
      guestNonce: '',
      c960: app.c960,
    };
    app.netErrorKey = null;
    app.net.send('draft-start', { matchId, hostColor, tc: app.onlineTc, name: myName, nonce: hostNonce, c960: app.c960 });
    app.screen = 'draft';
    return;
  }

  const mine = sent.at(-1);
  if (!app.peerCommit || !mine) return;
  const matchId = makeNonce();
  const myName = cleanName(app.name, app.tr.defaultPlayer);
  const fmt: 'free' | 'mirror' = app.onlineFormat === 'mirror' ? 'mirror' : 'free';
  // Commitment des Gasts jetzt einfrieren: Ein später geschicktes (Konter-Loadout) zählt nicht.
  pendingHost = { id: matchId, hostColor, name: myName, mine, guestCommit: app.peerCommit, format: fmt, tc: app.onlineTc, c960: app.c960 };
  app.starting = true;
  app.netErrorKey = null;
  clearTimeout(app.startTimer);
  app.startTimer = setTimeout(() => {
    // Knöpfe wieder freigeben; eine späte, gültige Antwort startet die Partie trotzdem.
    if (pendingHost?.id === matchId) {
      app.starting = false;
      app.netErrorKey = 'startTimeout';
    }
  }, 5000);
  app.net.send('reveal-req', {
    matchId,
    hostColor,
    name: myName,
    loadout: mine.lo,
    nonce: mine.nonce,
    expect: app.peerCommit,
    format: fmt,
    tc: app.onlineTc,
    c960: app.c960,
  });
  nonce = makeNonce();
  void sendHello();
}

export function leave() {
  roomGen++;
  takeover = null;
  app.handedOver = false;
  cancelBot();
  clearTimeout(app.startTimer);
  clearTimeout(app.botDraftTimer);
  app.net?.leave();
  app.net = null;
  app.netKind = null;
  app.game = null;
  app.draftSession = null;
  resetConn();
  resetMatchExtras('none');
  app.peerGone = false;
  app.starting = false;
  pendingHost = null;
  pendingGuest = null;
  revealedUnstarted = false;
  sent = [];
  app.netErrorKey = null;
  app.room = '';
  app.watchers = 0;
  app.ranked = null;
  history.replaceState(null, '', location.pathname + location.search);
  app.screen = 'home';
}

export async function copy() {
  clearTimeout(app.copyTimer);
  try {
    await navigator.clipboard.writeText(app.link);
    app.copyState = 'copied';
  } catch {
    app.linkEl?.focus();
    app.linkEl?.select();
    app.copyState = 'selected';
  }
  app.copyTimer = setTimeout(() => (app.copyState = null), 1800);
}

export function share() {
  navigator.share?.({ title: app.tr.title, text: app.tr.shareText, url: app.link }).catch(() => {});
}

/** Effekte des Online-Ablaufs: Partie speichern, Lobby-Abgleich. Einmal aus App.svelte aufrufen. */
export function initOnlineEffects() {
  // Online-Partie nach jeder Aktion speichern, damit Neuladen oder Tab-Schließen sie nicht beendet.
  $effect(() => {
    const rec = currentRecord();
    // Abgelöst: der Stand gehört jetzt dem anderen Gerät
    if (!rec || app.handedOver) return;
    writeJson(recKey(app.room, app.isHost), rec);
  });

  // Gegner bekommt Commitment-Updates in der Lobby (nie das Klartext-Loadout!)
  $effect(() => {
    const loKey = JSON.stringify(app.loadout);
    const nm = app.name;
    if (app.screen === 'lobby' && app.net && !app.net.closed) {
      if (loKey !== lastLoKey) {
        lastLoKey = loKey;
        nonce = makeNonce();
      }
      void nm;
      void sendHello();
    }
  });


  // Gastgeber synchronisiert Format & Bedenkzeit in der Lobby
  $effect(() => {
    const fmt = app.onlineFormat;
    const tc = app.onlineTc;
    const c960 = app.c960;
    if (app.screen === 'lobby' && app.isHost && app.peerConnected && app.net && !app.net.closed) {
      app.net.send('lobby-cfg', { format: fmt, tc, c960 });
    }
  });
}
