// Klänge per Web Audio, ohne Dateien. Warm, trocken und akustisch; stumm, wenn prefs.sound aus ist.
import { prefs } from './prefs.svelte';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let step = 0;

// Deterministische ±3%-Tonhöhenvariation, damit aufeinanderfolgende Züge wie echtes Holz klingen.
const PITCH_CYCLE = [1.0, 0.978, 1.024, 0.99, 1.016, 0.972, 1.028];
const nextPitch = () => PITCH_CYCLE[step++ % PITCH_CYCLE.length];

function audio(): AudioContext | null {
  if (!prefs.sound || typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
      noise = makeNoise(ctx);
    } catch {
      return null;
    }
  }
  return ctx;
}

/** Weißes Rauschen, 0,2 s, einmal erzeugt; fester Startwert für reproduzierbare Klangfarbe. */
function makeNoise(a: BaseAudioContext): AudioBuffer {
  const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.2), a.sampleRate);
  const d = b.getChannelData(0);
  let x = 12345;
  for (let i = 0; i < d.length; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (x / 0x3fffffff) - 1;
  }
  return b;
}

/** Beim ersten Tippen/Klicken aufrufen: Browser erlauben Audio erst nach einer Geste. */
export function unlockAudio() {
  const a = audio();
  if (a && a.state === 'suspended') void a.resume().catch(() => {});
}

// Ausgang des gerade geplanten Klangs (Pegel je Klang, siehe LEVEL)
let bus: AudioNode | null = null;

function env(a: BaseAudioContext, t: number, peak: number, attack: number, decay: number, dst?: AudioNode): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dst ?? bus ?? a.destination);
  return g;
}

/** Holzklick: gefiltertes Rauschen als Aufsetzgeräusch. */
function knock(a: BaseAudioContext, t: number, freq: number, q: number, peak: number, decay: number) {
  if (!noise) return;
  const src = a.createBufferSource();
  src.buffer = noise;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq, t);
  bp.Q.setValueAtTime(q, t);
  src.connect(bp).connect(env(a, t, peak, 0.002, decay));
  src.start(t);
  src.stop(t + decay + 0.025);
}

/** Sanft gedämpfter Ton (optional mit Tiefpass und Frequenzverlauf). */
function tone(
  a: BaseAudioContext,
  t: number,
  freq: number,
  peak: number,
  decay: number,
  opts: { type?: OscillatorType; attack?: number; to?: number; lpf?: number; lpfTo?: number } = {},
) {
  const { type = 'sine', attack = 0.005, to, lpf, lpfTo } = opts;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);

  const g = env(a, t, peak, attack, decay);
  if (lpf) {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(lpf, t);
    if (lpfTo) f.frequency.exponentialRampToValueAtTime(lpfTo, t + attack + decay);
    o.connect(f).connect(g);
  } else {
    o.connect(g);
  }
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

/** Gewichtete Staunton-Holzfigur auf Holzbrett. */
function woodTap(a: BaseAudioContext, t: number, pitch: number, heavy = false) {
  if (heavy) {
    knock(a, t, 1220 * pitch, 3.0, 0.72, 0.048);
    knock(a, t + 0.016, 2150 * pitch, 4.5, 0.28, 0.024);
    tone(a, t, 155 * pitch, 0.3, 0.095, { type: 'sine', attack: 0.002, to: 68 * pitch });
  } else {
    knock(a, t, 1780 * pitch, 4.4, 0.52, 0.032);
    knock(a, t, 640 * pitch, 2.2, 0.16, 0.022);
    tone(a, t, 200 * pitch, 0.12, 0.038, { type: 'sine', attack: 0.002, to: 128 * pitch });
  }
}

export type Sfx = 'move' | 'capture' | 'castle' | 'promote' | 'check' | 'evo' | 'hero' | 'champ' | 'end';

/**
 * Pegel je Klang: gleicht das lauteste 50-ms-RMS an (Zug/Rochade etwa −30 dBFS, Schlagen etwas lauter, Fähigkeiten etwa −29).
 * Gemessen mit renderSfx (OfflineAudioContext); vorher lag Schlagen rund 10 dB über einem normalen Zug.
 */
const LEVEL: Record<Sfx, number> = { move: 1.43, capture: 0.62, castle: 1.43, promote: 0.87, check: 1.4, evo: 1.35, hero: 0.92, champ: 0.88, end: 0.78 };

