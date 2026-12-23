// Zuordnung Konto-Fehler -> Textschlüssel. Aufruf: node --no-warnings tests/accountError.test.ts
import assert from 'node:assert/strict';
import { accountErrorKey } from '../src/lib/accountError.ts';
import { t } from '../src/lib/i18n.ts';

const k = accountErrorKey;
assert.equal(k({ code: 'invalid_credentials', message: 'Invalid login credentials' }), 'accErrLogin');
assert.equal(k({ message: 'Invalid login credentials' }), 'accErrLogin');
assert.equal(k({ code: '23505' }), 'accNameTaken');
assert.equal(k({ code: '23514' }), 'accNameBlocked');
// gleicher Code für Regel und Sperrliste, die Meldung des Triggers unterscheidet sie (supabase/schema.sql)
assert.equal(k({ code: '23514', message: 'namensregel verletzt' }), 'accErrName');
assert.equal(k({ code: '23514', message: 'name gesperrt' }), 'accNameBlocked');
assert.equal(k({ code: 'user_already_exists' }), 'accErrExists');
assert.equal(k({ code: 'email_not_confirmed' }), 'accErrUnconfirmed');
assert.equal(k({ message: 'Email not confirmed' }), 'accErrUnconfirmed');
assert.equal(k({ code: 'over_request_rate_limit', status: 429 }), 'accErrRate');
assert.equal(k({ code: 'over_email_send_rate_limit' }), 'accErrRate');
assert.equal(k({ status: 429 }), 'accErrRate');
assert.equal(k({ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }), 'accErrOffline');
assert.equal(k(new TypeError('Failed to fetch')), 'accErrOffline');
assert.equal(k({ code: 'captcha_failed' }), 'accErrCaptcha');
assert.equal(k({ code: 'P0001', message: 'partie läuft bereits' }), 'rankedRunning');
// unbekannt: nie die Rohmeldung
assert.equal(k({ message: 'Some weird internal thing' }), 'accErrGeneric');
assert.equal(k('boom'), 'accErrGeneric');
assert.equal(k(null), 'accErrGeneric');
// Texte da, in beiden Sprachen, ohne Rohmeldung durchzureichen
for (const key of ['accErrLogin', 'accErrExists', 'accErrUnconfirmed', 'accErrRate', 'accErrOffline', 'accErrCaptcha', 'accErrGeneric', 'rankedRunning'] as const) {
  assert.ok(t('de')[key] && t('en')[key] && t('de')[key] !== t('en')[key], key);
}
console.log('ok Konto-Fehlertexte');
