// Vollständige, reine Lokalisierung (DE / EN) ohne DOM-Abhängigkeiten.
import type { AchId } from './achievements';
import type { ThemeId } from './looks.ts';
import { RUSH_GOAL, type RewardId } from './rewards.ts';
import type { Color, GameResult, Kind, Loadout, ResultReason } from '../core/chess.ts';
import { BULWARK_TURNS, CAMEL_LEAP, EMPRESS_LIMIT_TURNS, MONARCH_RANGE, PETRIFY_TURNS, SHIELD_ALLY_TURNS, SHIELD_SELF_TURNS } from '../core/chess.ts';
import { ABORT_MS, ABSENT_MS, SETUP_MS, type ServerOnlyReason, type ServerReason } from '../core/ranked.ts';
import type { BotLevel, KeyMoment } from './bot.ts';
import type { GameFormat } from './modes.ts';
import type { TimeControlId } from './clock.ts';

export type Lang = 'de' | 'en';
export type PresetId = 'balanced' | 'attack' | 'fortress' | 'classical';
export type NetErrorKey =
  | 'connProblem'
  | 'directFailed'
  | 'relayTrying'
  | 'missingHostCommit'
  | 'hostCommitMismatch'
  | 'peerCommitMismatch'
  | 'startUnconfirmed'
  | 'startAborted'
  | 'startTimeout'
  | 'revealedAborted'
  | 'versionMismatch'
  | 'intruder'
  | 'roomBusy'
  | 'handedOver'
  | 'otherTab';

/** Erkennt die Startsprache: Deutsch für de-Locales oder leer, Englisch für alle anderen. */
export function detectLang(navLang?: string): Lang {
  const s = (navLang ?? '').trim().toLowerCase();
  if (!s || s === 'de' || s.startsWith('de-') || s.startsWith('de_')) return 'de';
  return 'en';
}

// ---------- Figuren & Karten ----------

