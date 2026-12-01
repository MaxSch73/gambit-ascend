// Vollständige, reine Lokalisierung (DE / EN) ohne DOM-Abhängigkeiten.
import type { Color, Kind } from '../core/chess.ts';
import type { BotLevel, KeyMoment } from './bot.ts';
import type { GameFormat } from './modes.ts';
import type { TimeControlId } from './clock.ts';

export type Lang = 'de' | 'en';
export type ThemeId = 'walnut' | 'slate' | 'tournament';
export type PresetId = 'balanced' | 'attack' | 'fortress' | 'classical';
export type NetErrorKey =
  | 'connProblem'
  | 'missingHostCommit'
  | 'hostCommitMismatch'
  | 'peerCommitMismatch'
  | 'startUnconfirmed'
  | 'startAborted'
  | 'startTimeout'
  | 'revealedAborted'
  | 'versionMismatch'
  | 'intruder'
  | 'roomBusy';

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

const EVO_COPY: Record<Lang, Partial<Record<Kind, { name: string; text: string }>>> = {
  de: {
    p: { name: 'Veteran', text: 'Darf einmal pro Aufladung 1 Feld seitwärts auf ein leeres Feld ziehen (nicht auf der 7. Reihe).' },
    n: { name: 'Wilder Sprung', text: 'Springt zusätzlich 3+1 Felder weit (Kamel-Sprung).' },
    b: { name: 'Farbwechsler', text: 'Darf zusätzlich 1 Feld gerade auf ein leeres Feld ziehen und so die Feldfarbe wechseln.' },
    r: { name: 'Rammbock', text: 'Darf beim Ziehen über genau eine eigene Figur hinweg.' },
  },
  en: {
    p: { name: 'Veteran', text: 'May step 1 square sideways onto an empty square once per charge (not on the 7th rank).' },
    n: { name: 'Wild Leap', text: 'May also make a 3+1 camel leap.' },
    b: { name: 'Colorchanger', text: 'May also step 1 square orthogonally onto an empty square, switching square color.' },
    r: { name: 'Battering Ram', text: 'May leap over exactly one friendly piece along a rank or file.' },
  },
};

const HERO_COPY: Record<Lang, Partial<Record<Kind, { name: string; text: string }>>> = {
  de: {
    p: { name: 'Schildträger', text: 'Schützt sich selbst und eigene Figuren (nicht den König) direkt links und rechts für 1 gegnerischen Zug.' },
    n: { name: 'Kundschafter', text: 'Tauscht den Platz mit einem eigenen Turm, Läufer oder Springer in Springer-Reichweite (ohne Schach).' },
    b: { name: 'Seher', text: 'Versteinert die erste gegnerische Figur (nicht den König) auf einer Diagonale für 2 gegnerische Züge: eingefroren und unschlagbar.' },
    r: { name: 'Bollwerk', text: 'Unschlagbar für die nächsten 2 gegnerischen Züge, darf dafür im nächsten eigenen Zug nicht ziehen.' },
  },
  en: {
    p: { name: 'Shieldbearer', text: 'Shields itself and non-king allies directly to its left and right for 1 enemy turn.' },
    n: { name: 'Scout', text: 'Swaps places with a friendly Rook, Bishop, or Knight within knight’s reach (without giving check).' },
    b: { name: 'Seer', text: 'Petrifies the first enemy non-king piece along a diagonal for 2 enemy turns: frozen and uncapturable.' },
    r: { name: 'Bulwark', text: 'Cannot be captured for the opponent’s next 2 turns, but cannot move on your next turn.' },
  },
};

const CHAMP_COPY: Record<Lang, Record<'k' | 'q', { name: string; text: string; cost: string }>> = {
  de: {
    k: {
      name: 'Monarch',
      text: 'Gleitet bis zu 2 Felder gerade oder diagonal auf ein freies, sicheres Feld (ohne zu springen), auch aus dem Schach.',
      cost: 'Keine Rochade.',
    },
    q: {
      name: 'Kaiserin',
      text: 'Springt in diesem Zug wie ein Springer (auch schlagend, ohne Schach).',
      cost: 'Danach zieht sie 2 eigene Züge lang nur wie ein König.',
    },
  },
  en: {
    k: {
      name: 'Monarch',
      text: 'Slides up to 2 unobstructed squares orthogonally or diagonally to an empty safe square — even out of check.',
      cost: 'No castling.',
    },
    q: {
      name: 'Empress',
      text: 'Leaps like a knight for this turn (move or capture, without giving check).',
      cost: 'Moves only like a king for your next 2 turns.',
    },
  },
};

const THEME_NAMES: Record<Lang, Record<ThemeId, string>> = {
  de: { walnut: 'Nussbaum', slate: 'Schiefer', tournament: 'Turnier' },
  en: { walnut: 'Walnut', slate: 'Slate', tournament: 'Tournament' },
};

