// Kartenkurs-Anleitung (src/lib/coach.ts) und Fähigkeiten-Leiste (abilityState/deployPlan in src/lib/cards.ts).
// node --no-warnings tests/coach.test.ts
import assert from 'node:assert/strict';
import { legalActions, newGame, play, type Action, type Loadout } from '../src/core/chess.ts';
import { coachSteps, COACH_STEPS, cardUsed, coachPhase, coachRows, coachText } from '../src/lib/coach.ts';
import { readFileSync } from 'node:fs';
import { abilityState, deployPlan, railCards } from '../src/lib/cards.ts';
import { TUTORIAL_PUZZLES, buildPuzzleState, judgeStep } from '../src/lib/puzzles.ts';
import { DICT } from '../src/lib/i18n.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Schritte: Figur wählen → auslösen → Ziel → benutzt', () => {
  const o = { selIsCardPiece: false, aiming: false, used: false };
  for (const slot of ['hero', 'champ'] as const) {
    assert.equal(coachPhase(slot, o), 0);
    assert.equal(coachPhase(slot, { ...o, selIsCardPiece: true }), 1);
    assert.equal(coachPhase(slot, { ...o, selIsCardPiece: true, aiming: true }), 2);
    assert.equal(coachPhase(slot, { ...o, aiming: true, used: true }), 3);
  }
  // Evolution: keine Zielwahl, Auswahl der Figur zeigt die neuen Felder
  assert.equal(coachPhase('evo', { ...o, aiming: true }), 0);
  assert.equal(coachPhase('evo', { ...o, selIsCardPiece: true }), 1);
  assert.equal(coachPhase('evo', { ...o, used: true }), 3);
});

test('Zeilen: genau ein aktiver Schritt, davor erledigt; gelöst = alles erledigt', () => {
  for (const slot of ['evo', 'hero', 'champ'] as const) {
    for (const ph of [0, 1, 2] as const) {
      if (slot === 'evo' && ph === 2) continue;
      const { rows, finishing } = coachRows(slot, ph, false);
      assert.equal(rows.filter((r) => r.active).length, 1, `${slot} ${ph}`);
      assert.ok(rows.every((r, i) => r.done === i < ph), `${slot} ${ph} erledigt`);
      assert.equal(finishing, false);
    }
    const solved = coachRows(slot, 3, true);
    assert.ok(solved.rows.every((r) => r.done && !r.active), `${slot} gelöst`);
    assert.equal(solved.finishing, false);
  }
  // Karte eingesetzt, Aufgabe noch offen: Held/Champion zeigen „zu Ende spielen“, Evolution den dritten Schritt
  assert.deepEqual(coachRows('hero', 3, false), { rows: [{ done: true, active: false }, { done: true, active: false }, { done: true, active: false }], finishing: true });
  assert.equal(coachRows('evo', 3, false).rows[2].active, true);
});

test('Karten ohne Ziel (Schildträger, Bollwerk): kein Schritt „Ziel antippen“', () => {
  assert.deepEqual(coachSteps('hero', 'p'), ['coachHero1', 'coachHero2']);
  assert.deepEqual(coachSteps('hero', 'r'), ['coachHero1', 'coachHero2']);
  for (const [slot, kind] of [['hero', 'n'], ['hero', 'b'], ['champ', 'k'], ['champ', 'q'], ['evo', 'r']] as const) {
    assert.equal(coachSteps(slot, kind).length, 3, `${slot} ${kind}`);
  }
});

test('Bollwerk-Diagramm: weder Schloss noch Schraffur (der Turm ist nicht versteinert)', () => {
  const svg = readFileSync(new URL('../src/lib/CardDiagram.svelte', import.meta.url), 'utf8');
  const bulwark = svg.split("slot === 'hero' && kind === 'r'}")[1].split('{:else if')[0];
  assert.ok(bulwark.includes("pieceUrl(color, 'r')"), 'Abschnitt gefunden');
  assert.ok(!bulwark.includes('-frost'), 'keine Schraffur');
  assert.ok(!bulwark.includes('<g transform'), 'kein Schloss');
});

test('cardUsed: Held/Champion an eigener Aktion, Evolution am Fortschritt', () => {
  const mv: Action = { t: 'move', from: 1, to: 2 };
  const hero: Action = { t: 'hero', from: 1, target: 9 };
  assert.equal(cardUsed('hero', [mv], false), false);
  assert.equal(cardUsed('hero', [mv, hero], false), true);
  assert.equal(cardUsed('champ', [hero], true), false);
  assert.equal(cardUsed('evo', [], true), true);
  assert.equal(cardUsed('evo', [mv], false), false);
});

