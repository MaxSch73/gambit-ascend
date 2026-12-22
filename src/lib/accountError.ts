// Fehler des Konto-Dienstes (Supabase Auth/PostgREST) -> Schlüssel eines Anzeigetexts. Rein, nie die Rohmeldung.
import type { DictKey } from './i18n.ts';

type Err = { code?: string; message?: string; status?: number; name?: string } | null | undefined | string;

export type AccountErrorKey = Extract<DictKey,
  'accErrLogin' | 'accErrExists' | 'accErrUnconfirmed' | 'accErrRate' | 'accErrOffline' | 'accErrCaptcha' | 'accErrGeneric' | 'accNameTaken' | 'accNameBlocked' | 'accErrName' | 'rankedRunning'>;

export function accountErrorKey(e: unknown): AccountErrorKey {
  if (!e || typeof e !== 'object') return 'accErrGeneric';
  const { code, message = '', status, name } = e as Exclude<Err, string | null | undefined>;
  const m = message.toLowerCase();
  if (code === '23505') return 'accNameTaken'; // eindeutiger Index auf profiles.name
  if (m.includes('partie läuft bereits')) return 'rankedRunning'; // join_queue in supabase/schema.sql
  // Namens-Trigger in supabase/schema.sql: Regel und Sperrliste unterscheidet nur die Meldung
  if (code === '23514') return m.includes('namensregel') ? 'accErrName' : 'accNameBlocked';
  if (code === 'invalid_credentials' || m.includes('invalid login credentials')) return 'accErrLogin';
  if (code === 'user_already_exists' || m.includes('already registered')) return 'accErrExists';
  if (code === 'email_not_confirmed' || m.includes('email not confirmed')) return 'accErrUnconfirmed';
  if (status === 429 || code?.includes('rate_limit')) return 'accErrRate';
  if (code === 'captcha_failed' || m.includes('captcha')) return 'accErrCaptcha';
  if (name === 'AuthRetryableFetchError' || m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) return 'accErrOffline';
  return 'accErrGeneric';
}
