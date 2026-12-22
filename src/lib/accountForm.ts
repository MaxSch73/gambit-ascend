// Anmelde- und Registrierungsformular: reine Regeln ohne Supabase und ohne DOM (Anzeige in AccountPanel.svelte).
// Die Grenzen spiegeln supabase/schema.sql (Namensregel im Trigger profiles_name_check) und die Passwortregel von Supabase Auth (mindestens 6 Zeichen).
import type { DictKey } from './i18n.ts';

export type AccMode = 'in' | 'up';
export type AccField = 'name' | 'email' | 'password';
export type FieldProblem = Extract<DictKey, 'accErrEmail' | 'accErrPwShort' | 'accErrPwMissing' | 'accErrName'>;

/** Merker „auf diesem Gerät gab es schon ein Konto“: dann öffnet das Konto-Fenster mit „Anmelden“ statt „Registrieren“. */
export const HAD_ACCOUNT_KEY = 's27:hadAccount';
export const PW_MIN = 6;
export const NAME_MIN = 2;
export const NAME_MAX = 20;
/** A–Z, a–z, Ziffern, dazwischen einzeln _ oder -, in den Grenzen oben. Die Sperrliste kennt nur der Server. */
export const isValidName = (n: string): boolean => n.length >= NAME_MIN && n.length <= NAME_MAX && /^[A-Za-z0-9]+([_-][A-Za-z0-9]+)*$/.test(n);

/** Wer noch nie ein Konto auf diesem Gerät hatte, will meist eines anlegen. */
export const defaultAccMode = (hadAccount: boolean, hasSession: boolean): AccMode => (hadAccount || hasSession ? 'in' : 'up');

/** Grobe Prüfung wie `type="email"`: genau ein @, Punkt im Domainteil, keine Leerzeichen. Den Rest prüft der Server. */
export const looksLikeEmail = (s: string): boolean => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s.trim());

/** Startname fürs Konto: der bisher lokal genutzte Name, wenn er gültig und nicht der Platzhalter ist. */
export function suggestName(local: string, placeholders: readonly string[]): string {
  const n = local.trim();
  if (!isValidName(n) || placeholders.includes(n)) return '';
  return n;
}

/** Probleme je Feld (leer = absendbar). Beim Anmelden zählt nur, dass etwas eingetragen ist: Länge prüft dort der Server. */
export function checkAccountForm(
  mode: AccMode,
  v: { name: string; email: string; password: string },
): Partial<Record<AccField, FieldProblem>> {
  const out: Partial<Record<AccField, FieldProblem>> = {};
  if (mode === 'up') {
    if (!isValidName(v.name.trim())) out.name = 'accErrName';
  }
  if (!looksLikeEmail(v.email)) out.email = 'accErrEmail';
  if (mode === 'up' && v.password.length < PW_MIN) out.password = 'accErrPwShort';
  else if (mode === 'in' && v.password.length === 0) out.password = 'accErrPwMissing';
  return out;
}