const PRESET_NAMES: Record<Lang, Record<PresetId, string>> = {
  de: { balanced: 'Ausgewogen', attack: 'Angriff', fortress: 'Festung', classical: 'Klassisch' },
  en: { balanced: 'Balanced', attack: 'Attack', fortress: 'Fortress', classical: 'Classical' },
};

export const pieceName = (k: Kind, lang: Lang): string => PIECE_NAMES[lang][k];
export const evoCopy = (k: Kind, lang: Lang) => EVO_COPY[lang][k];
export const heroCopy = (k: Kind, lang: Lang) => HERO_COPY[lang][k];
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

const RESULT_REASONS_EN: Record<string, string> = {
  Schachmatt: 'Checkmate',
  Patt: 'Stalemate',
  'Ungenügendes Material': 'Insufficient material',
  'Dreifache Stellungswiederholung': 'Threefold repetition',
  '50-Züge-Regel': 'Fifty-move rule',
  'Weiß gibt auf': 'White resigned',
  'Schwarz gibt auf': 'Black resigned',
  'Zeit abgelaufen': 'Time out',
  'Remis nach Vereinbarung': 'Draw by agreement',
  'Gegner getrennt': 'Opponent disconnected',
  'Verbindung getrennt': 'Connection lost',
};

/** Übersetzt den kanonischen Ergebnisgrund aus `chess.ts` in die gewählte Sprache. */
export function formatResultReason(reason: string, lang: Lang): string {
  if (lang === 'de') return reason;
  return RESULT_REASONS_EN[reason] ?? reason;
}

// ---------- UI-Wörterbuch ----------

