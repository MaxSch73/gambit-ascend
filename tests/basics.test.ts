// Tests für den Grundkurs: node --no-warnings tests/basics.test.ts
import assert from 'node:assert/strict';
import { fileOf, inCheck, legalActions, other, play, sameAction, type Action, type State } from '../src/core/chess.ts';
import { BASICS, BASICS_KEY, BASICS_TASKS } from '../src/lib/basics.ts';
import { PUZZLES, buildPuzzleState, judgeStep, parseSq } from '../src/lib/puzzles.ts';

let count = 0;
const test = (name: string, fn: () => void) => {
  fn();
  count++;
  console.log('ok', name);
};

test('Lektionen: feste Reihenfolge, jede mit Aufgabe, IDs eindeutig und getrennt von den Karten-Rätseln', () => {
  assert.deepEqual(
    BASICS.map((l) => l.id),
    ['pieces', 'capture', 'check', 'mate', 'stalemate', 'castle', 'enpassant', 'promotion'],
  );
  assert.equal(BASICS_KEY, 's27:basics');
  for (const l of BASICS) assert.ok(l.tasks.length >= 1, l.id + ': mindestens eine Aufgabe');
  const ids = BASICS_TASKS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'eindeutige Aufgaben-IDs');
  const cards = new Set(PUZZLES.map((p) => p.id));
  for (const id of ids) assert.ok(!cards.has(id), id + ': kollidiert mit Karten-Rätsel');
});

test('Zweisprachig: Titel, Einleitung und alle Aufgabentexte in DE und EN gefüllt', () => {
  const ok = (t: { de: string; en: string }, what: string) => {
    assert.ok(t.de.trim().length >= 3, what + '.de zu kurz');
    assert.ok(t.en.trim().length >= 3, what + '.en zu kurz');
  };
  for (const l of BASICS) {
    ok(l.title, l.id + '.title');
    ok(l.intro, l.id + '.intro');
    for (const t of l.tasks) for (const f of ['title', 'prompt', 'hint', 'success'] as const) ok(t[f], t.id + '.' + f);
  }
});

test('Stellungen: nur Grundschach, gültig, Weiß am Zug, Gegner nicht im Schach', () => {
  for (const t of BASICS_TASKS) {
    assert.equal(t.generic, true, t.id + ': generic');
    assert.deepEqual(t.setup.loadout.w, { evo: null, hero: null, champ: null }, t.id + ': keine Karten');
    assert.deepEqual(t.setup.loadout.b, { evo: null, hero: null, champ: null }, t.id + ': keine Karten');
    const seen = new Set<number>();
    for (const p of t.setup.pieces) {
      assert.ok(!seen.has(p.sq), t.id + ': doppeltes Feld');
      seen.add(p.sq);
    }
    for (const c of ['w', 'b'] as const) assert.equal(t.setup.pieces.filter((p) => p.c === c && p.k === 'k').length, 1, t.id + ': ein König je Farbe');
    const s = buildPuzzleState(t.setup);
    assert.equal(s.turn, 'w');
    assert.equal(inCheck(s, other(s.turn)), false, t.id + ': Gegner darf nicht im Schach stehen');
    assert.equal(inCheck(s, s.turn), t.id === 'basics-check-escape' || t.id === 'basics-check-block', t.id + ': Schach zu Beginn');
    assert.ok(legalActions(s).length > 0, t.id + ': hat Züge');
  }
});

// Eindeutigkeit über die echte Engine: Die akzeptierten Züge sind genau die, die das Aufgabenziel erreichen.
type Goal = (s: State, a: Action, n: State) => boolean;
const to = (sq: string): Goal => (_s, a) => a.t === 'move' && a.to === parseSq(sq);
const mate: Goal = (_s, _a, n) => n.result?.reason === 'mate';
const captures: Goal = (s, a) => a.t === 'move' && !!s.board[a.to];
const any: Goal = () => true;
const castleDir = (dir: number): Goal => (s, a) => a.t === 'move' && s.board[a.from]?.k === 'k' && fileOf(a.to) - fileOf(a.from) === 2 * dir;
const GOALS: Record<string, Goal> = {
  'basics-pieces-pawn': to('e4'),
  'basics-pieces-knight': to('f3'),
  'basics-pieces-bishop': to('h6'),
  'basics-pieces-rook': to('a5'),
  'basics-pieces-queen': to('h5'),
  'basics-pieces-king': to('d5'),
  'basics-capture-rook': captures,
  'basics-capture-pawn': captures,
  'basics-check-give': (_s, _a, n) => inCheck(n, 'b'),
  'basics-check-escape': any,
  'basics-check-block': any,
  'basics-mate-backrank': mate,
  'basics-mate-queen': mate,
  'basics-stalemate-trap': mate,
  'basics-castle-short': castleDir(1),
  'basics-castle-long': castleDir(-1),
  'basics-enpassant-capture': (s, a) => a.t === 'move' && s.board[a.from]?.k === 'p' && a.to === s.ep,
  'basics-promotion-queen': (_s, a) => a.t === 'move' && a.promo === 'q',
  'basics-promotion-knight': (_s, a, n) => a.t === 'move' && !!a.promo && inCheck(n, 'b'),
};
const key = (a: Action) => JSON.stringify(a);

