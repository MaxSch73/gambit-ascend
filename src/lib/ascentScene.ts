// Bild des Aufstiegs auf einem Canvas: unten die gestochene, darüber in einem Kreis die farbige Fassung derselben Stellung. Regeln in ascent.ts.
import type { Kind, State } from '../core/chess.ts';
import { ROUNDS, targets } from './ascent.ts';
import { ART, HALF, Iso, SPRITE, TILT_COS, TILT_SIN, drawSprite, ease, engrave, eyes, haze, sprite, type Pt, type Tone } from './iso.ts';

interface Theme { sky: string; ray: string; left: string; right: string; light: string; dark: string; rim: string; rimSide: string; window: string; lit: string; hero: Tone }
/** Je Runde eine Farbwelt. Die Kartenfarbe (hero) folgt der Mechanik: Rot Champion, Blau Held, Gold-Orange Evolution. */
export const THEMES: readonly Theme[] = [
  { sky: ART.sky, ray: '#b9e5df', left: ART.wall, right: ART.wine, light: '#ffe6d3', dark: '#ff9b7d', rim: '#ffc93c', rimSide: '#c77c00', window: ART.plum, lit: '#5d0a20', hero: { c: '#d11f45', d: '#820c2b', l: '#ff7f93' } },
  { sky: '#ffd257', ray: '#ffdd7c', left: '#2f62e0', right: '#173a9c', light: '#e4ebff', dark: '#8fb0ff', rim: '#7fe3c4', rimSide: '#2f8f78', window: '#0b1f5c', lit: '#0a2064', hero: { c: '#1f55dd', d: '#0d2f91', l: '#83a7ff' } },
  { sky: '#cdbcf7', ray: '#d9ccff', left: '#f08a12', right: '#a84a00', light: '#fff1d2', dark: '#ffc566', rim: ART.cream, rimSide: '#d9b9a4', window: '#5c2300', lit: '#6e3000', hero: { c: '#b55200', d: '#7d3800', l: '#ffab4a' } },
];
const WHITE: Tone = { c: '#fff9ec', d: '#cfae9f', l: '#ffffff' }, BLACK: Tone = { c: '#4a2438', d: '#24101b', l: '#87607a' };
const FLOOR = 2.05, SLAB = .42, LEFT: Pt = [HALF, HALF * TILT_SIN], RIGHT: Pt = [HALF, -HALF * TILT_SIN];
const FONT = "'Dela Gothic One', sans-serif";

interface Piece { id: number; c: 'w' | 'b'; k: Kind; x: number; y: number; hero: boolean; move?: { x: number; y: number; start: number; ms: number }; gone?: number }
interface View { round: number; floors: number; grow: number; goals: number[]; shield: boolean; end: number; pieces: Piece[] }
const col = (sq: number) => sq & 7, row = (sq: number) => 7 - (sq >> 3);

export class AscentScene {
  private iso: Iso;
  private back: Iso;
  private w = 0; private h = 0; private small = false; private textTop = 0; private dpr = 1;
  private calm!: View; private loud: View | null = null;
  private radius = 0; private from: Pt = [0, 0];
  private images = new Map<string, HTMLCanvasElement>();
  private frame = 0; private busyUntil = 0; private look: Pt | null = null; private over = false; private dead = false;
  private canvas: HTMLCanvasElement;
  /** still: ohne Bewegung; floorName: Name der Karte je Stockwerk; onflood: Kreis der farbigen Fassung in px */
  private opts: { still: () => boolean; floorName: (round: number) => string; onflood: (r: number, x: number, y: number) => void };

  constructor(canvas: HTMLCanvasElement, opts: AscentScene['opts']) {
    this.canvas = canvas; this.opts = opts;
    this.iso = new Iso(canvas.getContext('2d')!);
    this.back = new Iso(document.createElement('canvas').getContext('2d')!);
  }