function schedule(a: BaseAudioContext, kind: Sfx, delay: number) {
  const t = a.currentTime + 0.005 + Math.max(0, delay);
  const out = a.createGain();
  out.gain.value = LEVEL[kind];
  out.connect(a.destination);
  bus = out;
  try { scheduleKind(a, kind, t); } finally { bus = null; }
}

function scheduleKind(a: BaseAudioContext, kind: Sfx, t: number) {
  switch (kind) {
    case 'move':
      woodTap(a, t, nextPitch(), false);
      break;
    case 'capture':
      woodTap(a, t, nextPitch(), true);
      break;
    case 'castle': {
      const p = nextPitch();
      woodTap(a, t, p * 0.98, false);
      woodTap(a, t + 0.075, p * 1.06, false);
      break;
    }
    case 'promote':
      woodTap(a, t, nextPitch() * 1.03, false);
      tone(a, t + 0.03, 587.33, 0.075, 0.22, { type: 'sine', attack: 0.008, lpf: 2600 });
      tone(a, t + 0.105, 880, 0.085, 0.32, { type: 'sine', attack: 0.008, lpf: 3000 });
      break;
    case 'check':
      tone(a, t, 820, 0.1, 0.075, { type: 'triangle', attack: 0.004, lpf: 2200 });
      tone(a, t + 0.095, 620, 0.1, 0.115, { type: 'triangle', attack: 0.004, lpf: 1900 });
      break;
    case 'evo':
      // Warmer, dezenter Dreiklang (weicher Einsatz, sanfter Tiefpass)
      [523.25, 659.25, 783.99].forEach((f, i) =>
        tone(a, t + i * 0.055, f, 0.062, 0.26, { type: 'triangle', attack: 0.018, lpf: 1750, lpfTo: 1100 }),
      );
      break;
    case 'hero':
      // Klarer, kristalliner Resonanz-Ping
      tone(a, t, 1046.5, 0.075, 0.34, { type: 'sine', attack: 0.006, to: 1318.5 });
      tone(a, t + 0.015, 1567.98, 0.038, 0.26, { type: 'sine', attack: 0.006 });
      tone(a, t + 0.025, 2093, 0.018, 0.18, { type: 'sine', attack: 0.005 });
      break;
    case 'champ':
      // Ruhiger, würdevoller Quint-Akkord mit warmem Tiefpass
      [196, 293.66, 392].forEach((f, i) =>
        tone(a, t + i * 0.012, f, i === 0 ? 0.075 : 0.055, 0.54, {
          type: i === 2 ? 'triangle' : 'sawtooth',
          attack: 0.028,
          lpf: 920,
          lpfTo: 420,
        }),
      );
      break;
    case 'end':
      // Warme, aufgelöste Kadenz
      tone(a, t, 293.66, 0.055, 0.26, { type: 'triangle', attack: 0.012, lpf: 1600 });
      tone(a, t, 392, 0.075, 0.26, { type: 'triangle', attack: 0.012, lpf: 1800 });
      tone(a, t + 0.165, 392, 0.06, 0.44, { type: 'triangle', attack: 0.016, lpf: 1600 });
      tone(a, t + 0.165, 523.25, 0.085, 0.48, { type: 'sine', attack: 0.016, lpf: 2000 });
      break;
  }
}

/** Klang offline rendern (Pegelmessung, siehe STAND.md „Klänge“). */
export async function renderSfx(kind: Sfx, sampleRate = 48000): Promise<Float32Array> {
  const a = new OfflineAudioContext(1, Math.floor(sampleRate * 1.2), sampleRate);
  const prev = noise;
  noise = makeNoise(a);
  schedule(a, kind, 0);
  noise = prev;
  return (await a.startRendering()).getChannelData(0);
}

export function play(kind: Sfx, delay = 0) {
  const a = audio();
  if (!a || a.state === 'closed') return;
  if (a.state === 'running') {
    schedule(a, kind, delay);
    return;
  }
  // Falls der Context gerade erst durch eine Geste entsperrt wird, kurz abwarten — alte Klänge nie verzögert nachfeuern.
  const issued = typeof performance !== 'undefined' ? performance.now() : 0;
  void a.resume().then(() => {
    if (!prefs.sound || a.state !== 'running') return;
    if (issued && performance.now() - issued > 120) return;
    schedule(a, kind, delay);
  }).catch(() => {});
}