test('Jede Aufgabe hat eine gültige, eindeutige Lösung (accept = Zielzüge der Engine)', () => {
  assert.deepEqual(Object.keys(GOALS).sort(), BASICS_TASKS.map((t) => t.id).sort(), 'jede Aufgabe hat ein Ziel im Test');
  for (const t of BASICS_TASKS) {
    assert.equal(t.steps.length, 1, t.id + ': ein Schritt');
    const s = buildPuzzleState(t.setup);
    const legal = legalActions(s);
    const good = legal.filter((a) => GOALS[t.id](s, a, play(s, a)!));
    const accept = t.steps[0].accept;
    for (const a of accept) assert.ok(legal.some((l) => sameAction(l, a)), t.id + ': Lösung nicht legal ' + key(a));
    assert.deepEqual(accept.map(key).sort(), good.map(key).sort(), t.id + ': accept = Zielzüge');
    assert.ok(play(s, accept[0]), t.id + ': play() nimmt die Lösung an');
  }
});

test('Besonderheiten: Matt endet die Partie, Patt-Falle existiert, en passant nutzt das Feld', () => {
  const m = BASICS_TASKS.filter((t) => t.id.startsWith('basics-mate-'));
  for (const t of m) assert.deepEqual(play(buildPuzzleState(t.setup), t.steps[0].accept[0])!.result, { winner: 'w', reason: 'mate' });
  const trap = buildPuzzleState(BASICS_TASKS.find((t) => t.id === 'basics-stalemate-trap')!.setup);
  assert.ok(legalActions(trap).some((a) => play(trap, a)!.result?.reason === 'stalemate'), 'ein Zug wäre Patt');
  const ep = buildPuzzleState(BASICS_TASKS.find((t) => t.id === 'basics-enpassant-capture')!.setup);
  assert.equal(ep.ep, parseSq('d6'));
  const after = play(ep, BASICS_TASKS.find((t) => t.id === 'basics-enpassant-capture')!.steps[0].accept[0])!;
  assert.equal(after.board[parseSq('d5')], null, 'schwarzer Bauer geschlagen');
  const cs = buildPuzzleState(BASICS_TASKS.find((t) => t.id === 'basics-castle-short')!.setup);
  const rc = play(cs, BASICS_TASKS.find((t) => t.id === 'basics-castle-short')!.steps[0].accept[0])!;
  assert.equal(rc.board[parseSq('f1')]?.k, 'r', 'Turm springt neben den König');
});

test('Fehlzug-Gründe: jeder hinterlegte Fehlzug ist legal, wird als falsch bewertet und liefert seinen Grund', () => {
  let n = 0;
  for (const t of [...BASICS_TASKS, ...PUZZLES]) {
    t.steps.forEach((step, i) => {
      const s = buildPuzzleState(t.setup); // Gründe gibt es nur für Einschritt-Aufgaben (Grundkurs), dort ist Schritt 0 die Ausgangsstellung
      for (const w of step.wrong ?? []) {
        assert.equal(i, 0, t.id + ': Fehlzug-Gründe nur im ersten Schritt');
        assert.ok(legalActions(s).some((a) => sameAction(a, w.action)), t.id + ': Fehlzug nicht legal');
        assert.ok(!step.accept.some((a) => sameAction(a, w.action)), t.id + ': Fehlzug ist zugleich Lösung');
        const r = judgeStep(t, i, s, w.action);
        assert.equal(r.kind, 'wrong', t.id);
        assert.deepEqual(r.kind === 'wrong' && r.why, w.why, t.id + ': Grund fehlt');
        assert.ok(w.why.de.trim().length >= 10 && w.why.en.trim().length >= 10, t.id + ': Grund de/en');
        n++;
      }
    });
  }
  assert.ok(n >= 20, 'Gründe vorhanden: ' + n);
  // Playtest-Fall: König d4 statt d5
  const king = BASICS_TASKS.find((t) => t.id === 'basics-pieces-king')!;
  const r = judgeStep(king, 0, buildPuzzleState(king.setup), { t: 'move', from: parseSq('e4'), to: parseSq('d4') });
  assert.ok(r.kind === 'wrong' && r.why?.de.includes('d4'));
  // Fehlzug ohne hinterlegten Grund: falsch, aber ohne Grund
  const rook = BASICS_TASKS.find((t) => t.id === 'basics-pieces-rook')!;
  const other = judgeStep(rook, 0, buildPuzzleState(rook.setup), { t: 'move', from: parseSq('a1'), to: parseSq('a2') });
  assert.deepEqual(other, { kind: 'wrong' });
});

console.log('ALLE ' + count + ' Grundkurs-Tests bestanden.');
