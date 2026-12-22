import type { MessageAction, Room } from 'trystero';
import { fetchTurn, turnFallback, type IceServer } from './lib/turn.ts';

// Verbindung zum Gegner. Online: trystero (WebRTC, Vermittlung über öffentliche Nostr-Relays, kein eigener Server).
// Mit ?net=local: BroadcastChannel zwischen Tabs desselben Browsers, zum Entwickeln und Testen.

export interface Net {
  kind: 'p2p' | 'local';
  send(type: string, data: unknown): void;
  on(type: string, fn: (data: any) => void): void;
  onJoin: () => void;
  onLeave: () => void;
  onError?: (err: unknown) => void;
  readonly peerCount: number;
  readonly closed: boolean;
  /** Laufzeit zum aktiven Peer (Hin- und Rückweg) in ms: die kleinste der letzten Messungen; 0 = nichts gemessen. */
  latency(): number;
  /** Nachricht an alle Peers im Raum, nicht nur an den aktiven (Übernahme durch ein neues Gerät, siehe handover.ts). */
  sendAll(type: string, data: unknown): void;
  /** Nachricht nur an einen Peer (Antwort an den Absender einer `onAny`-Nachricht, z. B. Spielstand mit Schlüssel). */
  sendTo(peerId: string, type: string, data: unknown): void;
  /** Handler für Nachrichten von jedem Peer, auch von nicht aktiven; zweites Argument ist der Absender. Eingaben sind fremd. */
  onAny(type: string, fn: (data: any, peerId: string) => void): void;
  /** Wird aufgerufen, sobald irgendein Peer sichtbar wird (auch ohne aktiv zu werden). */
  onPeer?: () => void;
  /** Aktiven Peer wechseln: der bisherige wird gesperrt, `onJoin` läuft für den neuen. */
  switchTo(peerId: string): void;
  /** Sichtbare Peers außer dem aktiven. */
  others(): string[];
  /** Aktuellen Peer abweisen (bis zum Verlassen ignorieren) und zum nächsten wartenden wechseln. */
  skip(): void;
  leave(): void;
}

// Alter Projektname bleibt absichtlich: eine neue ID trennt Räume von älteren Builds.
const APP_ID = 'schach-2027';
const ROOM_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const PING_EVERY_MS = 10_000;
const PING_SAMPLES = 5;
// Ohne eigene Liste fragt trystero auch STUN-Server von Google. Wer hier etwas ändert, ändert auch die Datenschutztexte.
const P2P = { appId: APP_ID, rtcConfig: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] } };

/** Nur reines JSON aufs Netz (Svelte-Zustand ist ein Proxy). */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

/** Nur für Tests ersetzbar. */
export type P2PDeps = { joinRoom?: typeof import('trystero').joinRoom; turn?: () => Promise<IceServer[] | null>; relayWaitMs?: number };

export async function connect(room: string, deps: P2PDeps = {}): Promise<Net> {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('net') === 'local') {
    return local(room);
  }
  return p2p(room, deps);
}

