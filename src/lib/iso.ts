// Schräge Turm-Zeichnung auf Canvas für Aufstieg und Wartetreppe: Projektion, Wände, Figuren, jeweils farbig und als Kupferstich. Kein Zustand, keine Spiellogik.
import type { Kind } from '../core/chess.ts';

/** Grundfarben der Zeichnung, dieselben Werte wie --art-* in app.css (tests/ascent.test.ts). */
export const ART = { ink: '#14264a', paper: '#dde6e4', light: '#f6f9f8', text: '#14264a', cream: '#fff6e3', plum: '#4a1029', wine: '#8e2344', wall: '#e9573f', sky: '#a9dcd6' };
const ART_LIGHT = { ...ART };
/* Dunkel: Nachtpapier. Die Tinte bleibt dunkler als das Papier, so liest sich der Stich wie im Hellen (schwarze Figuren dunkel). */
const ART_DARK = { paper: '#24314e', ink: '#0a1122', light: '#c3cad8', text: '#f0e8d8' };
/** Zeichenfarben der Darstellung; danach gezeichnete Bilder nehmen sie, fertige muss der Aufrufer neu zeichnen. */
export function paintArt(dark: boolean) { Object.assign(ART, ART_LIGHT, dark ? ART_DARK : {}); }
const GOLD = '#ffc93c';
/** Blickwinkel auf den Turm */
const TILT = (43 * Math.PI) / 180;
export const TILT_SIN = Math.sin(TILT), TILT_COS = Math.cos(TILT), HALF = Math.SQRT1_2;
export type Pt = [number, number];
export const ease = (t: number) => (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export class Iso {
  g: CanvasRenderingContext2D;
  /** Feldgröße und Bildpunkt der hinteren Ecke */
  unit = 80; ox = 0; oy = 0;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }

  at(x: number, y: number, z = 0): Pt {
    return [this.ox + (x - y) * HALF * this.unit, this.oy + (x + y) * HALF * TILT_SIN * this.unit - z * TILT_COS * this.unit];
  }
  path(pts: Pt[]) {
    const { g } = this;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
  }
  poly(pts: Pt[], fill: string) {
    const { g } = this;
    this.path(pts);
    g.fillStyle = fill; g.fill();
    g.strokeStyle = fill; g.lineWidth = .7; g.stroke(); // schließt die Haarfugen zwischen Nachbarflächen
  }
  /** Kupferstich: Fläche aus parallelen Linien. Sie hängen an einem festen Raster und laufen darum über Nachbarflächen durch. */
  etch(pts: Pt[], dir: Pt, gap: number, width: number, edge: number) {
    const { g } = this;
    this.path(pts);
    g.fillStyle = ART.paper; g.fill();
    if (width) {
      g.save(); g.clip();
      const l = Math.hypot(dir[0], dir[1]), dx = dir[0] / l, dy = dir[1] / l;
      const across = pts.map((p) => p[1] * dx - p[0] * dy), along = pts.map((p) => p[0] * dx + p[1] * dy);
      const a = Math.min(...along) - 2, b = Math.max(...along) + 2, end = Math.max(...across) + gap;
      g.beginPath();
      for (let k = Math.floor(Math.min(...across) / gap) * gap; k < end; k += gap) { g.moveTo(dx * a - dy * k, dy * a + dx * k); g.lineTo(dx * b - dy * k, dy * b + dx * k); }
      g.strokeStyle = ART.ink; g.lineWidth = width; g.stroke();
      g.restore();
    }
    if (edge) { this.path(pts); g.strokeStyle = ART.ink; g.lineWidth = edge; g.lineJoin = 'round'; g.stroke(); }
  }
  /** Zeichnet in der Ebene einer Wand (u nach rechts, v nach unten): side 1 linke, -1 rechte Wand */
  wall(o: Pt, side: 1 | -1, draw: () => void) {
    const { g, unit } = this;
    g.save();
    g.transform(HALF * unit, side * HALF * TILT_SIN * unit, 0, TILT_COS * unit, o[0], o[1]);
    draw();
    g.restore();
  }
  word(text: string, u: number, v: number, width: number, fill: string, font: string, halo?: string) {
    const { g } = this;
    g.save();
    g.font = '400 100px ' + font;
    const s = width / g.measureText(text).width;
    g.translate(u, v); g.scale(s, s);
    if (halo) { g.strokeStyle = halo; g.lineWidth = 16; g.lineJoin = 'round'; g.strokeText(text, 0, 0); }
    g.fillStyle = fill; g.fillText(text, 0, 0);
    g.restore();
  }
  window(u: number, v: number, w: number, h: number, fill: string, shade: string, side: 1 | -1) {
    const { g } = this;
    const shape = (color: string) => {
      g.beginPath(); g.moveTo(u, v + h); g.lineTo(u, v + w / 2); g.arc(u + w / 2, v + w / 2, w / 2, Math.PI, 0); g.lineTo(u + w, v + h); g.closePath();
      g.fillStyle = color; g.fill();
    };
    shape(shade);
    g.save(); g.clip(); g.translate(side * .13, 0); shape(fill); g.restore();
  }
  rays(x: number, y: number, fill: string) {
    const { g } = this, n = 15, far = 4000;
    g.fillStyle = fill; g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI, b = a + Math.PI / n;
      g.moveTo(x, y); g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far); g.lineTo(x + Math.cos(b) * far, y + Math.sin(b) * far); g.closePath();
    }
    g.fill();
  }
}

