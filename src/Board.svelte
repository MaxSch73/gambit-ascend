<script lang="ts">
  import { untrack } from 'svelte';
  import { inCheck, fileOf, rankOf, type State, type Action, type Kind, type Color, type Piece } from './core/chess';
  import { pieceUrl } from './lib/pieces';
  import { lastAbility, lastActionKind, pieceStatus, squareAt, drawColor, toggleDrawing, previewDrawings, squareLabel, type Drawing } from './lib/ui';
  import { prefs } from './lib/prefs.svelte';
  import { pieceName, t } from './lib/i18n';
  import PieceView from './lib/PieceView.svelte';
  import { returnFocus, takeFocus } from './lib/returnFocus';

  let {
    s,
    legal,
    canAct,
    flipped = false,
    sel = $bindable(null),
    abil = $bindable(null),
    onact,
    evoMoves = undefined,
    preview = null,
    lastKind = null,
    viewingHistory = false,
    spot = null,
    mover = null,
    premove = null,
    hint = null,
    flash = null,
    rejected = null,
    task = null,
    ghost = null,
  }: {
    s: State;
    legal: Action[];
    canAct: boolean;
    flipped?: boolean;
    sel?: number | null;
    abil?: 'hero' | 'champ' | null;
    onact: (a: Action) => void;
    evoMoves?: Set<number>;
    preview?: { kind: 'hero' | 'champ'; squares: number[] } | null;
    lastKind?: 'move' | 'hero' | 'champ' | null;
    viewingHistory?: boolean;
    /** Von der Kartenleiste hervorgehobene Felder (Hover/Fokus auf eine Karte). */
    spot?: { slot: 'evo' | 'hero' | 'champ'; squares: number[] } | null;
    /** Wessen Figuren wählbar sind, falls nicht die der Seite am Zug (Prämove). */
    mover?: Color | null;
    /** Vorgemerkter Zug, wird hervorgehoben. */
    premove?: { from: number; to: number } | null;
    /** Pfeil der Analyse (beste Alternative); gleiche Felder = Kreis. */
    hint?: Drawing | null;
    /** Feld, das kurz rot blinkt (abgelehnter Zug im Rätsel). */
    flash?: number | null;
    /** Abgelehnter Zug im Rätsel: die Figur auf `from` springt zu `to` und zurück. Neues Objekt je Versuch. */
    rejected?: { from: number; to: number } | null;
    /** Gemeinte Figur(en) und Zielfelder der Aufgabe (Rätsel), siehe `taskMarks`. */
    task?: { pieces: number[]; targets: number[] } | null;
    /** Figur (id), die als Geisterzug halbtransparent erscheint (Vorführung im Kartenkurs). */
    ghost?: number | null;
  } = $props();
  const me = $derived(mover ?? s.turn);

  type Drag = {
    from: number; sx: number; sy: number; x: number; y: number;
    size: number; moved: boolean; over: number; isTouch: boolean; mode: 'move' | 'champ';
  };
  let promo = $state<Action[] | null>(null);
  let snapId = $state<number | null>(null);
  let drag = $state<Drag | null>(null);
  /** Pfeile und Feldmarkierungen per Rechtsklick: rein lokal, nie übers Netz, nicht gespeichert. */
  let drawings = $state<Drawing[]>([]);
  let drawing = $state<Drawing | null>(null);
  let focusSq = $state(12); // e2 als ruhiger Tastatur-Startpunkt
  let boardEl: HTMLDivElement;
  let snapTimer: ReturnType<typeof setTimeout> | undefined;
  /** War die Figur schon gewählt, bevor sie gedrückt wurde? Dann hebt ein Klick die Wahl auf. */
  let reselect = false;

  const fromSel = $derived(sel === null ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel));
  const moveTo = $derived(new Set(fromSel.flatMap((a) => (a.t === 'move' ? [a.to] : []))));
  const abilTo = $derived(new Map(fromSel.flatMap((a): [number, Action][] =>
    abil && a.t === abil ? [[a.t === 'hero' ? a.target! : a.to, a]] : [])));
  const previewSet = $derived(preview ? new Set(preview.squares) : null);
  const mated = $derived(!!s.result?.winner && inCheck(s, s.turn));
  const checkSq = $derived(inCheck(s, s.turn) ? s.board.findIndex((p) => p?.c === s.turn && p.k === 'k') : -1);
  const order = $derived(Array.from({ length: 64 }, (_, i) => {
    const r = i >> 3, c = i & 7;
    return flipped ? r * 8 + (7 - c) : (7 - r) * 8 + c;
  }));
  const pieces = $derived(s.board.flatMap((p, sq) => (p ? [{ p, sq }] : [])));

  const col = (sq: number) => (flipped ? 7 - fileOf(sq) : fileOf(sq));
  const row = (sq: number) => (flipped ? rankOf(sq) : 7 - rankOf(sq));
  const sqOf = (c: number, r: number) => (flipped ? r * 8 + (7 - c) : (7 - r) * 8 + c);
  const isCapture = (to: number) => (!!s.board[to] && s.board[to]!.c !== s.turn) || (sel !== null && s.board[sel]?.k === 'p' && to === s.ep);
  const visualY = (y: number, size: number, isTouch: boolean) => (isTouch ? y - size * 0.45 : y);

  /** Pfeilspitze als offener Winkel an (tx, ty) in Richtung (dx, dy) (Einheitsvektor). */
  function chevron(tx: number, ty: number, dx: number, dy: number, len = 15): string {
    const wx = -dy * (len * 0.58), wy = dx * (len * 0.58);
    const bx = tx - dx * len, by = ty - dy * len;
    return `M${(bx + wx).toFixed(1)} ${(by + wy).toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)} L${(bx - wx).toFixed(1)} ${(by - wy).toFixed(1)}`;
  }

  /** Dezenter Vektor-Verbinder für die letzte Helden-/Champion-Aktion (Tausch, Froststrahl, Teleport). */
  const fx = $derived.by(() => {
    if (s.last.length !== 2 || (lastKind !== 'hero' && lastKind !== 'champ')) return null;
    const [a, b] = s.last;
    const x1 = col(a) * 100 + 50, y1 = row(a) * 100 + 50;
    const x2 = col(b) * 100 + 50, y2 = row(b) * 100 + 50;
    const dx = x2 - x1, dy = y2 - y1, dist = Math.hypot(dx, dy);
    if (dist < 1) return null;
    const ux = dx / dist, uy = dy / dist;
    const nx = -uy, ny = ux;
    const ab = lastAbility(s);
    const pad = Math.min(30, dist * 0.28);

    if (ab?.slot === 'hero' && ab.kind === 'n') {
      // Kundschafter: zwei gegenläufige Tauschbögen
      const lift = 30;
      const sx1 = x1 + ux * pad + nx * 10, sy1 = y1 + uy * pad + ny * 10;
      const ex1 = x2 - ux * pad + nx * 10, ey1 = y2 - uy * pad + ny * 10;
      const cx1 = (x1 + x2) / 2 + nx * lift, cy1 = (y1 + y2) / 2 + ny * lift;
      const td1x = ex1 - cx1, td1y = ey1 - cy1, td1l = Math.hypot(td1x, td1y) || 1;

      const sx2 = x2 - ux * pad - nx * 10, sy2 = y2 - uy * pad - ny * 10;
      const ex2 = x1 + ux * pad - nx * 10, ey2 = y1 + uy * pad - ny * 10;
      const cx2 = (x1 + x2) / 2 - nx * lift, cy2 = (y1 + y2) / 2 - ny * lift;
      const td2x = ex2 - cx2, td2y = ey2 - cy2, td2l = Math.hypot(td2x, td2y) || 1;

      return {
        kind: 'hero' as const,
        dashed: false,
        paths: [
          `M${sx1.toFixed(1)} ${sy1.toFixed(1)} Q${cx1.toFixed(1)} ${cy1.toFixed(1)} ${ex1.toFixed(1)} ${ey1.toFixed(1)}`,
          `M${sx2.toFixed(1)} ${sy2.toFixed(1)} Q${cx2.toFixed(1)} ${cy2.toFixed(1)} ${ex2.toFixed(1)} ${ey2.toFixed(1)}`,
        ],
        heads: [
          chevron(ex1, ey1, td1x / td1l, td1y / td1l, 13),
          chevron(ex2, ey2, td2x / td2l, td2y / td2l, 13),
        ],
        origin: null as { x: number; y: number } | null,
      };
    }

    const sx = x1 + ux * pad, sy = y1 + uy * pad;
    const ex = x2 - ux * pad, ey = y2 - uy * pad;
    if (ab?.slot === 'champ' && ab.kind === 'q') {
      // Kaiserin: geschwungener gestrichelter Sprungbogen
      const mx = (x1 + x2) / 2 + nx * 28, my = (y1 + y2) / 2 + ny * 28;
      const tdx = ex - mx, tdy = ey - my, tdl = Math.hypot(tdx, tdy) || 1;
      return {
        kind: 'champ' as const,
        dashed: true,
        paths: [`M${sx.toFixed(1)} ${sy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`],
        heads: [chevron(ex, ey, tdx / tdl, tdy / tdl, 15)],
        origin: { x: x1, y: y1 },
      };
    }

    // Seher (Froststrahl) oder Monarch (Teleport): gerade gestrichelte Verbindung
    return {
      kind: lastKind,
      dashed: true,
      paths: [`M${sx.toFixed(1)} ${sy.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`],
      heads: [chevron(ex, ey, ux, uy, 15)],
      origin: { x: x1, y: y1 },
    };
  });

  $effect(() => { void s; sel = null; abil = null; promo = null; drag = null; drawings = []; drawing = null; });

  // ---------- Bewegung (Prinzip von chessground/anim.ts) ----------
  // Jede Figur, die zwischen zwei Zuständen ihr Feld wechselt, wird per Web Animations API vom alten
  // zum neuen Feld interpoliert, Schlüssel ist die Figuren-ID. Geschlagene Figuren blenden kurz aus.
  // Animiert wird nur die Darstellung: Eingaben und Prämoves bleiben jederzeit möglich.
  const els = new Map<number, HTMLElement>();
  function reg(node: HTMLElement, id: number) {
    els.set(id, node);
    return { destroy() { if (els.get(id) === node) els.delete(id); } };
  }
  let fading = $state<{ p: Piece; sq: number; key: number }[]>([]);
  let fadeKey = 0;
  let prevS: State | null = null;
  const motionOn = () =>
    prefs.motion && typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Dauer-Token in ms; der Build-Minifier schreibt `180ms` als `.18s`. */
  const cssMs = (name: string) => {
    const v = getComputedStyle(boardEl).getPropertyValue(name).trim();
    return (parseFloat(v) || 0) * (v.endsWith('ms') ? 1 : 1000);
  };
  const tf = (x: number, y: number, scale = 1) =>
    `translate(${x * 100}%, ${y * 100}%)` + (scale !== 1 ? ` scale(${scale})` : '');
  const EASE = 'cubic-bezier(.2, .8, .2, 1)', EASE_IO = 'cubic-bezier(.65, 0, .35, 1)'; // wie --ease, --ease-io

  $effect(() => {
    const cur = s;
    untrack(() => {
      const before = prevS;
      prevS = cur;
      if (!before || before === cur || !boardEl || !motionOn()) { fading = []; return; }
      const from = new Map<number, number>();
      before.board.forEach((p, sq) => { if (p) from.set(p.id, sq); });
      // Nur ein einzelner Schritt vorwärts bekommt die Fähigkeits-Choreografie, Sprünge im Verlauf gleiten normal.
      const step = cur.ply === before.ply + 1 && cur.history.length === before.history.length + 1;
      const kind = step ? lastActionKind(cur) : 'move';
      const short = cssMs('--dur-s'), long = cssMs('--dur-l');
      const seen = new Set<number>();
      cur.board.forEach((p, sq) => {
        if (!p) return;
        seen.add(p.id);
        const old = from.get(p.id);
        const el = els.get(p.id);
        if (old === undefined || old === sq || !el || p.id === snapId) return;
        const x0 = col(old), y0 = row(old), x1 = col(sq), y1 = row(sq);
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const nx = -(y1 - y0) / dist, ny = (x1 - x0) / dist;
        let frames: Keyframe[] = [{ transform: tf(x0, y0) }, { transform: tf(x1, y1) }];
        // Lange Wege etwas länger, aber nie über --dur-s + 40 ms
        let opts: KeyframeAnimationOptions = { duration: short + Math.min(40, dist * 8), easing: EASE };
        if (kind === 'hero') {
          // Kundschafter: beide Figuren tauschen auf gegenläufigen Bögen
          const side = sq === cur.last[1] ? 1 : -1;
          const mx = (x0 + x1) / 2 + nx * 0.45 * side, my = (y0 + y1) / 2 + ny * 0.45 * side;
          frames = [{ transform: tf(x0, y0) }, { transform: tf(mx, my, 1.06), offset: 0.5 }, { transform: tf(x1, y1) }];
          opts = { duration: long, easing: EASE_IO };
        } else if (kind === 'champ' && p.k === 'q') {
          // Kaiserin: Sprung im Bogen, oben kurz größer
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 0.55;
          frames = [{ transform: tf(x0, y0) }, { transform: tf(mx, my, 1.18), offset: 0.45 }, { transform: tf(x1, y1) }];
          opts = { duration: long, easing: EASE_IO };
        } else if (kind === 'champ' && p.k === 'k') {
          // Monarch: ruhiges Gleiten, die Spur zeichnet die SVG-Ebene darunter
          opts = { duration: long, easing: EASE_IO };
        }
        el.animate(frames, opts);
      });
      const gone: typeof fading = [];
      before.board.forEach((p, sq) => { if (p && !seen.has(p.id)) gone.push({ p, sq, key: ++fadeKey }); });
      fading = gone;
    });
  });

  $effect(() => {
    const r = rejected;
    if (!r) return;
    untrack(() => {
      const el = els.get(s.board[r.from]?.id ?? -1);
      if (!el || !boardEl || !motionOn()) return;
      const x0 = col(r.from), y0 = row(r.from), x1 = col(r.to), y1 = row(r.to);
      const mx = x0 + (x1 - x0) * 0.6, my = y0 + (y1 - y0) * 0.6;
      el.animate([{ transform: tf(x0, y0) }, { transform: tf(mx, my), offset: 0.4 }, { transform: tf(x0, y0) }], { duration: cssMs('--dur-l'), easing: EASE_IO });
    });
  });

  /** Pfeil als Fläche (Schaft + Spitze) in Brett-Einheiten (Feld = 100). */
  function arrowShape(a: number, b: number): string {
    const x1 = col(a) * 100 + 50, y1 = row(a) * 100 + 50;
    const x2 = col(b) * 100 + 50, y2 = row(b) * 100 + 50;
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const nx = -uy, ny = ux, w = 8, hw = 21, hl = 36, start = 22, end = len - 6;
    const pt = (along: number, side: number) =>
      `${(x1 + ux * along + nx * side).toFixed(1)} ${(y1 + uy * along + ny * side).toFixed(1)}`;
    return `M${pt(start, w)} L${pt(end - hl, w)} L${pt(end - hl, hw)} L${pt(end, 0)} L${pt(end - hl, -hw)} L${pt(end - hl, -w)} L${pt(start, -w)}Z`;
  }
  const shown = $derived(previewDrawings(hint ? [hint, ...drawings] : drawings, drawing));
  $effect(() => { if (sel !== null) focusSq = sel; });
  $effect(() => () => clearTimeout(snapTimer));

  function act(a: Action, snap = false) {
    clearTimeout(snapTimer);
    if (snap && (a.t === 'move' || a.t === 'champ')) {
      snapId = s.board[a.from]?.id ?? null;
      snapTimer = setTimeout(() => { snapId = null; }, 80);
    } else {
      snapId = null;
    }
    // Umwandlung: der Fokus soll danach auf dem Zielfeld liegen
    if (promo && a.t === 'move') focusSq = a.to;
    sel = null; abil = null; promo = null;
    onact(a);
  }
  function tryMove(from: number, to: number, snap: boolean): boolean {
    const opts = legal.filter((a) => a.t === 'move' && a.from === from && a.to === to);
    if (!opts.length) return false;
    if (opts.length > 1) { sel = from; promo = opts; return true; }
    act(opts[0], snap);
    return true;
  }
  /** Druck auf ein Feld (Maus, Finger oder Tastatur). Gibt den Drag-Modus zurück oder null. */
  function press(sq: number, fromPointer = false): 'move' | 'champ' | null {
    if (!canAct || promo) return null;
    if (abil) {
      const a = abilTo.get(sq);
      if (a) { act(a); return null; }
      if (abil === 'champ' && sq === sel && fromPointer) { reselect = true; return 'champ'; }
      // Daneben geklickt: nur abbrechen, nie versehentlich normal ziehen. Eigene Figur wählt neu.
      abil = null;
      if (s.board[sq]?.c !== me || sq === sel) return null;
    }
    if (sel !== null && moveTo.has(sq)) { tryMove(sel, sq, false); return null; }
    if (s.board[sq]?.c === me) { reselect = sel === sq; sel = sq; return 'move'; }
    sel = null;
    return null;
  }

  function sqAt(x: number, y: number): number {
    const r = boardEl.getBoundingClientRect();
    return squareAt((x - r.left) / r.width, (y - r.top) / r.height, flipped);
  }
  function down(e: PointerEvent) {
    const sq = sqAt(e.clientX, e.clientY);
    if (e.button === 2 && e.pointerType === 'mouse' && sq >= 0) {
      boardEl.setPointerCapture(e.pointerId);
      drawing = { from: sq, to: sq, color: drawColor(e) };
      return;
    }
    if (e.button !== 0) return;
    drawings = [];
    if (sq < 0) return;
    focusSq = sq;
    const mode = press(sq, true);
    if (!mode) return;
    e.preventDefault();
    boardEl.setPointerCapture(e.pointerId);
    const size = boardEl.getBoundingClientRect().width / 8;
    drag = {
      from: sq, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      size, moved: false, over: sq, isTouch: e.pointerType === 'touch', mode,
    };
  }
  function move(e: PointerEvent) {
    if (drawing) drawing.to = sqAt(e.clientX, e.clientY);
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
    drag.over = sqAt(e.clientX, visualY(e.clientY, drag.size, drag.isTouch));
  }
  function up(e: PointerEvent) {
    if (drawing && e.button === 2) {
      const to = sqAt(e.clientX, e.clientY);
      if (to >= 0) drawings = toggleDrawing(drawings, { ...drawing, to });
      drawing = null;
    }
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved) {
      const to = sqAt(e.clientX, visualY(e.clientY, d.size, d.isTouch));
      if (d.mode === 'champ') {
        const a = abilTo.get(to);
        if (a) act(a, true);
      } else if (to >= 0 && to !== d.from) {
        tryMove(d.from, to, true);
      }
    } else {
      const to = sqAt(e.clientX, e.clientY);
      if (d.mode === 'champ') abil = null;
      else if (to === d.from && reselect) sel = null;
    }
  }
  function cancelContext(e: MouseEvent) {
    e.preventDefault(); // Rechtsklick zeichnet, kein Kontextmenü auf dem Brett
    if (!promo && !abil && sel === null && !drag) return;
    drag = null;
    if (promo) cancelPromo();
    else if (abil) abil = null;
    else sel = null;
  }
  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    drag = null;
    if (promo) cancelPromo();
    else if (abil) abil = null;
    else sel = null;
  }
  /** Abbruch: der Fokus gehört zurück auf den Bauern. */
  function cancelPromo() {
    focusSq = sel ?? focusSq;
    promo = null;
  }
  /** Umwandlungsmenü: Pfeile wählen (in Bildschirmrichtung), Escape und Tab brechen ab. */
  function promoKey(e: KeyboardEvent) {
    const menu = e.currentTarget as HTMLElement;
    const items = [...menu.querySelectorAll('button')];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const down = getComputedStyle(menu).flexDirection === 'column' ? 1 : -1;
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = at + down;
    else if (e.key === 'ArrowUp') next = at - down;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else if (e.key === 'Escape' || e.key === 'Tab') cancelPromo();
    else if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation(); // nur das Menü: Zugliste, Auswahl und Dialoge darunter bleiben
    if (next !== null) items[(next + items.length) % items.length].focus();
  }
  function sqKey(e: KeyboardEvent, sq: number) {
    // Feldsteuerung nur bei Tastatur-Fokus (Tab); nach Mausklick gehören die Pfeile dem Zugverlauf (Game.svelte)
    if (!(e.currentTarget as HTMLElement).matches(':focus-visible')) return;
    let dc = 0, dr = 0;
    if (e.key === 'ArrowLeft') dc = -1;
    else if (e.key === 'ArrowRight') dc = 1;
    else if (e.key === 'ArrowUp') dr = -1;
    else if (e.key === 'ArrowDown') dr = 1;
    else if (e.key === 'Home') dc = -col(sq);
    else if (e.key === 'End') dc = 7 - col(sq);
    else return;
    e.preventDefault();
    e.stopPropagation(); // Pfeiltasten der Partie (Zugliste) nicht mitbewegen
    const nc = Math.max(0, Math.min(7, col(sq) + dc));
    const nr = Math.max(0, Math.min(7, row(sq) + dr));
    const next = sqOf(nc, nr);
    if (next !== sq) {
      focusSq = next;
      boardEl?.querySelector<HTMLButtonElement>(`[data-sq="${next}"]`)?.focus();
    }
  }

  const tr = $derived(t(prefs.lang));
  const label = (sq: number) => squareLabel(s, sq, prefs.lang, abil ? abilTo.has(sq) : moveTo.has(sq));
  /** Eigene, wählbare Figuren sind Schalter (gewählt oder nicht); andere Felder melden keinen Schaltzustand. */
  const pressed = (sq: number) => (sel === sq ? true : canAct && s.board[sq]?.c === me ? false : undefined);
  const promoKind = (a: Action) => (a as { promo: Kind }).promo;