async function p2p(room: string, deps: P2PDeps): Promise<Net> {
  let r: Room;
  let joinRoom: NonNullable<P2PDeps['joinRoom']>;
  try {
    joinRoom = deps.joinRoom ?? (await import('trystero')).joinRoom;
    r = joinRoom(P2P, room);
  } catch (err) {
    const dead: Net = {
      kind: 'p2p',
      send: () => {},
      on: () => {},
      onJoin: () => {},
      onLeave: () => {},
      get peerCount() { return 0; },
      get closed() { return true; },
      latency: () => 0,
      sendAll: () => {},
      sendTo: () => {},
      onAny: () => {},
      switchTo: () => {},
      others: () => [],
      skip: () => {},
      leave: () => {},
    };
    queueMicrotask(() => dead.onError?.(err));
    return dead;
  }

  let closed = false;
  let activePeer: string | null = null;
  // Alle verbundenen Peers; nur einer ist aktiv. Abgewiesene bleiben bis zum Verlassen gesperrt.
  const peers = new Set<string>();
  const blocked = new Set<string>();
  const actions = new Map<string, MessageAction<any>>();
  const handlers = new Map<string, (d: any) => void>();
  const anyHandlers = new Map<string, (d: any, peerId: string) => void>();
  const unsubs: (() => void)[] = [];

  // Laufzeit zum aktiven Peer: beim Wechsel sofort und danach selten messen (trystero ping, ohne eigene Nachricht)
  let samples: number[] = [];
  let pinger: ReturnType<typeof setInterval> | undefined;
  const setActive = (id: string | null) => {
    activePeer = id;
    clearInterval(pinger);
    samples = [];
    if (!id) return;
    // Fehler und ausbleibende Antworten ändern nichts
    const measure = () => void (async () => r.ping(id))().then((ms) => {
      if (activePeer === id && ms >= 0) samples = [...samples, ms].slice(-PING_SAMPLES);
    }).catch(() => {});
    measure();
    pinger = setInterval(measure, PING_EVERY_MS);
  };

  const ensureAction = (type: string): MessageAction<any> => {
    let a = actions.get(type);
    if (!a) {
      a = r.makeAction<any>(type);
      actions.set(type, a);
      const unsub = a.onMessage((d, ctx) => {
        if (closed) return;
        anyHandlers.get(type)?.(d, ctx.peerId);
        if (activePeer && ctx.peerId === activePeer) handlers.get(type)?.(d);
      });
      unsubs.push(unsub);
    }
    return a;
  };

  const n: Net = {
    kind: 'p2p',
    send(type, data) {
      if (closed || !activePeer) return;
      try {
        void ensureAction(type).send(plain(data), { target: activePeer }).catch((err) => {
          if (!closed) n.onError?.(err);
        });
      } catch (err) {
        if (!closed) n.onError?.(err);
      }
    },
    sendAll(type, data) {
      if (closed) return;
      try {
        void ensureAction(type).send(plain(data)).catch((err) => {
          if (!closed) n.onError?.(err);
        });
      } catch (err) {
        if (!closed) n.onError?.(err);
      }
    },
    sendTo(peerId, type, data) {
      if (closed) return;
      try {
        void ensureAction(type).send(plain(data), { target: peerId }).catch((err) => {
          if (!closed) n.onError?.(err);
        });
      } catch (err) {
        if (!closed) n.onError?.(err);
      }
    },
    on(type, fn) {
      if (closed) return;
      handlers.set(type, fn);
      ensureAction(type);
    },
    onAny(type, fn) {
      if (closed) return;
      anyHandlers.set(type, fn);
      ensureAction(type);
    },
    switchTo(id) {
      if (closed || id === activePeer || !peers.has(id)) return;
      if (activePeer) blocked.add(activePeer);
      setActive(id);
      n.onJoin();
    },
    onJoin: () => {},
    onLeave: () => {},
    get peerCount() { return activePeer ? 1 : 0; },
    get closed() { return closed; },
    latency: () => (samples.length ? Math.min(...samples) : 0),
    others: () => [...peers].filter((p) => p !== activePeer),
    skip() {
      if (closed || !activePeer) return;
      blocked.add(activePeer);
      setActive(null);
      queueMicrotask(promote);
    },
    leave() {
      if (closed) return;
      closed = true;
      fallback.stop();
      setActive(null);
      handlers.clear();
      anyHandlers.clear();
      actions.clear();
      for (const unsub of unsubs) {
        try { unsub(); } catch { /* ignore */ }
      }
      unsubs.length = 0;
      try { void r.leave().catch(() => {}); } catch { /* ignore */ }
    },
  };

  const promote = () => {
    if (closed || activePeer !== null) return;
    for (const p of peers) {
      if (blocked.has(p)) continue;
      setActive(p);
      n.onJoin();
      return;
    }
  };

  // Ereignisse und Aktionen an den Raum hängen: beim Beitritt und erneut nach dem Wechsel auf TURN
  const wire = () => {
    for (const type of new Set([...handlers.keys(), ...anyHandlers.keys()])) ensureAction(type);
    unsubs.push(
      r.onPeerJoin(({ peerId }) => {
        if (closed) return;
        peers.add(peerId);
        fallback.stop();
        n.onPeer?.();
        promote();
      }),
      r.onPeerLeave(({ peerId }) => {
        if (closed) return;
        peers.delete(peerId);
        blocked.delete(peerId);
        if (peerId !== activePeer) return;
        setActive(null);
        n.onLeave();
        promote();
      }),
      r.onError((err) => {
        if (!closed) fallback.error(err);
      }),
    );
    void r.ready.catch((err) => {
      if (!closed) n.onError?.(err);
    });
  };

  const fallback = turnFallback({
    request: deps.turn ?? fetchTurn,
    idle: () => !closed && peers.size === 0,
    report: (err) => n.onError?.(err),
    waitMs: deps.relayWaitMs,
    // Nur ein neuer Beitritt nimmt neue ICE-Server an: trystero baut seine Angebote beim Betreten.
    async rejoin(servers) {
      for (const unsub of unsubs.splice(0)) {
        try { unsub(); } catch { /* ignore */ }
      }
      await r.leave().catch(() => {});
      if (closed) return;
      // Erst jetzt: Ein Senden während des Verlassens bände die Aktion sonst wieder an den alten Raum
      actions.clear();
      r = joinRoom({ ...P2P, turnConfig: servers }, room);
      wire();
    },
  });

  wire();
  return n;
}

