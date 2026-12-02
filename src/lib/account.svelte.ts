// Konto, Warteschlange und Rangliste über Supabase. Ohne eingetragenes Projekt ist alles abgeschaltet.
// Die Bibliothek wird erst beim ersten Gebrauch geladen, damit Offline-Spieler sie nie herunterladen.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Color, Loadout } from '../core/chess.ts';

// Öffentliche Projektdaten: Der anon-Key ist für den Browser gedacht, geschützt wird über RLS (supabase/schema.sql).
const URL = (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const onlineEnabled = !!(URL && KEY);

export interface Profile { id: string; name: string; rating: number; games: number; wins: number; draws: number; losses: number }
export interface RankedMatch { id: string; room: string; tc: string; format: string; color: Color; opponent: Profile }

export const account = $state<{ ready: boolean; userId: string | null; email: string | null; profile: Profile | null }>({
  ready: !onlineEnabled,
  userId: null,
  email: null,
  profile: null,
});

let client: SupabaseClient | null = null;
async function sb(): Promise<SupabaseClient> {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    // PKCE schickt den Login-Code als ?code=, so bleibt der #room=-Hash der App unberührt
    client = createClient(URL, KEY, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } });
  }
  return client;
}

const PROFILE_COLS = 'id, name, rating, games, wins, draws, losses';

async function loadProfile(id: string): Promise<Profile | null> {
  const { data } = await (await sb()).from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle();
  return (data as Profile | null) ?? null;
}

async function setUser(u: { id: string; email?: string } | null | undefined) {
  account.userId = u?.id ?? null;
  account.email = u?.email ?? null;
  account.profile = u ? await loadProfile(u.id) : null;
  account.ready = true;
}

export async function initAccount(): Promise<void> {
  if (!onlineEnabled) return;
  try {
    const c = await sb();
    const { data } = await c.auth.getSession();
    await setUser(data.session?.user);
    c.auth.onAuthStateChange((_e, session) => {
      // Callback darf nicht awaiten (Supabase-Deadlock), darum entkoppelt
      setTimeout(() => void setUser(session?.user), 0);
    });
  } catch {
    account.ready = true;
  }
}

export async function refreshProfile(): Promise<void> {
  if (account.userId) account.profile = await loadProfile(account.userId);
}

const redirect = () => location.origin + location.pathname;

/** Fehlertext oder null bei Erfolg. */
export async function signUp(email: string, password: string, name: string): Promise<string | null> {
  const { data, error } = await (await sb()).auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: redirect() } });
  if (error) return error.message;
  return data.session ? null : 'confirm';
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await (await sb()).auth.signInWithPassword({ email, password });
  return error ? error.message : null;
}

export async function signInGoogle(): Promise<string | null> {
  const { error } = await (await sb()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } });
  return error ? error.message : null;
}

export async function resetPassword(email: string): Promise<string | null> {
  const { error } = await (await sb()).auth.resetPasswordForEmail(email, { redirectTo: redirect() });
  return error ? error.message : null;
}

export async function signOut(): Promise<void> {
  await (await sb()).auth.signOut();
}

export async function rename(name: string): Promise<string | null> {
  if (!account.userId) return 'auth';
  const { error } = await (await sb()).from('profiles').update({ name }).eq('id', account.userId);
  if (error) return error.message;
  await refreshProfile();
  return null;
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

export async function reportResult(id: string, winner: Color | null, lo: Record<Color, Loadout>): Promise<void> {
  await (await sb()).rpc('report_result', { p_match: id, p_res: winner ?? 'd', p_loadout_w: lo.w, p_loadout_b: lo.b });
  // Gewertet wird erst, wenn beide gemeldet haben: kurz warten, dann neue Elo holen
  setTimeout(() => void refreshProfile(), 2500);
}

export async function leaderboard(): Promise<Profile[]> {
  const { data } = await (await sb()).rpc('leaderboard', { p_limit: 100 });
  return (data as Profile[] | null) ?? [];
}
