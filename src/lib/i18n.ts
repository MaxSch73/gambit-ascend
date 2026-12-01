// Vollständige, reine Lokalisierung (DE / EN) ohne DOM-Abhängigkeiten.
import type { Color, Kind } from '../core/chess.ts';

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
    p: { name: 'Veteran', text: 'Darf zusätzlich 1 Feld seitwärts auf ein leeres Feld ziehen.' },
    n: { name: 'Wilder Sprung', text: 'Springt zusätzlich 3+1 Felder weit (Kamel-Sprung).' },
    b: { name: 'Farbwechsler', text: 'Zieht oder schlägt zusätzlich 1 Feld gerade und wechselt so die Feldfarbe.' },
    r: { name: 'Rammbock', text: 'Darf beim Ziehen über genau eine eigene Figur hinweg.' },
  },
  en: {
    p: { name: 'Veteran', text: 'May also step 1 square sideways onto an empty square.' },
    n: { name: 'Wild Leap', text: 'May also make a 3+1 camel leap.' },
    b: { name: 'Colorchanger', text: 'May also move or capture 1 square orthogonally, switching square color.' },
    r: { name: 'Battering Ram', text: 'May leap over exactly one friendly piece along a rank or file.' },
  },
};

const HERO_COPY: Record<Lang, Partial<Record<Kind, { name: string; text: string }>>> = {
  de: {
    p: { name: 'Schildträger', text: 'Er und die eigenen Figuren direkt links und rechts können im nächsten gegnerischen Zug nicht geschlagen werden.' },
    n: { name: 'Kundschafter', text: 'Tauscht den Platz mit einer eigenen Figur (nicht König) in Springer-Reichweite.' },
    b: { name: 'Seher', text: 'Friert die erste gegnerische Figur (nicht König) auf einer seiner Diagonalen für einen Zug ein.' },
    r: { name: 'Bollwerk', text: 'Unschlagbar für die nächsten 2 gegnerischen Züge, darf dafür im nächsten eigenen Zug nicht ziehen.' },
  },
  en: {
    p: { name: 'Shieldbearer', text: 'Protects itself and friendly pieces directly to its left and right from capture on the opponent’s next turn.' },
    n: { name: 'Scout', text: 'Swaps places with a friendly piece (not the King) within knight’s reach.' },
    b: { name: 'Seer', text: 'Freezes the first enemy piece (not the King) along any of its diagonals for one turn.' },
    r: { name: 'Bulwark', text: 'Cannot be captured for the opponent’s next 2 turns, but cannot move on your next turn.' },
  },
};