test('Schritttexte: alle Schlüssel in DE und EN, Held/Champion nennen den Knopf unter dem Brett', () => {
  for (const [slot, keys] of Object.entries(COACH_STEPS)) {
    for (const lang of ['de', 'en'] as const) {
      for (const k of keys) assert.ok(DICT[lang][k].length > 10, `${lang}.${k}`);
      if (slot !== 'evo') {
        const t2 = coachText(DICT[lang][keys[1]], 'Seher', 'Läufer');
        const button = DICT[lang].abilUse.replace('{name}', 'Seher');
        assert.ok(t2.includes(button), `${lang} ${slot}: Knopftext wie in der Leiste`);
        assert.ok(!coachText(DICT[lang][keys[0]], 'Seher', 'Läufer').includes(button), `${lang} ${slot}: Schritt 1 wiederholt Schritt 2 nicht`);
      }
      assert.ok(!coachText(DICT[lang][keys[0]], 'X', 'Y').includes('{'), 'Platzhalter gefüllt');
    }
  }
});

test('Leiste: Zustand der Fähigkeitsknöpfe', () => {
  const base = { abil: null, heroHere: false, champHere: false, canAct: true };
  const hero = { slot: 'hero' as const, canDeploy: true, off: false };
  assert.equal(abilityState(hero, base), 'ready');
  assert.equal(abilityState(hero, { ...base, heroHere: true }), 'here');
  assert.equal(abilityState(hero, { ...base, abil: 'hero' }), 'armed');
  assert.equal(abilityState(hero, { ...base, abil: 'champ' }), 'ready', 'Zielwahl des Champions betrifft den Held nicht');
  assert.equal(abilityState(hero, { ...base, canAct: false, heroHere: true, abil: 'hero' }), 'wait', 'Gegner am Zug: nichts auslösbar');
  assert.equal(abilityState({ ...hero, canDeploy: false }, base), 'wait');
  assert.equal(abilityState({ ...hero, canDeploy: false, off: true }, base), 'used');
  assert.equal(abilityState({ slot: 'evo', canDeploy: false, off: false }, base), 'wait');
});

test('Leiste in der Startstellung: Champion wartet, Held ohne Ziel, nichts einsetzbar', () => {
  const s = newGame({ evo: 'n', hero: 'b', champ: 'k' }, NONE);
  const cards = railCards(s, 'w', 'de', legalActions(s));
  for (const c of cards) assert.notEqual(abilityState(c, { abil: null, heroHere: false, champHere: false, canAct: true }), 'ready', c.slot);
  assert.equal(deployPlan(s, 'w', 'champ', legalActions(s)), null);
  assert.equal(deployPlan(s, 'b', 'hero', legalActions(s)), null, 'Seite nicht am Zug');
});

test('Einsetzen in jeder Kartenkurs-Aufgabe: eine Figur direkt mit ihren Aktionen, mehrere zum Markieren', () => {
  let direct = 0;
  for (const p of TUTORIAL_PUZZLES) {
    if (p.slot === 'evo') continue;
    const s = buildPuzzleState(p.setup);
    const legal = legalActions(s);
    const plan = deployPlan(s, p.setup.turn, p.slot, legal);
    const first = p.steps[0].accept[0];
    if (first.t !== p.slot) continue; // Aufgabe beginnt mit einem normalen Zug
    assert.ok(plan, `${p.id}: Karte zu Beginn einsetzbar`);
    if ('from' in plan) {
      direct++;
      assert.ok(plan.acts.length > 0 && plan.acts.every((a) => a.t === p.slot && a.from === plan.from), p.id);
      // die Lösung liegt unter den angebotenen Aktionen und wird angenommen
      assert.ok(plan.acts.some((a) => JSON.stringify(a) === JSON.stringify(first)), `${p.id}: Lösung über die Leiste erreichbar`);
      assert.notEqual(judgeStep(p, 0, s, first).kind, 'wrong');
    } else {
      assert.ok(plan.mark.length > 1 && plan.mark.every((q) => legal.some((a) => a.t === p.slot && a.from === q)), p.id);
    }
  }
  assert.ok(direct >= 3, 'mindestens drei Aufgaben mit genau einer Kartenfigur');
});

test('Seher: erst ein Läufer frei → direkt gewählt, dann beide frei → beide markiert', () => {
  let s = newGame({ evo: null, hero: 'b', champ: null }, NONE);
  const go = (f: string, t: string) => { s = play(s, { t: 'move', from: sq(f), to: sq(t) })!; };
  go('b1', 'c3'); go('a7', 'a6'); go('g1', 'f3'); go('h7', 'h6'); go('e2', 'e4'); go('b7', 'b6');
  const one = deployPlan(s, 'w', 'hero', legalActions(s));
  assert.ok(one && 'from' in one && one.from === sq('f1'), 'nur Lf1 sieht eine Figur');
  go('d2', 'd4'); go('g7', 'g6');
  const two = deployPlan(s, 'w', 'hero', legalActions(s));
  assert.ok(two && 'mark' in two, 'zwei Läufer: markieren statt raten');
  assert.deepEqual([...two.mark].sort((x, y) => x - y), [sq('c1'), sq('f1')]);
  assert.equal(two.kind, 'b');
});


