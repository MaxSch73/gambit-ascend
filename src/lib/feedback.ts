// Links für „Feedback geben“: GitHub-Issue mit Vorlage oder E-Mail, beides nur mit Version, Sprache, Bildschirm.
/** Quellcode dieser Fassung; die AGPL verlangt, dass ihn die Seite anbietet (docs/adr/0003-agpl-lizenz.md). */
export const REPO_URL = 'https://github.com/MaxSch73/gambit-ascend';
export const FEEDBACK_EMAIL = 'maxschuller04@gmail.com'; // leer = keine E-Mail-Alternative

export type FeedbackInfo = { version: string; lang: string; screen: string };

export const feedbackIssueUrl = (i: FeedbackInfo): string =>
  `${REPO_URL}/issues/new?${new URLSearchParams({ template: 'feedback.yml', version: i.version, lang: i.lang, screen: i.screen })}`;

export const feedbackMailUrl = (to: string, i: FeedbackInfo): string =>
  `mailto:${to}?${new URLSearchParams({
    subject: 'Gambit Ascend: Feedback',
    body: `\n\n---\nVersion: ${i.version}\nSprache: ${i.lang}\nBildschirm: ${i.screen}`,
  }).toString().replace(/\+/g, '%20')}`;
