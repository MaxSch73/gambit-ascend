// Konto, Warteschlange und Rangliste über Supabase. Ohne eingetragenes Projekt ist alles abgeschaltet.
// Die Bibliothek wird erst beim ersten Gebrauch geladen, damit Offline-Spieler sie nie herunterladen.
import type { SupabaseClient } from '@supabase/supabase-js';
import { PROVISIONAL_RD } from '../core/glicko.ts';
import { formatRating } from './ratingText.ts';
import type { Action, Color, Loadout } from '../core/chess.ts';
import { parseRecord, parseSeatKeys, type RankedRecord, type SeatKeys } from '../core/ranked.ts';
import type { Reply } from '../core/rankedFlow.ts';
import { accountErrorKey, type AccountErrorKey } from './accountError.ts';
import { needsAccountCheck } from './route.ts';
import { withMyCards, withMyKeys, type MatchRow } from './dataExport.ts';
import { keysWithPrefix, readText, writeText } from './storage.ts';
import { RANKED_OPEN } from './rankedOpen.ts';
import { HAD_ACCOUNT_KEY, defaultAccMode, type AccMode } from './accountForm.ts';

const URL_ = globalThis.URL; // `URL` ist unten die Projektadresse

// Öffentliche Projektdaten: Der anon-Key ist für den Browser gedacht, geschützt wird über RLS (supabase/schema.sql).
const URL = (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const onlineEnabled = !!(URL && KEY);
/** Zeigt die Oberfläche Einstiege zu gewerteten Partien und Rangliste? */
export const rankedShown = onlineEnabled && RANKED_OPEN;

export interface Profile { id: string; name: string; rating: number; /** Unsicherheit; über PROVISIONAL_RD = vorläufig. Fehlt in Ranglisten-Zeilen (dort nur sichere). */ rd?: number; games: number; wins: number; draws: number; losses: number }
export interface RankedMatch { id: string; room: string; tc: string; format: string; color: Color; opponent: Profile }

export const account = $state<{ ready: boolean; userId: string | null; email: string | null; profile: Profile | null; isAdmin: boolean; /** Neues Google-Konto, noch ohne selbst gewählten Namen */ namePending: boolean }>({
  ready: !onlineEnabled,
  userId: null,
  email: null,
  profile: null,
  isAdmin: false,
  namePending: false,
});

let client: SupabaseClient | null = null;
async function sb(): Promise<SupabaseClient> {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    // PKCE schickt den Login-Code als ?code=, so bleibt der #room=-Hash der App unberührt
    client = createClient(URL, KEY, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } });
    client.auth.onAuthStateChange((_e, session) => {
      // Callback darf nicht awaiten (Supabase-Deadlock), darum entkoppelt
      setTimeout(() => void setUser(session?.user), 0);
    });
  }
  return client;
}

export const provisionalRating = (p: Pick<Profile, 'rd'>) => p.rd !== undefined && p.rd > PROVISIONAL_RD;

/** Wertung als Text, mit „?“ solange vorläufig. */
export const ratingLabel = (p: Pick<Profile, 'rating' | 'rd'>, word?: string) => formatRating(p.rating, provisionalRating(p), word);

const PROFILE_COLS = 'id, name, rating, rd, games, wins, draws, losses';

async function loadProfile(id: string): Promise<Profile | null> {
  const { data } = await (await sb()).from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle();
  return (data as Profile | null) ?? null;
}

/** Admin-Kennzeichen (nur lesbar; setzt der Maintainer im SQL Editor). Die Spalte selbst ist nicht lesbar, nur der RPC `is_admin`. */
async function loadIsAdmin(): Promise<boolean> {
  const { data } = await (await sb()).rpc('is_admin');
  return data === true;
}

/** Noch kein eigener Name gewählt? Wie beim Admin-Kennzeichen nur über den RPC lesbar. */
async function loadNamePending(): Promise<boolean> {
  const { data } = await (await sb()).rpc('name_pending');
  return data === true;
}

async function setUser(u: { id: string; email?: string } | null | undefined) {
  if (u) writeText(HAD_ACCOUNT_KEY, '1'); // Konto-Fenster öffnet danach mit „Anmelden“ (accountForm.ts)
  account.userId = u?.id ?? null;
  account.email = u?.email ?? null;
  const namePending = u ? await loadNamePending() : false;
  account.profile = u ? await loadProfile(u.id) : null;
  account.namePending = namePending;
  account.isAdmin = u ? await loadIsAdmin() : false;
  account.ready = true;
}

export async function initAccount(): Promise<void> {
  if (!onlineEnabled) return;
  // Ohne Sitzung und ohne Login-Rücksprung kein Supabase beim Start (rund 220 kB); Anmelden lädt es dann über sb().
  if (!needsAccountCheck(keysWithPrefix('sb-'), location.search, location.hash)) {
    account.ready = true;
    return;
  }
  try {
    const { data } = await (await sb()).auth.getSession();
    await setUser(data.session?.user);
  } catch {
    account.ready = true;
  }
}