function local(room: string): Net {
  const ch = new BroadcastChannel(APP_ID + ':' + room);
  const selfId = randomId();
  const handlers = new Map<string, (d: any) => void>();
  const anyHandlers = new Map<string, (d: any, peerId: string) => void>();
  let closed = false;
  let activePeer: string | null = null;
  const peers = new Set<string>();
  const blocked = new Set<string>();

  const post = (msg: Record<string, unknown>) => {
    if (closed) return;
    try { ch.postMessage(msg); } catch { /* channel already closed */ }
  };

  // _leave geht an alle, damit auch wartende Tabs ihre Peer-Liste aufräumen.
  const onPageHide = () => {
    if (closed) return;
    try { ch.postMessage({ from: selfId, type: '_leave' }); } catch { /* ignore */ }
  };

  const pair = (id: string) => {
    activePeer = id;
    post({ from: selfId, to: id, type: '_here' });
    n.onJoin();
  };

  const promote = () => {
    if (closed || activePeer !== null) return;
    for (const p of peers) {
      if (!blocked.has(p)) return pair(p);
    }
  };

  const n: Net = {
    kind: 'local',
    send(type, data) {
      if (closed) return;
      post({ from: selfId, to: activePeer ?? undefined, type, data: plain(data) });
    },
    sendAll(type, data) {
      post({ from: selfId, type, data: plain(data) });
    },
    sendTo(peerId, type, data) {
      if (closed) return;
      post({ from: selfId, to: peerId, type, data: plain(data) });
    },
    on(type, fn) {
      if (closed) return;
      handlers.set(type, fn);
    },
    onAny(type, fn) {
      if (closed) return;
      anyHandlers.set(type, fn);
    },
    switchTo(id) {
      if (closed || id === activePeer || !peers.has(id)) return;
      if (activePeer) blocked.add(activePeer);
      pair(id);
    },
    onJoin: () => {},
    onLeave: () => {},
    get peerCount() { return activePeer ? 1 : 0; },
    get closed() { return closed; },
    latency: () => 0, // derselbe Browser
    others: () => [...peers].filter((p) => p !== activePeer),
    skip() {
      if (closed || !activePeer) return;
      blocked.add(activePeer);
      activePeer = null;
      queueMicrotask(promote);
    },
    leave() {
      if (closed) return;
      closed = true;
      activePeer = null;
      handlers.clear();
      anyHandlers.clear();
      if (typeof removeEventListener === 'function') removeEventListener('pagehide', onPageHide);
      ch.onmessage = null;
      try { ch.postMessage({ from: selfId, type: '_leave' }); } catch { /* ignore */ }
      try { ch.close(); } catch { /* ignore */ }
    },
  };

  ch.onmessage = ({ data: m }) => {
    if (closed || !m || typeof m !== 'object') return;
    const from = typeof m.from === 'string' ? m.from : null;
    if (!from || from === selfId) return;
    if (m.to !== undefined && m.to !== selfId) return;

    if (m.type === '_join') {
      peers.add(from);
      n.onPeer?.();
      if (activePeer === null && !blocked.has(from)) pair(from);
      else if (activePeer === from) post({ from: selfId, to: from, type: '_here' });
      return;
    }
    if (m.type === '_here') {
      peers.add(from);
      if (activePeer === null && !blocked.has(from)) {
        activePeer = from;
        n.onJoin();
      }
      return;
    }
    if (m.type === '_leave') {
      peers.delete(from);
      blocked.delete(from);
      if (activePeer === from) {
        activePeer = null;
        n.onLeave();
        promote();
      }
      return;
    }
    if (typeof m.type !== 'string') return;
    anyHandlers.get(m.type)?.(m.data, from);
    if (activePeer === from) handlers.get(m.type)?.(m.data);
  };

  if (typeof addEventListener === 'function') addEventListener('pagehide', onPageHide);
  post({ from: selfId, type: '_join' });
  return n;
}

