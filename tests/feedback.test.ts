// Feedback-Links (GitHub-Issue, E-Mail). Aufruf: node --no-warnings tests/feedback.test.ts
import assert from 'node:assert/strict';
import { feedbackIssueUrl, feedbackMailUrl, FEEDBACK_EMAIL } from '../src/lib/feedback.ts';

const info = { version: 'p6:abc123', lang: 'de', screen: 'game' };

const issue = new URL(feedbackIssueUrl(info));
assert.equal(issue.origin + issue.pathname, 'https://github.com/MaxSch73/gambit-ascend/issues/new');
assert.equal(issue.searchParams.get('template'), 'feedback.yml');
assert.equal(issue.searchParams.get('version'), 'p6:abc123');
assert.equal(issue.searchParams.get('lang'), 'de');
assert.equal(issue.searchParams.get('screen'), 'game');
assert.deepEqual([...issue.searchParams.keys()].sort(), ['lang', 'screen', 'template', 'version']); // keine weiteren Nutzerdaten

const mail = feedbackMailUrl('beispiel@example.org', info);
assert.ok(mail.startsWith('mailto:beispiel@example.org?'));
const body = new URLSearchParams(mail.split('?')[1]).get('body') ?? '';
assert.ok(body.includes('p6:abc123') && body.includes('de') && body.includes('game'));
assert.ok(new URLSearchParams(mail.split('?')[1]).get('subject'));

// Sonderzeichen werden kodiert, nicht als Parameter gelesen
assert.equal(new URL(feedbackIssueUrl({ ...info, screen: 'a&b=c' })).searchParams.get('screen'), 'a&b=c');

// Adresse kommt aus dem Impressum und steht noch nicht fest: leer = keine E-Mail-Alternative
assert.equal(typeof FEEDBACK_EMAIL, 'string');
console.log('feedback.test.ts ok');