const DE = {
  brand: 'Schach',
  title: 'Schach 2027',
  white: 'Weiß',
  black: 'Schwarz',
  defaultPlayer: 'Spieler',
  defaultOpponent: 'Gegner',

  // Kopfzeile
  soundOffAria: 'Ton ausschalten',
  soundOnAria: 'Ton einschalten',
  soundOffTitle: 'Ton aus',
  soundOnTitle: 'Ton an',
  themeTitle: 'Brett-Design wechseln',
  langAria: 'Sprache: Deutsch, zu Englisch wechseln',
  langTitle: 'Switch to English',
  rules: 'Regeln',
  connConnecting: 'Verbinde …',
  connLost: 'Gegner getrennt',
  connWaiting: 'Warte auf den Gegner',
  netModeLocal: 'Lokaler Testmodus',
  netModeP2p: 'Peer-to-Peer',

  // Startseite
  homeH1Before: 'Schach, aber mit ',
  homeEvoPlural: 'Evolutionen',
  homeH1Mid: ', ',
  homeHeroPlural: 'Helden',
  homeH1And: ' und ',
  homeChampPlural: 'Champions',
  homeH1After: '.',
  homeLead: 'Vor der Partie belegst du drei Slots. Danach gelten die normalen Schachregeln, nur deine Figuren können mehr.',
  yourName: 'Dein Name',
  modeLocalTitle: 'Lokal spielen',
  modeLocalDesc: 'Zu zweit an einem Gerät',
  modeOnlineTitle: 'Online: Raum erstellen',
  modeOnlineDesc: 'Link an deinen Gegner schicken',
  joinPlaceholder: 'Raum-Code oder Link',
  joinAria: 'Raum-Code oder Einladungslink',
  joinBtn: 'Beitreten',

  // Bot-Modus
  modeBotTitle: 'Gegen Bot spielen',
  modeBotDesc: 'Sofort gegen die KI auf drei Stufen',
  botLevelLabel: 'Spielstärke',
  botLevel1: 'Einsteiger',
  botLevel2: 'Verein',
  botLevel3: 'Meister',
  botColorLabel: 'Deine Farbe',
  colorRandom: 'Zufall',
  botThinking: 'Bot überlegt …',

  // Spielformate & Offener Draft
  formatLabel: 'Format',
  formatMirror: 'Spiegel-Match',
  formatMirrorDesc: 'Beide Seiten spielen dasselbe ausgewürfelte Loadout',
  formatDraft: 'Offener Draft',
  formatDraftDesc: 'Je 1 Bann, dann abwechselnde offene Wahl',
  formatFree: 'Freie Wahl',
  formatFreeDesc: 'Verdecktes eigenes Loadout vor Partiebeginn',
  rerollMirror: 'Neu würfeln',
  mirrorLoadoutTitle: 'Spiegel-Loadout',
  oneCardPerPiece: 'Figur bereits belegt',
  evoHeroConflict: 'Evolution und Held müssen verschiedene Figurenarten sein.',
  draftPhaseBan: 'Bann-Phase',
  draftPhasePick: 'Auswahl-Phase',
  draftPhaseDone: 'Draft abgeschlossen',
  draftBanPrompt: 'Wähle eine Karte zum globalen Bannen',
  draftPickPrompt: 'Wähle eine offene Karte für deinen Slot',
  draftWaitingOpponent: 'Warte auf Wahl des Gegners …',
  draftBansLabel: 'Gebannt',
  draftNoBans: 'Noch keine Banns',
  draftBannedBadge: 'Gebannt',
  draftChosenBadge: 'Gewählt',
  draftSlotLocked: 'Slot belegt',
  draftBoardAria: 'Offener Karten-Draft',

  // Bedenkzeit & Remis
  timeControlLabel: 'Bedenkzeit',
  tcNone: 'Unbegrenzt',
  tc5_3: '5+3',
  tc10_5: '10+5',
  tc15_10: '15+10',
  timeOut: 'Zeit abgelaufen',
  offerDraw: 'Remis anbieten',
  drawOffered: 'Remis angeboten',
  drawOfferIncoming: 'Gegner bietet Remis an',
  accept: 'Annehmen',
  decline: 'Ablehnen',
  drawByAgreement: 'Remis nach Vereinbarung',

  // Reaktionen (Emotes)
  emotesLabel: 'Reaktionen',
  emotesMuted: 'Stumm',
  emotesMuteToggle: 'Reaktionen stummschalten',

  // Replay & Analyse
  replayLink: 'Replay-Link',
  linkCopied: 'Link kopiert',
  copyPgn: 'PGN kopieren',
  pgnCopied: 'PGN kopiert',
  replayMode: 'Replay-Modus',
  keyMoments: 'Schlüsselmomente',
  analyzing: 'Analysiere …',
  momentBlunder: 'Grober Fehler',
  momentMistake: 'Ungenauigkeit',
  momentBrilliant: 'Glanzzug',
  momentTurning: 'Wendepunkt',
  noKeyMoments: 'Keine großen Wendepunkte gefunden',

  // Taktik-Puzzles
  modePuzzlesTitle: 'Taktik-Puzzles',
  modePuzzlesDesc: '10 Karten in 2 Minuten',
  puzzleHint: 'Hinweis',
  puzzleReset: 'Zurücksetzen',
  puzzleNext: 'Nächstes',
  puzzleNextFull: 'Nächstes Puzzle',
  puzzleSolved: 'Gelöst',
  puzzleWrong: 'Nicht ganz — probier einen anderen Zug',
  puzzleCompleted: 'Abgeschlossen',
  puzzleAllSolved: 'Alle 10 Karten gemeistert!',
  puzzleListAria: 'Karten-Puzzles',

  // Lokale Auswahl & Übergabe
  pickWhiteTitle: 'Weiß wählt sein Loadout',
  pickBlackTitle: 'Schwarz wählt sein Loadout',
  lookAwayBlack: 'Schwarz bitte wegschauen.',
  lookAwayWhite: 'Weiß bitte wegschauen.',
  back: 'Zurück',
  nextToBlack: 'Weiter zu Schwarz',
  startMatch: 'Partie starten',
  handoffTitle: 'Weiß hat gewählt',
  handoffDesc: 'Gerät an Schwarz weitergeben, damit das Loadout verdeckt bleibt.',
  backToWhite: 'Zurück zu Weiß',
  blackPicks: 'Schwarz wählt Loadout',

  // Online-Lobby
  room: 'Raum',
  inviteLinkAria: 'Einladungslink',
  copyLink: 'Link kopieren',
  copied: 'Kopiert',
  linkSelected: 'Link markiert',
  share: 'Teilen',
  shareText: 'Spiel eine Partie Schach 2027 mit mir',
  lobbyReadyHost: 'Wähle dein Loadout und starte die Partie.',
  lobbyReadyGuest: 'Der Gastgeber startet die Partie.',
  lobbyWaitHint: 'Schick ihm den Link.',
  lobbyWaitP2p: 'Die Verbindung läuft direkt zwischen euch.',
  lobbyLocalTest: 'Testmodus im selben Browser',
  yourLoadout: 'Dein Loadout',
  sealedHint: 'Verdeckt versiegelt: Der Gegner erfährt deine Wahl erst bei Partiebeginn.',
  leave: 'Verlassen',
  starting: 'Starte …',
  startWhite: 'Weiß starten',
  startBlack: 'Schwarz starten',

  // Netzfehler
  errConnProblem: 'Verbindungsproblem im Online-Raum. Prüfe deine Verbindung oder erstelle einen neuen Raum.',
  errMissingHostCommit: 'Start abgelehnt: Kein Commitment vom Gastgeber vorhanden.',
  errHostCommitMismatch: 'Start abgelehnt: Das Loadout des Gastgebers passt nicht zum Commitment.',
  errPeerCommitMismatch: 'Start abgelehnt: Loadout des Gegners hat sich geändert oder stimmt nicht mit dem Commitment überein. Bitte erneut starten.',
  errStartUnconfirmed: 'Start konnte nicht bestätigt werden. Bitte erneut versuchen.',
  errStartAborted: 'Start wurde abgebrochen (Commitment passte nicht). Bitte erneut starten.',
  errStartTimeout: 'Keine Antwort vom Gegner beim Start. Bitte erneut versuchen.',
  errRevealedAborted: 'Der letzte Start brach ab, nachdem dein Loadout schon aufgedeckt war. Ändere es, wenn du willst; danach kann der Gastgeber neu starten.',
  errVersionMismatch: 'Ihr nutzt unterschiedliche Versionen des Spiels. Ladet beide die Seite neu.',
  errIntruder: 'Jemand, der nicht zu dieser Partie gehört, wollte beitreten und wurde abgewiesen.',
  errRoomBusy: 'In diesem Raum läuft schon eine Partie ohne dich. Erstelle einen neuen Raum.',

  // Ergebnisdialog & Spiel-Kopf
  resultAria: 'Partieergebnis',
  draw: 'Remis',
  rematch: 'Revanche',
  rematchSwap: 'Revanche (Farben tauschen)',
  hostCanRematch: 'Der Gastgeber kann eine Revanche starten.',
  viewBoard: 'Brett ansehen',
  leaveRoom: 'Raum verlassen',
  menu: 'Menü',

  // Partie-Steuerung & Status
  gameOver: 'Partie beendet',
  whiteToMove: 'Weiß am Zug',
  blackToMove: 'Schwarz am Zug',
  yourTurn: 'Du bist am Zug',
  checkPrefix: 'Schach · ',
  toLive: 'Zum aktuellen Zug',
  aimHeroN: 'Eigenen Turm, Läufer oder Springer in Springer-Reichweite wählen',
  aimHeroB: 'Gegnerische Figur auf einer Diagonale wählen',
  aimChampK: 'Freies Gleitfeld (bis 2 Felder) wählen',
  aimChampQ: 'Springer-Feld wählen',
  aimDefault: 'Ziel auf dem Brett wählen',
  cancel: 'Abbrechen',
  peerDisconnected: 'Gegner nicht verbunden. Öffnet er den Raum-Link wieder, geht die Partie weiter.',
  resign: 'Aufgeben',
  confirmResign: 'Wirklich aufgeben?',
  resultBtn: 'Ergebnis',
  flipBoardTitle: 'Brett drehen',
  flip: 'Drehen',
  champSoon: 'Champion im nächsten Zug',

  // Brett
  boardAria: 'Schachbrett',
  cancelPromoAria: 'Umwandlung abbrechen',

  // Picker
  presetsAria: 'Vorlagen',
  presetLabel: 'Vorlage',
  slotEvo: 'Evolution',
  slotHero: 'Held',
  slotChamp: 'Champion',
  slotEvoRule: 'Passiv. Kampfladung (+1/Zug): neues Feld in der gegnerischen Hälfte, Schlagen oder Schach.',
  slotHeroRule: 'Aktiv, einmal pro Partie, statt eines Zugs.',
  drawback: 'Nachteil',
  emptySlot: 'leer',
  leaveEmpty: 'Leer lassen',

  // Spielerleiste & Popover
  toMoveBadge: 'am Zug',
  capturedAria: 'Geschlagene Figuren',
  heroUsedShort: 'weg',
  champReadyShort: 'bereit',
  classical: 'Klassisch',
  close: 'Schließen',
  evoNoneLeft: 'Keine Figur dieser Art mehr auf dem Brett',
  heroUsedStatus: 'In dieser Partie bereits eingesetzt',
  heroAvailStatus: 'Noch 1× verfügbar (statt eines Zugs)',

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
  rulesIntro: 'Es gelten die normalen Schachregeln: Schachmatt gewinnt; Patt, ungenügendes Material, dreifache Stellungswiederholung und die 50-Züge-Regel enden Remis – mit Rochade, en passant und Umwandlung. Vor der Partie belegt jeder Spieler bis zu drei Slots (Evolution und Held auf verschiedenen Figuren).',
  rulesEvoDesc: 'passiv, für alle eigenen Figuren dieser Art. Jede sammelt Kampfladung (+1 pro Zug bei neuem Feld in der gegnerischen Hälfte, Schlagen oder Schach).',
  rulesHeroDesc: 'einmal pro Partie setzt eine Figur dieser Art statt eines Zugs ihre Fähigkeit ein.',
  rulesNote: 'Goldene Regeln: Keine Fähigkeit darf direkt Schachmatt setzen oder den eigenen König im Schach lassen; im Schach ist nur der Monarch erlaubt. Wähle eine Figur an: Ist ihre Fähigkeit bereit, erscheint der Knopf neben dem Brett.',
  legendHeading: 'Zeichen auf dem Brett',
  legendEvoCharge: 'Kampfladung: +1 pro Zug bei neuem Feld in gegnerischer Hälfte, Schlagen oder Schach.',
  legendEvoFull: 'Evolution voll: goldener Rahmen, die Figur kann mehr.',
  legendHero: 'Blaue Raute: Helden-Fähigkeit noch nicht verbraucht.',
  legendChampWait: 'Krone mit Zahl: Champion wartet noch so viele eigene Züge.',
  legendChampReady: 'Rote Krone: Champion-Fähigkeit bereit.',
  legendKingOnly: 'Punkte: Kaiserin zieht gerade nur wie ein König.',
  legendShield: 'Blauer Rahmen mit Schild: kann gerade nicht geschlagen werden.',
  legendFrozen: 'Schraffiert mit Schloss: versteinert oder eingefroren, darf nicht ziehen.',
  legendBulwark: 'Schild + Schloss: unschlagbar und eingefroren (Bollwerk oder Seher-Versteinerung).',
  legendMoveDot: 'Punkt: legaler Zug auf ein freies Feld.',
  legendCapture: 'Ecken: legaler Schlagzug.',
  legendEvoMove: 'Goldener Punkt oder goldene Ecken: Zug durch freigeschaltete Evolution.',
  legendAim: 'Raute in Blau oder Rot: Ziel einer Helden- oder Champion-Fähigkeit.',
  cardsHeading: 'Karten',
  settingsHeading: 'Einstellungen',
  settingLanguage: 'Sprache',
  settingBoard: 'Brett',
  settingSound: 'Ton',
  settingMotion: 'Animationen',
  on: 'An',
  off: 'Aus',

  // Fähigkeits-Hinweise (ui.ts)
  hintFrozen: 'Eingefroren — kann diesen Zug nicht handeln',
  hintHeroUsed: 'Held-Fähigkeit bereits eingesetzt',
  hintInCheck: 'Im Schach — Fähigkeit hebt das Schach nicht auf',
  hintSeerNoTarget: 'Kein gegnerisches Ziel auf den Diagonalen',
  hintScoutNoTarget: 'Keine eigene Figur in Springer-Reichweite',
  hintNoTarget: 'Kein legales Ziel',
} as const;