export async function refreshProfile(): Promise<void> {
  if (account.userId) account.profile = await loadProfile(account.userId);
}

const redirect = () => location.origin + location.pathname;

/** Textschlüssel des Fehlers (accountErrorKey), 'confirm' (E-Mail bestätigen) oder null bei Erfolg. */
export type AccResult = AccountErrorKey | 'confirm' | null;
export async function signUp(email: string, password: string, name: string, captchaToken?: string): Promise<AccResult> {
  const { data, error } = await (await sb()).auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: redirect(), captchaToken } });
  if (error) return accountErrorKey(error);
  return data.session ? null : 'confirm';
}

/** Bestätigungsmail der Registrierung noch einmal schicken. */
export async function resendConfirm(email: string, captchaToken?: string): Promise<AccResult> {
  const { error } = await (await sb()).auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirect(), captchaToken } });
  return error ? accountErrorKey(error) : null;
}

/** Reiter, mit dem das Konto-Fenster öffnet, wenn kein Einstieg einen vorgibt. */
export const accountStartMode = (): AccMode => defaultAccMode(readText(HAD_ACCOUNT_KEY, '') === '1', keysWithPrefix('sb-').length > 0);

export async function signIn(email: string, password: string, captchaToken?: string): Promise<AccResult> {
  const { error } = await (await sb()).auth.signInWithPassword({ email, password, options: { captchaToken } });
  return error ? accountErrorKey(error) : null;
}

export async function signInGoogle(): Promise<AccResult> {
  const { error } = await (await sb()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } });
  return error ? accountErrorKey(error) : null;
}

export async function resetPassword(email: string, captchaToken?: string): Promise<AccResult> {
  const { error } = await (await sb()).auth.resetPasswordForEmail(email, { redirectTo: redirect(), captchaToken });
  return error ? accountErrorKey(error) : null;
}

export async function signOut(): Promise<void> {
  await (await sb()).auth.signOut();
}

