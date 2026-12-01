import type { MessageAction } from 'trystero';

// Verbindung zum Gegner. Online: trystero (WebRTC, Vermittlung über öffentliche Nostr-Relays, kein eigener Server).
// Mit ?net=local: BroadcastChannel zwischen Tabs desselben Browsers, zum Entwickeln und Testen.

export interface Net {
  kind: 'p2p' | 'local';
  send(type: string, data: unknown): void;
  on(type: string, fn: (data: any) => void): void;
  onJoin: () => void;
  onLeave: () => void;
  leave(): void;
}

const APP_ID = 'schach-2027';
/** Nur reines JSON aufs Netz (Svelte-Zustand ist ein Proxy). */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));

export async function connect(room: string): Promise<Net> {
  if (new URLSearchParams(location.search).get('net') === 'local') return local(room);
  const { joinRoom } = await import('trystero');
  const r = joinRoom({ appId: APP_ID }, room);
  const actions = new Map<string, MessageAction<any>>();
  const action = (type: string): MessageAction<any> => {
    let a = actions.get(type);
    if (!a) actions.set(type, (a = r.makeAction<any>(type)));
    return a;
  };
  const n: Net = {
    kind: 'p2p',
    send: (type, data) => void action(type).send(plain(data)).catch(() => {}),
    on: (type, fn) => void action(type).onMessage((d) => fn(d)),
    onJoin: () => {},
    onLeave: () => {},
    leave: () => void r.leave(),
  };
  r.onPeerJoin(() => n.onJoin());
  r.onPeerLeave(() => n.onLeave());
  return n;
}

function local(room: string): Net {
  const ch = new BroadcastChannel(APP_ID + ':' + room);
  const handlers = new Map<string, (d: any) => void>();
  const n: Net = {
    kind: 'local',
    send: (type, data) => ch.postMessage({ type, data: plain(data) }),
    on: (type, fn) => void handlers.set(type, fn),
    onJoin: () => {},
    onLeave: () => {},
    leave: () => { ch.postMessage({ type: '_leave' }); ch.close(); },
  };
  ch.onmessage = ({ data: m }) => {
    if (m.type === '_join') { ch.postMessage({ type: '_here' }); n.onJoin(); }
    else if (m.type === '_here') n.onJoin();
    else if (m.type === '_leave') n.onLeave();
    else handlers.get(m.type)?.(m.data);
  };
  addEventListener('pagehide', () => ch.postMessage({ type: '_leave' }));
  ch.postMessage({ type: '_join' });
  return n;
}

/** Raum-Code aus Eingabe: nackter Code oder ganzer Einladungslink. */
export function parseRoom(input: string): string | null {
  const text = input.trim();
  const code = /[#&?]room=([^&#\s]+)/.exec(text)?.[1] ?? text;
  return /^[a-z0-9]{4,12}$/i.test(code) ? code.toLowerCase() : null;
}
export const newRoomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