export type DictKey = keyof typeof DE;
export type Dict = Record<DictKey, string>;

const EN: Dict = {
  brand: 'Chess',
  title: 'Chess 2027',
  white: 'White',
  black: 'Black',
  defaultPlayer: 'Player',
  defaultOpponent: 'Opponent',

  // Header
  soundOffAria: 'Mute sound',
  soundOnAria: 'Unmute sound',
  soundOffTitle: 'Mute',
  soundOnTitle: 'Unmute',
  themeTitle: 'Switch board theme',
  langAria: 'Language: English, switch to German',
  langTitle: 'Auf Deutsch wechseln',
  rules: 'Rules',
  connConnecting: 'Connecting…',
  connLost: 'Opponent disconnected',
  connWaiting: 'Waiting for opponent',
  netModeLocal: 'Local test mode',
  netModeP2p: 'Peer-to-peer',

  // Home
  homeH1Before: 'Chess, with ',
  homeEvoPlural: 'Evolutions',
  homeH1Mid: ', ',
  homeHeroPlural: 'Heroes',
  homeH1And: ', and ',
  homeChampPlural: 'Champions',
  homeH1After: '.',
  homeLead: 'Fill three slots before the game. Standard chess rules apply — your pieces just do more.',
  yourName: 'Your name',
  modeLocalTitle: 'Play local',
  modeLocalDesc: 'Two players on one device',
  modeOnlineTitle: 'Online: Create room',
  modeOnlineDesc: 'Send an invite link to your opponent',
  joinPlaceholder: 'Room code or link',
  joinAria: 'Room code or invite link',
  joinBtn: 'Join',

  // Bot mode
  modeBotTitle: 'Play vs Bot',
  modeBotDesc: 'Play instantly against AI on three levels',
  botLevelLabel: 'Strength',
  botLevel1: 'Casual',
  botLevel2: 'Club',
  botLevel3: 'Master',
  botColorLabel: 'Your color',
  colorRandom: 'Random',
  botThinking: 'Bot thinking …',

  // Game formats & Open Draft
  formatLabel: 'Format',
  formatMirror: 'Mirror Match',
  formatMirrorDesc: 'Both sides play the same randomized loadout',
  formatDraft: 'Open Draft',
  formatDraftDesc: '1 ban each, then alternating open picks',
  formatFree: 'Free Pick',
  formatFreeDesc: 'Hidden custom loadout selection before play',
  rerollMirror: 'Reroll',
  mirrorLoadoutTitle: 'Mirror loadout',
  oneCardPerPiece: 'Piece already assigned',
  evoHeroConflict: 'Evolution and Hero must use different piece types.',
  draftPhaseBan: 'Ban phase',
  draftPhasePick: 'Pick phase',
  draftPhaseDone: 'Draft complete',
  draftBanPrompt: 'Choose a card to ban globally',
  draftPickPrompt: 'Choose an open card for your slot',
  draftWaitingOpponent: 'Waiting for opponent’s choice…',
  draftBansLabel: 'Banned',
  draftNoBans: 'No bans yet',
  draftBannedBadge: 'Banned',
  draftChosenBadge: 'Picked',
  draftSlotLocked: 'Slot filled',
  draftBoardAria: 'Open card draft',

  // Time controls & draw offer
  timeControlLabel: 'Time control',
  tcNone: 'Unlimited',
  tc5_3: '5+3',
  tc10_5: '10+5',
  tc15_10: '15+10',
  timeOut: 'Time out',
  offerDraw: 'Offer draw',
  drawOffered: 'Draw offered',
  drawOfferIncoming: 'Opponent offers a draw',
  accept: 'Accept',
  decline: 'Decline',
  drawByAgreement: 'Draw by agreement',

  // Reactions (Emotes)
  emotesLabel: 'Reactions',
  emotesMuted: 'Muted',
  emotesMuteToggle: 'Mute reactions',

  // Replay & analysis
  replayLink: 'Replay link',
  linkCopied: 'Link copied',
  copyPgn: 'Copy PGN',
  pgnCopied: 'PGN copied',
  replayMode: 'Replay mode',
  keyMoments: 'Key moments',
  analyzing: 'Analyzing …',
  momentBlunder: 'Blunder',
  momentMistake: 'Mistake',
  momentBrilliant: 'Brilliant',
  momentTurning: 'Turning point',
  noKeyMoments: 'No major turning points found',

  // Card puzzles
  modePuzzlesTitle: 'Card Puzzles',
  modePuzzlesDesc: 'Learn all 10 cards',
  puzzleHint: 'Hint',
  puzzleReset: 'Reset',
  puzzleNext: 'Next',
  puzzleNextFull: 'Next puzzle',
  puzzleSolved: 'Solved',
  puzzleWrong: 'Not quite — try another move',
  puzzleCompleted: 'Completed',
  puzzleAllSolved: 'All 10 cards mastered!',
  puzzleListAria: 'Card puzzles',

  // Local picker & handoff
  pickWhiteTitle: 'White chooses a loadout',
  pickBlackTitle: 'Black chooses a loadout',
  lookAwayBlack: 'Black, please look away.',
  lookAwayWhite: 'White, please look away.',
  back: 'Back',
  nextToBlack: 'Continue to Black',
  startMatch: 'Start match',
  handoffTitle: 'White is ready',
  handoffDesc: 'Pass the device to Black so the loadout stays hidden.',
  backToWhite: 'Back to White',
  blackPicks: 'Black picks loadout',

  // Online lobby
  room: 'Room',
  inviteLinkAria: 'Invite link',
  copyLink: 'Copy link',
  copied: 'Copied',
  linkSelected: 'Link selected',
  share: 'Share',
  shareText: 'Play a game of Chess 2027 with me',
  lobbyReadyHost: 'Choose your loadout and start the match.',
  lobbyReadyGuest: 'Waiting for the host to start the match.',
  lobbyWaitHint: 'Send them the invite link.',
  lobbyWaitP2p: 'Connection runs directly peer-to-peer.',
  lobbyLocalTest: 'Same-browser test mode',
  yourLoadout: 'Your loadout',
  sealedHint: 'Sealed commitment: your opponent only sees your picks when the match starts.',
  leave: 'Leave',
  starting: 'Starting…',
  startWhite: 'Play White',
  startBlack: 'Play Black',

  // Net errors
  errConnProblem: 'Connection issue in the online room. Check your connection or create a new room.',
  errMissingHostCommit: 'Start rejected: missing commitment from host.',
  errHostCommitMismatch: 'Start rejected: host’s loadout does not match the commitment.',
  errPeerCommitMismatch: 'Start rejected: opponent’s loadout changed or did not match the commitment. Please try starting again.',
  errStartUnconfirmed: 'Could not confirm match start. Please try again.',
  errStartAborted: 'Start aborted (commitment mismatch). Please try again.',
  errStartTimeout: 'No response from opponent when starting. Please try again.',
  errRevealedAborted: 'The last start was aborted after your loadout had already been revealed. Change it if you like; then the host can start again.',
  errVersionMismatch: 'You are on different versions of the game. Both of you should reload the page.',
  errIntruder: 'Someone who is not part of this match tried to join and was turned away.',
  errRoomBusy: 'A match without you is already running in this room. Create a new room.',

  // Result dialog & game chrome
  resultAria: 'Match result',
  draw: 'Draw',
  rematch: 'Rematch',
  rematchSwap: 'Rematch (swap colors)',
  hostCanRematch: 'The host can start a rematch.',
  viewBoard: 'View board',
  leaveRoom: 'Leave room',
  menu: 'Menu',

  // Game controls & status
  gameOver: 'Game over',
  whiteToMove: 'White to move',
  blackToMove: 'Black to move',
  yourTurn: 'Your turn',
  checkPrefix: 'Check · ',
  toLive: 'Return to live',
  aimHeroN: 'Choose a friendly Rook, Bishop, or Knight within knight’s reach',
  aimHeroB: 'Choose an enemy piece on a diagonal',
  aimChampK: 'Choose an unobstructed square up to 2 away',
  aimChampQ: 'Choose a knight-leap square',
  aimDefault: 'Choose a target on the board',
  cancel: 'Cancel',
  peerDisconnected: 'Opponent not connected. If they open the room link again, the match resumes.',
  resign: 'Resign',
  confirmResign: 'Confirm resign?',
  resultBtn: 'Result',
  flipBoardTitle: 'Flip board',
  flip: 'Flip',
  champSoon: 'Champion ready next turn',

  // Board
  boardAria: 'Chessboard',
  cancelPromoAria: 'Cancel promotion',

  // Picker
  presetsAria: 'Presets',
  presetLabel: 'Preset',
  slotEvo: 'Evolution',
  slotHero: 'Hero',
  slotChamp: 'Champion',
  slotEvoRule: 'Passive. Combat charge (+1/move): new square in the enemy half, capture, or check.',
  slotHeroRule: 'Active, once per game, instead of a normal move.',
  drawback: 'Drawback',
  emptySlot: 'empty',
  leaveEmpty: 'Leave empty',

  // PlayerStrip & Popover
  toMoveBadge: 'to move',
  capturedAria: 'Captured pieces',
  heroUsedShort: 'used',
  champReadyShort: 'ready',
  classical: 'Classical',
  close: 'Close',
  evoNoneLeft: 'No pieces of this type left on the board',
  heroUsedStatus: 'Already used this game',
  heroAvailStatus: '1× available (instead of a move)',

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
  rulesIntro: 'Standard chess rules apply: checkmate wins; stalemate, insufficient material, threefold repetition, and the fifty-move rule end in a draw — with castling, en passant, and promotion. Before the game, each player fills up to three slots (Evolution and Hero on different piece types).',
  rulesEvoDesc: 'passive, shared by all your pieces of that type. Each gains combat charge (+1 per move for a new square in the enemy half, a capture, or a check).',
  rulesHeroDesc: 'once per game, a piece of that type uses its ability instead of moving.',
  rulesNote: 'Golden rules: No ability may deliver direct checkmate or leave your own King in check; while in check, only Monarch may be used. Select a piece: if its ability is ready, its button appears beside the board.',
  legendHeading: 'Board indicators',
  legendEvoCharge: 'Combat charge: +1 per move for a new square in the enemy half, capture, or check.',
  legendEvoFull: 'Evolution unlocked: gold ring, enhanced moves are active.',
  legendHero: 'Blue diamond: Hero ability still available.',
  legendChampWait: 'Crown with number: own turns left until Champion is ready.',
  legendChampReady: 'Red crown: Champion ability ready.',
  legendKingOnly: 'Dots: Empress is currently limited to king moves.',
  legendShield: 'Blue frame with shield: cannot be captured right now.',
  legendFrozen: 'Hatched with lock: petrified or frozen, cannot move.',
  legendBulwark: 'Shield + lock: uncapturable and frozen (Bulwark or petrified by Seer).',
  legendMoveDot: 'Dot: legal move to an empty square.',
  legendCapture: 'Corners: legal capture.',
  legendEvoMove: 'Gold dot or gold corners: move granted by an unlocked Evolution.',
  legendAim: 'Blue or red diamond: target of a Hero or Champion ability.',
  cardsHeading: 'Cards',
  settingsHeading: 'Settings',
  settingLanguage: 'Language',
  settingBoard: 'Board',
  settingSound: 'Sound',
  settingMotion: 'Animations',
  on: 'On',
  off: 'Off',

  // Ability hints (ui.ts)
  hintFrozen: 'Frozen — cannot act this turn',
  hintHeroUsed: 'Hero ability already used',
  hintInCheck: 'In check — ability does not resolve check',
  hintSeerNoTarget: 'No enemy target on any diagonal',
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

export function botLevelName(level: BotLevel, lang: Lang): string {
  const d = DICT[lang];
  return level === 1 ? d.botLevel1 : level === 2 ? d.botLevel2 : d.botLevel3;
}

export function timeControlName(id: TimeControlId, lang: Lang): string {
  const d = DICT[lang];
  switch (id) {
    case 'none': return d.tcNone;
    case '5+3': return d.tc5_3;
    case '10+5': return d.tc10_5;
    case '15+10': return d.tc15_10;
  }
}

export function keyMomentLabel(kind: KeyMoment['kind'], lang: Lang): string {
  const d = DICT[lang];
  switch (kind) {
    case 'blunder': return d.momentBlunder;
    case 'mistake': return d.momentMistake;
    case 'brilliant': return d.momentBrilliant;
    case 'turning': return d.momentTurning;
  }
}

export const themeAria = (name: string, lang: Lang) =>
  lang === 'de' ? `Brett-Design: ${name}, wechseln` : `Board theme: ${name}, switch`;

export const connReadyText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist verbunden` : `${name} connected`;

export const forfeitCountdownText = (seconds: number, lang: Lang) =>
  lang === 'de'
    ? `Gegner getrennt — Aufgabe in ${seconds}s`
    : `Opponent disconnected — forfeit in ${seconds}s`;

export const winsText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} gewinnt` : `${name} wins`;

export const nameToMoveText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist am Zug` : `${name}’s turn`;

export const moveOfText = (cur: number, total: number, lang: Lang) =>
  lang === 'de' ? `Zug ${cur} von ${total}` : `Move ${cur} of ${total}`;

export const draftRemainingPicksText = (count: number, lang: Lang) =>
  lang === 'de'
    ? (count === 1 ? 'noch 1 Wahl' : `noch ${count} Wahlen`)
    : (count === 1 ? '1 pick left' : `${count} picks left`);

export const draftStepOfText = (cur: number, total: number, lang: Lang) =>
  lang === 'de' ? `Schritt ${cur} von ${total}` : `Step ${cur} of ${total}`;

export const puzzleProgressText = (solved: number, total: number, lang: Lang) =>
  lang === 'de' ? `${solved} von ${total} gelöst` : `${solved} of ${total} solved`;

export const slotChampRuleText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `Aktiv, ab dem ${firstMove}. Zug, danach mit Abklingzeit.`
    : `Active from move ${firstMove}, then on cooldown.`;

export const rulesChampDescText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `König oder Dame. Fähigkeit statt eines Zugs, erstmals im ${firstMove}. Zug, danach mit Abklingzeit und einem Nachteil.`
    : `King or Queen. Active ability instead of a move, first ready on move ${firstMove}, then on cooldown, with a drawback.`;

export const evoMetaText = (piece: string, need: number, lang: Lang) =>
  lang === 'de' ? `${piece} · ${need} Ladungen` : `${piece} · ${need} charges`;

export const heroMetaText = (piece: string) => `${piece} · 1×`;

export const champMetaText = (piece: string, cd: number, lang: Lang) =>
  lang === 'de' ? `${piece} · alle ${cd} Züge` : `${piece} · every ${cd} turns`;

export const matAdvAriaText = (adv: number, lang: Lang) =>
  lang === 'de' ? `Materialvorteil +${adv}` : `Material advantage +${adv}`;

export const chipInspectAriaText = (slotLabel: string, cardName: string, piece: string, lang: Lang) =>
  lang === 'de'
    ? `${slotLabel} ${cardName} (${piece}) anzeigen`
    : `Inspect ${slotLabel} ${cardName} (${piece})`;

export const evoProgressText = (evCount: number, total: number, need: number, lang: Lang) =>
  lang === 'de'
    ? `${evCount} von ${total} entwickelt · ${need} Ladungen`
    : `${evCount} of ${total} evolved · ${need} charges`;

export const evoChargingText = (cur: number, need: number, lang: Lang) =>
  lang === 'de'
    ? `Kampfladung bis ${cur}/${need} · Gegnerhälfte, Schlagen oder Schach`
    : `Combat charge up to ${cur}/${need} · enemy half, capture, or check`;

export const champWaitStatusText = (wait: number, lang: Lang) =>
  lang === 'de'
    ? (wait === 1 ? 'Bereit in 1 eigenem Zug' : `Bereit in ${wait} eigenen Zügen`)
    : (wait === 1 ? 'Ready in 1 own turn' : `Ready in ${wait} own turns`);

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

export const hintChampWaitText = (name: string, wait: number, lang: Lang) =>
  lang === 'de'
    ? (wait === 1 ? `${name} bereit in 1 Zug` : `${name} bereit in ${wait} Zügen`)
    : (wait === 1 ? `${name} ready in 1 turn` : `${name} ready in ${wait} turns`);
