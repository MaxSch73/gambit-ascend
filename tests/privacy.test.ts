// Verbindungsaufbau und Datenschutztext: node --no-warnings tests/privacy.test.ts
// trystero läuft echt, nur WebSocket und RTCPeerConnection sind Attrappen: so zählt, was wirklich kontaktiert würde.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connect } from '../src/net.ts';
import { until } from './wait.ts';

const relays = new Set<string>();
const iceServers = new Set<string>();
const never = new Promise<never>(() => {});

/** Relay, das jede eigene Anmeldung als die eines fremden Spielers zurückschickt: erst dann baut trystero eine Verbindung auf. */
class FakeSocket {
  static OPEN = 1;
  readyState = 1;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  subs = new Set<string>();
  constructor(url: string) {
    relays.add(new URL(url).hostname);
    setTimeout(() => this.onopen?.());
  }
  send(raw: string) {
    const [type, a] = JSON.parse(raw);
    if (type === 'REQ') { this.subs.add(a); return; }
    if (type !== 'EVENT') return;
    const content = JSON.parse(a.content);
    if (!content.peerId) return;
    // Eine kleinere und eine größere Kennung: eine von beiden muss das Angebot machen.
    for (const peerId of ['0'.repeat(20), 'z'.repeat(20)]) {
      const event = { ...a, content: JSON.stringify({ ...content, peerId }) };
      for (const id of this.subs) setTimeout(() => this.onmessage?.({ data: JSON.stringify(['EVENT', id, event]) }));
    }
  }
  close() {}
}
class FakePeer {
  iceGatheringState = 'new';
  connectionState = 'new';
  iceConnectionState = 'new';
  signalingState = 'stable';
  localDescription = null;
  constructor(cfg: { iceServers: { urls: string | string[] }[] }) {
    for (const s of cfg.iceServers) for (const u of [s.urls].flat()) iceServers.add(u);
  }
  createDataChannel() { return { addEventListener() {}, close() {} }; }
  createOffer() { return never; }
  setLocalDescription() { return never; }
  addEventListener() {}
  removeEventListener() {}
  close() {}
}
Object.assign(globalThis, { WebSocket: FakeSocket, RTCPeerConnection: FakePeer });

const net = await connect('abc234');
await until(() => relays.size && iceServers.size, 'Relay und STUN-Server angefragt');

assert.deepEqual([...iceServers], ['stun:stun.cloudflare.com:3478']);
console.log('ok Verbindungsaufbau fragt nur den STUN-Server von Cloudflare');

assert.ok(relays.size > 0);
for (const page of ['datenschutz.html', 'privacy.html']) {
  const text = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
  for (const host of relays) assert.ok(text.includes(host), page + ' nennt das Relay ' + host + ' nicht');
}
console.log('ok beide Datenschutztexte nennen jedes kontaktierte Relay');
for (const page of ['datenschutz.html', 'privacy.html']) {
  const text = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
  assert.ok(text.includes('turn.cloudflare.com'), page + ' nennt die Weiterleitung nicht');
}
console.log('ok beide Datenschutztexte nennen die Weiterleitung');
for (const page of ['datenschutz.html', 'privacy.html']) {
  assert.doesNotMatch(readFileSync(new URL('../' + page, import.meta.url), 'utf8'), /<p> /, page + ': Leerzeichen am Absatzanfang');
}
console.log('ok kein Absatz beginnt mit Leerzeichen');
net.leave();
process.exit(0);
