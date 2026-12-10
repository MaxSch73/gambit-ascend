// Links für „Feedback geben“: GitHub-Issue mit Vorlage oder E-Mail, beides nur mit Version, Sprache, Bildschirm.
export const FEEDBACK_EMAIL = ''; // Adresse aus dem Impressum eintragen; leer = keine E-Mail-Alternative

export type FeedbackInfo = { version: string; lang: string; screen: string };

export const feedbackIssueUrl = (i: FeedbackInfo): string =>
  `https://github.com/MaxSch73/gambit-ascend/issues/new?${new URLSearchParams({ template: 'feedback.yml', version: i.version, lang: i.lang, screen: i.screen })}`;

export const feedbackMailUrl = (to: string, i: FeedbackInfo): string =>
  `mailto:${to}?${new URLSearchParams({
    subject: 'Gambit Ascend: Feedback',
    body: `\n\n---\nVersion: ${i.version}\nSprache: ${i.lang}\nBildschirm: ${i.screen}`,
  }).toString().replace(/\+/g, '%20')}`;
