// Schalter für gewertete Partien und Rangliste. `false`: Die Oberfläche zeigt keinen Einstieg, ihre Adressen führen mit
// einer Erklärung zur Startseite. Dasselbe steht für den Server in `ranked_open()` (supabase/schema.sql);
// tests/db.test.ts hält beide zusammen. Zum Zurücknehmen beide auf `true`.
export const RANKED_OPEN: boolean = false;
