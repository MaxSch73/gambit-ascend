// Kartenkatalog und Laufzeit-Kartenstatus (Evolution, Held, Champion).
// Einzige Quelle für Slot-Icons, Metadaten, Katalog (Freie Wahl & Abwechselnd wählen), Karten eines Spielers
// und den laufenden Zustand in der Kartenleiste (inkl. „Einsetzen“ ohne erneute Zuggenerierung).
import {
  CHAMPS, CHAMP_FIRST_PLY, EVOS, HEROES, evolved, legalActions, sanitizeLoadout,
  type Action, type Color, type Kind, type Loadout, type State,
} from '../core/chess.ts';
import {
  champCopy, champMetaText, champReadyStatusText, champWaitStatusText, chipWaitText,
  evoChargeShortText, evoChargingText, evoCopy, evoMetaText, evoProgressText,
  heroCopy, heroMetaText, kingOnlySuffixText, pieceName, slotChampRuleText, t,
  type Lang,
} from './i18n.ts';
import { champUnlockingSoon, ownTurnsUntil, type AbilKind } from './ui.ts';

export type CardSlot = 'evo' | 'hero' | 'champ';
export type SlotIcon = 'chevron' | 'diamond' | 'crown';

export const CARD_SLOTS: readonly CardSlot[] = ['evo', 'hero', 'champ'];
export const SLOT_ICONS: Record<CardSlot, SlotIcon> = { evo: 'chevron', hero: 'diamond', champ: 'crown' };
export const slotIcon = (slot: CardSlot): SlotIcon => SLOT_ICONS[slot];

export interface CardInfo {
  slot: CardSlot;
  kind: Kind;
  label: string;
  icon: SlotIcon;
  name: string;
  meta: string;
  shortMeta: string;
  /** Kurzsatz: was die Karte bringt (volle Regel in `text`). */
  gist: string;
  text: string;
  cost?: string;
}

export interface SlotCatalog {
  id: CardSlot;
  title: string;
  icon: SlotIcon;
  rule: string;
  opts: CardInfo[];
}

export interface RailCard extends CardInfo {
  status: string;
  hint?: string;
  on: boolean;
  off: boolean;
  short: string;
  tiny?: string;
  seg?: { n: number; of: number };
  /** Zustandsbalken: n von of Schritten bis „bereit“ (Evolution: Ladung, Held: 1 = unbenutzt, Champion: abgewartete Züge). */
  bar: { n: number; of: number };
  /** Darf diese Karte in der aktuellen Stellung direkt eingesetzt werden? */
  canDeploy: boolean;
}

/** Anzeigename einer Karte in der gewählten Sprache. */
export function cardName(slot: CardSlot, kind: Kind, lang: Lang): string {
  if (slot === 'evo') return evoCopy(kind, lang)?.name ?? kind;
  if (slot === 'hero') return heroCopy(kind, lang)?.name ?? kind;
  return champCopy(kind as 'k' | 'q', lang).name;
}

/** Vollständige statische Metadaten einer Karte (Name, Regeltext, Nachteil, Metazeile). */
export function cardInfo(slot: CardSlot, kind: Kind, lang: Lang): CardInfo {
  const tr = t(lang);
  const piece = pieceName(kind, lang);
  if (slot === 'evo') {
    const need = EVOS[kind]!.need;
    const copy = evoCopy(kind, lang)!;
    return {
      slot, kind, label: tr.slotEvo, icon: SLOT_ICONS.evo, name: copy.name,
      meta: evoMetaText(piece, need, lang), shortMeta: `${piece} · ${need}`, gist: EVOS[kind]!.gist[lang], text: copy.text,
    };
  }
  if (slot === 'hero') {
    const copy = heroCopy(kind, lang)!;
    return {
      slot, kind, label: tr.slotHero, icon: SLOT_ICONS.hero, name: copy.name,
      meta: heroMetaText(piece), shortMeta: `${piece} · 1×`, gist: HEROES[kind]!.gist[lang], text: copy.text,
    };
  }
  const cd = CHAMPS[kind as 'k' | 'q'].cooldown;
  const copy = champCopy(kind as 'k' | 'q', lang);
  return {
    slot, kind, label: tr.slotChamp, icon: SLOT_ICONS.champ, name: copy.name,
    meta: champMetaText(piece, cd, lang), shortMeta: `${piece} · ${cd}`, gist: CHAMPS[kind as 'k' | 'q'].gist[lang], text: copy.text, cost: copy.cost,
  };
}