/** Raum-Code aus Eingabe: nackter Code oder ganzer Einladungslink. */
export function parseRoom(input: string): string | null {
  if (typeof input !== 'string') return null;
  const text = input.trim();
  const match = /(?:^|[#&?])room=([^&#\s]+)/i.exec(text);
  const code = (match ? match[1] : text).replace(/\/+$/, '');
  return /^[a-z0-9]{4,12}$/i.test(code) ? code.toLowerCase() : null;
}

export function newRoomCode(): string {
  const out: string[] = [];
  const buf = new Uint8Array(12);
  const limit = Math.floor(256 / ROOM_CHARS.length) * ROOM_CHARS.length;
  while (out.length < 6) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < 6; i++) {
      if (buf[i] < limit) out.push(ROOM_CHARS[buf[i] % ROOM_CHARS.length]);
    }
  }
  return out.join('');
}

/** Zuschauer-Kanal: an alle senden, Anzahl der anderen Teilnehmer (für den Gastgeber = Zuschauer). */
export interface Cast {
  send(type: string, data: unknown): void;
  on(type: string, fn: (data: any) => void): void;
  /** Wird bei jeder Änderung der Teilnehmerzahl aufgerufen. */
  onCount: (n: number) => void;
  readonly count: number;
  leave(): void;
}

/** Eigener Raum `<code>-watch`, getrennt vom Spielraum: Zuschauer erreichen die Spieler nie direkt. */
export async function connectCast(room: string): Promise<Cast> {
  const id = room + '-watch';
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('net') === 'local') return localCast(id);
  let r: Room;
  try {
    const { joinRoom } = await import('trystero');
    r = joinRoom(P2P, id);
  } catch {
    return { send: () => {}, on: () => {}, onCount: () => {}, get count() { return 0; }, leave: () => {} };
  }
  let closed = false;
  const peers = new Set<string>();
  const actions = new Map<string, MessageAction<any>>();
  const handlers = new Map<string, (d: any) => void>();
  const act = (type: string) => {
    let a = actions.get(type);
    if (!a) {
      a = r.makeAction<any>(type);
      actions.set(type, a);
      a.onMessage((d) => { if (!closed) handlers.get(type)?.(d); });
    }
    return a;
  };
  const c: Cast = {
    send(type, data) { if (!closed && peers.size) void act(type).send(plain(data)).catch(() => {}); },
    on(type, fn) { handlers.set(type, fn); act(type); },
    onCount: () => {},
    get count() { return peers.size; },
    leave() { if (closed) return; closed = true; handlers.clear(); try { void r.leave().catch(() => {}); } catch { /* ignore */ } },
  };
  r.onPeerJoin(({ peerId }) => { if (closed) return; peers.add(peerId); c.onCount(peers.size); });
  r.onPeerLeave(({ peerId }) => { if (closed) return; peers.delete(peerId); c.onCount(peers.size); });
  return c;
}

/** BroadcastChannel-Variante für ?net=local; Anwesenheit über _hi/_bye, weil der Kanal keine Teilnehmer kennt. */
function localCast(id: string): Cast {
  const ch = new BroadcastChannel(APP_ID + ':' + id);
  const self = randomId();
  const peers = new Set<string>();
  const handlers = new Map<string, (d: any) => void>();
  let closed = false;
  const post = (m: Record<string, unknown>) => { if (!closed) try { ch.postMessage(m); } catch { /* ignore */ } };
  const bye = () => { try { ch.postMessage({ from: self, type: '_bye' }); } catch { /* ignore */ } };
  const c: Cast = {
    send(type, data) { post({ from: self, type, data: plain(data) }); },
    on(type, fn) { handlers.set(type, fn); },
    onCount: () => {},
    get count() { return peers.size; },
    leave() {
      if (closed) return;
      bye();
      closed = true;
      if (typeof removeEventListener === 'function') removeEventListener('pagehide', bye);
      try { ch.close(); } catch { /* ignore */ }
    },
  };
  ch.onmessage = ({ data: m }) => {
    if (closed || !m || typeof m !== 'object' || typeof m.from !== 'string' || m.from === self) return;
    if (m.type === '_hi' || m.type === '_here') {
      const fresh = !peers.has(m.from);
      peers.add(m.from);
      if (m.type === '_hi') post({ from: self, type: '_here' });
      if (fresh) c.onCount(peers.size);
      return;
    }
    if (m.type === '_bye') { if (peers.delete(m.from)) c.onCount(peers.size); return; }
    if (typeof m.type === 'string') handlers.get(m.type)?.(m.data);
  };
  if (typeof addEventListener === 'function') addEventListener('pagehide', bye);
  post({ from: self, type: '_hi' });
  return c;
}