const CHAMP_COPY: Record<Lang, Record<'k' | 'q', { name: string; text: string; cost: string }>> = {
  de: {
    k: {
      name: 'Monarch',
      text: 'Teleportiert sich auf ein freies, sicheres Feld im Abstand von bis zu 2, auch aus dem Schach.',
      cost: 'Keine Rochade.',
    },
    q: {
      name: 'Kaiserin',
      text: 'Springt in diesem Zug wie ein Springer (auch schlagend).',
      cost: 'Danach zieht sie 2 eigene Züge lang nur wie ein König.',
    },
  },
  en: {
    k: {
      name: 'Monarch',
      text: 'Teleports to any empty, safe square up to 2 squares away — even out of check.',
      cost: 'No castling.',
    },
    q: {
      name: 'Empress',
      text: 'Leaps like a knight for this turn (including captures).',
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
  aimHeroN: 'Eigene Figur in Springer-Reichweite wählen',
  aimHeroB: 'Gegnerische Figur auf einer Diagonale wählen',
  aimChampK: 'Freies Feld im Abstand bis 2 wählen',
  aimChampQ: 'Springer-Feld wählen',
  aimDefault: 'Ziel auf dem Brett wählen',
  cancel: 'Abbrechen',
  peerDisconnected: 'Gegner nicht verbunden. Öffnet er den Raum-Link wieder, geht die Partie weiter.',
  resign: 'Aufgeben',
  confirmResign: 'Wirklich aufgeben?',
  resultBtn: 'Ergebnis',
  flipBoardTitle: 'Brett drehen',
  flip: 'Drehen',

  // Brett
  boardAria: 'Schachbrett',
  cancelPromoAria: 'Umwandlung abbrechen',

  // Picker
  presetsAria: 'Vorlagen',
  presetLabel: 'Vorlage',
  slotEvo: 'Evolution',
  slotHero: 'Held',
  slotChamp: 'Champion',
  slotEvoRule: 'Passiv. Lädt sich durch eigene Züge auf, Schlagen zählt doppelt.',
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
  rulesIntro: 'Es gelten die normalen Schachregeln: Schachmatt gewinnt; Patt, ungenügendes Material, dreifache Stellungswiederholung und die 50-Züge-Regel enden Remis – mit Rochade, en passant und Umwandlung. Dazu belegt jeder Spieler vor der Partie bis zu drei Slots.',
  rulesEvoDesc: 'passiv, für alle eigenen Figuren dieser Art. Jede lädt sich durch ihre eigenen Züge auf.',
  rulesHeroDesc: 'einmal pro Partie setzt eine Figur dieser Art statt eines Zugs ihre Fähigkeit ein.',
  rulesNote: 'Eine Fähigkeit darf den eigenen König nie im Schach lassen. Wähle eine Figur an: Hat sie eine Fähigkeit, erscheint der Knopf dafür neben dem Brett.',
  legendHeading: 'Zeichen auf dem Brett',
  legendEvoCharge: 'Evolution lädt: ein Strich pro Zug, Schlagen zählt doppelt.',
  legendEvoFull: 'Evolution voll: goldener Rahmen, die Figur kann mehr.',
  legendHero: 'Blaue Raute: Helden-Fähigkeit noch nicht verbraucht.',
  legendChampWait: 'Krone mit Zahl: Champion wartet noch so viele eigene Züge.',
  legendChampReady: 'Rote Krone: Champion-Fähigkeit bereit.',
  legendKingOnly: 'Punkte: Kaiserin zieht gerade nur wie ein König.',
  legendShield: 'Blauer Rahmen mit Schild: kann gerade nicht geschlagen werden.',
  legendFrozen: 'Schraffiert mit Schloss: eingefroren, darf nicht ziehen.',
  legendBulwark: 'Bollwerk (Schild + Schloss): unschlagbar, aber für einen Zug unbeweglich.',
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
  aimHeroN: 'Choose a friendly piece within knight’s reach',
  aimHeroB: 'Choose an enemy piece on a diagonal',
  aimChampK: 'Choose an empty square up to 2 squares away',
  aimChampQ: 'Choose a knight-leap square',
  aimDefault: 'Choose a target on the board',
  cancel: 'Cancel',
  peerDisconnected: 'Opponent not connected. If they open the room link again, the match resumes.',
  resign: 'Resign',
  confirmResign: 'Confirm resign?',
  resultBtn: 'Result',
  flipBoardTitle: 'Flip board',
  flip: 'Flip',

  // Board
  boardAria: 'Chessboard',
  cancelPromoAria: 'Cancel promotion',

  // Picker
  presetsAria: 'Presets',
  presetLabel: 'Preset',
  slotEvo: 'Evolution',
  slotHero: 'Hero',
  slotChamp: 'Champion',
  slotEvoRule: 'Passive. Charges through your piece’s own moves; captures count double.',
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
  rulesIntro: 'Standard chess rules apply: checkmate wins; stalemate, insufficient material, threefold repetition, and the fifty-move rule end in a draw — with castling, en passant, and promotion. Before the game, each player fills up to three slots.',
  rulesEvoDesc: 'passive, shared by all your pieces of that type. Each charges through its own moves.',
  rulesHeroDesc: 'once per game, a piece of that type uses its ability instead of moving.',
  rulesNote: 'An ability may never leave your own King in check. Select a piece: if an ability is available, its button appears beside the board.',
  legendHeading: 'Board indicators',
  legendEvoCharge: 'Evolution charging: one pip per move, captures count double.',
  legendEvoFull: 'Evolution unlocked: gold ring, enhanced moves are active.',
  legendHero: 'Blue diamond: Hero ability still available.',
  legendChampWait: 'Crown with number: own turns left until Champion is ready.',
  legendChampReady: 'Red crown: Champion ability ready.',
  legendKingOnly: 'Dots: Empress is currently limited to king moves.',
  legendShield: 'Blue frame with shield: cannot be captured right now.',
  legendFrozen: 'Hatched with lock: frozen, cannot move this turn.',
  legendBulwark: 'Bulwark (shield + lock): cannot be captured, immobile for one turn.',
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

export const themeAria = (name: string, lang: Lang) =>
  lang === 'de' ? `Brett-Design: ${name}, wechseln` : `Board theme: ${name}, switch`;

export const connReadyText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist verbunden` : `${name} connected`;

export const winsText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} gewinnt` : `${name} wins`;

export const nameToMoveText = (name: string, lang: Lang) =>
  lang === 'de' ? `${name} ist am Zug` : `${name}’s turn`;

export const moveOfText = (cur: number, total: number, lang: Lang) =>
  lang === 'de' ? `Zug ${cur} von ${total}` : `Move ${cur} of ${total}`;

export const slotChampRuleText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `Aktiv, ab dem ${firstMove}. Zug, danach mit Abklingzeit.`
    : `Active from move ${firstMove}, then on cooldown.`;

export const rulesChampDescText = (firstMove: number, lang: Lang) =>
  lang === 'de'
    ? `König oder Dame. Fähigkeit statt eines Zugs, erstmals im ${firstMove}. Zug, danach mit Abklingzeit und einem Nachteil.`
    : `King or Queen. Active ability instead of a move, first ready on move ${firstMove}, then on cooldown, with a drawback.`;

export const evoMetaText = (piece: string, need: number, lang: Lang) =>
  lang === 'de' ? `${piece} · ab ${need} Zügen` : `${piece} · ${need} moves`;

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
    ? `${evCount} von ${total} entwickelt · ab ${need} Zügen`
    : `${evCount} of ${total} evolved · ${need} moves`;

export const evoChargingText = (cur: number, need: number, lang: Lang) =>
  lang === 'de'
    ? `Ladung bis ${cur}/${need} · Schlagen zählt doppelt`
    : `Charge up to ${cur}/${need} · captures count double`;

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