/** Dunst: Der Turm hat kein Unten */
export function haze(g: CanvasRenderingContext2D, hex: string, from: number, to: number, w: number, h: number) {
  const fade = g.createLinearGradient(0, from, 0, to);
  fade.addColorStop(0, hex + '00'); fade.addColorStop(1, hex + 'ff');
  g.fillStyle = fade; g.fillRect(0, from, w, h - from + 2);
}

/** Bild einer Figur: SPRITE px je Einheit, Fußpunkt bei (.7, 1.72) in einer Fläche von 1.4 × 2 */
export const SPRITE = 170;
const RISE = TILT_COS * SPRITE * 1.12;
export interface Tone { c: string; d: string; l: string }
/** Drehkörper: [Höhe, Radius] */
const PROFILE: Record<Kind, Pt[]> = {
  p: [[0, .3], [.1, .3], [.13, .24], [.2, .2], [.42, .12], [.5, .12], [.51, .2], [.56, .2], [.57, .13]],
  n: [[0, .33], [.12, .33], [.15, .27], [.24, .24], [.34, .22]],
  r: [[0, .35], [.12, .35], [.15, .29], [.25, .25], [.68, .22], [.7, .31], [.98, .31]],
  b: [[0, .33], [.12, .33], [.15, .26], [.25, .2], [.62, .12], [.68, .12], [.69, .23], [.75, .23], [.76, .14]],
  q: [[0, .35], [.13, .35], [.16, .28], [.28, .21], [.78, .13], [.84, .13], [.85, .24], [.9, .24], [.91, .15], [1.22, .29]],
  k: [[0, .36], [.13, .36], [.16, .29], [.28, .22], [.86, .15], [.92, .15], [.93, .26], [.99, .26], [1, .17], [1.3, .27], [1.36, .2], [1.42, .06]],
};
/** Augen: [Höhe, Abstand von der Mitte] */
const EYES: Record<Kind, Pt> = { p: [.76, .09], n: [.93, .1], r: [.83, .13], b: [.95, .08], q: [1.09, .1], k: [1.17, .1] };
export const headOf = (k: Kind) => EYES[k][0];
const HORSE = 'M-.2 .02C-.24-.25-.2-.42-.13-.55C-.06-.68.02-.74.03-.86L.12-.74C.24-.7.3-.6.37-.47L.47-.33C.5-.26.44-.18.36-.19L.2-.25C.12-.22.17-.1.22.02Z';
const MERLONS = [3.9, 5.5, 2.9, .25, 1.57];

