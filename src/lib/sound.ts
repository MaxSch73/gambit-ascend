// Klänge per Web Audio, ohne Dateien. Alles kurz und trocken; stumm, wenn prefs.sound aus ist.
import { prefs } from './prefs.svelte';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (!prefs.sound) return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    // Weißes Rauschen, 0,2 s, einmal erzeugt; fester Startwert, damit jeder Klick gleich klingt.
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
    const d = noise.getChannelData(0);
    let x = 12345;
    for (let i = 0; i < d.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = (x / 0x3fffffff) - 1; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Beim ersten Tippen/Klicken aufrufen: Browser erlauben Audio erst nach einer Geste. */
export function unlockAudio() { audio(); }

function env(a: AudioContext, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(a.destination);
  return g;
}
/** Holzklick: gefiltertes Rauschen. */
function knock(a: AudioContext, t: number, freq: number, q: number, peak: number, decay: number) {
  const src = a.createBufferSource();
  src.buffer = noise;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  src.connect(bp).connect(env(a, t, peak, 0.002, decay));
  src.start(t); src.stop(t + decay + 0.02);
}
function tone(a: AudioContext, t: number, freq: number, peak: number, decay: number, type: OscillatorType = 'sine', to?: number) {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + decay);
  o.connect(env(a, t, peak, 0.004, decay));
  o.start(t); o.stop(t + decay + 0.05);
}

export type Sfx = 'move' | 'capture' | 'check' | 'evo' | 'hero' | 'champ' | 'end';
export function play(kind: Sfx, delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005 + delay;
  switch (kind) {
    case 'move':
      knock(a, t, 1900, 5, 0.55, 0.035);
      tone(a, t, 210, 0.12, 0.04, 'sine', 140);
      break;
    case 'capture':
      knock(a, t, 1300, 3, 0.8, 0.05);
      tone(a, t, 160, 0.35, 0.11, 'sine', 70);
      break;
    case 'check':
      tone(a, t, 880, 0.12, 0.08, 'triangle');
      tone(a, t + 0.1, 660, 0.12, 0.12, 'triangle');
      break;
    case 'evo':
      [523.25, 659.25, 783.99].forEach((f, i) => tone(a, t + i * 0.06, f, 0.08, 0.22));
      break;
    case 'hero':
      tone(a, t, 1180, 0.09, 0.3, 'sine', 1580);
      tone(a, t + 0.02, 1770, 0.04, 0.22);
      break;
    case 'champ':
      [196, 294, 392].forEach((f) => tone(a, t, f, 0.08, 0.55, 'triangle'));
      break;
    case 'end':
      tone(a, t, 392, 0.1, 0.25, 'triangle');
      tone(a, t + 0.16, 523.25, 0.1, 0.4, 'triangle');
      break;
  }
}