/** Vollständiger 3-Slot-Kartenkatalog für Freie Wahl (Picker) und Abwechselnd wählen (DraftBoard). */
export function cardCatalog(lang: Lang): SlotCatalog[] {
  const tr = t(lang);
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  return [
    {
      id: 'evo', title: tr.slotEvo, icon: SLOT_ICONS.evo, rule: tr.slotEvoRule,
      opts: (Object.keys(EVOS) as Kind[]).map((k) => cardInfo('evo', k, lang)),
    },
    {
      id: 'hero', title: tr.slotHero, icon: SLOT_ICONS.hero, rule: tr.slotHeroRule,
      opts: (Object.keys(HEROES) as Kind[]).map((k) => cardInfo('hero', k, lang)),
    },
    {
      id: 'champ', title: tr.slotChamp, icon: SLOT_ICONS.champ, rule: slotChampRuleText(firstMove, lang),
      opts: (Object.keys(CHAMPS) as ('k' | 'q')[]).map((k) => cardInfo('champ', k, lang)),
    },
  ];
}

/** Die gewählten Karten eines Spielers in fester Reihenfolge (Evolution, Held, Champion). */
export function loadoutCards(lo: Loadout, lang: Lang): CardInfo[] {
  const s = sanitizeLoadout(lo);
  const out: CardInfo[] = [];
  if (s.evo) out.push(cardInfo('evo', s.evo, lang));
  if (s.hero) out.push(cardInfo('hero', s.hero, lang));
  if (s.champ) out.push(cardInfo('champ', s.champ, lang));
  return out;
}

/** Karten-Sheet „Einsetzen“: eigene Figuren, die die Fähigkeit der Karte jetzt einsetzen können.
 *  Nimmt optional die schon berechnete Zugliste `legal`, um erneutes `legalActions(s)` zu sparen. */
export function deployTargets(
  s: State,
  c: Color,
  slot: AbilKind,
  legal?: readonly Action[],
): { kind: Kind; squares: number[]; direct: boolean } | null {
  const kind = s.loadout[c][slot];
  if (s.result || s.turn !== c || !kind) return null;
  const acts = legal ?? legalActions(s);
  const squares = [...new Set(acts.flatMap((a) => (a.t === slot && s.board[a.from]?.c === c ? [a.from] : [])))];
  return squares.length ? { kind, squares, direct: squares.length === 1 } : null;
}

/** Alle Brettfelder eigener Figuren einer Kartenart (Hover/Fokus-Hervorhebung). */
export function spotSquares(s: State, c: Color, kind: Kind): number[] {
  const squares: number[] = [];
  s.board.forEach((p, i) => { if (p && p.c === c && p.k === kind) squares.push(i); });
  return squares;
}