function blank(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SPRITE * 1.4; c.height = SPRITE * 2;
  return [c, c.getContext('2d')!];
}
function mitre(x: CanvasRenderingContext2D, mx: number, y: number) {
  const S = SPRITE;
  x.beginPath(); x.moveTo(mx, y - .36 * S);
  x.bezierCurveTo(mx + .3 * S, y - .1 * S, mx + .24 * S, y + .2 * S, mx, y + .2 * S);
  x.bezierCurveTo(mx - .24 * S, y + .2 * S, mx - .3 * S, y - .1 * S, mx, y - .36 * S);
}
function slit(x: CanvasRenderingContext2D, mx: number, y: number, color: string) {
  x.strokeStyle = color; x.lineWidth = .045 * SPRITE;
  x.beginPath(); x.moveTo(mx + .05 * SPRITE, y - .12 * SPRITE); x.lineTo(mx + .24 * SPRITE, y - .3 * SPRITE); x.stroke();
}
const cross = (x: CanvasRenderingContext2D, mx: number, y: number) => {
  x.fillRect(mx - .04 * SPRITE, y - .27 * SPRITE, .08 * SPRITE, .28 * SPRITE);
  x.fillRect(mx - .12 * SPRITE, y - .2 * SPRITE, .24 * SPRITE, .08 * SPRITE);
};
/** Perlen der Dame, hintere zuerst (side -1), dann vordere */
const pearls = (side: number) => Array.from({ length: 8 }, (_, j) => (j / 8) * 6.283 + .2).filter((a) => Math.sign(Math.sin(a)) === side);

/** Farbige Figur mit hart abgesetztem Licht */
export function sprite(kind: Kind, tone: Tone, flip = false): HTMLCanvasElement {
  const [canvas, x] = blank(), S = SPRITE, mx = S * .7, by = S * 1.72;
  const slice = (z: number, r: number, cap?: string) => {
    const R = r * S;
    if (cap) x.fillStyle = cap;
    else {
      const gr = x.createLinearGradient(mx - R, 0, mx + R, 0);
      for (const [at, color] of [[0, tone.c], [.14, tone.c], [.141, tone.l], [.3, tone.l], [.301, tone.c], [.64, tone.c], [.641, tone.d], [1, tone.d]] as const) gr.addColorStop(at, color);
      x.fillStyle = gr;
    }
    x.beginPath(); x.ellipse(mx, by - z * RISE, R, R * TILT_SIN, 0, 0, 7); x.fill();
  };
  const profile = PROFILE[kind];
  for (let i = 0; i < profile.length - 1; i++) {
    const [a, ra] = profile[i], [e, re] = profile[i + 1], n = Math.max(1, Math.ceil((e - a) * 110));
    for (let j = 0; j <= n; j++) slice(a + ((e - a) * j) / n, ra + ((re - ra) * j) / n);
    if (re < ra - .03 || i === profile.length - 2) { slice(e, Math.max(ra, re), tone.l); slice(e, re); }
  }
  const dot = (px: number, py: number, r: number, color: string) => { x.fillStyle = color; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
  const ball = (z: number, r: number) => {
    const y = by - z * RISE, R = r * S;
    x.save(); x.beginPath(); x.arc(mx, y, R, 0, 7); x.clip();
    x.fillStyle = tone.d; x.fillRect(0, 0, canvas.width, canvas.height);
    dot(mx - R * .25, y - R * .18, R * 1.02, tone.c); dot(mx - R * .42, y - R * .45, R * .32, tone.l);
    x.restore();
  };
  if (kind === 'p') ball(.8, .235);
  if (kind === 'b') {
    const y = by - .98 * RISE;
    x.save(); mitre(x, mx, y); x.clip();
    x.fillStyle = tone.d; x.fillRect(0, 0, canvas.width, canvas.height);
    x.fillStyle = tone.c; x.beginPath(); x.ellipse(mx - .07 * S, y - .04 * S, .2 * S, .4 * S, 0, 0, 7); x.fill();
    slit(x, mx, y, ART.cream); x.restore();
    ball(1.42, .06);
  }
  if (kind === 'r') {
    slice(.98, .31, tone.l); slice(.98, .2, tone.d);
    for (const a of MERLONS) {
      const px = mx + Math.cos(a) * .25 * S, py = by - .98 * RISE + Math.sin(a) * .25 * TILT_SIN * S;
      x.fillStyle = Math.cos(a) > .3 ? tone.d : tone.c; x.fillRect(px - .1 * S, py - .1 * S, .2 * S, .13 * S);
      x.fillStyle = tone.l; x.beginPath(); x.ellipse(px, py - .1 * S, .1 * S, .065 * S, 0, 0, 7); x.fill();
    }
  }
  if (kind === 'q') {
    slice(1.22, .29, tone.l); slice(1.22, .2, tone.d);
    for (const side of [-1, 1]) for (const a of pearls(side)) dot(mx + Math.cos(a) * .28 * S, by - 1.25 * RISE + Math.sin(a) * .28 * TILT_SIN * S, .055 * S, GOLD);
    ball(1.34, .09);
  }
  if (kind === 'k') { x.fillStyle = GOLD; cross(x, mx, by - 1.42 * RISE); }
  if (kind === 'n') {
    const horse = new Path2D(HORSE);
    x.save(); x.translate(mx, by - .36 * RISE); if (flip) x.scale(-1, 1); x.scale(S, S);
    for (let j = 12; j >= 0; j--) { x.save(); x.translate((flip ? 1 : -1) * -j * .011, -j * .006); x.fillStyle = j ? tone.d : tone.c; x.fill(horse); x.restore(); }
    x.strokeStyle = ART.wall; x.lineWidth = .07; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-.18, -.12); x.bezierCurveTo(-.2, -.35, -.14, -.5, -.03, -.66); x.stroke();
    x.restore();
  }
  return canvas;
}

