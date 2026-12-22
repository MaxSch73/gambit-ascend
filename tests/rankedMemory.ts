// Speicher-Adapter für core/rankedFlow.ts: die Datenbank als Objekt, für Tests des Ablaufs.
import type { MatchRow, ProfileRow, RankedDb, RecordRow } from '../src/core/rankedFlow.ts';

export function memoryDb(seed: { matches: MatchRow[]; profiles?: ProfileRow[]; pageSize?: number }) {
  const data = {
    matches: structuredClone(seed.matches) as (MatchRow & { finished_at?: string })[],
    profiles: structuredClone(seed.profiles ?? []) as ProfileRow[],
    records: [] as (RecordRow & { match: string })[],
    /** Ankunftszeit neuer Einträge (in der echten Datenbank `default now()`). */
    now: 0,
  };
  const find = (id: string) => data.matches.find((m) => m.id === id);
  const db: RankedDb = {
    async match(id) { return structuredClone(find(id) ?? null); },
    async activeMatches(after) {
      const key = (m: { created_at: string; id: string }) => m.created_at + ' ' + m.id; // ISO-Zeiten sortieren als Text
      return structuredClone(data.matches
        .filter((m) => m.status === 'active' && (!after || key(m) > key(after)))
        .sort((a, b) => (key(a) < key(b) ? -1 : 1))
        .slice(0, seed.pageSize ?? 200));
    },
    async records(match) { return structuredClone(data.records.filter((r) => r.match === match).map(({ match: _, ...r }) => r)); },
    async addRecords(match, records) {
      for (const r of records) {
        if (data.records.some((x) => x.match === match && x.ply === r.ply && x.kind === r.kind && x.by === r.by)) continue;
        data.records.push({ match, ply: r.ply, kind: r.kind, by: r.by, action: r.action ?? r.step ?? null, sig: r.sig, at: new Date(data.now).toISOString(), got_at: null });
      }
    },
    async markReceived(match, by, plies, at) {
      for (const r of data.records) if (r.match === match && r.kind === 'act' && r.by === by && plies.includes(r.ply)) r.got_at ??= at;
    },
    async setReason(match, result, reason) {
      const m = find(match)!;
      if (m.result === result) m.reason ??= reason;
    },
    async profiles(ids) { return structuredClone(data.profiles.filter((p) => ids.includes(p.id))); },
    async setSeen(match, side, at) { find(match)![`seen_${side}`] = at; },
    async setEquivocated(match, by) { find(match)!.equivocated = by; },
    async setLoadouts(match, w, b) {
      const m = find(match)!;
      if (m.status === 'active') Object.assign(m, { loadout_w: w, loadout_b: b });
    },
    async abandon(match, at, reason) {
      const m = find(match)!;
      if (m.status === 'active') Object.assign(m, { status: 'abandoned', finished_at: at, reason: reason ?? null });
    },
    async applyResult(r) {
      const m = find(r.p_match)!;
      const w = data.profiles.find((p) => p.id === m.white)!, b = data.profiles.find((p) => p.id === m.black)!;
      if (m.status !== 'active') return true;
      if (w.games !== r.p_games_w || b.games !== r.p_games_b) return false;
      Object.assign(w, { rating: r.p_rating_w, rd: r.p_rd_w, vol: r.p_vol_w, games: w.games + 1 });
      Object.assign(b, { rating: r.p_rating_b, rd: r.p_rd_b, vol: r.p_vol_b, games: b.games + 1 });
      Object.assign(m, { status: 'done', result: r.p_res });
      return true;
    },
  };
  return { db, data };
}