/** Laufender Status aller Karten einer Seite für die Kartenleiste (Ladung, Bereitschaft, Königin-Grenze, Kurztext). */
export function railCards(s: State, c: Color, lang: Lang, legal?: readonly Action[]): RailCard[] {
  const tr = t(lang);
  const lo = s.loadout[c];
  const out: RailCard[] = [];

  if (lo.evo) {
    const info = cardInfo('evo', lo.evo, lang);
    const need = EVOS[lo.evo]!.need;
    const mine = s.board.filter((p) => p && p.c === c && p.k === lo.evo);
    const evCount = mine.filter((p) => p && evolved(s, p)).length;
    const maxCharge = mine.reduce((m, p) => Math.max(m, p ? Math.min(p.charge, need) : 0), 0);
    const status =
      mine.length === 0 ? tr.evoNoneLeft
      : evCount > 0 ? evoProgressText(evCount, mine.length, need, lang)
      : evoChargeShortText(maxCharge, need, lang);
    const hint = mine.length
      ? [evCount === 0 ? evoChargingText(maxCharge, need, lang) : tr.evolvedRule, tr.chargeRule].join('. ')
      : undefined;
    out.push({
      ...info,
      status,
      hint,
      on: evCount > 0,
      off: mine.length === 0,
      short: mine.length === 0 ? tr.chipGone : evCount > 0 ? tr.chipActive : `${maxCharge}/${need}`,
      seg: { n: maxCharge, of: need },
      bar: { n: evCount > 0 ? need : maxCharge, of: need },
      canDeploy: false,
    });
  }

  if (lo.hero) {
    const info = cardInfo('hero', lo.hero, lang);
    const used = s.heroUsed[c];
    out.push({
      ...info,
      status: used ? tr.heroUsedStatus : tr.heroAvailStatus,
      on: !used,
      off: used,
      short: used ? tr.chipUsed : tr.chipReady,
      bar: { n: used ? 0 : 1, of: 1 },
      canDeploy: !!legal && !!deployTargets(s, c, 'hero', legal),
    });
  }

  if (lo.champ) {
    const k = lo.champ;
    const info = cardInfo('champ', k, lang);
    const wait = ownTurnsUntil(s.ply, s.champReady[c], c);
    let status = wait ? champWaitStatusText(wait, lang) : champReadyStatusText(CHAMPS[k].cooldown, lang);
    if (k === 'q' && s.ply < s.queenLimit[c]) {
      const left = ownTurnsUntil(s.ply, s.queenLimit[c], c);
      if (left > 0) status += kingOnlySuffixText(left, lang);
    }
    const soon = !s.result && champUnlockingSoon(s, c);
    const total = s.ply < CHAMP_FIRST_PLY ? CHAMP_FIRST_PLY / 2 : CHAMPS[k].cooldown;
    out.push({
      ...info,
      status: soon ? `${status} · ${tr.champSoon}` : status,
      on: !wait || soon,
      off: false,
      bar: { n: Math.max(0, total - wait), of: total },
      short: !wait ? tr.chipReady : soon ? tr.chipSoon : chipWaitText(wait, lang),
      // tiny: unter 400 px bleibt neben dem Namen nur die Zahl
      tiny: !wait ? tr.chipReady : soon ? tr.chipSoon : String(wait),
      canDeploy: !!legal && !!deployTargets(s, c, 'champ', legal),
    });
  }

  return out;
}

/** Zustand eines Fähigkeits-Knopfs in der Leiste unter dem Brett (AbilityBar.svelte).
 *  armed: Zielwahl läuft; here: die gewählte Figur kann sie jetzt; ready: einsetzbar (Figur wird dann gewählt bzw. markiert);
 *  used: Held verbraucht; wait: gerade nicht möglich (Abklingzeit, kein Ziel, Gegner am Zug). */
export type AbilityState = 'armed' | 'here' | 'ready' | 'used' | 'wait';

export function abilityState(
  card: Pick<RailCard, 'slot' | 'canDeploy' | 'off'>,
  o: { abil: AbilKind | null; heroHere: boolean; champHere: boolean; canAct: boolean },
): AbilityState {
  if (card.slot === 'evo') return 'wait';
  if (o.canAct && o.abil === card.slot) return 'armed';
  if (o.canAct && (card.slot === 'hero' ? o.heroHere : o.champHere)) return 'here';
  if (o.canAct && card.canDeploy) return 'ready';
  return card.off ? 'used' : 'wait';
}

/** Ein Klick auf „Einsetzen“: bei genau einer Figur die passenden Aktionen dieser Figur (für abilityClick), sonst die Felder zum Markieren. */
export function deployPlan(
  s: State,
  c: Color,
  slot: AbilKind,
  legal: readonly Action[],
): { from: number; acts: Action[] } | { mark: number[]; kind: Kind } | null {
  const d = deployTargets(s, c, slot, legal);
  if (!d) return null;
  if (!d.direct) return { mark: d.squares, kind: d.kind };
  const from = d.squares[0];
  return { from, acts: legal.filter((a) => a.t === slot && a.from === from) };
}
