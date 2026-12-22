// Anmelde- und Registrierungsformular (src/lib/accountForm.ts): node --no-warnings tests/accountForm.test.ts
import assert from 'node:assert/strict';
import { checkAccountForm, defaultAccMode, isValidName, looksLikeEmail, suggestName, NAME_MAX, PW_MIN } from '../src/lib/accountForm.ts';
import { DICT } from '../src/lib/i18n.ts';

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Startreiter: neu auf dem Gerät → Registrieren, sonst Anmelden', () => {
  assert.equal(defaultAccMode(false, false), 'up');
  assert.equal(defaultAccMode(true, false), 'in');
  assert.equal(defaultAccMode(false, true), 'in');
});

test('E-Mail: grobe Form, Rest prüft der Server', () => {
  for (const ok of ['a@b.de', ' max.mustermann+x@sub.example.org ', 'ä@ö.at']) assert.ok(looksLikeEmail(ok), ok);
  for (const bad of ['', 'a', 'a@', '@b.de', 'a@b', 'a b@c.de', 'a@@b.de', 'a@b..de', 'a@.de']) assert.equal(looksLikeEmail(bad), false, bad);
});

test('Registrieren: Name 2–20 Zeichen (ohne Rand), E-Mail, Passwort ab 6 Zeichen', () => {
  const ok = { name: 'Max', email: 'max@example.org', password: 'x'.repeat(PW_MIN) };
  assert.deepEqual(checkAccountForm('up', ok), {});
  assert.deepEqual(checkAccountForm('up', { ...ok, name: ' M ' }), { name: 'accErrName' });
  assert.deepEqual(checkAccountForm('up', { ...ok, name: 'x'.repeat(NAME_MAX + 1) }), { name: 'accErrName' });
  assert.deepEqual(checkAccountForm('up', { ...ok, password: 'x'.repeat(PW_MIN - 1) }), { password: 'accErrPwShort' });
  assert.deepEqual(checkAccountForm('up', { name: '', email: '', password: '' }), { name: 'accErrName', email: 'accErrEmail', password: 'accErrPwShort' });
});

test('Namensregel: A–Z, Ziffern, dazwischen einzeln _ oder -', () => {
  for (const ok of ['Ab', 'Max', 'a-b_c9', 'x'.repeat(NAME_MAX)]) assert.ok(isValidName(ok), ok);
  for (const bad of ['', 'M', 'x'.repeat(NAME_MAX + 1), 'Max Muster', 'Jörg', 'Ma' + String.fromCodePoint(0x200b) + 'x', 'Мах', 'Max\n', 'Ma--x', 'Ma_-x', '-Max', 'Max-', '_Max', 'Max_']) {
    assert.equal(isValidName(bad), false, JSON.stringify(bad));
  }
  const form = { email: 'a@b.de', password: 'x'.repeat(PW_MIN) };
  assert.deepEqual(checkAccountForm('up', { ...form, name: 'Jörg' }), { name: 'accErrName' });
  assert.deepEqual(checkAccountForm('up', { ...form, name: ' Max ' }), {});
  assert.equal(suggestName('Max Muster', []), '');
});

test('Anmelden: Name egal, Passwort nur nicht leer (alte Konten dürfen kurze Passwörter haben)', () => {
  assert.deepEqual(checkAccountForm('in', { name: '', email: 'a@b.de', password: '1' }), {});
  assert.deepEqual(checkAccountForm('in', { name: '', email: 'a@b.de', password: '' }), { password: 'accErrPwMissing' });
});

test('Jeder Feldfehler hat einen Text in DE und EN', () => {
  const keys = new Set<string>();
  for (const mode of ['in', 'up'] as const) for (const v of Object.values(checkAccountForm(mode, { name: '', email: '', password: '' }))) keys.add(v!);
  for (const k of keys) for (const lang of ['de', 'en'] as const) assert.ok((DICT[lang] as Record<string, string>)[k]?.length > 5, `${lang}.${k}`);
});

test('Namensvorschlag: lokaler Name, aber nicht der Platzhalter und nur in gültiger Länge', () => {
  const ph = [DICT.de.defaultPlayer, DICT.en.defaultPlayer];
  assert.equal(suggestName('  Kasia ', ph), 'Kasia');
  assert.equal(suggestName(DICT.de.defaultPlayer, ph), '');
  assert.equal(suggestName(DICT.en.defaultPlayer, ph), '');
  assert.equal(suggestName('K', ph), '');
  assert.equal(suggestName('x'.repeat(NAME_MAX + 1), ph), '');
});

console.log(`\n${count} Tests ok`);