</script>

<svelte:window onkeydown={key} />

<div
  class="board" data-board={prefs.board} bind:this={boardEl}
  class:can={canAct} class:aim-hero={abil === 'hero'} class:aim-champ={abil === 'champ'}
  class:dragging={drag?.moved} class:history={viewingHistory}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => { drag = null; drawing = null; }}
  oncontextmenu={cancelContext}
  role="group" tabindex="-1" aria-label={tr.boardAria}
>
  <div class="squares">
    {#each order as sq (sq)}
      {@const light = (rankOf(sq) + fileOf(sq)) % 2 === 1}
      {@const target = moveTo.has(sq) && !abil}
      {@const isEvo = target && !!evoMoves?.has(sq)}
      {@const isLast = s.last.includes(sq)}
      {@const overValid = drag?.moved && drag.over === sq && (drag.mode === 'champ' ? abilTo.has(sq) : moveTo.has(sq))}
      <button
        class="sq" data-sq={sq} tabindex={focusSq === sq ? 0 : -1}
        class:light
        class:last={isLast && lastKind !== 'hero' && lastKind !== 'champ'}
        class:last-hero={isLast && lastKind === 'hero'}
        class:last-champ={isLast && lastKind === 'champ'}
        class:sel={sel === sq} class:check={checkSq === sq} class:flash={flash === sq}
        class:task-piece={!!task?.pieces.includes(sq)}
        class:task-to={!!task?.targets.includes(sq) && !task.pieces.includes(sq)}
        class:own={canAct && s.board[sq]?.c === me}
        class:pre={premove !== null && (premove.from === sq || premove.to === sq)}
        class:move={target && !isCapture(sq)} class:cap={target && isCapture(sq)}
        class:evo={isEvo}
        class:over={overValid}
        class:t-hero={abil === 'hero' && abilTo.has(sq)}
        class:t-champ={abil === 'champ' && abilTo.has(sq)}
        class:p-hero={!abil && preview?.kind === 'hero' && !!previewSet?.has(sq)}
        class:p-champ={!abil && preview?.kind === 'champ' && !!previewSet?.has(sq)}
        class:spot-evo={spot?.slot === 'evo' && spot.squares.includes(sq)}
        class:spot-hero={spot?.slot === 'hero' && spot.squares.includes(sq)}
        class:spot-champ={spot?.slot === 'champ' && spot.squares.includes(sq)}
        aria-label={label(sq)}
        aria-pressed={pressed(sq)}
        onfocus={() => (focusSq = sq)}
        onkeydown={(e) => sqKey(e, sq)}
        onclick={(e) => e.detail === 0 && press(sq)}
      >
        {#if col(sq) === 0}<span class="coord rank" aria-hidden="true" data-c={rankOf(sq) + 1}></span>{/if}
        {#if row(sq) === 7}<span class="coord file" aria-hidden="true" data-c={'abcdefgh'[fileOf(sq)]}></span>{/if}
      </button>
    {/each}
  </div>

  {#if fx}
    <svg class="fx-layer {fx.kind}" viewBox="0 0 800 800" aria-hidden="true">
      {#if fx.origin}
        <circle cx={fx.origin.x} cy={fx.origin.y} r="9" class="fx-dot" />
      {/if}
      {#each fx.paths as d}
        <path {d} class="fx-halo" class:dashed={fx.dashed} />
        <path {d} class="fx-line" class:dashed={fx.dashed} />
      {/each}
      {#each fx.heads as d}
        <path {d} class="fx-halo" />
        <path {d} class="fx-head" />
      {/each}
    </svg>
  {/if}

  <div class="layer">
    {#each fading as f (f.key)}
      <div
        class="pc gone" style="transform: translate({col(f.sq) * 100}%, {row(f.sq) * 100}%)"
        onanimationend={(e) => { if (e.target === e.currentTarget) fading = fading.filter((x) => x.key !== f.key); }}
      >
        <PieceView c={f.p.c} k={f.p.k} st={{ shield: 0, frozen: 0 }} />
      </div>
    {/each}
    {#each pieces as { p, sq } (p.id)}
      <div
        class="pc" class:phantom={p.id === ghost} class:mated={mated && p.k === 'k' && p.c === s.turn}
        style="transform: translate({col(sq) * 100}%, {row(sq) * 100}%)" use:reg={p.id}
      >
        <PieceView c={p.c} k={p.k} st={pieceStatus(s, p)} lifted={drag?.moved && drag.from === sq} />
      </div>
    {/each}
  </div>

  {#if shown.length}
    <svg class="draw-layer" viewBox="0 0 800 800" aria-hidden="true">
      {#each shown as d (d.from * 64 + d.to)}
        {#if d.from === d.to}
          <circle class="draw {d.color}" cx={col(d.from) * 100 + 50} cy={row(d.from) * 100 + 50} r="45" />
        {:else}
          <path class="draw {d.color}" d={arrowShape(d.from, d.to)} />
        {/if}
      {/each}
    </svg>
  {/if}

  {#if promo}
    {@const to = (promo[0] as { to: number }).to}
    {@const top = row(to) === 0}
    <button class="promo-back" aria-label={tr.cancelPromoAria} onpointerdown={(e) => e.stopPropagation()} onclick={cancelPromo}></button>
    <div class="promo" style="left: {col(to) * 12.5}%; {top ? 'top: 0' : 'bottom: 0'}; flex-direction: {top ? 'column' : 'column-reverse'}" onpointerdown={(e) => e.stopPropagation()} role="menu" tabindex="-1" onkeydown={promoKey}
      {@attach takeFocus('button')} {@attach returnFocus(['.board .sq[tabindex="0"]'], { opener: false })}>
      {#each promo as a}
        <button role="menuitem" aria-label={pieceName(promoKind(a), prefs.lang)} onclick={() => act(a)}><img src={pieceUrl(me, promoKind(a))} alt="" /></button>
      {/each}
    </div>
  {/if}
</div>

{#if drag?.moved && s.board[drag.from]}
  {@const p = s.board[drag.from]!}
  <img
    class="ghost"
    src={pieceUrl(p.c, p.k)}
    alt=""
    style="left: {drag.x}px; top: {visualY(drag.y, drag.size, drag.isTouch)}px; width: {drag.size}px; height: {drag.size}px"
  />
{/if}

<style>
  .board {
    position: relative; width: 100%; aspect-ratio: 1; container-type: inline-size;
    touch-action: none; user-select: none; -webkit-user-select: none;
    border-radius: var(--r-xs); overflow: hidden; outline: none;
    box-shadow: 0 0 0 1px rgb(var(--black-rgb) / .5), 0 14px 34px rgb(var(--black-rgb) / .4);
    transition: box-shadow var(--dur-s) var(--ease);
  }
  /* Kontrastthemen (forced-colors) ersetzen Flächen und entfernen box-shadow, das Brett wäre leer. Felder, Marker, Fokusring
     und Figuren tragen Spielinformation und behalten darum ihre eigenen Farben. */
  @media (forced-colors: active) { .board { forced-color-adjust: none; } }
  .board.history {
    box-shadow: 0 0 0 2px rgb(var(--stone-rgb) / .55), 0 8px 22px rgb(var(--black-rgb) / .32);
  }
  .board.history::after {
    content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 5;
    box-shadow: inset 0 0 0 max(3px, .65cqw) rgb(var(--shade-rgb) / .35);
    background: rgb(var(--shade-rgb) / .06);
  }
  .board.aim-hero { box-shadow: 0 0 0 3px var(--hero), 0 14px 34px rgb(var(--black-rgb) / .4); }
  .board.aim-champ { box-shadow: 0 0 0 3px var(--champ), 0 14px 34px rgb(var(--black-rgb) / .4); }
  .board.dragging, .board.dragging .sq { cursor: grabbing; }

  .squares { position: absolute; inset: 0; z-index: 0; display: grid; grid-template: repeat(8, 1fr) / repeat(8, 1fr); }
  .sq { position: relative; border: 0; margin: 0; padding: 0; border-radius: 0; background: var(--sq-dark); cursor: default; }
  .sq.light { background: var(--sq-light); }
  .board.can .sq.own { cursor: grab; }
  .board.can .sq:is(.move, .cap, .t-hero, .t-champ) { cursor: pointer; }
  .sq.pre { background-image: linear-gradient(rgb(var(--premove-rgb) / .38), rgb(var(--premove-rgb) / .38)) !important; }
  .sq.flash { animation: sq-flash var(--dur-xl, .7s) var(--ease) 1; }
  @keyframes sq-flash { 0%, 55% { box-shadow: inset 0 0 0 100px rgb(var(--danger-rgb) / .6); } 100% { box-shadow: inset 0 0 0 100px rgb(var(--danger-rgb) / 0); } }
  .sq.last { background-image: linear-gradient(var(--mk-last), var(--mk-last)); }
  .sq.last-hero { background-image: linear-gradient(var(--mk-last-hero, rgb(var(--hero-rgb) / .32)), var(--mk-last-hero, rgb(var(--hero-rgb) / .32))); }
  .sq.last-champ { background-image: linear-gradient(var(--mk-last-champ, rgb(var(--champ-rgb) / .32)), var(--mk-last-champ, rgb(var(--champ-rgb) / .32))); }
  .sq.sel { background-image: linear-gradient(var(--mk-sel), var(--mk-sel)); }
  .sq.check { overflow: hidden; }
  .sq.check::before {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: radial-gradient(circle, rgb(var(--danger-rgb)) 0, rgb(var(--danger-rgb) / .85) 38%, rgb(var(--danger-rgb) / .25) 62%, rgb(var(--danger-rgb) / 0) 74%);
    animation: check-pulse var(--dur-l) var(--ease);
  }
  /* Schach: das Königsfeld schlägt einmal aus (nur transform, kein Neuzeichnen pro Bild) */
  @keyframes check-pulse { 0% { transform: scale(.2); } 55% { transform: scale(1.4); } 100% { transform: scale(1); } }
  /* spezifischer als die Kartenmarken (.sq.spot-*), die denselben box-shadow nutzen */
  .board .squares .sq:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--ink-dark), inset 0 0 0 4px var(--ink); }

  /* Aufgabe: gemeinte Figur (Rahmen) und Zielfelder (gestrichelter Kreis), unter den Figuren */
  .sq.task-piece::before, .sq.task-to::before { content: ''; position: absolute; pointer-events: none; border: max(3px, .7cqw) solid var(--evo); box-shadow: 0 0 0 max(1.5px, .3cqw) rgb(var(--shade-rgb) / .6), inset 0 0 0 max(1.5px, .3cqw) rgb(var(--shade-rgb) / .35); }
  .sq.task-piece::before { inset: 3%; border-radius: var(--r-xs); }
  .sq.task-to::before { inset: 14%; border-style: dashed; border-radius: 50%; background: rgb(var(--evo-rgb) / .22); }
  .sq.move::after { content: ''; position: absolute; inset: 36%; border-radius: 50%; background: var(--mk-move); box-shadow: 0 0 0 2px var(--mk-move-ring); }
  .sq.move.evo::after {
    inset: 31%; background: var(--evo);
    box-shadow: inset 0 0 0 max(1.5px, .32cqw) var(--evo-hi), 0 0 0 max(1.5px, .32cqw) rgb(var(--shade-rgb) / .65);
  }
  .sq.cap::after {
    content: ''; position: absolute; inset: 0;
    background:
      linear-gradient(135deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(225deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(315deg, var(--mk-move) 17%, transparent 17%),
      linear-gradient(45deg, var(--mk-move) 17%, transparent 17%);
  }
  .sq.cap.evo::after {
    background:
      linear-gradient(135deg, var(--evo) 16%, rgb(var(--shade-rgb) / .55) 16% 18.5%, transparent 18.5%),
      linear-gradient(225deg, var(--evo) 16%, rgb(var(--shade-rgb) / .55) 16% 18.5%, transparent 18.5%),
      linear-gradient(315deg, var(--evo) 16%, rgb(var(--shade-rgb) / .55) 16% 18.5%, transparent 18.5%),
      linear-gradient(45deg, var(--evo) 16%, rgb(var(--shade-rgb) / .55) 16% 18.5%, transparent 18.5%);
  }
  .sq.over, .board.can:not(.dragging) .sq:is(.move, .cap):hover { box-shadow: inset 0 0 0 max(2px, .5cqw) rgb(var(--shade-rgb) / .45); }
  .sq.evo.over, .board.can:not(.dragging) .sq.evo:hover { box-shadow: inset 0 0 0 max(2px, .5cqw) var(--evo); }

  .sq:is(.t-hero, .t-champ)::after {
    content: ''; position: absolute; inset: 21%; transform: rotate(45deg); border-radius: var(--r-xs);
    border: max(2px, .45cqw) solid var(--hero); background: rgb(var(--hero-rgb) / .2);
  }
  .sq.t-champ::after { border-color: var(--champ); background: rgb(var(--champ-rgb) / .2); }
  .sq.t-champ.over, .board.can:not(.dragging) .sq.t-champ:hover { box-shadow: inset 0 0 0 max(2px, .5cqw) var(--champ); }
  .board.can:not(.dragging) .sq.t-hero:hover { box-shadow: inset 0 0 0 max(2px, .5cqw) var(--hero); }

  /* Vorschau beim Überfahren eines Fähigkeits-Knopfs */
  .sq.p-hero::before, .sq.p-champ::before {
    content: ''; position: absolute; inset: 8%; border-radius: var(--r-xs); pointer-events: none;
    border: max(1.5px, .35cqw) dashed var(--hero); background: rgb(var(--hero-rgb) / .14);
  }
  .sq.p-champ::before { border-color: var(--champ); background: rgb(var(--champ-rgb) / .15); }

  .coord { position: absolute; font: 600 max(11px, 1.75cqw)/1 var(--ui); color: var(--coord-dark, var(--sq-light)); pointer-events: none; }
  .sq.spot-evo { box-shadow: inset 0 0 0 max(3px, .7cqw) var(--evo); }
  .sq.spot-hero { box-shadow: inset 0 0 0 max(3px, .7cqw) var(--hero); }
  .sq.spot-champ { box-shadow: inset 0 0 0 max(3px, .7cqw) var(--champ); }
  .sq.light .coord { color: var(--coord-light, var(--sq-dark)); }
  /* Als Pseudo-Inhalt: sonst gilt die Koordinate als sichtbare Beschriftung des Felds, die sein Name (aria-label) wiederholen müsste */
  .coord::after { content: attr(data-c); }
  .coord.rank { bottom: 3%; left: 4.5%; }
  .coord.file { bottom: 3%; right: 4.5%; }

  /* Dezenter SVG-Vektor für letzte Helden-/Champion-Aktion */
  .fx-layer { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; pointer-events: none; animation: fx-in var(--dur-l) var(--ease) var(--dur-s) backwards; }
  @keyframes fx-in { from { opacity: 0; } }
  .fx-layer.hero { --fx: var(--hero); }
  .fx-layer.champ { --fx: var(--champ); }
  .fx-halo { fill: none; stroke: rgb(var(--paper-rgb) / .65); stroke-width: 11; stroke-linecap: round; stroke-linejoin: round; }
  .fx-line, .fx-head { fill: none; stroke: var(--fx); stroke-width: 6.5; stroke-linecap: round; stroke-linejoin: round; }
  .fx-halo.dashed, .fx-line.dashed { stroke-dasharray: 18 14; }
  .fx-dot { fill: var(--fx); stroke: rgb(var(--paper-rgb) / .75); stroke-width: 3; }

  .layer { position: absolute; inset: 0; z-index: 2; pointer-events: none; }

  /* Eigene Zeichnungen (Rechtsklick): Töne weg von Evo-Gold, Held-Blau, Champion-Rot */
  .draw-layer { position: absolute; inset: 0; z-index: 3; width: 100%; height: 100%; pointer-events: none; }
  .draw { --d: var(--draw-green); opacity: .78; }
  .draw.red { --d: var(--draw-red); }
  .draw.blue { --d: var(--draw-blue); }
  .draw.violet { --d: var(--draw-violet); }
  path.draw { fill: var(--d); }
  circle.draw { fill: none; stroke: var(--d); stroke-width: 7; }
  .pc.phantom { opacity: .55; }
  .pc { position: absolute; left: 0; top: 0; width: 12.5%; height: 12.5%; }
  /* Geschlagen: kurz kleiner werden und ausblenden statt zu verschwinden */
  .pc.gone { animation: gone var(--dur-m) var(--ease) forwards; }
  .pc.gone > :global(.pv) { animation: gone-shrink var(--dur-m) var(--ease) forwards; }
  @keyframes gone { to { opacity: 0; } }
  @keyframes gone-shrink { to { scale: .78; } }
  /* Matt: der König kippt, nachdem der letzte Zug gelandet ist */
  .pc.mated > :global(.pv) { animation: mated var(--dur-l) var(--ease-io) var(--dur-m) forwards; transform-origin: 50% 88%; }
  @keyframes mated { to { rotate: -14deg; translate: 0 4%; filter: saturate(.5) brightness(.85); } }
  .promo-back { position: absolute; inset: 0; border: 0; padding: 0; background: rgb(var(--shade-rgb) / .55); cursor: default; z-index: 3; }
  .promo { position: absolute; width: 12.5%; height: 50%; display: flex; background: var(--ink); border-radius: var(--r-xs); box-shadow: 0 8px 24px rgb(var(--black-rgb) / .45); overflow: hidden; z-index: 4; }
  .promo button { flex: 1; border: 0; padding: 6%; background: transparent; cursor: pointer; }
  .promo button:hover, .promo button:focus-visible { background: var(--sq-light); }
  .promo button:focus-visible { outline: 3px solid var(--ink-dark); outline-offset: -3px; }
  .promo img { width: 100%; height: 100%; display: block; }

  .ghost { position: fixed; z-index: 50; pointer-events: none; transform: translate(-50%, -50%) scale(1.08); filter: drop-shadow(0 6px 8px rgb(var(--black-rgb) / .35)); }

  /* Ohne Bewegung: sofortige Zustandswechsel, der Endzustand bleibt sichtbar */
  @media (prefers-reduced-motion: reduce) {
    .board { transition: none; }
    .fx-layer, .sq.check::before { animation: none; }
    .sq.flash { animation: none; box-shadow: inset 0 0 0 100px rgb(var(--danger-rgb) / .5); } /* nur Endbild, PuzzleView nimmt es nach kurzer Zeit zurück */
    .pc.mated > :global(.pv) { animation-duration: 0s; animation-delay: 0s; }
  }
  :global(.no-motion) .board { transition: none; }
  :global(.no-motion) .sq.flash { animation: none; box-shadow: inset 0 0 0 100px rgb(var(--danger-rgb) / .5); }
  :global(.no-motion) .fx-layer, :global(.no-motion) .sq.check::before { animation: none; }
  :global(.no-motion) .pc.mated > :global(.pv) { animation-duration: 0s; animation-delay: 0s; }
</style>