/** Dieselbe Figur als Stich: Jede Linie wird zur Schattenseite hin dicker */
export function engrave(kind: Kind, dark: boolean, flip = false): HTMLCanvasElement {
  const [canvas, x] = blank(), S = SPRITE, mx = S * .7, by = S * 1.72, light = ART.light, cap = dark ? ART.ink : light, line = 9;
  const phase = (y: number) => (((y / line) % 1) + 1) % 1;
  /** Helle Strecke einer Bildzeile, als Anteil der halben Breite (-1 bis 1) */
  const lit = (y: number): Pt => { const f = phase(y), q = Math.max(0, f - .6) * .75; return dark ? [-.4 - q, -.4 + q] : [-1, Math.min(1, f * 1.15 - .05)]; };
  const slice = (z: number, r: number, fill?: string) => {
    const y = by - z * RISE, R = r * S;
    x.save(); x.beginPath(); x.ellipse(mx, y, R, R * TILT_SIN, 0, 0, 7); x.clip();
    x.fillStyle = fill ?? ART.ink; x.fillRect(mx - R, y - R, 2 * R, 2 * R);
    if (!fill) { const [a, b] = lit(y); x.fillStyle = light; x.fillRect(mx + a * R, y - R, (b - a) * R, 2 * R); }
    x.restore();
  };
  const ring = () => { x.strokeStyle = dark ? light : ART.ink; x.lineWidth = 2.4; x.stroke(); };
  const rows = (cx: number, from: number, to: number, half: (y: number) => number) => {
    for (let y = Math.floor(from); y < to; y++) {
      const w = half(y), [a, b] = lit(y);
      x.fillStyle = ART.ink; x.fillRect(cx - w, y, 2 * w, 1.2);
      x.fillStyle = light; x.fillRect(cx + a * w, y, (b - a) * w, 1.2);
    }
  };
  const ball = (z: number, r: number) => {
    const y = by - z * RISE, R = r * S;
    rows(mx, y - R, y + R, (q) => Math.sqrt(Math.max(0, R * R - (q - y) ** 2)));
    x.beginPath(); x.arc(mx, y, R, 0, 7); ring();
  };
  const profile = PROFILE[kind];
  for (let i = 0; i < profile.length - 1; i++) {
    const [a, ra] = profile[i], [e, re] = profile[i + 1], n = Math.max(1, Math.ceil((e - a) * 150)), top = Math.max(ra, re);
    for (let j = 0; j <= n; j++) slice(a + ((e - a) * j) / n, ra + ((re - ra) * j) / n);
    if (re < ra - .03 || i === profile.length - 2) { slice(e, top, cap); x.beginPath(); x.ellipse(mx, by - e * RISE, top * S, top * S * TILT_SIN, 0, 0, 7); ring(); }
  }
  if (kind === 'p') ball(.8, .235);
  if (kind === 'b') {
    const y = by - .98 * RISE;
    x.save(); mitre(x, mx, y); x.clip(); rows(mx, y - .36 * S, y + .2 * S, () => .24 * S); slit(x, mx, y, dark ? light : ART.ink); x.restore();
    ball(1.42, .06);
  }
  if (kind === 'r') {
    slice(.98, .2, ART.ink);
    for (const a of MERLONS) {
      const px = mx + Math.cos(a) * .25 * S, py = by - .98 * RISE + Math.sin(a) * .25 * TILT_SIN * S;
      x.fillStyle = dark || Math.cos(a) > .3 ? ART.ink : light; x.fillRect(px - .1 * S, py - .1 * S, .2 * S, .13 * S);
      x.strokeStyle = ART.ink; x.lineWidth = 2; x.strokeRect(px - .1 * S, py - .1 * S, .2 * S, .13 * S);
      x.fillStyle = cap; x.beginPath(); x.ellipse(px, py - .1 * S, .1 * S, .065 * S, 0, 0, 7); x.fill(); ring();
    }
  }
  if (kind === 'q') {
    slice(1.22, .2, ART.ink);
    for (const side of [-1, 1]) for (const a of pearls(side)) { x.fillStyle = cap; x.beginPath(); x.arc(mx + Math.cos(a) * .28 * S, by - 1.25 * RISE + Math.sin(a) * .28 * TILT_SIN * S, .055 * S, 0, 7); x.fill(); ring(); }
    ball(1.34, .09);
  }
  if (kind === 'k') { x.fillStyle = cap; cross(x, mx, by - 1.42 * RISE); }
  if (kind === 'n') {
    const y = by - .36 * RISE, side = flip ? -1 : 1, horse = new Path2D();
    horse.addPath(new Path2D(HORSE), new DOMMatrix([side * S, 0, 0, S, mx, y]));
    x.save(); x.clip(horse); rows(mx + side * .1 * S, y - .9 * S, y + .05 * S, () => .36 * S); x.restore();
    x.strokeStyle = ART.ink; x.lineWidth = 4; x.stroke(horse);
    x.fillStyle = dark ? light : ART.ink; x.beginPath(); x.arc(mx + side * .13 * S, y - .53 * S, .032 * S, 0, 7); x.fill();
  }
  // Umriss: dieselbe Form in Tinte, rundum leicht versetzt, darunter
  const [out, o] = blank();
  for (let a = 0; a < 16; a++) o.drawImage(canvas, Math.cos((a / 16) * 6.283) * 4, Math.sin((a / 16) * 6.283) * 4);
  o.globalCompositeOperation = 'source-in'; o.fillStyle = ART.ink; o.fillRect(0, 0, out.width, out.height);
  o.globalCompositeOperation = 'source-over'; o.drawImage(canvas, 0, 0);
  return out;
}

/** Augen einer farbigen Figur mit dem Fußpunkt im Ursprung; look: Blickziel im selben Koordinatensystem */
export function eyes(g: CanvasRenderingContext2D, kind: Kind, size: number, look: Pt, left = false) {
  const [height, spread] = EYES[kind], y = -height * TILT_COS * size * 1.12 + .05 * size;
  const l = Math.hypot(look[0], look[1] - y) || 1, dx = (look[0] / l) * .026 * size, dy = ((look[1] - y) / l) * .026 * size;
  const horse = kind === 'n', mid = horse ? (left ? -.12 : .12) * size : 0;
  for (const q of [-1, 1]) {
    if (horse && q === (left ? 1 : -1)) continue; // von der Seite sieht man nur ein Auge
    const x = mid + q * spread * size * (horse ? .2 : 1);
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, .07 * size, .085 * size, 0, 0, 7); g.fill();
    g.fillStyle = '#24060f'; g.beginPath(); g.arc(x + dx, y + dy, .04 * size, 0, 7); g.fill();
  }
}
export const drawSprite = (g: CanvasRenderingContext2D, image: HTMLCanvasElement, size: number) => g.drawImage(image, -.7 * size, -1.72 * size, 1.4 * size, 2 * size);
