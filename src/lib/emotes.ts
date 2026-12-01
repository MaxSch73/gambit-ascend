// Zurückhaltende Schachclub-Kurzreaktionen (DE / EN) mit 3-Sekunden-Ratenbegrenzung.
// Rein, deterministisch, ohne DOM- oder Netzwerk-Abhängigkeiten.

export type EmoteId = 'gl' | 'nice' | 'interesting' | 'ouch' | 'whoa' | 'wp' | 'thanks' | 'gg';

export interface Emote {
  readonly id: EmoteId;
  readonly icon: string;
  readonly de: string;
  readonly en: string;
}

export const EMOTES: readonly Emote[] = [
  { id: 'gl', icon: '♔', de: 'Viel Glück', en: 'Good luck' },
  { id: 'nice', icon: '!', de: 'Guter Zug', en: 'Good move' },
  { id: 'interesting', icon: '!?', de: 'Spannend', en: 'Interesting' },
  { id: 'ouch', icon: '…', de: 'Uff …', en: 'Ouch …' },
  { id: 'whoa', icon: '!!', de: 'Huch!', en: 'Whoa!' },
  { id: 'wp', icon: '★', de: 'Stark gespielt', en: 'Well played' },
  { id: 'thanks', icon: '✦', de: 'Danke', en: 'Thanks' },
  { id: 'gg', icon: '♚', de: 'Gute Partie', en: 'Good game' },
] as const;

export const EMOTE_COOLDOWN_MS = 3_000;

const EMOTE_MAP = new Map<EmoteId, Emote>(EMOTES.map((e) => [e.id, e]));

/** Prüft streng, ob ein eingehender Wert (z. B. über P2P) eine gültige Emote-ID ist. */
export function isValidEmoteId(id: unknown): id is EmoteId {
  return typeof id === 'string' && EMOTE_MAP.has(id as EmoteId);
}

/** Liefert die Emote-Definition zu einer gültigen ID. */
export function getEmote(id: EmoteId): Emote {
  return EMOTE_MAP.get(id)!;
}

/** Liefert den lokalisierten Text eines Emotes. */
export function emoteLabel(id: EmoteId, lang: 'de' | 'en'): string {
  const e = EMOTE_MAP.get(id)!;
  return lang === 'en' ? e.en : e.de;
}

/** Prüft, ob nach dem letzten Senden (`lastSentAt`) die 3-Sekunden-Sperrfrist abgelaufen ist. */
export function canSendEmote(lastSentAt: number, now: number): boolean {
  if (!Number.isFinite(now)) return false;
  if (lastSentAt === -Infinity) return true;
  if (!Number.isFinite(lastSentAt)) return false;
  return now - lastSentAt >= EMOTE_COOLDOWN_MS;
}

/** Verbleibende Sperrzeit in Millisekunden bis zur nächsten erlaubten Reaktion (0 = bereit). */
export function emoteCooldownRemaining(lastSentAt: number, now: number): number {
  if (!Number.isFinite(now)) return EMOTE_COOLDOWN_MS;
  if (lastSentAt === -Infinity) return 0;
  if (!Number.isFinite(lastSentAt)) return EMOTE_COOLDOWN_MS;
  return Math.max(0, EMOTE_COOLDOWN_MS - Math.max(0, now - lastSentAt));
}
