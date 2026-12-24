// Wartetreppe: endlose Treppe (Penrose) auf der Grenze zweier Welten. Links Kupferstich, rechts farbig; die Bots laufen hinüber und werden dabei lebendig.
import type { Kind } from '../core/chess.ts';
import type { BotId } from './bots.ts';
import { ART, HALF, Iso, TILT_COS, TILT_SIN, drawSprite, engrave, eyes, haze, headOf, sprite, type Pt, type Tone } from './iso.ts';

interface Walker { id: BotId; kind: Kind; tone: Tone; line: { de: string; en: string } }
export const WALKERS: readonly Walker[] = [
  { id: 'pip', kind: 'p', tone: { c: '#ffc93c', d: '#d98a00', l: '#ffe693' }, line: { de: 'Noch eine Stufe! Und noch eine!', en: 'One more step! And another!' } },
  { id: 'ludo', kind: 'n', tone: { c: '#f4f0e8', d: '#b9a7a0', l: '#ffffff' }, line: { de: 'Aus dem Weg!', en: 'Out of the way!' } },
  { id: 'wilma', kind: 'r', tone: { c: '#2f8f78', d: '#17594a', l: '#6fc4ab' }, line: { de: 'An mir kommt keiner vorbei.', en: 'Nobody gets past me.' } },
  { id: 'kasimir', kind: 'b', tone: { c: '#3f6fd1', d: '#213f8a', l: '#8fb1f2' }, line: { de: 'Gleich bin ich aufgeladen.', en: 'Almost fully charged.' } },
  { id: 'nova', kind: 'q', tone: { c: '#8c5bd6', d: '#52309a', l: '#bd98f0' }, line: { de: 'Ich nehme zwei auf einmal.', en: 'I’ll take two at once.' } },
  { id: 'sela', kind: 'k', tone: { c: '#3b2430', d: '#1c0d15', l: '#74505f' }, line: { de: 'Diese Treppe geht nicht auf.', en: 'This staircase doesn’t add up.' } },
];

/* Drei Seiten sind länger als die anderen, und die Stufenhöhe ist so gewählt, dass die letzte Stufe im Bild genau auf der ersten landet.
   In echt läge sie mehrere Felder höher. */
const LONG = 6, SHORT = 3, STEPS = 2 * (LONG + SHORT), RISE = ((LONG - SHORT) * 2 * HALF * TILT_SIN) / TILT_COS / STEPS;
const wrap = (i: number) => ((i % STEPS) + STEPS) % STEPS;
function step(n: number) {
  const i = wrap(n);
  const [x, y] = i < LONG ? [i, 0] : i < 2 * LONG ? [LONG, i - LONG] : i < 2 * LONG + SHORT ? [3 * LONG - i, LONG] : [LONG - SHORT, 3 * LONG + SHORT - i];
  return { x, y, z: i * RISE };
}
const ORDER = Array.from({ length: STEPS }, (_, i) => i).sort((a, b) => { const p = step(a), q = step(b); return p.x + p.y - q.x - q.y; });
/** Stufen mit Karte: Gold Evolution, Blau Held, Rot Champion */
const CARD_STEPS: Record<number, string> = { 3: '#ffc93c', 10: '#3f6fd1', 14: '#d11f45' };
const EDGE = .09;
const FONT = "'Young Serif', Georgia, serif";

