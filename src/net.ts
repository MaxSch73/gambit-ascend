import type { MessageAction, Room } from 'trystero';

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
  leave(): void;
}

const APP_ID = 'schach-2027';
const ROOM_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Nur reines JSON aufs Netz (Svelte-Zustand ist ein Proxy). */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

export async function connect(room: string): Promise<Net> {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('net') === 'local') {
    return local(room);
  }
  return p2p(room);
}

async function p2p(room: string): Promise<Net> {
  let r: Room;
  try {
    const { joinRoom } = await import('trystero');
    r = joinRoom({ appId: APP_ID }, room);
  } catch (err) {
    const dead: Net = {
      kind: 'p2p',
      send: () => {},
      on: () => {},
      onJoin: () => {},
      onLeave: () => {},
      get peerCount() { return 0; },
      get closed() { return true; },
      leave: () => {},
    };
    queueMicrotask(() => dead.onError?.(err));
    return dead;
  }

  let closed = false;
  let activePeer: string | null = null;
  const actions = new Map<string, MessageAction<any>>();
  const handlers = new Map<string, (d: any) => void>();
  const unsubs: (() => void)[] = [];

  const ensureAction = (type: string): MessageAction<any> => {
    let a = actions.get(type);
    if (!a) {
      a = r.makeAction<any>(type);
      actions.set(type, a);
      const unsub = a.onMessage((d, ctx) => {
        if (closed || !activePeer || ctx.peerId !== activePeer) return;
        handlers.get(type)?.(d);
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
    on(type, fn) {
      if (closed) return;
      handlers.set(type, fn);
      ensureAction(type);
    },
    onJoin: () => {},
    onLeave: () => {},
    get peerCount() { return activePeer ? 1 : 0; },
    get closed() { return closed; },
    leave() {
      if (closed) return;
      closed = true;
      activePeer = null;
      handlers.clear();
      actions.clear();
      for (const unsub of unsubs) {
        try { unsub(); } catch { /* ignore */ }
      }
      unsubs.length = 0;
      try { void r.leave().catch(() => {}); } catch { /* ignore */ }
    },
  };

  unsubs.push(
    r.onPeerJoin(({ peerId }) => {
      if (closed || activePeer !== null) return;
      activePeer = peerId;
      n.onJoin();
    }),
    r.onPeerLeave(({ peerId }) => {
      if (closed || peerId !== activePeer) return;
      activePeer = null;
      n.onLeave();
    }),
    r.onError((err) => {
      if (!closed) n.onError?.(err);
    }),
  );

  void r.ready.catch((err) => {
    if (!closed) n.onError?.(err);
  });

  return n;
}

function local(room: string): Net {
  const ch = new BroadcastChannel(APP_ID + ':' + room);
  const selfId = randomId();
  const handlers = new Map<string, (d: any) => void>();
  let closed = false;
  let activePeer: string | null = null;

  const post = (msg: Record<string, unknown>) => {
    if (closed) return;
    try { ch.postMessage(msg); } catch { /* channel already closed */ }
  };

  const onPageHide = () => {
    if (closed) return;
    try { ch.postMessage({ from: selfId, to: activePeer ?? undefined, type: '_leave' }); } catch { /* ignore */ }
  };

  const n: Net = {
    kind: 'local',
    send(type, data) {
      if (closed) return;
      post({ from: selfId, to: activePeer ?? undefined, type, data: plain(data) });
    },
    on(type, fn) {
      if (closed) return;
      handlers.set(type, fn);
    },
    onJoin: () => {},
    onLeave: () => {},
    get peerCount() { return activePeer ? 1 : 0; },
    get closed() { return closed; },
    leave() {
      if (closed) return;
      closed = true;
      const peer = activePeer;
      activePeer = null;
      handlers.clear();
      if (typeof removeEventListener === 'function') removeEventListener('pagehide', onPageHide);
      ch.onmessage = null;
      try { ch.postMessage({ from: selfId, to: peer ?? undefined, type: '_leave' }); } catch { /* ignore */ }
      try { ch.close(); } catch { /* ignore */ }
    },
  };

  ch.onmessage = ({ data: m }) => {
    if (closed || !m || typeof m !== 'object') return;
    const from = typeof m.from === 'string' ? m.from : null;
    if (!from || from === selfId) return;
    if (m.to !== undefined && m.to !== selfId) return;

    if (m.type === '_join') {
      if (activePeer === null) {
        activePeer = from;
        post({ from: selfId, to: from, type: '_here' });
        n.onJoin();
      } else if (activePeer === from) {
        post({ from: selfId, to: from, type: '_here' });
      }
      return;
    }
    if (m.type === '_here') {
      if (activePeer === null) {
        activePeer = from;
        n.onJoin();
      }
      return;
    }
    if (m.type === '_leave') {
      if (activePeer === from) {
        activePeer = null;
        n.onLeave();
      }
      return;
    }
    if (activePeer === from && typeof m.type === 'string') {
      handlers.get(m.type)?.(m.data);
    }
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