const PIECE_NAMES: Record<Lang, Record<Kind, string>> = {
  de: { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' },
  en: { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' },
};

// Zahlen in den Kartenregeln kommen aus den Kartenwerten in chess.ts.
const deFoes = (n: number) => (n === 1 ? '1 gegnerischen Zug' : `${n} gegnerische Züge`);
const enFoes = (n: number) => (n === 1 ? '1 enemy turn' : `${n} enemy turns`);
const LEAP = CAMEL_LEAP.join('+');

const EVO_COPY: Record<Lang, Partial<Record<Kind, { name: string; text: string }>>> = {
  de: {
    p: { name: 'Veteran', text: 'Darf einmal pro Ladung 1 Feld seitwärts auf ein leeres Feld ziehen (nicht auf der 7. Reihe).' },
    n: { name: 'Wilder Sprung', text: `Springt zusätzlich ${LEAP} Felder weit (Kamel-Sprung).` },
    b: { name: 'Farbwechsler', text: 'Darf zusätzlich 1 Feld gerade auf ein leeres Feld ziehen und so die Feldfarbe wechseln.' },
    r: { name: 'Rammbock', text: 'Darf beim Ziehen auf Reihe oder Linie über genau eine eigene Figur hinweg.' },
  },
  en: {
    p: { name: 'Veteran', text: 'May step 1 square sideways onto an empty square once per charge (not on the 7th rank).' },
    n: { name: 'Wild Leap', text: `May also make a ${LEAP} camel leap.` },
    b: { name: 'Colorchanger', text: 'May also step 1 square orthogonally onto an empty square, switching square color.' },
    r: { name: 'Battering Ram', text: 'May leap over exactly one friendly piece along a rank or file.' },
  },
};

const HERO_COPY: Record<Lang, Partial<Record<Kind, { name: string; text: string }>>> = {
  de: {
    p: { name: 'Schildträger', text: `Schützt sich selbst für ${deFoes(SHIELD_SELF_TURNS)} und eigene Figuren (nicht den König) direkt links und rechts für ${deFoes(SHIELD_ALLY_TURNS)}.` },
    n: { name: 'Kundschafter', text: 'Tauscht den Platz mit einem eigenen Turm, Läufer oder Springer in Springer-Reichweite (auch versteinert, ohne Schach).' },
    b: { name: 'Seher', text: `Versteinert die erste Figur auf einer Diagonale, wenn sie gegnerisch und nicht der König ist, für ${deFoes(PETRIFY_TURNS)}: Sie zieht nicht, greift nicht an und ist unschlagbar.` },
    r: { name: 'Bollwerk', text: `Unschlagbar für ${deFoes(BULWARK_TURNS)}.` },
  },
  en: {
    p: { name: 'Shieldbearer', text: `Shields itself for ${enFoes(SHIELD_SELF_TURNS)} and non-king allies directly to its left and right for ${enFoes(SHIELD_ALLY_TURNS)}.` },
    n: { name: 'Scout', text: 'Swaps places with a friendly Rook, Bishop, or Knight within knight’s reach (even if petrified, without giving check).' },
    b: { name: 'Seer', text: `Petrifies the first piece along a diagonal, if it is an enemy other than the king, for ${enFoes(PETRIFY_TURNS)}: it cannot move, attack, or be captured.` },
    r: { name: 'Bulwark', text: `Cannot be captured for ${enFoes(BULWARK_TURNS)}.` },
  },
};

const CHAMP_COPY: Record<Lang, Record<'k' | 'q', { name: string; text: string; cost: string }>> = {
  de: {
    k: {
      name: 'Monarch',
      text: `Gleitet bis zu ${MONARCH_RANGE} Felder gerade oder diagonal auf ein freies, sicheres Feld, ohne zu springen. Geht auch aus dem Schach heraus.`,
      cost: 'Gleitet er vor der Rochade, ist sie verloren.',
    },
    q: {
      name: 'Kaiserin',
      text: 'Springt in diesem Zug wie ein Springer (auch schlagend, ohne Schach).',
      cost: `Danach ziehen alle deine Damen ${EMPRESS_LIMIT_TURNS} eigene Züge lang nur wie ein König. Nach der Sperre greifen sie wieder normal an: Dann kann Schach entstehen, ohne dass eine Dame zieht.`,
    },
  },
  en: {
    k: {
      name: 'Monarch',
      text: `Slides up to ${MONARCH_RANGE} squares straight or diagonally to an empty, safe square without jumping, even out of check.`,
      cost: 'Sliding before castling gives up castling.',
    },
    q: {
      name: 'Empress',
      text: 'Leaps like a knight for this turn (move or capture, without giving check).',
      cost: `Afterwards all your queens move only like a king for your next ${EMPRESS_LIMIT_TURNS} turns. When that ends they attack normally again, so check can appear without a queen moving.`,
    },
  },
};

const THEME_NAMES: Record<Lang, Record<ThemeId, string>> = {
  de: { walnut: 'Nussbaum', slate: 'Schiefer', tournament: 'Turnier', sea: 'Meer' },
  en: { walnut: 'Walnut', slate: 'Slate', tournament: 'Tournament', sea: 'Sea' },
};

const PRESET_NAMES: Record<Lang, Record<PresetId, string>> = {
  de: { balanced: 'Ausgewogen', attack: 'Angriff', fortress: 'Festung', classical: 'Klassisch' },
  en: { balanced: 'Balanced', attack: 'Attack', fortress: 'Fortress', classical: 'Classical' },
};

export const pieceName = (k: Kind, lang: Lang): string => PIECE_NAMES[lang][k];
export const evoCopy = (k: Kind, lang: Lang) => EVO_COPY[lang][k];
export const heroCopy = (k: Kind, lang: Lang) => HERO_COPY[lang][k];
const ACH_COPY: Record<Lang, Record<AchId, { name: string; desc: string }>> = {
  de: {
    firstWin: { name: 'Erster Sieg', desc: 'Eine Partie gegen den Computer oder online gewonnen.' },
    mateRam: { name: 'Mauerbrecher', desc: 'Mit dem Rammbock matt gesetzt.' },
    seerQueen: { name: 'Steinerne Dame', desc: 'Mit dem Seher die gegnerische Dame versteinert.' },
    basics: { name: 'Grundkurs fertig', desc: 'Alle Aufgaben des Grundkurses gelöst.' },
    campaign: { name: 'Kampagne geschafft', desc: 'Alle Kapitel der Kampagne gewonnen.' },
    allCards: { name: 'Alles probiert', desc: 'Jede Evolution, jeden Helden und jeden Champion einmal in einer Partie eingesetzt.' },
    daily3: { name: 'Drei Tage', desc: 'Das Tagesrätsel drei Tage in Folge gelöst.' },
    daily7: { name: 'Eine Woche', desc: 'Das Tagesrätsel sieben Tage in Folge gelöst.' },
    daily30: { name: 'Ein Monat', desc: 'Das Tagesrätsel dreißig Tage in Folge gelöst.' },
    rush: { name: 'Schnelldenker', desc: `${RUSH_GOAL} Rätsel in einem Puzzle Rush gelöst.` },
  },
  en: {
    firstWin: { name: 'First win', desc: 'Won a game against the computer or online.' },
    mateRam: { name: 'Wall breaker', desc: 'Delivered mate with the Battering Ram.' },
    seerQueen: { name: 'Queen of stone', desc: "Petrified the opponent's queen with the Seer." },
    basics: { name: 'Fundamentals done', desc: 'Solved every task of the fundamentals course.' },
    campaign: { name: 'Campaign complete', desc: 'Won every chapter of the campaign.' },
    allCards: { name: 'Tried it all', desc: 'Used every evolution, hero and champion in a game at least once.' },
    daily3: { name: 'Three days', desc: 'Solved the daily puzzle three days in a row.' },
    daily7: { name: 'One week', desc: 'Solved the daily puzzle seven days in a row.' },
    daily30: { name: 'One month', desc: 'Solved the daily puzzle thirty days in a row.' },
    rush: { name: 'Quick thinker', desc: `Solved ${RUSH_GOAL} puzzles in one Puzzle Rush.` },
  },
};
export const campaignUnlockText = (n: number, lang: Lang) => t(lang).campaignUnlock.replace('{n}', String(n));
export const campaignMoreText = (n: number, lang: Lang) => t(lang).campaignMore.replace('{n}', String(n));
export const leaderboardRuleText = (min: number, lang: Lang) => t(lang).leaderboardRule.replace('{min}', String(min));
/** Eigener Stand zur Bedingung der Rangliste: `n` verschiedene Gegner von `min`. */
export const leaderboardOwnText = (n: number, min: number, provisional: boolean, lang: Lang) =>
  n < min ? t(lang).leaderboardOwnCount.replace('{n}', String(n)).replace('{min}', String(min))
    : t(lang)[provisional ? 'leaderboardOwnProvisional' : 'leaderboardOwnOk'];
export const watchersText = (n: number, lang: Lang) => (n === 1 ? t(lang).watchersOne : `${n} ${t(lang).watchersMany}`);
export const achCopy = (id: AchId, lang: Lang) => ACH_COPY[lang][id];
const REWARD_NAMES: Record<Lang, Record<RewardId, string>> = {
  de: { fantasy: 'Figurensatz „Fantasy“', rhosgfx: 'Figurensatz „RhosGFX“', sea: 'Brett „Meer“' },
  en: { fantasy: 'Piece set “Fantasy”', rhosgfx: 'Piece set “RhosGFX”', sea: 'Board “Sea”' },
};
export const rewardName = (id: RewardId, lang: Lang): string => REWARD_NAMES[lang][id];
export const champCopy = (k: 'k' | 'q', lang: Lang) => CHAMP_COPY[lang][k];
export const themeName = (id: ThemeId, lang: Lang): string => THEME_NAMES[lang][id];
export const presetName = (id: PresetId, lang: Lang): string => PRESET_NAMES[lang][id];

/** Zugängliche Beschreibung einer Figur mit Farbe (z. B. „weiße Dame“, „black Knight“). */
export function pieceWithColor(c: Color, k: Kind, lang: Lang): string {
  const name = PIECE_NAMES[lang][k];
  if (lang === 'en') return `${c === 'w' ? 'white' : 'black'} ${name}`;
  const adj = c === 'w' ? (k === 'q' ? 'weiße' : 'weißer') : (k === 'q' ? 'schwarze' : 'schwarzer');
  return `${adj} ${name}`;
}

// ---------- Notation & Ergebnisgründe (Anzeige-Schicht, State bleibt kanonisch) ----------

const DE_TO_EN_LETTER: Record<string, string> = { S: 'N', L: 'B', T: 'R', D: 'Q', K: 'K' };
const DE_TO_EN_HERO: Record<string, string> = {
  Schildträger: 'Shieldbearer',
  Kundschafter: 'Scout',
  Seher: 'Seer',
  Bollwerk: 'Bulwark',
};
const DE_TO_EN_CHAMP: Record<string, string> = {
  Monarch: 'Monarch',
  Kaiserin: 'Empress',
};

/** Übersetzt eine kanonische Verlaufszeile aus `chess.ts` für die Anzeige, ohne `State` zu verändern. */
export function formatNotation(raw: string, lang: Lang): string {
  if (lang === 'de') return raw;
  if (raw === 'Aufgabe') return 'Resign';

  if (raw.startsWith('★ ')) {
    const rest = raw.slice(2);
    const sp = rest.indexOf(' ');
    if (sp > 0) {
      const name = rest.slice(0, sp);
      const mapped = DE_TO_EN_HERO[name] ?? name;
      return '★ ' + mapped + rest.slice(sp);
    }
    return raw;
  }

  if (raw.startsWith('♚ ') || raw.startsWith('♛ ')) {
    const prefix = raw.slice(0, 2);
    const rest = raw.slice(2);
    const sp = rest.indexOf(' ');
    if (sp > 0) {
      const name = rest.slice(0, sp);
      const mapped = DE_TO_EN_CHAMP[name] ?? name;
      return prefix + mapped + rest.slice(sp);
    }
    return raw;
  }

  if (raw.startsWith('O-O')) return raw;

  let out = raw;
  const moveMatch = /^([SLTDK])([a-h][1-8][x-][a-h][1-8].*)$/.exec(out);
  if (moveMatch) {
    out = DE_TO_EN_LETTER[moveMatch[1]] + moveMatch[2];
  }
  out = out.replace(/=([SLTD])/, (_, l: string) => '=' + DE_TO_EN_LETTER[l]);
  return out;
}

const RESULT_TEXT: Record<Exclude<ResultReason, 'resign'>, Record<Lang, string>> = {
  mate: { de: 'Schachmatt', en: 'Checkmate' },
  stalemate: { de: 'Patt', en: 'Stalemate' },
  material: { de: 'Ungenügendes Material', en: 'Insufficient material' },
  repetition: { de: 'Dreifache Stellungswiederholung', en: 'Threefold repetition' },
  fifty: { de: '50-Züge-Regel', en: 'Fifty-move rule' },
  timeout: { de: 'Zeit abgelaufen', en: 'Time out' },
  'timeout-material': { de: 'Zeit abgelaufen (ungenügendes Material)', en: 'Time out (insufficient material)' },
  agreement: { de: 'Remis nach Vereinbarung', en: 'Draw by agreement' },
  disconnect: { de: 'Gegner getrennt', en: 'Opponent disconnected' },
};

/** Warum der Server eine gewertete Partie so beendet hat, für Gründe ohne eigenen Ergebniscode; `done` mit Ergebnis,
 *  `abandoned` ohne Wertung. Jeder Satz passt für beide Seiten. */
const SERVER_REASON: Record<ServerOnlyReason, Partial<Record<'done' | 'abandoned', Record<Lang, string>>>> = {
  'no-commit': { done: { de: 'Eine Seite ist nicht angetreten. Die Partie zählt gegen sie.', en: 'One side never showed up. The game counts against that side.' } },
  'no-report': { done: { de: 'Eine Seite hat ihre Karten nicht rechtzeitig gemeldet. Die Partie zählt gegen sie.', en: 'One side didn’t report its cards in time. The game counts against that side.' } },
  'bad-report': {
    done: { de: 'Die gemeldeten Karten einer Seite passten nicht zu ihrer hinterlegten Prüfsumme. Die Partie zählt gegen sie.', en: 'One side’s reported cards didn’t match its filed checksum. The game counts against that side.' },
    abandoned: { de: 'Die gemeldeten Karten beider Seiten passten nicht zu den hinterlegten Prüfsummen.', en: 'Neither side’s reported cards matched the filed checksums.' },
  },
  'no-setup': { abandoned: { de: 'Die Karten standen nicht rechtzeitig fest, die Partie hat nicht begonnen.', en: 'The cards weren’t settled in time, so the game never started.' } },
  'no-first-move': {
    done: { de: 'Weiß hat den ersten Zug nicht gemacht. Die Partie zählt für Schwarz.', en: 'White didn’t make the first move. The game counts for Black.' },
    abandoned: { de: 'Es kam kein erster Zug und Schwarz war nicht mehr da.', en: 'There was no first move and Black had left.' },
  },
  illegal: { done: { de: 'Eine Seite hat einen unzulässigen Zug gemeldet. Die Partie zählt gegen sie.', en: 'One side submitted an illegal move. The game counts against that side.' } },
  equivocation: { done: { de: 'Eine Seite hat zwei verschiedene Züge für dieselbe Stelle gemeldet. Die Partie zählt gegen sie.', en: 'One side submitted two different moves for the same turn. The game counts against that side.' } },
};
export const serverReasonText = (status: 'done' | 'abandoned', reason: ServerReason | undefined, lang: Lang): string | null =>
  SERVER_REASON[reason as ServerOnlyReason]?.[status]?.[lang] ?? null;

/** Text zum Ergebniscode aus `chess.ts`; bei Aufgabe nennt er, wer aufgegeben hat. */
export function formatResultReason(r: GameResult, lang: Lang): string {
  if (r.reason === 'resign') {
    const whiteResigned = r.winner === 'b';
    return lang === 'de' ? (whiteResigned ? 'Weiß gibt auf' : 'Schwarz gibt auf') : (whiteResigned ? 'White resigned' : 'Black resigned');
  }
  // Remis durch Abbruch: beide waren getrennt
  if (r.reason === 'disconnect' && !r.winner) return lang === 'de' ? 'Verbindung auf beiden Seiten getrennt' : 'Both players disconnected';
  return RESULT_TEXT[r.reason]?.[lang] ?? r.reason;
}

// ---------- UI-Wörterbuch ----------

// Ladungsregel, einzige Formulierung; Quelle der Wahrheit ist `perform` in chess.ts (Test: tests/cards.test.ts).
const CHARGE_DE = 'Ladung ist der Fortschritt einer Figur bis zu ihrer Evolution. Nur Figuren der Art mit der Evolution laden, höchstens +1 pro Zug: bei einem Zug auf ein noch nicht besuchtes Feld in der gegnerischen Hälfte, bei einem Schlag oder bei einem Schach. Ein Zug in der eigenen Hälfte ohne Schlag oder Schach lädt nicht.';
const CHARGE_EN = 'Charge is a piece’s progress toward its Evolution. Only pieces of the Evolution’s type charge, by at most +1 per move: for a move to a not yet visited square in the enemy half, a capture or a check. A move in your own half without a capture or check does not charge.';
const DE = {
  brand: 'Gambit',
  title: 'Gambit Ascend',
  docGame: 'Partie',
  docWatch: 'Zuschauen',
  docReplay: 'Analyse',
  white: 'Weiß',
  black: 'Schwarz',
  defaultPlayer: 'Spieler',
  defaultOpponent: 'Gegner',

  // Kopfzeile
  soundOffAria: 'Ton ausschalten',
  soundOnAria: 'Ton einschalten',
  soundOffTitle: 'Ton aus',
  soundOnTitle: 'Ton an',
  rules: 'Regeln',
  navMain: 'Hauptmenü',
  navMainMobile: 'Hauptmenü mobil',
  navPlay: 'Spielen',
  navLearn: 'Lernen',
  navMore: 'Mehr',
  settingsTitle: 'Einstellungen',
  settingsScheme: 'Darstellung',
  schemeAuto: 'Automatisch',
  schemeLight: 'Hell',
  schemeDark: 'Dunkel',
  settingsSound: 'Ton',
  settingsOn: 'An',
  settingsOff: 'Aus',
  settingsBoard: 'Brett',
  settingsPieces: 'Figurensatz',
  settingsLang: 'Sprache',
  settingsMotion: 'Bewegung im Spiel',
  settingsVibrate: 'Vibration bei Schlag und Schach',
  settingsFigurines: 'Figurinen in der Zugliste',
  settingsCardText: 'Kartentext in der Partie',
  settingsFocus: 'Fokus-Modus in der Partie',
  settingsFocusKey: 'Fokus-Modus mit der Taste F umschalten',
  skipToContent: 'Zum Inhalt springen',
  achTitle: 'Erfolge',
  watchTag: 'Zuschauer',
  watchLeave: 'Zuschauen beenden',
  watchWaiting: 'Warte auf die Partie. Sie erscheint, sobald sie läuft und der Gastgeber die Seite offen hat.',
  watchLost: 'Übertragung unterbrochen',
  watchLinkLabel: 'Link zum Zuschauen',
  watchCopy: 'Zuschauer-Link kopieren',
  watchersOne: '1 schaut zu',
  watchersMany: 'schauen zu',
  achNew: 'Neuer Erfolg',
  achReward: 'Belohnung:',
  rewardNew: 'Freigeschaltet:',
  achLead: 'Für Siege, Tagesserien und besondere Züge mit Karten. Manche schalten Figuren oder ein Brett frei. Gespeichert nur in diesem Browser.',
  achEarned: 'erreicht',
  achOpen: 'offen',
  focusExit: 'Fokus beenden',
  focusExitTitle: 'Fokus-Modus beenden (Taste F)',
  onlineLead: 'Du spielst direkt gegen einen Freund. Einer erstellt den Raum und schickt den Link, der andere gibt den Code ein.',
  onlineCreate: 'Raum erstellen',
  onlineCreateDesc: 'Du bekommst einen Link zum Verschicken und wartest auf deinen Gegner.',
  onlineJoin: 'Code eingeben',
  onlineJoinDesc: 'Dein Freund hat dir einen Code oder Link geschickt.',
  onlineJoinInvalid: 'Das ist kein gültiger Raumcode. Er besteht aus 4 bis 12 Buchstaben und Ziffern.',
  learnLead: 'Vom ersten Zug bis zu allen Karten. Du kannst mit jedem Teil anfangen.',
  learnNext: 'Nächster Schritt',
  learnRulesDesc: 'Kartentexte und Grundregeln',
  learnProgressAria: 'Fortschritt',
  modeBasicsTitle: 'Grundkurs',
  modeBasicsDesc: 'Neu im Schach? Figuren, Matt und Sonderzüge in kleinen Aufgaben.',
  basicsTitle: 'Grundkurs',
  basicsDone: 'Grundkurs geschafft. Weiter geht es mit dem Kartenkurs.',
  homeChooseBot: 'Gegner wählen',
  homeRecommended: 'Empfohlen',
  homeCards: 'Deine Karten',
  homeCardsName: 'Karten und Name',
  homeCardsEdit: 'Ändern',
  homeMoreOptions: 'Farbe, Format, Startstellung …',
  homeFanTitle: 'Evolution, Held, Champion',
  homeOther: 'Anders spielen',
  homeAgain: 'Außerdem heute',
  againDailyOpen: 'Heute noch offen',
  againChapter: 'Kapitel',
  againRematch: 'Revanche',
  againRematchVs: 'Gegen',
  againLast: 'Zuletzt gespielt',
  ascentTitle: 'Aufstieg',
  ascentDesc: 'Drei Karten in drei Zügen ausprobieren',
  ascentBoard: 'Stellung:',
  ascentBack: 'Zur Startseite',
  ascentTip: 'Zieh die Karte aufs Brett oder tipp sie an.',
  ascentSo: 'Na und?',
  ascentNext: 'Ein Stockwerk höher',
  ascentFriend: 'Freund herausfordern',
  ascentPuzzles: 'Mehr Rätsel',
  ascent1Title: 'Schachmatt.',
  ascent1Text: 'Der Turm gibt Schach, der Läufer nimmt dir f2, und dein König kommt nicht weg. Im normalen Schach war es das.',
  ascent1Go: 'Dein König zieht jetzt weiter, als er dürfte. Tipp auf das leuchtende Feld.',
  ascent1Won: 'Entwischt.',
  ascent1Done: 'Raus aus dem Matt und ein Stockwerk höher. So steigt man hier auf.',
  ascent2Title: 'Dein Turm hängt.',
  ascent2Text: 'Er steht direkt neben dem schwarzen König, und nichts deckt ihn. Gleich ist er weg.',
  ascent2Go: 'Der König darf ihn nicht schlagen und muss ziehen. Jetzt bist du dran: Setz matt.',
  ascent2Won: 'Matt.',
  ascent2Done: 'Einmal pro Partie darf dein Held so etwas. Den Moment suchst du dir aus.',
  ascent3Title: 'Der Weg ist zu.',
  ascent3Text: 'Auf e8 wäre es matt. Leider steht dein eigener Bauer auf e5 im Weg.',
  ascent3Go: 'Dein Turm hat sich diese Evolution durch eigene Züge verdient. Ab nach e8.',
  ascent3Won: 'Drüber und matt.',
  ascent3Done: 'Drei Karten, drei Stockwerke. Das ist das ganze Spiel: Schach, plus eine Evolution, ein Held und ein Champion.',
  firstLead: 'Du spielst Schach mit drei Spezialkarten. Die Evolution gibt jeder Figur einer Art neue Züge, sobald sie aufgeladen ist. Den Helden setzt du einmal pro Partie ein, den Champion (König oder Dame) immer wieder, mit Pausen dazwischen.',
  firstChosen: 'Die Karten sind schon gewählt.',
  firstBasics: 'Schach neu für dich? Zum Grundkurs',
  firstKnow: 'Ich kenne das Spiel schon',
  firstGame: 'Erste Partie',
  firstEndDone: 'Das war deine erste Partie.',
  firstEndCards: 'Deine drei Karten in dieser Partie:',
  firstEndAgain: 'Nochmal',
  firstEndNext: 'Kampagne, Kapitel 1',
  firstEndCourse: 'Oder erst den Kartenkurs ansehen',
  connConnecting: 'Verbindung wird aufgebaut …',
  connLost: 'Gegner nicht verbunden',
  connWaiting: 'Warte auf deinen Gegner',
  connFull: 'Raum ist voll',
  connFailed: 'Keine Verbindung',
  netModeLocal: 'Lokaler Testmodus',
  netModeP2p: 'Direktverbindung',

  // Startseite
  homeH1Before: 'Schach, aber mit ',
  homeEvoPlural: 'Evolutionen',
  homeH1Mid: ', ',
  homeHeroPlural: 'Helden',
  homeH1And: ' und ',
  homeChampPlural: 'Champions',
  homeH1After: '.',
  yourName: 'Dein Name',
  modeLocalTitle: 'Zu zweit spielen',
  modeLocalDesc: 'Abwechselnd an einem Gerät',
  modeOnlineTitle: 'Online spielen',
  modeOnlineDesc: 'Raum erstellen und Link verschicken',
  joinPlaceholder: 'Raum-Code oder Link',
  joinAria: 'Raum-Code oder Einladungslink',
  joinBtn: 'Beitreten',
  p2pNote: 'Online-Partien verbinden die Browser direkt: Dein Gegner sieht dabei deine IP-Adresse.',
  imprint: 'Impressum',
  sourceCode: 'Quellcode',
  privacy: 'Datenschutz',
  imprintUrl: 'impressum.html',
  privacyUrl: 'datenschutz.html',
  feedback: 'Feedback geben',
  feedbackMail: 'Feedback per E-Mail',
  feedbackMailShort: 'per E-Mail',

  // Bot-Modus
  modeBotTitle: 'Gegen den Computer',
  modeBotDesc: 'Bots mit eigenem Stil, sofort los',
  botLevelLabel: 'Gegner',
  botScaleNote: 'Eigene Skala, nicht vergleichbar',
  botLevel1: 'Einsteiger',
  botLevel2: 'Verein',
  botLevel3: 'Meister',
  botColorLabel: 'Deine Farbe',
  colorRandom: 'Zufall',
  botThinking: 'Computer überlegt …',

  // Spielformate & Offener Draft
  formatLabel: 'Format',
  formatMirror: 'Spiegelpartie',
  formatMirrorDesc: 'Beide spielen mit denselben zufälligen Karten',
  formatDraft: 'Abwechselnd wählen',
  formatDraftDesc: 'Jeder sperrt eine Karte, dann wählt ihr abwechselnd offen',
  formatFree: 'Freie Wahl',
  formatFreeDesc: 'Jeder wählt verdeckt seine eigenen Karten',
  rerollMirror: 'Neu würfeln',
  mirrorLoadoutTitle: 'Eure Karten',
  oneCardPerPiece: 'Diese Figur hat schon eine Karte',
  evoHeroConflict: 'In der Spiegelpartie und beim Abwechselnd wählen müssen Evolution und Held auf verschiedene Figuren.',
  freeClashNote: 'In der Freien Wahl ist das erlaubt.',
  draftPhaseBan: 'Sperren',
  draftPhasePick: 'Wählen',
  draftPhaseDone: 'Alle Karten gewählt',
  draftBannedBadge: 'Gesperrt',
  draftChosenBadge: 'Gewählt',
  draftSlotLocked: 'Platz belegt',
  draftBoardAria: 'Kartenwahl',

  // Bedenkzeit & Remis
  timeControlLabel: 'Bedenkzeit',
  startPosLabel: 'Startstellung',
  startPosNormal: 'Normal',
  startPos960: 'Chess960',
  startPos960Hint: 'Die Figuren der Grundreihe stehen in zufälliger Reihenfolge. Zum Rochieren ziehst du den König auf den eigenen Turm.',
  tcNone: 'Unbegrenzt',
  tc2_1: '2+1',
  tc3_0: '3+0',
  tc3_2: '3+2',
  tc5_0: '5+0',
  tc5_3: '5+3',
  tc10_0: '10+0',
  tc10_5: '10+5',
  tc15_10: '15+10',
  tc30_0: '30+0',
  offerDraw: 'Remis anbieten',
  drawOffered: 'Remis angeboten',
  drawAccepted: 'Remis zugesagt, warte auf die Bestätigung',
  draftAborted: 'Die Kartenwahl wurde abgebrochen: Eine Seite hat neu geladen oder die Verbindung verloren. Der Gastgeber kann sie neu starten.',
  drawOfferIncoming: 'Dein Gegner bietet Remis an',
  accept: 'Annehmen',
  decline: 'Ablehnen',

  // Reaktionen (Emotes)
  emotesLabel: 'Reaktionen',
  emotesMuted: 'Stumm',
  emotesMuteToggle: 'Reaktionen stummschalten',

  // Replay & Analyse
  replayLink: 'Link zur Partie',
  linkCopied: 'Link kopiert',
  copyPgn: 'PGN kopieren',
  pgnCopied: 'PGN kopiert',
  replayMode: 'Wiedergabe',
  replayOlder: 'Diese Partie stammt aus einer älteren Version der Regeln.',
  linkInvalid: 'Dieser Link zur Partie ist ungültig, unvollständig oder verändert.',
  linkOutdated: 'Dieser Link zur Partie stammt aus einer älteren Version der Regeln und lässt sich nicht mehr nachspielen.',
  linkUnplayable: 'Diese Partie lässt sich nicht nachspielen: Der Link ist beschädigt oder stammt aus einer älteren Version der Regeln.',
  savedInvalid: 'Deine gesicherte Partie ist beschädigt und lässt sich nicht fortsetzen.',
  savedOutdated: 'Deine gesicherte Partie stammt aus einer älteren Version der Regeln und lässt sich nicht mehr fortsetzen.',
  savedUnplayable: 'Deine gesicherte Partie passt nicht zu den heutigen Regeln: Sie ist beschädigt oder stammt aus einer älteren Version.',
  savedOlder: 'Aus einer älteren Version der Regeln',
  savedRemove: 'Gesicherte Partie entfernen',
  keyMoments: 'Wichtige Momente',
  analyzing: 'Partie wird ausgewertet …',
  momentBlunder: 'Grober Fehler',
  momentMistake: 'Fehler',
  momentTurning: 'Wendepunkt',

  // Taktik-Puzzles
  modePuzzlesTitle: 'Rätsel',
  modePuzzlesDesc: 'Aufgaben zu allen Karten und ihren Kombinationen',
  puzzleHint: 'Hinweis',
  puzzleReset: 'Zurücksetzen',
  puzzleNext: 'Weiter',
  puzzleNextFull: 'Nächstes Rätsel',
  puzzleSolved: 'Gelöst',
  puzzleWrong: 'Dieser Zug passt nicht zur Aufgabe und wurde zurückgenommen. Lies die Aufgabe noch einmal oder öffne den Hinweis.',
  puzzleWrongWhy: 'Nicht dieser Zug.',
  modeTutorialTitle: 'Kartenkurs',
  modeTutorialDesc: 'Jede Karte erklärt und gleich ausprobiert.',
  modeDailyTitle: 'Tagesrätsel',
  modeDailyDesc: 'Ein Rätsel pro Tag, für alle dasselbe.',
  modeRushTitle: 'Puzzle Rush',
  modeRushDesc: '3 Minuten, 3 Leben: so viele Rätsel wie möglich.',
  tutorialTitle: 'Kartenkurs',
  coachTitle: 'So geht’s',
  coachEvo1: 'Tippe die Figur mit dem goldenen Pfeil an ({piece}).',
  coachEvo2: 'Goldene Punkte zeigen die Züge, die {name} zusätzlich erlaubt. Tippe das richtige Feld an.',
  coachEvo3: 'Spiel weiter, bis die Aufgabe gelöst ist.',
  coachHero1: 'Tippe deine Figur mit der blauen Raute an ({piece}).',
  coachHero2: 'Drück unter dem Brett auf „{name} einsetzen“.',
  coachHero3: 'Tippe das Ziel auf dem Brett an. Mögliche Ziele sind markiert.',
  coachChamp1: 'Tippe deine Figur mit der Krone an ({piece}).',
  coachChamp2: 'Drück unter dem Brett auf „{name} einsetzen“.',
  coachChamp3: 'Tippe das Zielfeld an. Mögliche Felder sind markiert.',
  coachFinish: 'Karte eingesetzt. Jetzt die Aufgabe zu Ende spielen.',
  demoWatch: 'Schau zu: So wirkt die Karte.',
  demoYou: 'Jetzt du!',
  demoAgain: 'Nochmal zeigen',
  hintTitle: 'Jetzt einsetzbar',
  hintsReset: 'Hinweise zurücksetzen',
  tutorialDone: 'Kartenkurs abgeschlossen. Du kennst jetzt alle Karten.',
  courseDoneBasics: 'Grundkurs geschafft',
  courseDoneTutorial: 'Kartenkurs geschafft',
  courseDoneCount: '{n} von {total} Aufgaben gelöst',
  courseNext: 'Nächster Schritt',
  courseAgain: 'Nochmal von vorn',
  courseAgainNote: 'Dein Fortschritt bleibt erhalten.',
  dailyTitle: 'Tagesrätsel',
  dailyStreak: 'Serie:',
  dailyDone: 'Heute schon gelöst.',
  dailyComeBack: 'Morgen gibt es ein neues.',
  rushTitle: 'Puzzle Rush',
  rushDesc: 'Löse in 3 Minuten so viele Rätsel wie möglich. Nach 3 Fehlern ist Schluss.',
  rushStart: 'Start',
  rushAgain: 'Nochmal',
  rushOver: 'Zeit um',
  rushNoLives: 'Keine Leben mehr',
  rushScore: 'Gelöst',
  rushBest: 'Rekord:',
  rushNewBest: 'Neuer Rekord!',
  botElo: 'Deine Bot-Wertung:',
  ratingProvisional: 'vorläufig, nach wenigen Partien',
  ratingProvisionalWord: 'vorläufig',
  rankedChange: 'Deine Online-Wertung:',
  rankedPeerAway: 'Dein Gegner ist nicht direkt verbunden. Die Züge laufen über den Server.',
  rankedTimeCheck: 'Die Uhr ist abgelaufen. Der Server prüft das Ergebnis.',
  rankedDecided: 'Vom Server entschieden',
  rankedPreparing: 'Gegner gefunden. Beide Seiten hinterlegen ihre Karten beim Server, dann beginnt die Partie von selbst.',
  rankedNotRated: 'Nicht gewertet',
  rankedWon: 'Du hast gewonnen',
  rankedLost: 'Du hast verloren',
  rankedDrawn: 'Remis',
  cardUnused: 'nicht genutzt',
  cardMove: 'Zug',
  modeCampaignTitle: 'Kampagne',
  modeCampaignDesc: 'Kapitel für Kapitel gegen den Bot, jedes führt neue Karten ein.',
  campaignPlay: 'Spielen',
  campaignReplay: 'Nochmal',
  campaignLocked: 'Gesperrt',
  campaignUnlock: 'Gewinne Kapitel {n}, um das nächste freizuschalten.',
  campaignMore: '+{n} weitere Kapitel',
  campaignNext: 'Nächstes Kapitel',
  campaignRetry: 'Kapitel nochmal',
  campaignDone: 'Kampagne geschafft',
  campaignDoneCount: '{n} von {total} Kapiteln gewonnen',
  campaignFinish: 'Zum Abschluss',
  saveProgress: 'Fortschritt sichern',
  modeRankedTitle: 'Gewertet spielen',
  modeRankedDesc: 'Gegner mit ähnlicher Online-Wertung finden, das Ergebnis zählt für die Rangliste.',
  rankedNeedLogin: 'Für gewertete Partien brauchst du ein kostenloses Konto.',
  rankedExplain1: 'Du spielst gegen einen angemeldeten Spieler mit ähnlicher Online-Wertung. Je länger die Suche dauert, desto weiter wird der Bereich.',
  rankedExplain2: 'Das Ergebnis ändert deine Online-Wertung und die Rangliste.',
  rankedExplain3: `Die Partie beginnt von selbst, sobald beide Seiten ihre Karten beim Server gemeldet haben; wer das nach ${SETUP_MS / 60_000} Minuten noch nicht getan hat, obwohl der Gegner bereit ist, verliert. Jeder Zug wird signiert. Weiß muss den ersten Zug machen: Wer als Weiß ${ABSENT_MS / 1000} Sekunden weg ist oder ${ABORT_MS / 60_000} Minuten wartet, verliert, solange Schwarz noch da ist, sonst wird nicht gewertet.`,
  rankedSearch: 'Gegner suchen',
  rankedSearching: 'Suche läuft …',
  rankedRunning: 'Du hast noch eine laufende gewertete Partie. Eine neue Suche geht erst, wenn sie beendet ist.',
  leaderboardTitle: 'Rangliste',
  onlineScore: 'Online-Wertung',
  metaDescription: 'Gambit Ascend: Schach mit Evolutionen, Helden und Champions. Lokal oder online gegeneinander.',
  leaderboardEmpty: 'Noch erfüllt niemand die Bedingung.',
  leaderboardRule: 'In der Rangliste steht, wer gewertet gegen mindestens {min} verschiedene Gegner gespielt hat und keine vorläufige Wertung mehr hat. Gelöschte Konten zählen zusammen als ein Gegner.',
  leaderboardOwnCount: 'Dein Stand: {n} von {min} verschiedenen Gegnern.',
  leaderboardOwnProvisional: 'Du hast genug verschiedene Gegner, deine Wertung ist noch vorläufig.',
  leaderboardOwnOk: 'Du erfüllst die Bedingung.',
  leaderboardError: 'Die Rangliste konnte nicht geladen werden. Prüfe deine Verbindung.',
  rankedPaused: 'Gewertete Partien und Rangliste werden gerade überarbeitet und kommen zurück.',
  statsTitle: 'Statistik',
  statsLast30: 'Letzte 30 Tage, anonym gezählt.',
  statsError: 'Die Statistik konnte nicht geladen werden.',
  statsEmpty: 'Noch keine Zähler.',
  statsGamesBy: 'Partien nach Modus und Format',
  statsByDay: 'Verlauf je Tag',
  statsErrors: 'Fehler im Browser',
  statsStarted: 'Gestartet',
  statsEnded: 'Beendet',
  statsAborted: 'Abgebrochen',
  statsReturns: 'Wiederkehr',
  statsDay: 'Tag',
  statsCount: 'Anzahl',
  retry: 'Erneut versuchen',
  loading: 'Lädt …',
  accTitle: 'Konto',
  accSignIn: 'Anmelden',
  accSignUp: 'Registrieren',
  accSignOut: 'Abmelden',
  accWhy: 'Mit Konto bekommst du eine Online-Wertung, landest in der Rangliste und kannst gewertet spielen.',
  accGoogle: 'Mit Google anmelden',
  accOr: 'oder',
  accEmail: 'E-Mail',
  accPassword: 'Passwort',
  accForgot: 'Passwort vergessen',
  accResetSent: 'Falls es das Konto gibt, ist eine E-Mail zum Zurücksetzen unterwegs.',
  accConfirmMail: 'Fast geschafft: Bitte bestätige deine E-Mail-Adresse über den Link im Postfach.',
  accGames: 'Partien',
  accWdl: 'S / R / N',
  accRename: 'Name ändern',
  accPickTitle: 'Wähle deinen Namen',
  accPickIntro: 'Name und Bild aus deinem Google-Konto zeigen wir nicht. Überspringst du, heißt du {name}.',
  accPickSave: 'Namen speichern',
  accPickSkip: 'Überspringen',
  accSaved: 'Gespeichert.',
  accExport: 'Meine Daten herunterladen',
  accDelete: 'Konto löschen',
  accDeleteAsk: 'Dein Konto und deine Anmeldedaten werden endgültig gelöscht. Abgeschlossene Partien bleiben für deine Gegner erhalten, du erscheinst dort anonym. Laufende Partien werden ohne Wertung beendet.',
  accDeleteYes: 'Endgültig löschen',
  accNameTaken: 'Diesen Namen gibt es schon.',
  accNameBlocked: 'Dieser Name ist gesperrt, weil er nach dem Betreiber klingt. Wähle einen anderen.',
  accErrLogin: 'Mit diesen Angaben konnten wir dich nicht anmelden. Prüfe E-Mail und Passwort.',
  accErrExists: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an oder setze das Passwort zurück.',
  accErrUnconfirmed: 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link im Postfach.',
  accErrRate: 'Zu viele Versuche. Warte ein paar Minuten und probiere es dann noch einmal.',
  accErrOffline: 'Keine Verbindung. Prüfe dein Netz und versuche es erneut.',
  accErrCaptcha: 'Die Sicherheitsprüfung ist fehlgeschlagen. Bitte versuche es noch einmal.',
  accErrGeneric: 'Das hat nicht geklappt. Bitte versuche es später noch einmal.',
  accErrEmail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  accErrPwShort: 'Das Passwort braucht mindestens 6 Zeichen.',
  accErrPwMissing: 'Bitte gib dein Passwort ein.',
  accErrName: 'Der Name braucht 2 bis 20 Zeichen: A–Z, a–z und Ziffern, dazwischen einzeln _ oder -. Keine Leerzeichen oder Umlaute.',
  accCreate: 'Konto erstellen',
  accTabsAria: 'Anmelden oder registrieren',
  accUpTitle: 'Kostenloses Konto erstellen',
  accInTitle: 'Willkommen zurück',
  accPerk1: 'Gewertete Partien gegen echte Gegner',
  accPerk2: 'Online-Wertung und ein Platz in der Rangliste',
  accPerk3: 'Laufende gewertete Partie auf einem anderen Gerät fortsetzen',
  accNoNeed: 'Bot, Rätsel und Partien zu zweit gehen auch ohne Konto.',
  accNameHint: 'So sehen dich Gegner und die Rangliste. 2 bis 20 Zeichen: A–Z, a–z, Ziffern, dazwischen einzeln _ oder -. Keine Leerzeichen oder Umlaute.',
  accNameHintPaused: 'So sehen dich Gegner. 2 bis 20 Zeichen: A–Z, a–z, Ziffern, dazwischen einzeln _ oder -. Keine Leerzeichen oder Umlaute.',
  accPwHint: 'Mindestens 6 Zeichen.',
  accShowPw: 'Passwort zeigen',
  accHidePw: 'Passwort verbergen',
  accMailTitle: 'Schau in dein Postfach',
  accMailSent: 'Wir haben eine Mail an {email} geschickt. Klick auf den Link darin, dann bist du angemeldet.',
  accMailSpam: 'Nichts angekommen? Schau auch im Spam-Ordner nach.',
  accResend: 'Mail erneut senden',
  accResent: 'Eine neue Mail ist unterwegs.',
  accBackToSignIn: 'Zur Anmeldung',
  accForgotNeedMail: 'Trag oben deine E-Mail-Adresse ein, dann schicken wir dir einen Link zum Zurücksetzen.',
  accWelcome: 'Willkommen, {name}!',
  rankedOpponent: 'Dein Gegner',
  rankedYouWhite: 'Du spielst Weiß.',
  rankedYouBlack: 'Du spielst Schwarz.',
  puzzleCompleted: 'Gelöst',
  puzzleAllSolved: 'Alle Rätsel gelöst.',
  puzzleListAria: 'Rätsel',

  // Lokale Auswahl & Übergabe
  pickWhiteTitle: 'Weiß wählt seine Karten',
  pickBlackTitle: 'Schwarz wählt seine Karten',
  lookAwayBlack: 'Schwarz bitte wegschauen.',
  lookAwayWhite: 'Weiß bitte wegschauen.',
  back: 'Zurück',
  updateReady: 'Neue Version verfügbar.',
  updateReload: 'Neu laden',
  loadFailed: 'Dieser Teil der Seite ließ sich nicht laden.',
  nextToBlack: 'Weiter zu Schwarz',
  startMatch: 'Partie starten',
  toCardPick: 'Weiter zur Kartenwahl',
  handoffTitle: 'Weiß hat gewählt',
  handoffDesc: 'Gib das Gerät an Schwarz weiter, damit die Karten von Weiß geheim bleiben.',
  backToWhite: 'Zurück zu Weiß',
  blackPicks: 'Schwarz wählt',

  // Online-Lobby
  room: 'Raum',
  inviteLinkAria: 'Einladungslink',
  invite: 'Einladung',
  lobbyMore: 'Weitere Optionen',
  copyLink: 'Link kopieren',
  copied: 'Kopiert',
  linkSelected: 'Link markiert',
  share: 'Teilen',
  shareText: 'Spiel eine Partie Gambit Ascend mit mir',
  lobbyReadyHost: 'Wähle deine Karten und starte die Partie.',
  lobbyReadyGuest: 'Der Gastgeber startet die Partie.',
  lobbyReadyGuestFree: 'Wähle deine Karten. Dann startet der Gastgeber die Partie.',
  lobbyWaitHint: 'Schick deinem Gegner den Link.',
  lobbyWaitP2p: 'Die Partie läuft direkt zwischen euren Geräten.',
  guestAlone: 'Noch keine Verbindung zum Gastgeber. Er muss die Seite mit diesem Raum offen haben, ein alter Link führt ins Leere.',
  queueLong: 'Noch kein Gegner gefunden. Such weiter oder spiel inzwischen gegen den Bot.',
  waitPlayBot: 'Gegen den Bot spielen',
  waitWatch: 'Zuschauen',
  lobbyLocalTest: 'Testmodus im selben Browser',
  yourLoadout: 'Deine Karten',
  sealedHint: 'Dein Gegner sieht deine Karten erst, wenn die Partie beginnt.',
  leave: 'Verlassen',
  starting: 'Startet …',

  // Netzfehler
  errConnProblem: 'Die Verbindung zum Raum klappt nicht. Prüf dein Internet oder probier ein anderes Netz.',
  errDirectFailed: 'Die Direktverbindung zwischen euren Geräten kommt nicht zustande, weil eines der beiden Netze sie blockiert. Das passiert oft in Firmen-, Schul- und Mobilfunknetzen. Probiert ein anderes Netz, zum Beispiel WLAN statt mobiler Daten.',
  errRelayTrying: 'Die direkte Verbindung klappt nicht. Jetzt wird eine Weiterleitung versucht, das kann bis zu zwei Minuten dauern.',
  errMissingHostCommit: 'Die Verbindung wurde abgelehnt. Starte eine neue Partie.',
  errHostCommitMismatch: 'Start abgelehnt: Die Karten des Gastgebers haben sich vor dem Start geändert. Starte eine neue Partie.',
  errPeerCommitMismatch: 'Start abgelehnt: Die Karten deines Gegners haben sich vor dem Start geändert. Startet noch einmal.',
  errStartUnconfirmed: 'Der Start wurde nicht bestätigt. Versuch es noch einmal.',
  errStartAborted: 'Start abgebrochen, weil sich die Karten vor dem Start geändert haben. Startet noch einmal.',
  errStartTimeout: 'Dein Gegner hat beim Start nicht geantwortet. Versuch es noch einmal.',
  errRevealedAborted: 'Der letzte Start brach ab, als dein Gegner deine Karten schon sehen konnte. Du kannst sie jetzt ändern, danach startet der Gastgeber neu.',
  errVersionMismatch: 'Ihr nutzt unterschiedliche Versionen des Spiels. Ladet beide die Seite neu.',
  errIntruder: 'Jemand, der nicht zu dieser Partie gehört, wollte beitreten und wurde abgewiesen.',
  errRoomBusy: 'Der Raum ist voll, hier spielen schon zwei. Du kannst zuschauen oder selbst einen Raum erstellen.',
  errHandedOver: 'Partie auf anderem Gerät fortgesetzt. Dieses Gerät sendet nichts mehr.',
  errOtherTab: 'Diese Partie ist schon in einem anderen Tab offen. Spiel dort weiter. Schließt du ihn, geht es hier weiter.',
  handoverBtn: 'Auf anderem Gerät fortsetzen',
  continueRanked: 'Laufende Partie fortsetzen',
  continueRankedSub: 'Deine gewertete Partie läuft noch. Hier weiterspielen; das andere Gerät hört dann auf.',
  continueSaved: 'Partie fortsetzen',
  savedMove: 'Zug',
  handoverWarn: 'Achtung: Der Übergabe-Link enthält deinen Sitz in dieser Partie. Jeder, der ihn öffnet, kann für dich ziehen, aufgeben und dieses Gerät ablösen. Schicke ihn nur dir selbst und öffne ihn nur auf deinem Gerät.',
  handoverCopy: 'Übergabe-Link kopieren',
  handoverClose: 'Schließen',
  handoverInvalid: 'Dieser Übergabe-Link ist ungültig, unvollständig oder verändert. Die Partie wurde nicht geöffnet.',
  handoverVersion: 'Dieser Übergabe-Link stammt aus einer anderen Version des Spiels. Erstelle auf dem alten Gerät einen neuen, nachdem beide Geräte die Seite neu geladen haben.',
  handoverStale: 'Dieser Übergabe-Link ist abgelaufen (älter als ein Tag). Erstelle auf dem alten Gerät einen neuen.',
  handoverEnded: 'Diese Partie ist schon beendet und lässt sich nicht fortsetzen.',

  // Ergebnisdialog & Spiel-Kopf
  resultAria: 'Partieergebnis',
  draw: 'Remis',
  rematchSwap: 'Revanche mit getauschten Farben',
  hostCanRematch: 'Der Gastgeber kann eine neue Partie oder Revanche starten.',
  newGame: 'Neue Partie',
  reviewGame: 'Partie analysieren',
  mainMenu: 'Hauptmenü',
  leaveRoom: 'Raum verlassen',
  gameMenu: '⋯ Partie',
  gameMenuTitle: 'Partie',
  leaveGame: 'Partie verlassen',
  leaveSavedNote: 'Die Partie bleibt gesichert.',

  // Partie-Steuerung & Status
  gameOver: 'Partie beendet',
  whiteToMove: 'Weiß am Zug',
  blackToMove: 'Schwarz am Zug',
  yourTurn: 'Du bist am Zug',
  checkPrefix: 'Schach · ',
  toLive: 'Zur aktuellen Stellung',
  aimHeroN: 'Wähle einen eigenen Turm, Läufer oder Springer, einen Springerzug entfernt',
  aimHeroB: 'Wähle eine gegnerische Figur auf einer Diagonale',
  aimChampK: 'Wähle ein freies Feld, bis zu 2 Felder entfernt',
  aimChampQ: 'Wähle das Zielfeld für den Springersprung',
  aimDefault: 'Wähle ein Ziel auf dem Brett',
  cancel: 'Abbrechen',
  peerDisconnected: 'Dein Gegner ist nicht verbunden. Sobald er den Link wieder öffnet, geht die Partie weiter.',
  resign: 'Aufgeben',
  confirmResign: 'Wirklich aufgeben?',
  confirmLeave: 'Wirklich verlassen?',
  resultBtn: 'Ergebnis',
  flipBoardTitle: 'Brett drehen',
  flip: 'Drehen',
  champSoon: 'Champion ab dem nächsten Zug bereit',

  // Brett
  boardAria: 'Schachbrett',
  sqTarget: 'Zug möglich',
  cancelPromoAria: 'Umwandlung abbrechen',

  // Picker
  presetsAria: 'Vorlagen',
  presetLabel: 'Vorlage',
  slotEvo: 'Evolution',
  slotHero: 'Held',
  slotChamp: 'Champion',
  slotEvoRule: `Wirkt immer. ${CHARGE_DE}`,
  slotHeroRule: 'Einmal pro Partie, statt eines Zugs.',
  drawback: 'Nachteil',
  chargeRule: CHARGE_DE,
  evolvedRule: 'Entwickelt heißt: Die Figur hat genug Ladung, ihre Evolution gilt jetzt.',
  termInfoEvo: 'Ladung und „entwickelt“ erklären',
  glossaryHeading: 'Begriffe',
  cardFullRule: 'Volle Regel',
  cardFullRuleAll: 'Volle Regeln zeigen',
  cardGistOnly: 'Nur Kurzsätze zeigen',
  emptySlot: 'leer',
  leaveEmpty: 'Leer lassen',

  // Spielerleiste & Kartenleiste
  toMoveBadge: 'am Zug',
  capturedAria: 'Geschlagene Figuren',
  showCardText: 'Regeltexte einblenden',
  hideCardText: 'Regeltexte ausblenden',
  classical: 'Klassisch',
  close: 'Schließen',
  evoNoneLeft: 'Keine Figur dieser Art mehr auf dem Brett',
  heroUsedStatus: 'In dieser Partie bereits eingesetzt',
  heroAvailStatus: 'Noch einmal einsetzbar, statt eines Zugs',
  chipReady: 'bereit',
  abilBarAria: 'Deine Fähigkeiten',
  abilBarWatchAria: 'Fähigkeiten',
  draftYou: 'du',
  abilUse: '{name} einsetzen',
  abilArmed: 'Ziel auf dem Brett wählen',
  abilHere: 'Jetzt mit der gewählten Figur',
  abilInfo: 'Kartentexte anzeigen',
  abilNotYourTurn: 'wenn du am Zug bist',
  abilInsteadMove: 'statt eines Zugs',
  abilNoTarget: 'gerade kein Ziel',
  deploy: 'Einsetzen',
  chipActive: 'aktiv',
  chipUsed: 'benutzt',
  chipSoon: 'gleich',
  chipGone: 'weg',
  bothSides: 'Beide Seiten',
  bothSidesHint: 'Beide Seiten spielen mit denselben Karten.',
  cardsOfAria: 'Karten, Details öffnen',

  // Zugliste
  movesAria: 'Züge',
  noMoves: 'Noch keine Züge',
  evoUnlockedTitle: 'Evolution freigeschaltet',
  moveHistoryAria: 'Zugverlauf',
  navFirstAria: 'Zum Start',
  navFirstTitle: 'Zum Start (Pos1)',
  navPrevAria: 'Vorheriger Zug',
  navPrevTitle: 'Vorheriger Zug (←)',
  navNextAria: 'Nächster Zug',
  navNextTitle: 'Nächster Zug (→)',
  navLastAria: 'Zum aktuellen Zug',
  navLastTitle: 'Zum aktuellen Zug (Ende)',

  // Regelblatt & Einstellungen
  rulesIntro: `Es gelten die normalen Schachregeln mit Rochade, en passant und Umwandlung. Schachmatt gewinnt. Remis ist es bei Patt, ungenügendem Material, dreifacher Stellungswiederholung und nach der 50-Züge-Regel. Ungenügend ist König gegen König mit höchstens einem Läufer oder einem Springer ohne die Evolution „${EVO_COPY.de.n!.name}“, außerdem König und Läufer gegen König und Läufer auf gleicher Feldfarbe, wenn kein Läufer die Evolution „${EVO_COPY.de.b!.name}“ hat. Die 50 Züge beginnen nach Bauernzug, Schlagzug oder Held neu, nicht nach einem Champion-Einsatz ohne Schlag.`,
  rulesPick: 'Vor der Partie hat jeder bis zu drei Karten.',
  rulesHeadBasics: 'Grundregeln',
  rulesHeadCards: 'Die drei Karten',
  rulesHeadLimits: 'Einschränkungen',
  navAllSettings: 'Alle Einstellungen',
  rulesEvoDesc: `wirkt immer, für alle eigenen Figuren dieser Art. Jede lädt einzeln. ${CHARGE_DE}`,
  rulesHeroDesc: 'einmal pro Partie setzt eine Figur dieser Art statt eines Zugs ihre Fähigkeit ein.',
  rulesNote: 'Keine Fähigkeit darf direkt matt setzen oder den eigenen König im Schach lassen. Steht dein König im Schach, ist der Monarch die einzige Fähigkeit, die du einsetzen darfst.',
  rulesTip: 'Tipp eine Figur an: Ist ihre Fähigkeit bereit, erscheint neben dem Brett ein Knopf dafür.',
  legendHeading: 'Zeichen auf dem Brett',
  legendEvoCharge: 'Ladungsanzeige: Fortschritt bis zur Evolution, Regel unter „Begriffe“.',
  legendEvoFull: 'Goldener Rahmen: Evolution voll, die Figur hat ihre zusätzlichen Züge.',
  legendHero: 'Blaue Raute: Heldenfähigkeit noch nicht eingesetzt.',
  legendChampWait: 'Krone mit Zahl: so viele eigene Züge, bis der Champion bereit ist.',
  legendChampReady: 'Rote Krone: Champion-Fähigkeit bereit.',
  legendKingOnly: 'Punkte: Kaiserin zieht gerade nur wie ein König.',
  legendShield: 'Blauer Rahmen mit Schild: kann gerade nicht geschlagen werden.',
  legendFrozen: 'Schraffiert mit Schloss: versteinert, zieht nicht und greift nicht an.',
  legendBulwark: 'Schild und Schloss: vom Seher versteinert, zieht nicht, greift nicht an und ist unschlagbar.',
  legendMoveDot: 'Punkt: legaler Zug auf ein freies Feld.',
  legendCapture: 'Ecken: legaler Schlagzug.',
  legendEvoMove: 'Goldener Punkt oder goldene Ecken: Zug, den erst die Evolution erlaubt.',
  legendAim: 'Blaue oder rote Raute: Ziel einer Helden- oder Champion-Fähigkeit.',
  cardsHeading: 'Karten',
  settingsHeading: 'Einstellungen',
  settingLanguage: 'Sprache',
  settingBoard: 'Brett',
  settingPieces: 'Figuren',
  settingSound: 'Ton',
  settingMotion: 'Animationen',
  settingVibrate: 'Vibration',
  anaTitle: 'Partieanalyse',
  anaStart: 'Ausgangsstellung',
  anaBest: 'Besser war',
  anaGraph: 'Bewertungsverlauf, Klick springt zum Zug',
  anaBar: 'Bewertung',
  anaMate: 'Matt',
  anaInaccuracy: 'Ungenau',
  anaMistake: 'Fehler',
  anaBlunder: 'Grober Fehler',
  anaGood: 'Kein Fehler',
  turnPrev: '‹ Wendepunkt',
  turnNext: 'Wendepunkt ›',
  anaCards: 'Karteneinsätze',
  anaCardHero: 'Held',
  anaCardChamp: 'Champion',
  anaCardEvo: 'Evolution',
  settingFigurines: 'Figurinen in der Zugliste',
  on: 'An',
  off: 'Aus',

  // Fähigkeits-Hinweise (ui.ts)
  hintFrozen: 'Versteinert, kann in diesem Zug nicht ziehen',
  hintHeroUsed: 'Heldenfähigkeit schon eingesetzt',
  hintInCheck: 'Du stehst im Schach, und die Fähigkeit hilft nicht dagegen',
  hintSeerNoTarget: 'Keine gegnerische Figur auf den Diagonalen',
  hintSeerBlocked: 'Diagonale blockiert: Der Seher trifft nur die erste Figur',
  hintSeerKing: 'Den König kann der Seher nicht versteinern',
  hintScoutNoTarget: 'Keine eigene Figur in Springer-Reichweite',
  hintNoTarget: 'Kein legales Ziel',
} as const;

export type DictKey = keyof typeof DE;
export type Dict = Record<DictKey, string>;

const EN: Dict = {
  brand: 'Gambit',
  title: 'Gambit Ascend',
  docGame: 'Game',
  docWatch: 'Watching',
  docReplay: 'Analysis',
  white: 'White',
  black: 'Black',
  defaultPlayer: 'Player',
  defaultOpponent: 'Opponent',

  // Header
  soundOffAria: 'Mute sound',
  soundOnAria: 'Unmute sound',
  soundOffTitle: 'Mute',
  soundOnTitle: 'Unmute',
  rules: 'Rules',
  navMain: 'Main menu',
  navMainMobile: 'Main menu, mobile',
  navPlay: 'Play',
  navLearn: 'Learn',
  navMore: 'More',
  settingsTitle: 'Settings',
  settingsScheme: 'Appearance',
  schemeAuto: 'Automatic',
  schemeLight: 'Light',
  schemeDark: 'Dark',
  settingsSound: 'Sound',
  settingsOn: 'On',
  settingsOff: 'Off',
  settingsBoard: 'Board',
  settingsPieces: 'Piece set',
  settingsLang: 'Language',
  settingsMotion: 'Motion in the game',
  settingsVibrate: 'Vibration on captures and check',
  settingsFigurines: 'Figurines in the move list',
  settingsCardText: 'Card text during the game',
  settingsFocus: 'Focus mode during the game',
  settingsFocusKey: 'Toggle focus mode with the F key',
  skipToContent: 'Skip to content',
  achTitle: 'Achievements',
  watchTag: 'Spectator',
  watchLeave: 'Stop watching',
  watchWaiting: 'Waiting for the game. It appears once it has started and the host has the page open.',
  watchLost: 'Broadcast interrupted',
  watchLinkLabel: 'Link for spectators',
  watchCopy: 'Copy spectator link',
  watchersOne: '1 watching',
  watchersMany: 'watching',
  achNew: 'New achievement',
  achReward: 'Reward:',
  rewardNew: 'Unlocked:',
  achLead: 'For wins, daily streaks and special card moves. Some unlock pieces or a board. Stored in this browser only.',
  achEarned: 'earned',
  achOpen: 'open',
  focusExit: 'Exit focus',
  focusExitTitle: 'Exit focus mode (key F)',
  onlineLead: 'You play directly against a friend. One of you creates the room and sends the link, the other enters the code.',
  onlineCreate: 'Create room',
  onlineCreateDesc: 'You get a link to send and wait for your opponent.',
  onlineJoin: 'Enter code',
  onlineJoinDesc: 'Your friend sent you a code or link.',
  onlineJoinInvalid: 'That is not a valid room code. It has 4 to 12 letters and digits.',
  learnLead: 'From your first move to every card. Start with any part you like.',
  learnNext: 'Next step',
  learnRulesDesc: 'Card texts and basic rules',
  learnProgressAria: 'Progress',
  modeBasicsTitle: 'Fundamentals course',
  modeBasicsDesc: 'New to chess? Pieces, checkmate and special moves in small tasks.',
  basicsTitle: 'Fundamentals course',
  basicsDone: 'Fundamentals course complete. Next up: the card course.',
  homeChooseBot: 'Choose your opponent',
  homeRecommended: 'Recommended',
  homeCards: 'Your cards',
  homeCardsName: 'Cards and name',
  homeCardsEdit: 'Change',
  homeMoreOptions: 'Color, format, starting position …',
  homeFanTitle: 'Evolution, Hero, Champion',
  homeOther: 'Play differently',
  homeAgain: 'Also today',
  againDailyOpen: 'Still open today',
  againChapter: 'Chapter',
  againRematch: 'Rematch',
  againRematchVs: 'Against',
  againLast: 'Last played',
  ascentTitle: 'Ascent',
  ascentDesc: 'Try three cards in three moves',
  ascentBoard: 'Position:',
  ascentBack: 'To the home page',
  ascentTip: 'Drag the card onto the board or tap it.',
  ascentSo: 'So what?',
  ascentNext: 'One floor up',
  ascentFriend: 'Challenge a friend',
  ascentPuzzles: 'More puzzles',
  ascent1Title: 'Checkmate.',
  ascent1Text: 'The Rook gives check, the Bishop covers f2, and your King has nowhere to go. In normal chess, that would be it.',
  ascent1Go: 'Your King now moves further than it should. Tap the glowing square.',
  ascent1Won: 'Slipped away.',
  ascent1Done: 'Out of checkmate and one floor up. That’s how you ascend here.',
  ascent2Title: 'Your Rook is hanging.',
  ascent2Text: 'It stands right next to the black King, and nothing protects it. It’s about to be gone.',
  ascent2Go: 'The King can’t capture it and has to move. Now it’s your turn: deliver mate.',
  ascent2Won: 'Mate.',
  ascent2Done: 'Your Hero can do this once per game. You pick the moment.',
  ascent3Title: 'The way is blocked.',
  ascent3Text: 'On e8 it would be mate. Sadly, your own pawn on e5 is in the way.',
  ascent3Go: 'Your Rook earned this Evolution through its own moves. Off to e8.',
  ascent3Won: 'Over it, and mate.',
  ascent3Done: 'Three cards, three floors. That’s the whole game: chess, plus an Evolution, a Hero and a Champion.',
  firstLead: 'You play chess with three special cards. The Evolution gives each of your pieces of one type new moves once it is charged. You use the Hero once per game, and the Champion (king or queen) again and again, with breaks in between.',
  firstChosen: 'The cards are already chosen.',
  firstBasics: 'New to chess? Take the fundamentals course',
  firstKnow: 'I already know the game',
  firstGame: 'First game',
  firstEndDone: 'That was your first game.',
  firstEndCards: 'Your three cards in this game:',
  firstEndAgain: 'Play again',
  firstEndNext: 'Campaign, chapter 1',
  firstEndCourse: 'Or look at the card course first',
  connConnecting: 'Connecting…',
  connLost: 'Opponent not connected',
  connWaiting: 'Waiting for your opponent',
  connFull: 'Room is full',
  connFailed: 'No connection',
  netModeLocal: 'Local test mode',
  netModeP2p: 'Direct connection',

  // Home
  homeH1Before: 'Chess, with ',
  homeEvoPlural: 'Evolutions',
  homeH1Mid: ', ',
  homeHeroPlural: 'Heroes',
  homeH1And: ', and ',
  homeChampPlural: 'Champions',
  homeH1After: '.',
  yourName: 'Your name',
  modeLocalTitle: 'Two players',
  modeLocalDesc: 'Take turns on one device',
  modeOnlineTitle: 'Play online',
  modeOnlineDesc: 'Create a room and send the link',
  joinPlaceholder: 'Room code or link',
  joinAria: 'Room code or invite link',
  joinBtn: 'Join',
  p2pNote: 'Online games connect the browsers directly: your opponent can see your IP address.',
  imprint: 'Imprint',
  sourceCode: 'Source code',
  privacy: 'Privacy',
  imprintUrl: 'imprint.html',
  privacyUrl: 'privacy.html',
  feedback: 'Give feedback',
  feedbackMail: 'Feedback by email',
  feedbackMailShort: 'by email',

  // Bot mode
  modeBotTitle: 'Play the computer',
  modeBotDesc: 'Bots with their own style, start right away',
  botLevelLabel: 'Opponent',
  botScaleNote: 'Own scale, not comparable',
  botLevel1: 'Casual',
  botLevel2: 'Club',
  botLevel3: 'Master',
  botColorLabel: 'Your color',
  colorRandom: 'Random',
  botThinking: 'Computer is thinking…',

  // Game formats & Open Draft
  formatLabel: 'Format',
  formatMirror: 'Same cards',
  formatMirrorDesc: 'Both players get the same random cards',
  formatDraft: 'Take turns picking',
  formatDraftDesc: 'Each player bans one card, then you pick in turn, face up',
  formatFree: 'Free choice',
  formatFreeDesc: 'Each player picks their own cards in secret',
  rerollMirror: 'Reroll',
  mirrorLoadoutTitle: 'Your shared cards',
  oneCardPerPiece: 'This piece already has a card',
  evoHeroConflict: 'With “Same cards” and “Take turns picking”, Evolution and Hero must go on different pieces.',
  freeClashNote: 'Free choice allows this.',
  draftPhaseBan: 'Ban',
  draftPhasePick: 'Pick',
  draftPhaseDone: 'All cards picked',
  draftBannedBadge: 'Banned',
  draftChosenBadge: 'Picked',
  draftSlotLocked: 'Slot filled',
  draftBoardAria: 'Card pick',

  // Time controls & draw offer
  timeControlLabel: 'Time control',
  startPosLabel: 'Starting position',
  startPosNormal: 'Standard',
  startPos960: 'Chess960',
  startPos960Hint: 'The back-rank pieces start in a random order. To castle, move your king onto your own rook.',
  tcNone: 'Unlimited',
  tc2_1: '2+1',
  tc3_0: '3+0',
  tc3_2: '3+2',
  tc5_0: '5+0',
  tc5_3: '5+3',
  tc10_0: '10+0',
  tc10_5: '10+5',
  tc15_10: '15+10',
  tc30_0: '30+0',
  offerDraw: 'Offer draw',
  drawOffered: 'Draw offered',
  drawAccepted: 'Draw accepted, waiting for confirmation',
  draftAborted: 'Card selection was cancelled: one side reloaded or lost the connection. The host can start it again.',
  drawOfferIncoming: 'Your opponent offers a draw',
  accept: 'Accept',
  decline: 'Decline',

  // Reactions (Emotes)
  emotesLabel: 'Reactions',
  emotesMuted: 'Muted',
  emotesMuteToggle: 'Mute reactions',

  // Replay & analysis
  replayLink: 'Link to this game',
  linkCopied: 'Link copied',
  copyPgn: 'Copy PGN',
  pgnCopied: 'PGN copied',
  replayMode: 'Replay',
  replayOlder: 'This game is from an older version of the rules.',
  linkInvalid: 'This game link is invalid, incomplete or has been changed.',
  linkOutdated: 'This game link is from an older version of the rules and can no longer be replayed.',
  linkUnplayable: 'This game cannot be replayed: the link is damaged or from an older version of the rules.',
  savedInvalid: 'Your saved game is damaged and cannot be resumed.',
  savedOutdated: 'Your saved game is from an older version of the rules and can no longer be resumed.',
  savedUnplayable: 'Your saved game does not fit the current rules: it is damaged or from an older version.',
  savedOlder: 'From an older version of the rules',
  savedRemove: 'Remove saved game',
  keyMoments: 'Key moments',
  analyzing: 'Analyzing the game…',
  momentBlunder: 'Blunder',
  momentMistake: 'Mistake',
  momentTurning: 'Turning point',

  // Card puzzles
  modePuzzlesTitle: 'Puzzles',
  modePuzzlesDesc: 'Puzzles for every card and card combos',
  puzzleHint: 'Hint',
  puzzleReset: 'Reset',
  puzzleNext: 'Next',
  puzzleNextFull: 'Next puzzle',
  puzzleSolved: 'Solved',
  puzzleWrong: 'That move does not fit the task and was taken back. Read the task again or open the hint.',
  puzzleWrongWhy: 'Not that move.',
  modeTutorialTitle: 'Card course',
  modeTutorialDesc: 'Every card explained and tried right away.',
  modeDailyTitle: 'Daily Puzzle',
  modeDailyDesc: 'One puzzle a day, the same for everyone.',
  modeRushTitle: 'Puzzle Rush',
  modeRushDesc: '3 minutes, 3 lives: solve as many as you can.',
  tutorialTitle: 'Card course',
  coachTitle: 'How it works',
  coachEvo1: 'Tap the piece with the gold arrow ({piece}).',
  coachEvo2: 'Gold dots show the extra moves {name} allows. Tap the right square.',
  coachEvo3: 'Play on until the puzzle is solved.',
  coachHero1: 'Tap your piece with the blue diamond ({piece}).',
  coachHero2: 'Press “Use {name}” below the board.',
  coachHero3: 'Tap the target on the board. Possible targets are highlighted.',
  coachChamp1: 'Tap your piece with the crown ({piece}).',
  coachChamp2: 'Press “Use {name}” below the board.',
  coachChamp3: 'Tap the target square. Possible squares are highlighted.',
  coachFinish: 'Card used. Now finish the puzzle.',
  demoWatch: 'Watch: this is what the card does.',
  demoYou: 'Your turn!',
  demoAgain: 'Show again',
  hintTitle: 'Ready to use',
  hintsReset: 'Reset hints',
  tutorialDone: 'Card course complete. You now know every card.',
  courseDoneBasics: 'Fundamentals course complete',
  courseDoneTutorial: 'Card course complete',
  courseDoneCount: '{n} of {total} tasks solved',
  courseNext: 'Next step',
  courseAgain: 'Start over',
  courseAgainNote: 'Your progress is kept.',
  dailyTitle: 'Daily Puzzle',
  dailyStreak: 'Streak:',
  dailyDone: 'Already solved today.',
  dailyComeBack: 'Come back tomorrow for a new one.',
  rushTitle: 'Puzzle Rush',
  rushDesc: 'Solve as many puzzles as you can in 3 minutes. Three mistakes and you are out.',
  rushStart: 'Start',
  rushAgain: 'Again',
  rushOver: 'Time is up',
  rushNoLives: 'Out of lives',
  rushScore: 'Solved',
  rushBest: 'Best:',
  rushNewBest: 'New best!',
  botElo: 'Your bot score:',
  ratingProvisional: 'provisional, after few games',
  ratingProvisionalWord: 'provisional',
  rankedChange: 'Your online score:',
  rankedPeerAway: 'Your opponent isn’t directly connected. Moves go through the server.',
  rankedTimeCheck: 'The clock has run out. The server is checking the result.',
  rankedDecided: 'Decided by the server',
  rankedPreparing: 'Opponent found. Both sides are filing their cards with the server, then the game starts by itself.',
  rankedNotRated: 'Not rated',
  rankedWon: 'You won',
  rankedLost: 'You lost',
  rankedDrawn: 'Draw',
  cardUnused: 'unused',
  cardMove: 'move',
  modeCampaignTitle: 'Campaign',
  modeCampaignDesc: 'Chapter by chapter against the bot, each one introduces new cards.',
  campaignPlay: 'Play',
  campaignReplay: 'Replay',
  campaignLocked: 'Locked',
  campaignUnlock: 'Win chapter {n} to unlock the next one.',
  campaignMore: '+{n} more chapters',
  campaignNext: 'Next chapter',
  campaignRetry: 'Retry chapter',
  campaignDone: 'Campaign complete',
  campaignDoneCount: '{n} of {total} chapters won',
  campaignFinish: 'To the finale',
  saveProgress: 'Save your progress',
  modeRankedTitle: 'Play rated',
  modeRankedDesc: 'Find an opponent with a similar online score; the result counts for the leaderboard.',
  rankedNeedLogin: 'Rated games need a free account.',
  rankedExplain1: 'You play a signed-in player with a similar online score. The longer the search takes, the wider the range gets.',
  rankedExplain2: 'The result changes your online score and the leaderboard.',
  rankedExplain3: `The game starts by itself once both sides have reported their cards to the server; a side that still hasn’t after ${SETUP_MS / 60_000} minutes while its opponent is ready loses. Every move is signed. White has to make the first move: if White is away for ${ABSENT_MS / 1000} seconds or waits ${ABORT_MS / 60_000} minutes, White loses as long as Black is still there; otherwise the game isn’t rated.`,
  rankedSearch: 'Find opponent',
  rankedSearching: 'Searching…',
  rankedRunning: 'You still have a rated game in progress. You can search again once it is over.',
  leaderboardTitle: 'Leaderboard',
  onlineScore: 'Online score',
  metaDescription: 'Gambit Ascend: chess with evolutions, heroes and champions. Play locally or online.',
  leaderboardEmpty: 'Nobody meets this yet.',
  leaderboardRule: 'The leaderboard lists players who have played rated games against at least {min} different opponents and whose online score is no longer provisional. Deleted accounts count together as one opponent.',
  leaderboardOwnCount: 'Your count: {n} of {min} different opponents.',
  leaderboardOwnProvisional: 'You have enough different opponents, your online score is still provisional.',
  leaderboardOwnOk: 'You meet this.',
  leaderboardError: 'The leaderboard could not be loaded. Check your connection.',
  rankedPaused: 'Rated games and the leaderboard are being reworked and will be back.',
  statsTitle: 'Statistics',
  statsLast30: 'Last 30 days, counted anonymously.',
  statsError: 'The statistics could not be loaded.',
  statsEmpty: 'No counts yet.',
  statsGamesBy: 'Games by mode and format',
  statsByDay: 'By day',
  statsErrors: 'Errors in the browser',
  statsStarted: 'Started',
  statsEnded: 'Finished',
  statsAborted: 'Abandoned',
  statsReturns: 'Returning visitors',
  statsDay: 'Day',
  statsCount: 'Count',
  retry: 'Try again',
  loading: 'Loading…',
  accTitle: 'Account',
  accSignIn: 'Sign in',
  accSignUp: 'Sign up',
  accSignOut: 'Sign out',
  accWhy: 'An account gives you an online score, a place on the leaderboard and rated games.',
  accGoogle: 'Sign in with Google',
  accOr: 'or',
  accEmail: 'Email',
  accPassword: 'Password',
  accForgot: 'Forgot password',
  accResetSent: 'If the account exists, a reset email is on its way.',
  accConfirmMail: 'Almost done: please confirm your email address via the link in your inbox.',
  accGames: 'Games',
  accWdl: 'W / D / L',
  accRename: 'Rename',
  accPickTitle: 'Choose your name',
  accPickIntro: 'We do not show the name or picture from your Google account. If you skip, you are {name}.',
  accPickSave: 'Save name',
  accPickSkip: 'Skip',
  accSaved: 'Saved.',
  accExport: 'Download my data',
  accDelete: 'Delete account',
  accDeleteAsk: 'Your account and sign-in details will be permanently deleted. Finished games stay for your opponents, where you appear anonymously. Games in progress end without a score change.',
  accDeleteYes: 'Delete permanently',
  accNameTaken: 'That name is already taken.',
  accNameBlocked: 'That name is blocked because it sounds like the operator. Choose another one.',
  accErrLogin: 'We could not sign you in with these details. Check your email and password.',
  accErrExists: 'An account with this email address already exists. Sign in or reset the password.',
  accErrUnconfirmed: 'Please confirm your email address first via the link in your inbox.',
  accErrRate: 'Too many attempts. Wait a few minutes and try again.',
  accErrOffline: 'No connection. Check your network and try again.',
  accErrCaptcha: 'The security check failed. Please try again.',
  accErrGeneric: 'That did not work. Please try again later.',
  accErrEmail: 'Please enter a valid email address.',
  accErrPwShort: 'The password needs at least 6 characters.',
  accErrPwMissing: 'Please enter your password.',
  accErrName: 'The name needs 2 to 20 characters: A–Z, a–z and digits, with single _ or - in between. No spaces or accented letters.',
  accCreate: 'Create account',
  accTabsAria: 'Sign in or sign up',
  accUpTitle: 'Create a free account',
  accInTitle: 'Welcome back',
  accPerk1: 'Rated games against real opponents',
  accPerk2: 'An online score and a place on the leaderboard',
  accPerk3: 'Continue a rated game on another device',
  accNoNeed: 'Bot games, puzzles and games on one device work without an account.',
  accNameHint: 'Opponents and the leaderboard see this name. 2 to 20 characters: A–Z, a–z, digits, single _ or - in between. No spaces or accented letters.',
  accNameHintPaused: 'Opponents see this name. 2 to 20 characters: A–Z, a–z, digits, single _ or - in between. No spaces or accented letters.',
  accPwHint: 'At least 6 characters.',
  accShowPw: 'Show password',
  accHidePw: 'Hide password',
  accMailTitle: 'Check your inbox',
  accMailSent: 'We sent an email to {email}. Click the link in it and you are signed in.',
  accMailSpam: 'Nothing there? Check your spam folder too.',
  accResend: 'Resend email',
  accResent: 'A new email is on its way.',
  accBackToSignIn: 'Go to sign in',
  accForgotNeedMail: 'Enter your email address above and we will send you a reset link.',
  accWelcome: 'Welcome, {name}!',
  rankedOpponent: 'Your opponent',
  rankedYouWhite: 'You play White.',
  rankedYouBlack: 'You play Black.',
  puzzleCompleted: 'Solved',
  puzzleAllSolved: 'All puzzles solved.',
  puzzleListAria: 'Puzzles',

  // Local picker & handoff
  pickWhiteTitle: 'White picks cards',
  pickBlackTitle: 'Black picks cards',
  lookAwayBlack: 'Black, please look away.',
  lookAwayWhite: 'White, please look away.',
  back: 'Back',
  updateReady: 'New version available.',
  updateReload: 'Reload',
  loadFailed: 'This part of the page couldn’t be loaded.',
  nextToBlack: 'Continue to Black',
  startMatch: 'Start match',
  toCardPick: 'Continue to card pick',
  handoffTitle: 'White is ready',
  handoffDesc: 'Pass the device to Black so White’s cards stay hidden.',
  backToWhite: 'Back to White',
  blackPicks: 'Black picks',

  // Online lobby
  room: 'Room',
  inviteLinkAria: 'Invite link',
  invite: 'Invite',
  lobbyMore: 'More options',
  copyLink: 'Copy link',
  copied: 'Copied',
  linkSelected: 'Link selected',
  share: 'Share',
  shareText: 'Play a game of Gambit Ascend with me',
  lobbyReadyHost: 'Pick your cards and start the game.',
  lobbyReadyGuest: 'The host starts the game.',
  lobbyReadyGuestFree: 'Pick your cards. Then the host starts the game.',
  lobbyWaitHint: 'Send your opponent the link.',
  lobbyWaitP2p: 'The game runs directly between your two devices.',
  guestAlone: 'No connection to the host yet. They need to have this room’s page open; an old link leads nowhere.',
  queueLong: 'No opponent found yet. Keep searching or play the bot in the meantime.',
  waitPlayBot: 'Play against the bot',
  waitWatch: 'Watch',
  lobbyLocalTest: 'Same-browser test mode',
  yourLoadout: 'Your cards',
  sealedHint: 'Your opponent sees your cards only when the game starts.',
  leave: 'Leave',
  starting: 'Starting…',

  // Net errors
  errConnProblem: 'Can’t connect to the room. Check your internet or try another network.',
  errDirectFailed: 'Your two devices can’t connect directly because one of the networks blocks it. This often happens on work, school and mobile networks. Try another network, for example Wi-Fi instead of mobile data.',
  errRelayTrying: 'The direct connection isn’t working. Now trying a relay instead, which can take up to two minutes.',
  errMissingHostCommit: 'The connection was refused. Start a new game.',
  errHostCommitMismatch: 'Start refused: the host’s cards changed before the start. Start a new game.',
  errPeerCommitMismatch: 'Start refused: your opponent’s cards changed before the start. Start again.',
  errStartUnconfirmed: 'The start wasn’t confirmed. Try again.',
  errStartAborted: 'Start cancelled because the cards changed before the start. Start again.',
  errStartTimeout: 'Your opponent didn’t respond to the start. Try again.',
  errRevealedAborted: 'The last start broke off after your opponent could already see your cards. You can change them now; then the host starts again.',
  errVersionMismatch: 'You’re on different versions of the game. Both of you, please reload the page.',
  errIntruder: 'Someone who is not part of this match tried to join and was turned away.',
  errRoomBusy: 'This room is full, two people are already playing here. You can watch or create your own room.',
  errHandedOver: 'Game continued on another device. This device no longer sends anything.',
  errOtherTab: 'This game is already open in another tab. Keep playing there. If you close it, the game continues here.',
  handoverBtn: 'Continue on another device',
  continueRanked: 'Continue running game',
  continueRankedSub: 'Your rated game is still on. Play on here; the other device stops then.',
  continueSaved: 'Resume game',
  savedMove: 'Move',
  handoverWarn: 'Warning: the handover link contains your seat in this game. Anyone who opens it can move and resign for you, and takes over from this device. Send it only to yourself and open it only on your own device.',
  handoverCopy: 'Copy handover link',
  handoverClose: 'Close',
  handoverInvalid: 'This handover link is invalid, incomplete or has been altered. The game was not opened.',
  handoverVersion: 'This handover link comes from a different version of the game. Create a new one on the old device after both devices have reloaded the page.',
  handoverStale: 'This handover link has expired (older than one day). Create a new one on the old device.',
  handoverEnded: 'This game is already over and cannot be continued.',

  // Result dialog & game chrome
  resultAria: 'Game result',
  draw: 'Draw',
  rematchSwap: 'Rematch with colors swapped',
  hostCanRematch: 'The host can start a new game or a rematch.',
  newGame: 'New game',
  reviewGame: 'Analyze game',
  mainMenu: 'Main menu',
  leaveRoom: 'Leave room',
  gameMenu: '⋯ Game',
  gameMenuTitle: 'Game',
  leaveGame: 'Leave game',
  leaveSavedNote: 'The game stays saved.',

  // Game controls & status
  gameOver: 'Game over',
  whiteToMove: 'White to move',
  blackToMove: 'Black to move',
  yourTurn: 'Your turn',
  checkPrefix: 'Check · ',
  toLive: 'Back to current position',
  aimHeroN: 'Choose your own Rook, Bishop or Knight, one knight move away',
  aimHeroB: 'Choose an enemy piece on a diagonal',
  aimChampK: 'Choose an empty square up to 2 away',
  aimChampQ: 'Choose the square for the knight leap',
  aimDefault: 'Choose a target on the board',
  cancel: 'Cancel',
  peerDisconnected: 'Your opponent isn’t connected. The game continues once they open the link again.',
  resign: 'Resign',
  confirmResign: 'Really resign?',
  confirmLeave: 'Leave game?',
  resultBtn: 'Result',
  flipBoardTitle: 'Flip board',
  flip: 'Flip',
  champSoon: 'Champion ready next turn',

  // Board
  boardAria: 'Chessboard',
  sqTarget: 'move possible',
  cancelPromoAria: 'Cancel promotion',

  // Picker
  presetsAria: 'Presets',
  presetLabel: 'Preset',
  slotEvo: 'Evolution',
  slotHero: 'Hero',
  slotChamp: 'Champion',
  slotEvoRule: `Always on. ${CHARGE_EN}`,
  slotHeroRule: 'Once per game, instead of a move.',
  drawback: 'Drawback',
  chargeRule: CHARGE_EN,
  evolvedRule: 'Evolved means the piece has enough charge, so its Evolution is now active.',
  termInfoEvo: 'Explain charge and “evolved”',
  glossaryHeading: 'Glossary',
  cardFullRule: 'Full rule',
  cardFullRuleAll: 'Show full rules',
  cardGistOnly: 'Show short lines only',
  emptySlot: 'empty',
  leaveEmpty: 'Leave empty',

  // PlayerStrip & CardRail
  toMoveBadge: 'to move',
  capturedAria: 'Captured pieces',
  showCardText: 'Show rule texts',
  hideCardText: 'Hide rule texts',
  classical: 'Classical',
  close: 'Close',
  evoNoneLeft: 'No pieces of this type left on the board',
  heroUsedStatus: 'Already used this game',
  heroAvailStatus: 'Can be used once, instead of a move',
  chipReady: 'ready',
  abilBarAria: 'Your abilities',
  abilBarWatchAria: 'Abilities',
  draftYou: 'you',
  abilUse: 'Use {name}',
  abilArmed: 'Choose the target on the board',
  abilHere: 'Now, with the selected piece',
  abilInfo: 'Show card texts',
  abilNotYourTurn: 'when it is your move',
  abilInsteadMove: 'instead of a move',
  abilNoTarget: 'no target right now',
  deploy: 'Deploy',
  chipActive: 'active',
  chipUsed: 'used',
  chipSoon: 'soon',
  chipGone: 'gone',
  bothSides: 'Both sides',
  bothSidesHint: 'Both sides play with the same cards.',
  cardsOfAria: 'Cards, open details',

  // MoveList
  movesAria: 'Moves',
  noMoves: 'No moves yet',
  evoUnlockedTitle: 'Evolution unlocked',
  moveHistoryAria: 'Move history',
  navFirstAria: 'Start position',
  navFirstTitle: 'Start position (Home)',
  navPrevAria: 'Previous move',
  navPrevTitle: 'Previous move (←)',
  navNextAria: 'Next move',
  navNextTitle: 'Next move (→)',
  navLastAria: 'Latest move',
  navLastTitle: 'Latest move (End)',

  // RulesDrawer & Settings
  rulesIntro: `Normal chess rules apply, with castling, en passant and promotion. Checkmate wins. Stalemate, insufficient material, threefold repetition and the fifty-move rule are draws. Insufficient material means King against King with at most one Bishop or one Knight without the ${EVO_COPY.en.n!.name} Evolution, and also King and Bishop against King and Bishop on the same square color, unless a Bishop has the ${EVO_COPY.en.b!.name} Evolution. The fifty-move count restarts after a pawn move, a capture or a Hero ability, not after a Champion ability without a capture.`,
  rulesPick: 'Before the game, each player has up to three cards.',
  rulesHeadBasics: 'Basic rules',
  rulesHeadCards: 'The three cards',
  rulesHeadLimits: 'Limits',
  navAllSettings: 'All settings',
  rulesEvoDesc: `always on, for all your pieces of that type. Each charges on its own. ${CHARGE_EN}`,
  rulesHeroDesc: 'once per game, a piece of that type uses its ability instead of moving.',
  rulesNote: 'No ability may give checkmate directly or leave your own King in check. While your King is in check, Monarch is the only ability you may use.',
  rulesTip: 'Tap a piece: if its ability is ready, a button for it appears next to the board.',
  legendHeading: 'Board indicators',
  legendEvoCharge: 'Charge indicator: progress toward the Evolution, rule under “Glossary”.',
  legendEvoFull: 'Gold ring: Evolution complete, the piece has its extra moves.',
  legendHero: 'Blue diamond: Hero ability not used yet.',
  legendChampWait: 'Crown with number: your own turns left until the Champion is ready.',
  legendChampReady: 'Red crown: Champion ability ready.',
  legendKingOnly: 'Dots: Empress can only move like a king right now.',
  legendShield: 'Blue frame with shield: cannot be captured right now.',
  legendFrozen: 'Hatched with lock: petrified, cannot move or attack.',
  legendBulwark: 'Shield and lock: petrified by the Seer; cannot move, attack, or be captured.',
  legendMoveDot: 'Dot: legal move to an empty square.',
  legendCapture: 'Corners: legal capture.',
  legendEvoMove: 'Gold dot or gold corners: a move only the Evolution allows.',
  legendAim: 'Blue or red diamond: target of a Hero or Champion ability.',
  cardsHeading: 'Cards',
  settingsHeading: 'Settings',
  settingLanguage: 'Language',
  settingBoard: 'Board',
  settingPieces: 'Pieces',
  settingSound: 'Sound',
  settingMotion: 'Animations',
  settingVibrate: 'Vibration',
  anaTitle: 'Analysis',
  anaStart: 'Starting position',
  anaBest: 'Better was',
  anaGraph: 'Evaluation over time, click jumps to the move',
  anaBar: 'Evaluation',
  anaMate: 'Mate',
  anaInaccuracy: 'Inaccuracy',
  anaMistake: 'Mistake',
  anaBlunder: 'Blunder',
  anaGood: 'No error',
  turnPrev: '‹ Turning point',
  turnNext: 'Turning point ›',
  anaCards: 'Card plays',
  anaCardHero: 'Hero',
  anaCardChamp: 'Champion',
  anaCardEvo: 'Evolution',
  settingFigurines: 'Figurines in move list',
  on: 'On',
  off: 'Off',

  // Ability hints (ui.ts)
  hintFrozen: 'Petrified, can’t move this turn',
  hintHeroUsed: 'Hero ability already used',
  hintInCheck: 'You’re in check, and this ability doesn’t help',
  hintSeerNoTarget: 'No enemy piece on the diagonals',
  hintSeerBlocked: 'Diagonal blocked: the Seer only reaches the first piece',
  hintSeerKing: 'The Seer can’t petrify the king',
  hintScoutNoTarget: 'No friendly piece within knight’s reach',
  hintNoTarget: 'No legal target',
};

export const DICT: Record<Lang, Dict> = { de: DE, en: EN };
export const t = (lang: Lang): Dict => DICT[lang];

// ---------- Parametrisierte Formatierer ----------

export function netErrorText(key: NetErrorKey, lang: Lang): string {
  const d = DICT[lang];
  switch (key) {
    case 'connProblem': return d.errConnProblem;
    case 'directFailed': return d.errDirectFailed;
    case 'relayTrying': return d.errRelayTrying;
    case 'missingHostCommit': return d.errMissingHostCommit;
    case 'hostCommitMismatch': return d.errHostCommitMismatch;
    case 'peerCommitMismatch': return d.errPeerCommitMismatch;
    case 'startUnconfirmed': return d.errStartUnconfirmed;
    case 'startAborted': return d.errStartAborted;
    case 'startTimeout': return d.errStartTimeout;
    case 'revealedAborted': return d.errRevealedAborted;
    case 'versionMismatch': return d.errVersionMismatch;
    case 'intruder': return d.errIntruder;
    case 'roomBusy': return d.errRoomBusy;
    case 'handedOver': return d.errHandedOver;
    case 'otherTab': return d.errOtherTab;
  }
}

export function formatName(format: GameFormat, lang: Lang): string {
  const d = DICT[lang];
  switch (format) {
    case 'mirror': return d.formatMirror;
    case 'draft': return d.formatDraft;
    case 'free': return d.formatFree;
  }
}

export function formatDesc(format: GameFormat, lang: Lang): string {
  const d = DICT[lang];
  switch (format) {
    case 'mirror': return d.formatMirrorDesc;
    case 'draft': return d.formatDraftDesc;
    case 'free': return d.formatFreeDesc;
  }
}

/** Bot-Stärke in der Oberfläche: immer die Stufe vor der Zahl. */
export const botStrength = (b: { level: BotLevel; elo: number }, lang: Lang) => `${botLevelName(b.level, lang)} · ${b.elo}`;

export function botLevelName(level: BotLevel, lang: Lang): string {
  const d = DICT[lang];
  return level === 1 ? d.botLevel1 : level === 2 ? d.botLevel2 : d.botLevel3;
}

export function timeControlName(id: TimeControlId, lang: Lang): string {
  const d = DICT[lang];
  switch (id) {
    case 'none': return d.tcNone;
    case '2+1': return d.tc2_1;
    case '3+0': return d.tc3_0;
    case '3+2': return d.tc3_2;
    case '5+0': return d.tc5_0;
    case '5+3': return d.tc5_3;
    case '10+0': return d.tc10_0;
    case '10+5': return d.tc10_5;
    case '15+10': return d.tc15_10;
    case '30+0': return d.tc30_0;
  }
}

export function keyMomentLabel(kind: KeyMoment['kind'], lang: Lang): string {
  const d = DICT[lang];
  switch (kind) {
    case 'blunder': return d.momentBlunder;
    case 'mistake': return d.momentMistake;
    case 'turning': return d.momentTurning;
  }
}

/** Beschriftung des Konto-Knopfs für Screenreader. */
export const accountAriaText = (name: string, rating: number, lang: Lang) =>
  lang === 'de' ? `Konto: ${name}, Wertung ${rating}` : `Account: ${name}, score ${rating}`;

export const connReadyText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist verbunden` : `${name} connected`;

/** Gegenstück für den Rückkehrer nach langer Abwesenheit: Die Frist läuft gegen ihn selbst. */
export const forfeitSelfText = (seconds: number, lang: Lang) =>
  lang === 'de'
    ? `Du warst lange weg. Kommt dein Gegner nicht zurück, verlierst du in ${seconds} s`
    : `You were away for a long time. If your opponent doesn’t come back, you lose in ${seconds} s`;

export const forfeitCountdownText = (seconds: number, lang: Lang) =>
  lang === 'de'
    ? `Gegner ist nicht verbunden und verliert in ${seconds} s`
    : `Opponent is not connected and loses in ${seconds} s`;

export const winsText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} gewinnt` : `${name} wins`;

/** Überschrift des Ergebnisses; `me` ist die eigene Seite (null: zu zweit am Gerät oder Zuschauer). */
export const resultTitle = (winner: Color | null, me: Color | null, names: Record<Color, string>, lang: Lang) =>
  !winner ? t(lang).draw : winner === me ? (lang === 'de' ? 'Du gewinnst' : 'You win') : winsText(names[winner], lang);

export const nameToMoveText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist am Zug` : `${name}’s turn`;

/** Hauptüberschrift der Partie (nur für Screenreader sichtbar). */
export const gameHeading = (white: string, black: string, lang: Lang) =>
  lang === 'de' ? `Partie: ${white} gegen ${black}` : `Game: ${white} vs ${black}`;

export const moveOfText = (cur: number, total: number, lang: Lang) =>
  lang === 'de' ? `Zug ${cur} von ${total}` : `Move ${cur} of ${total}`;

export const draftRemainingPicksText = (count: number, lang: Lang) =>
  lang === 'de'
    ? (count === 1 ? 'noch 1 Wahl' : `noch ${count} Wahlen`)
    : (count === 1 ? '1 pick left' : `${count} picks left`);

export const draftStepOfText = (cur: number, total: number) => `${cur} / ${total}`;

/** Ein ganzer Satz je Abwechselnd-wählen-Schritt: wer was tut. */
export const draftStepSentence = (phase: 'ban' | 'pick', name: string, lang: Lang) =>
  phase === 'ban'
    ? (lang === 'de' ? `${name} sperrt eine Karte: Sie ist für beide raus.` : `${name} bans a card: it is out for both players.`)
    : (lang === 'de' ? `${name} wählt eine Karte für einen freien Platz.` : `${name} picks a card for an empty slot.`);

const PRESET_PURPOSE: Record<Lang, Record<PresetId, string>> = {
  de: { balanced: 'für jeden Spielstil', attack: 'für schnellen Druck', fortress: 'für sicheres Spiel', classical: 'Reines Schach ohne Karten' },
  en: { balanced: 'for any play style', attack: 'for fast pressure', fortress: 'for safe play', classical: 'Plain chess without cards' },
};
/** Eine Zeile je Vorlage: welche Karten sie setzt und wofür. */
export function presetLine(id: PresetId, l: Loadout, lang: Lang): string {
  const cards = [
    l.evo && evoCopy(l.evo, lang)?.name,
    l.hero && heroCopy(l.hero, lang)?.name,
    l.champ && champCopy(l.champ as 'k' | 'q', lang).name,
  ].filter(Boolean);
  return cards.length ? `${cards.join(' · ')}: ${PRESET_PURPOSE[lang][id]}` : PRESET_PURPOSE[lang][id];
}

export const puzzleProgressText = (solved: number, total: number, lang: Lang) =>
  lang === 'de' ? `${solved} von ${total} gelöst` : `${solved} of ${total} solved`;

export const slotChampRuleText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `Ab dem ${firstMove}. Zug, danach nach einer Abklingzeit.`
    : `From move ${firstMove}, then after a cooldown.`;

export const rulesChampDescText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `König oder Dame. Setzt seine Fähigkeit statt eines Zugs ein, erstmals im ${firstMove}. Zug, danach nach einer Abklingzeit. Jeder Champion hat einen Nachteil.`
    : `King or Queen. Uses its ability instead of a move, first on move ${firstMove}, then after a cooldown. Each has a drawback.`;

export const evoMetaText = (piece: string, need: number, lang: Lang) =>
  lang === 'de' ? `${piece} · ${need} ${need === 1 ? 'Ladung' : 'Ladungen'}` : `${piece} · ${need} ${need === 1 ? 'charge' : 'charges'}`;

/** Zustände einer Figur in der Feldbeschriftung (`squareLabel`). */
export const squareStateText = (lang: Lang) => {
  const de = lang === 'de';
  const turns = (n: number) => (de ? `${n} ${n === 1 ? 'Zug' : 'Züge'}` : `${n} ${n === 1 ? 'move' : 'moves'}`);
  return {
    evolved: de ? 'entwickelt' : 'evolved',
    charge: (cur: number, need: number) => (de ? `Ladung ${cur} von ${need}` : `charge ${cur} of ${need}`),
    hero: de ? 'Held verfügbar' : 'Hero available',
    champ: (wait: number) => (wait
      ? (de ? `Champion bereit in ${turns(wait).replace('Züge', 'Zügen')}` : `Champion ready in ${turns(wait)}`)
      : (de ? 'Champion bereit' : 'Champion ready')),
    shield: (n: number) => (de ? `Schild noch ${n} ${n === 1 ? 'gegnerischen Zug' : 'gegnerische Züge'}` : `shield for ${n} more opponent ${n === 1 ? 'move' : 'moves'}`),
    frozen: (n: number) => (de ? `versteinert noch ${turns(n)}` : `petrified for ${turns(n)}`),
    kingOnly: (n: number) => (de ? `zieht noch ${turns(n)} nur wie ein König` : `moves only like a king for ${turns(n)}`),
    check: de ? 'im Schach' : 'in check',
  };
};

/** Begriffe für das Glossar der Regeln (Wortlaut nach GLOSSARY.md). */
export const glossaryTerms = (lang: Lang): { term: string; text: string }[] => {
  const tr = t(lang);
  const de = lang === 'de';
  return [
    { term: tr.slotEvo, text: de ? 'Karte, die eine Figur durch Ladung dauerhaft verwandelt.' : 'Card that permanently transforms a piece through charge.' },
    { term: tr.slotHero, text: de ? 'Karte mit einer Fähigkeit, die du aktiv einsetzt, einmal pro Partie.' : 'Card with an ability you trigger yourself, once per game.' },
    { term: tr.slotChamp, text: de ? 'Karte für König oder Dame, frühestens ab einem festen Zug einsetzbar, danach mit Abklingzeit.' : 'Card for the king or queen, usable from a fixed move on, then with a cooldown.' },
    { term: de ? 'Ladung' : 'Charge', text: tr.chargeRule },
    { term: de ? 'Entwickelt' : 'Evolved', text: tr.evolvedRule },
  ];
};

export const heroMetaText = (piece: string) => `${piece} · 1×`;

export const champMetaText = (piece: string, cd: number, lang: Lang) =>
  lang === 'de' ? `${piece} · alle ${cd} Züge` : `${piece} · every ${cd} turns`;

export const matAdvAriaText = (adv: number, lang: Lang) =>
  lang === 'de' ? `Materialvorteil +${adv}` : `Material advantage +${adv}`;

export const evoProgressText = (evCount: number, total: number, need: number, lang: Lang) =>
  lang === 'de'
    ? `${evCount} von ${total} entwickelt · ${need} ${need === 1 ? 'Ladung' : 'Ladungen'}`
    : `${evCount} of ${total} evolved · ${need} ${need === 1 ? 'charge' : 'charges'}`;

export const evoChargingText = (cur: number, need: number, lang: Lang) =>
  lang === 'de'
    ? `Am weitesten geladen: ${cur}/${need} · lädt in der Gegnerhälfte, durch Schlagen oder Schach`
    : `Furthest charged: ${cur}/${need} · charges in the enemy half, by capturing or giving check`;

export const evoChargeShortText = (cur: number, need: number, lang: Lang) =>
  lang === 'de' ? `Ladung ${cur}/${need}` : `Charge ${cur}/${need}`;

export const champWaitStatusText = (wait: number, lang: Lang) =>
  lang === 'de'
    ? (wait === 1 ? 'Bereit in 1 eigenem Zug' : `Bereit in ${wait} eigenen Zügen`)
    : (wait === 1 ? 'Ready in 1 own turn' : `Ready in ${wait} own turns`);

/** Kurzform für Karten-Chips. */
export const chipWaitText = (wait: number, lang: Lang) =>
  lang === 'de' ? (wait === 1 ? 'in 1 Zug' : `in ${wait} Zügen`) : (wait === 1 ? 'in 1 move' : `in ${wait} moves`);

export const champReadyStatusText = (cd: number, lang: Lang) =>
  lang === 'de' ? `Bereit · alle ${cd} Züge` : `Ready · every ${cd} turns`;

export const kingOnlySuffixText = (left: number, lang: Lang) =>
  lang === 'de'
    ? (left === 1 ? ' · noch 1 Zug nur wie König' : ` · noch ${left} Züge nur wie König`)
    : (left === 1 ? ' · 1 turn left moving like a king' : ` · ${left} turns left moving like a king`);

export const hintKingOnlyText = (left: number, lang: Lang) =>
  lang === 'de'
    ? (left === 1 ? 'Kaiserin zieht noch 1 Zug wie ein König' : `Kaiserin zieht noch ${left} Züge wie ein König`)
    : (left === 1 ? 'Empress moves like a king for 1 more turn' : `Empress moves like a king for ${left} more turns`);

export const cardUsedText = (name: string, card: string, lang: Lang) =>
  lang === 'de' ? `${name} hat ${card} eingesetzt` : `${name} used ${card}`;

export const cardUnlockedText = (name: string, card: string, lang: Lang) =>
  lang === 'de' ? `${name} hat ${card} freigeschaltet` : `${name} unlocked ${card}`;

export const tapMarkedText = (kind: Kind, lang: Lang) =>
  lang === 'de'
    ? `Tippe ${kind === 'q' ? 'eine markierte' : 'einen markierten'} ${PIECE_NAMES.de[kind]} an`
    : `Tap a highlighted ${PIECE_NAMES.en[kind].toLowerCase()}`;

export const hintChampWaitText = (name: string, wait: number, lang: Lang) =>
  lang === 'de'
    ? (wait === 1 ? `${name} bereit in 1 Zug` : `${name} bereit in ${wait} Zügen`)
    : (wait === 1 ? `${name} ready in 1 turn` : `${name} ready in ${wait} turns`);