export class StairsScene {
  private iso: Iso;
  private backs: [Iso, Iso];
  private w = 0; private h = 0; private dpr = 1; private corner = 0;
  private images: [HTMLCanvasElement, HTMLCanvasElement][][];
  private canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const offscreen = () => new Iso(document.createElement('canvas').getContext('2d')!);
    this.iso = new Iso(canvas.getContext('2d')!);
    this.backs = [offscreen(), offscreen()];
    // [Figur][Laufrichtung] = [Stich, farbig]
    this.images = WALKERS.map(({ kind, tone }, i) => [false, true].map((flip) => [engrave(kind, i % 2 === 1, flip), sprite(kind, tone, flip)]));
  }

  layout(w: number, h: number) {
    this.w = w; this.h = h; this.dpr = Math.min(2, devicePixelRatio || 1);
    const { iso } = this;
    iso.unit = Math.min(w / 8.6, h / 7.7); iso.ox = w / 2 - 1.06 * iso.unit; iso.oy = 1.75 * iso.unit;
    this.corner = iso.at(LONG + 1, LONG + 1)[0];
    this.canvas.width = w * this.dpr; this.canvas.height = h * this.dpr;
    this.backs.forEach((b, i) => {
      const { g } = b, old = i === 0, sky = old ? ART.paper : ART.sky;
      g.canvas.width = w * this.dpr; g.canvas.height = h * this.dpr;
      Object.assign(b, { unit: iso.unit, ox: iso.ox, oy: iso.oy });
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      if (!old) b.rays(iso.ox, iso.oy + 2.5 * iso.unit, '#b7e4de');
      ORDER.forEach((n) => this.column(b, n, old));
      b.wall(b.at(LONG - SHORT, LONG + 1), 1, () => b.word('Gambit', .28, -.35, 3.44, old ? ART.ink : ART.cream, FONT, old ? ART.paper : undefined));
      b.wall(b.at(LONG + 1, LONG + 1), -1, () => b.word('Ascend', .35, .62, 6.25, old ? ART.ink : '#ff9b7d', FONT, old ? ART.paper : undefined));
      haze(g, sky, h * .84, h, w, h);
    });
  }
  private column(b: Iso, n: number, old: boolean) {
    const { x, y, z } = step(n), deep = -12;
    const left = [b.at(x, y + 1, z), b.at(x + 1, y + 1, z), b.at(x + 1, y + 1, deep), b.at(x, y + 1, deep)];
    const right = [b.at(x + 1, y, z), b.at(x + 1, y + 1, z), b.at(x + 1, y + 1, deep), b.at(x + 1, y, deep)];
    const top = [b.at(x, y, z), b.at(x + 1, y, z), b.at(x + 1, y + 1, z), b.at(x, y + 1, z)];
    if (old) {
      const dir: Pt = [HALF, HALF * TILT_SIN];
      b.etch(left, dir, 7, .9, 0); b.etch(right, [HALF, -HALF * TILT_SIN], 5, 1.8, 0); b.etch(top, dir, 4.2, n % 2 ? 1.5 : 0, 1.3);
      return;
    }
    const fill = CARD_STEPS[n] ?? (n % 2 ? '#ff9b7d' : ART.cream);
    b.poly(left, ART.wall); b.poly(right, ART.wine); b.poly(top, fill);
    b.poly([left[0], left[1], b.at(x + 1, y + 1, z - EDGE), b.at(x, y + 1, z - EDGE)], CARD_STEPS[n] ?? '#ffb79f');
    b.poly([right[0], right[1], b.at(x + 1, y + 1, z - EDGE), b.at(x + 1, y, z - EDGE)], CARD_STEPS[n] ?? '#b03a58');
  }

  private place(i: number, time: number) {
    const p = i * 3 + 1 + time * .62, n = Math.floor(p), f = p - n, go = Math.max(0, (f - .42) / .58), a = step(n);
    const b = wrap(n) === STEPS - 1 ? { x: a.x, y: a.y - 1, z: a.z + RISE } : step(n + 1); // über die Nahtstelle weiter nach oben
    const t = go < .5 ? 2 * go * go : 1 - (2 - 2 * go) ** 2 / 2, hop = Math.sin(go * Math.PI) * (CARD_STEPS[wrap(n)] ? 1.15 : .42);
    const ground = this.iso.at(a.x + (b.x - a.x) * t + .5, a.y + (b.y - a.y) * t + .5, a.z + (b.z - a.z) * t);
    const stretch = go > 0 ? 1 + .1 * Math.sin(go * Math.PI) : 1 - .1 * Math.sin(Math.min(1, f / .2) * Math.PI);
    return { i, n: wrap(n), ground, y: ground[1] - hop * this.iso.unit * TILT_COS, hop, go, stretch, left: b.x - b.y < a.x - a.y };
  }

  /** Zeichnet den Zeitpunkt time (s) und liefert, wo die Sprechblase der Figur speaker sitzt (null, solange sie im Stich steht). */
  draw(time: number, speaker: number): Pt | null {
    const { iso, dpr, w, h } = this, { g, unit } = iso, size = unit * 1.12, slope = h * .07;
    const walkers = WALKERS.map((_, i) => this.place(i, time)).sort((a, b) => a.ground[1] - b.ground[1]);
    const edge = (y: number) => this.corner + slope * (1 - (2 * y) / h);
    for (const old of [true, false]) {
      const back = this.backs[old ? 0 : 1].g.canvas;
      const paste = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
      g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!old) { iso.path([[edge(0), 0], [w, 0], [w, h], [edge(h), h]]); g.clip(); }
      paste();
      for (const p of walkers) {
        const { kind } = WALKERS[p.i], shadow = .33 * size * (1 - p.hop * .35);
        g.save(); g.globalAlpha = old ? .4 : .28; g.fillStyle = old ? ART.ink : ART.plum;
        g.beginPath(); g.ellipse(p.ground[0], p.ground[1], shadow, shadow * TILT_SIN, 0, 0, 7); g.fill(); g.restore();
        g.save(); g.translate(p.ground[0], p.y);
        if (!old && p.go > 0) { // Beinchen, nur in der Luft
          const kick = Math.sin(p.go * Math.PI) * .16 * size, dir = p.left ? -1 : 1;
          g.strokeStyle = ART.plum; g.lineWidth = size * .05; g.lineCap = 'round';
          for (const q of [-1, 1]) { const foot = q * .1 * size + dir * q * kick * .6, y = .12 * size + kick * .75; g.beginPath(); g.moveTo(q * .1 * size, .05 * size); g.lineTo(foot, y); g.lineTo(foot + dir * .07 * size, y); g.stroke(); }
        }
        g.scale(1 / Math.sqrt(p.stretch), p.stretch);
        drawSprite(g, this.images[p.i][p.left ? 1 : 0][old ? 0 : 1], size);
        if (!old) eyes(g, kind, size, [p.left ? -200 : 200, -60], p.left);
        g.restore();
        // Auf den vorderen Anstiegen verdeckt die nächsthöhere Stufe die Füße
        const n = wrap(p.n + 2);
        if (n >= 1 && n <= 2 * LONG) {
          const { x, y, z } = step(n), low = z - .3;
          g.save(); iso.path([iso.at(x, y, z), iso.at(x + 1, y, z), iso.at(x + 1, y, low), iso.at(x + 1, y + 1, low), iso.at(x, y + 1, low), iso.at(x, y + 1, z)]); g.clip(); paste(); g.restore();
        }
      }
      g.restore();
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [color, width] of [[ART.ink, 7], [ART.cream, 3]] as const) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(edge(0), 0); g.lineTo(edge(h), h); g.stroke(); }
    const s = walkers.find((p) => p.i === speaker)!;
    return s.ground[0] > edge(s.y) + size * .2 ? [s.ground[0] + size * .16, s.y - (headOf(WALKERS[speaker].kind) + .5) * TILT_COS * size * 1.12] : null;
  }
}