  /** textTop: Oberkante des Textes im Hochformat, dort endet der Turm im Dunst */
  layout(w: number, h: number, view: number, small: boolean): number {
    this.w = w; this.h = h; this.small = small; this.dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [this.canvas, this.back.g.canvas]) { c.width = w * this.dpr; c.height = h * this.dpr; }
    const { iso } = this;
    if (small) {
      iso.unit = Math.min((w - 14) / 11.32, (view * .44) / 9.4); iso.ox = w / 2; iso.oy = 14 + 1.2 * iso.unit;
      const corner = iso.at(8, 8)[1];
      this.textTop = Math.max(corner + 1.4 * iso.unit, Math.min(corner + 4 * iso.unit, view - 330));
    } else {
      iso.unit = Math.min((w * .6) / 11.4, (view * .66) / 7.71); iso.ox = w - Math.max(24, w * .028) - 5.66 * iso.unit;
      iso.oy = Math.max(60 + 1.15 * iso.unit, view * .13); // Platz für die Knopfzeile über der hintersten Figur
    }
    Object.assign(this.back, { unit: iso.unit, ox: iso.ox, oy: iso.oy });
    if (this.radius > 0) this.flood(this.full());
    if (this.calm) this.engraveBack();
    return this.textTop;
  }
  private full = () => 2 * Math.hypot(this.w, this.h);
  destroy() { this.dead = true; cancelAnimationFrame(this.frame); }

  private view(round: number, s: State): View {
    return { round, floors: round, grow: 1, goals: [], shield: false, end: 0, pieces: s.board.flatMap((p, sq) => (p ? [{ id: p.id, c: p.c, k: p.k, x: col(sq), y: row(sq), hero: sq === ROUNDS[round].hero }] : [])) };
  }
  /** Runde als Stich aufstellen */
  setCalm(round: number) { this.calm = this.view(round, ROUNDS[round].start); this.engraveBack(); }

  /** Bildschirmfläche eines Feldes */
  field(sq: number) {
    const [x, y] = this.iso.at(col(sq) + .5, row(sq) + .5), w = 2.3 * HALF * this.iso.unit;
    return { x, y, w, h: w * TILT_SIN };
  }
  onBoard(x: number, y: number) {
    const { ox, oy, unit } = this.iso, u = (x - ox) / (HALF * unit), v = (y + .4 * unit - oy) / (HALF * TILT_SIN * unit), a = (u + v) / 2, b = (v - u) / 2;
    return a > -1 && a < 9 && b > -1 && b < 9;
  }
  setOver(on: boolean) { if (on !== this.over) { this.over = on; this.kick(); } }
  setLook(x: number, y: number) { this.look = [x, y]; if (this.radius > 0) this.kick(); }

  private flood(r: number) { this.radius = r; this.opts.onflood(r, this.from[0], this.from[1]); this.kick(); }
  private tween(ms: number, step: (t: number) => void) {
    if (this.opts.still()) { step(1); return Promise.resolve(); }
    return new Promise<void>((done) => {
      const start = performance.now();
      const run = () => {
        if (this.dead) return;
        const t = Math.min(1, (performance.now() - start) / ms);
        step(ease(t));
        if (t < 1) requestAnimationFrame(run); else done();
      };
      run();
    });
  }
  private reach() { const [x, y] = this.from; return Math.hypot(Math.max(x, this.w - x), Math.max(y, this.h - y)) + 20; }

  /** Die Farbe läuft von der Stelle aus, an der die Karte landet (ohne Angabe: von der Figur der Karte) */
  async open(at?: Pt) {
    this.loud = this.view(this.calm.round, ROUNDS[this.calm.round].start);
    this.from = at ?? this.heroAt();
    const max = this.reach();
    await this.tween(760, (t) => this.flood(Math.max(1, max * t)));
    this.flood(this.full());
  }
  /** Zurück zum Stich der nächsten Runde */
  async close(round: number) {
    this.setCalm(round);
    this.from = this.heroAt();
    const max = this.reach();
    await this.tween(680, (t) => this.flood(max * (1 - t)));
    this.flood(0); this.loud = null;
  }
  private heroAt(): Pt { const sq = ROUNDS[this.calm.round].hero; return this.iso.at(col(sq) + .5, row(sq) + .5, .6); }

  /** Farbige Fassung auf eine neue Stellung bringen; liefert die Dauer der Züge in ms */
  move(s: State): number {
    const view = this.loud!, still = this.opts.still(), now = performance.now(), where = new Map(s.board.flatMap((p, sq) => (p ? [[p.id, sq] as const] : [])));
    let longest = 0;
    for (const p of view.pieces) {
      const sq = where.get(p.id);
      if (sq === undefined) { p.gone ??= now + (still ? -999 : 260); continue; }
      const x = col(sq), y = row(sq);
      if (x === p.x && y === p.y) continue;
      const ms = still ? 0 : 360 + Math.hypot(x - p.x, y - p.y) * 45;
      if (ms) p.move = { x: p.x, y: p.y, start: now, ms };
      p.x = x; p.y = y; longest = Math.max(longest, ms);
    }
    this.busy(longest + 600);
    return longest;
  }
  shield() { this.loud!.shield = true; this.kick(); }
  setGoals(round: number, s: State | null) { this.loud!.goals = s ? targets(round, s).map((a) => a.to) : []; this.kick(); }
  /** Runde gelöst: Die gespielte Karte wird zum Stockwerk */
  async raise() {
    const view = this.loud!;
    view.end = performance.now(); view.floors = view.round + 1; view.grow = 0;
    this.busy(2700);
    await this.tween(900, (t) => { view.grow = t; this.kick(); });
  }

  private busy(ms: number) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); this.kick(); }
  /** Zeichnet nur, wenn sich etwas ändert: danach steht das Bild und kostet nichts */
  private kick() {
    if (this.frame || this.dead) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
      if (performance.now() < this.busyUntil || (this.loud?.goals.length && !this.opts.still())) this.kick();
    });
  }

  private image(p: Piece, round: number | null) {
    const key = p.k + p.c + (round === null ? 'e' : p.hero ? round : '');
    let img = this.images.get(key);
    if (!img) this.images.set(key, (img = round === null ? engrave(p.k, p.c === 'b', p.c === 'b') : sprite(p.k, p.hero ? THEMES[round].hero : p.c === 'w' ? WHITE : BLACK, p.c === 'b')));
    return img;
  }

  private tower(iso: Iso, v: View, old: boolean) {
    const t = THEMES[v.round], { g } = iso;
    const left = (z: number, h: number): Pt[] => [iso.at(0, 8, z), iso.at(8, 8, z), iso.at(8, 8, z - h), iso.at(0, 8, z - h)];
    const right = (z: number, h: number): Pt[] => [iso.at(8, 0, z), iso.at(8, 8, z), iso.at(8, 8, z - h), iso.at(8, 0, z - h)];
    const deep = this.h / (TILT_COS * iso.unit), rows = Math.min(12, Math.ceil(deep / FLOOR));
    let z = -SLAB;
    for (let i = v.floors - 1; i >= 0; i--) {
      const f = THEMES[i], name = this.opts.floorName(i), h = FLOOR * (i === v.floors - 1 ? v.grow : 1);
      if (h < .02) continue;
      iso.poly(left(z, h), f.hero.c); iso.poly(right(z, h), f.hero.d);
      g.save(); iso.path([iso.at(0, 8, z), iso.at(8, 8, z), iso.at(8, 0, z), iso.at(8, 0, z - h), iso.at(8, 8, z - h), iso.at(0, 8, z - h)]); g.clip();
      iso.wall(iso.at(0, 8, z), 1, () => iso.word(name, .45, 1.55, Math.min(7.1, name.length * .72), ART.cream, FONT));
      iso.wall(iso.at(8, 8, z), -1, () => { for (let j = 0; j < 5; j++) iso.window(.7 + j * 1.45, .5, .62, 1.1, (j + i) % 2 ? '#ffc93c' : '#24101b', f.lit, -1); });
      g.restore();
      g.strokeStyle = ART.cream; g.lineWidth = 2; g.beginPath(); g.moveTo(...iso.at(0, 8, z - h)); g.lineTo(...iso.at(8, 8, z - h)); g.lineTo(...iso.at(8, 0, z - h)); g.stroke();
      z -= h;
    }
    if (old) { iso.etch(left(z, deep), LEFT, 9, 1, 1.5); iso.etch(right(z, deep), RIGHT, 6, 2.2, 1.5); } else { iso.poly(left(z, deep), t.left); iso.poly(right(z, deep), t.right); }
    for (const side of [1, -1] as const) iso.wall(iso.at(side > 0 ? 0 : 8, 8, z), side, () => {
      for (let r = 0; r < rows; r++) for (let j = 0; j < 5; j++) {
        const dark = (j * 2 + r + (side > 0 ? 1 : 0)) % 3 > 0;
        iso.window(.7 + j * 1.45, .5 + r * FLOOR, .62, 1.1, old ? ART.ink : dark ? t.window : '#ffc93c', old ? ART.paper : side > 0 ? t.right : t.window, side);
      }
    });
    if (old) { iso.etch(left(0, SLAB), LEFT, 4, 0, 1.8); iso.etch(right(0, SLAB), [0, 1], 4, 1.6, 1.8); } else { iso.poly(left(0, SLAB), t.rim); iso.poly(right(0, SLAB), t.rimSide); }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const tile = [iso.at(x, y), iso.at(x + 1, y), iso.at(x + 1, y + 1), iso.at(x, y + 1)], dark = (x + y) % 2 === 1;
      if (old) iso.etch(tile, LEFT, 4.6, dark ? 1.5 : 0, 1.1); else iso.poly(tile, dark ? t.dark : t.light);
    }
    const { unit } = iso, sky = old ? ART.paper : t.sky;
    if (this.small) haze(g, sky, this.textTop - Math.min(2, (this.textTop - iso.at(8, 8)[1]) / unit) * unit, this.textTop - .15 * unit, this.w, this.h);
    else haze(g, sky, this.h * .84, this.h, this.w, this.h);
  }
  /** Nach einem Wechsel von Sprache oder Darstellung: Kartennamen und Stich neu zeichnen */
  redraw() { this.images.clear(); this.engraveBack(); }
  private engraveBack() {
    const { g } = this.back;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = ART.paper; g.fillRect(0, 0, this.w, this.h);
    this.tower(this.back, this.calm, true);
    this.kick();
  }

  private spot(p: Piece, now: number) {
    const m = p.move;
    if (!m) return { x: p.x, y: p.y, hop: 0, stretch: 1 };
    const t = Math.min(1, (now - m.start) / m.ms), e = ease(t);
    if (t >= 1) {
      const land = (now - m.start - m.ms) / 260; // federt beim Aufkommen nach
      if (land >= 1) p.move = undefined;
      return { x: p.x, y: p.y, hop: 0, stretch: land < 1 ? 1 - .18 * Math.sin(land * Math.PI) : 1 };
    }
    return { x: m.x + (p.x - m.x) * e, y: m.y + (p.y - m.y) * e, hop: Math.sin(t * Math.PI) * (.7 + Math.hypot(p.x - m.x, p.y - m.y) * .22), stretch: 1 + .1 * Math.sin(t * Math.PI) };
  }
  private piece(p: Piece, v: View, old: boolean, now: number) {
    const { iso } = this, { g, unit } = iso, size = unit * 1.12, still = this.opts.still(), o = this.spot(p, now), [gx, gy] = iso.at(o.x + .5, o.y + .5);
    let { hop } = o, fade = 1;
    if (v.end && p.c === 'w' && !still) hop += Math.max(0, Math.sin((now - v.end) / 170 - p.x * .7)) * .34 * Math.max(0, 1 - (now - v.end) / 2600);
    if (old && p.hero && this.over) hop += .3;
    if (p.gone) { fade = Math.min(1, 1 - (now - p.gone) / 300); if (fade <= 0) return; }
    const y = gy - hop * unit * TILT_COS, shield = !old && v.shield && p.hero, shade = .34 * size * (1 - hop * .2) * fade;
    g.save(); g.globalAlpha = old ? .35 : .3; g.fillStyle = old ? ART.ink : '#280a1e';
    g.beginPath(); g.ellipse(gx + (old ? size * .08 : 0), gy, Math.max(0, shade), Math.max(0, shade * TILT_SIN), 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(gx, y);
    if (v.end && p.c === 'b' && p.k === 'k' && v.round > 0) { const t = still ? 1 : Math.min(1, (now - v.end) / 520); g.translate(.12 * size * t, 0); g.rotate(1.35 * t * t); } // matt: Der König fällt um
    g.scale(fade / Math.sqrt(o.stretch), fade * o.stretch);
    drawSprite(g, this.image(p, old ? null : v.round), size);
    if (!old) {
      const hero = v.pieces.find((q) => q.hero)!, at: Pt = p.hero ? this.look ?? [gx - 50, y] : iso.at(hero.x + .5, hero.y + .5, 1.3);
      eyes(g, p.k, size, [at[0] - gx, at[1] - y], p.c === 'b');
    }
    g.restore();
    if (shield) {
      g.save(); g.beginPath(); g.ellipse(gx, y - .62 * size, .56 * size, .86 * size, 0, 0, 7);
      g.fillStyle = '#7fe3c455'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.ellipse(gx, y - .62 * size, .44 * size, .72 * size, 0, 3.5, 4.4); g.lineWidth = 5; g.lineCap = 'round'; g.stroke(); g.restore();
    }
  }
  private pieces(v: View, old: boolean, now: number) {
    const depth = (p: Piece) => { const s = this.spot(p, now); return s.x + s.y; };
    [...v.pieces].sort((a, b) => depth(a) - depth(b)).forEach((p) => this.piece(p, v, old, now));
  }
  private draw() {
    const { iso, loud } = this, { g, unit } = iso, now = performance.now();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.back.g.canvas, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.pieces(this.calm, true, now);
    if (!loud || this.radius <= 0) return;
    const t = THEMES[loud.round], [fx, fy] = this.from;
    g.save(); g.beginPath(); g.arc(fx, fy, this.radius, 0, 7); g.clip();
    g.fillStyle = t.sky; g.fillRect(0, 0, this.w, this.h);
    iso.rays(iso.ox, iso.oy + 3.8 * unit, t.ray);
    this.tower(iso, loud, false);
    const pulse = this.opts.still() ? .6 : .5 + .5 * Math.sin(now / 190);
    for (const sq of loud.goals) for (const [inset, fill] of [[.06 + .07 * pulse, '#ffffff'], [.18 + .07 * pulse, t.hero.c]] as const) {
      const x = col(sq), y = row(sq);
      iso.poly([iso.at(x + inset, y + inset), iso.at(x + 1 - inset, y + inset), iso.at(x + 1 - inset, y + 1 - inset), iso.at(x + inset, y + 1 - inset)], fill);
    }
    this.pieces(loud, false, now);
    for (const sq of loud.goals) {
      const [x, y] = iso.at(col(sq) + .5, row(sq) + .5, .55 + .3 * pulse), q = .2 * unit;
      iso.path([[x, y], [x - 1.5 * q, y - 1.6 * q], [x - .6 * q, y - 1.6 * q], [x - .6 * q, y - 3.2 * q], [x + .6 * q, y - 3.2 * q], [x + .6 * q, y - 1.6 * q], [x + 1.5 * q, y - 1.6 * q]]);
      g.lineJoin = 'round'; g.strokeStyle = ART.plum; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ffffff'; g.fill();
    }
    g.restore();
    if (this.radius < Math.hypot(this.w, this.h)) { g.strokeStyle = ART.cream; g.lineWidth = 7; g.beginPath(); g.arc(fx, fy, this.radius, 0, 7); g.stroke(); }
  }
}

/** Goldene Figur für die Karte, mit Augen */
export function cardFigure(canvas: HTMLCanvasElement, round: number) {
  canvas.width = SPRITE * 1.4; canvas.height = SPRITE * 1.7;
  const g = canvas.getContext('2d')!, { kind } = ROUNDS[round];
  g.translate(.7 * SPRITE, 1.42 * SPRITE);
  drawSprite(g, sprite(kind, { c: '#ffc93c', d: '#c77c00', l: '#fff0b0' }), SPRITE);
  eyes(g, kind, SPRITE, [400, 0]);
}