/** Alle eigenen Daten (RPC export_my_data) als JSON-Datei herunterladen. */
export async function downloadMyData(): Promise<AccResult> {
  const c = await sb();
  const { data, error } = await c.rpc('export_my_data');
  if (error) return accountErrorKey(error);
  // Karten und gewechselte Schlüssel stehen nicht in export_my_data; die Leseregel gibt nur eigene Partien frei. In Seiten, weil die Schnittstelle Antworten kürzt.
  const PAGE = 1000;
  const rows: MatchRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await c.from('matches').select('id, loadout_w, loadout_b, setup_w, setup_b, keys_w, keys_b').order('id').range(from, from + PAGE - 1);
    if (page.error) return accountErrorKey(page.error);
    rows.push(...(page.data as MatchRow[]));
    if (page.data.length < PAGE) break;
  }
  const url = URL_.createObjectURL(new Blob([JSON.stringify(withMyKeys(withMyCards(data, rows), rows), null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gambit-ascend-daten.json';
  a.click();
  URL_.revokeObjectURL(url);
  return null;
}

/** Eigenes Konto löschen (RPC delete_account in supabase/schema.sql), danach lokal abmelden. */
export async function deleteAccount(): Promise<AccResult> {
  const c = await sb();
  const { error } = await c.rpc('delete_account');
  if (error) return accountErrorKey(error);
  await c.auth.signOut({ scope: 'local' });
  return null;
}

export async function rename(name: string): Promise<AccResult> {
  if (!account.userId) return 'accErrGeneric';
  const { error } = await (await sb()).from('profiles').update({ name }).eq('id', account.userId);
  if (error) return accountErrorKey(error);
  account.namePending = false;
  await refreshProfile();
  return null;
}

/** Namenswahl überspringen: Das Speichern des vorhandenen Namens erledigt die Frage (Trigger in supabase/schema.sql). */
export async function keepName(): Promise<void> {
  const name = account.profile?.name;
  account.namePending = false; // sofort, die Frage ist beantwortet
  if (name) await rename(name).catch(() => {}); // ohne Netz fragt der nächste Start noch einmal
}

/** Sucht einen Gegner. Liefert die Partie-ID, falls sofort einer gefunden wurde. */
export async function joinQueue(tc: string, format: string): Promise<string | null> {
  const { data, error } = await (await sb()).rpc('join_queue', { p_tc: tc, p_format: format });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function pollQueue(): Promise<string | null> {
  const { data, error } = await (await sb()).rpc('poll_queue');
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function leaveQueue(): Promise<void> {
  if (client) await client.rpc('leave_queue');
}

export async function loadMatch(id: string): Promise<RankedMatch | null> {
  const c = await sb();
  const { data } = await c.from('matches').select('id, room, tc, format, white, black').eq('id', id).maybeSingle();
  if (!data || !account.userId) return null;
  const color: Color = data.white === account.userId ? 'w' : 'b';
  const opp = await loadProfile(color === 'w' ? data.black : data.white);
  if (!opp) return null;
  return { id: data.id, room: data.room, tc: data.tc, format: data.format, color, opponent: opp };
}

/** Zeile der eigenen Partie mit den verbuchten Wertungsänderungen (leer/active, bis der Server gewertet hat). */
export async function matchResult(id: string) {
  const { data } = await (await sb()).from('matches').select('white, black, status, delta_w, delta_b, rating_w, rating_b').eq('id', id).maybeSingle();
  return data;
}

/** Tab wird geschlossen: Suche sofort verlassen (keepalive überlebt das Entladen). Sonst fällt man nach 20 s raus. */
export function leaveQueueOnExit(): void {
  if (!client) return;
  void client.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token;
    if (!token) return;
    void fetch(`${URL}/rest/v1/rpc/leave_queue`, {
      method: 'POST', keepalive: true, body: '{}',
      headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    }).catch(() => {});
  });
}

// ---------- Gewertete Partie: Schlüssel, Karten, signierte Züge (src/core/ranked.ts) ----------

export async function registerKey(match: string, pub: string): Promise<void> {
  const { error } = await (await sb()).rpc('register_key', { p_match: match, p_key: pub });
  if (error) throw error;
}

/** Öffentliche Schlüssel beider Seiten samt Wechseln, sobald registriert. */
export async function matchKeys(match: string): Promise<Record<Color, SeatKeys>> {
  const { data } = await (await sb()).from('matches').select('key_w, key_b, keys_w, keys_b').eq('id', match).maybeSingle();
  return { w: parseSeatKeys(data?.key_w, data?.keys_w), b: parseSeatKeys(data?.key_b, data?.keys_b) };
}

/** Neuer Schlüssel für die eigene Seite (Gerätewechsel); gibt den Halbzug zurück, ab dem er gilt. */
export async function switchKey(match: string, pub: string): Promise<number> {
  const { data, error } = await (await sb()).rpc('switch_key', { p_match: match, p_key: pub });
  if (error) throw error;
  return data as number;
}

/** Die laufende gewertete Partie des Spielers (mit eigenem Schlüssel, höchstens einen Tag alt) oder null. */
export async function runningMatch(): Promise<string | null> {
  if (!account.userId) return null;
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data } = await (await sb()).from('matches').select('id, white, key_w, key_b').eq('status', 'active').gte('created_at', since).order('created_at', { ascending: false }).limit(5);
  return data?.find((m) => (m.white === account.userId ? m.key_w : m.key_b))?.id ?? null;
}

/** Vom Server gespeicherte, signaturgeprüfte Züge (Halbzug, Aktion) in Reihenfolge. */
export async function matchActs(match: string): Promise<{ ply: number; action: Action }[]> {
  const { data } = await (await sb()).from('match_records').select('ply, action').eq('match_id', match).eq('kind', 'act').order('ply');
  return (data ?? []).flatMap((r) => { const p = parseRecord({ ply: r.ply, kind: 'act', by: 'w', sig: '', action: r.action }); return p?.action ? [{ ply: p.ply, action: p.action }] : []; });
}

export async function commitSetup(match: string, commit: string): Promise<void> {
  const { error } = await (await sb()).rpc('commit_setup', { p_match: match, p_commit: commit });
  if (error) throw error;
}

export async function reportLoadout(match: string, lo: Loadout, nonce: string, commit: string): Promise<void> {
  const { error } = await (await sb()).rpc('report_loadout', { p_match: match, p_lo: lo, p_nonce: nonce, p_commit: commit });
  if (error) throw error;
}

/** Signierte Einträge an die Edge Function „ranked“; liefert den Stand beim Server samt den Einträgen des Gegners ab `have`. */
export async function submitRanked(match: string, records: RankedRecord[], have: number): Promise<Reply> {
  const { data, error } = await (await sb()).functions.invoke('ranked', { body: { match, records, have } });
  if (error) throw error;
  const d = (data ?? {}) as Partial<Reply>;
  const reply: Reply = {
    ...d, status: d.status ?? 'active', ply: d.ply ?? Number.MAX_SAFE_INTEGER,
    records: (Array.isArray(d.records) ? d.records : []).flatMap((r) => parseRecord(r) ?? []),
  };
  if (reply.status !== 'active') void refreshProfile();
  return reply;
}

export async function leaderboard(): Promise<Profile[]> {
  const { data, error } = await (await sb()).rpc('leaderboard', { p_limit: 100 });
  if (error) throw error;
  return (data as Profile[] | null) ?? [];
}

/** Eigener Stand zur Bedingung der Rangliste: verschiedene Gegner in verbuchten Partien; null, wenn nicht abrufbar. */
export async function myOpponentCount(): Promise<number | null> {
  const { data, error } = await (await sb()).rpc('my_opponent_count');
  return error ? null : (data as number);
}

// ---------- Statistik (nur Admins, RPC admin_stats) ----------
export interface StatRow { day: string; event: string; key: string; n: number }

export async function loadStats(): Promise<StatRow[]> {
  const { data, error } = await (await sb()).rpc('admin_stats');
  if (error) throw error;
  return data as StatRow[];
}
