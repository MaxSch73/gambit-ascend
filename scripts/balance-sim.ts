// Headless deterministic Bot-vs-Bot round-robin balance simulator for Gambit Ascend.
// Usage:
//   node --no-warnings scripts/balance-sim.ts [gamesPerPair] [--level=1|2|3] [--depth=N] [--budget=N] [--max-plies=N] [--seed=N] [--compact]

import {
  newGame, play, evolved, EVOS, HEROES, CHAMPS,
  type State, type Loadout, type Color, type Kind,
} from '../src/core/chess.ts';
import { evaluate, pickBotMove, type BotLevel } from '../src/lib/bot.ts';

interface NamedLoadout {
  name: string;
  loadout: Loadout;
}

// Statistically orthogonal 9-loadout roster:
// Every Evo (p,n,b,r) appears twice (once with Monarch, once with Empress),
// every Hero (p,n,b,r) appears twice (once with Monarch, once with Empress),
// every Champion (k,q) appears 4 times (once with each Evo and each Hero),
// plus Classical baseline.
const FULL_ROSTER: NamedLoadout[] = [
  { name: 'Classical',     loadout: { evo: null, hero: null, champ: null } },
  { name: 'Phalanx',       loadout: { evo: 'p',  hero: 'p',  champ: 'k' } },
  { name: 'Vorhut',        loadout: { evo: 'p',  hero: 'n',  champ: 'q' } },
  { name: 'Blitz-Sprung',  loadout: { evo: 'n',  hero: 'b',  champ: 'q' } },
  { name: 'Eiserne Lanze', loadout: { evo: 'n',  hero: 'r',  champ: 'k' } },
  { name: 'Schattenläufer',loadout: { evo: 'b',  hero: 'n',  champ: 'k' } },
  { name: 'Farbwall',      loadout: { evo: 'b',  hero: 'p',  champ: 'q' } },
  { name: 'Sturmramme',    loadout: { evo: 'r',  hero: 'r',  champ: 'q' } },
  { name: 'Belagerung',    loadout: { evo: 'r',  hero: 'b',  champ: 'k' } },
];

// Compact 5-loadout roster still covering all 4 Evos, all 4 Heroes, both Champions, and Classical.
const COMPACT_ROSTER: NamedLoadout[] = [
  { name: 'Classical',     loadout: { evo: null, hero: null, champ: null } },
  { name: 'Phalanx',       loadout: { evo: 'p',  hero: 'p',  champ: 'k' } },
  { name: 'Blitz-Sprung',  loadout: { evo: 'n',  hero: 'b',  champ: 'q' } },
  { name: 'Schattenläufer',loadout: { evo: 'b',  hero: 'n',  champ: 'q' } },
  { name: 'Eiserne Ramme', loadout: { evo: 'r',  hero: 'r',  champ: 'k' } },
];

interface StatsBucket {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  totalPlies: number;
  heroUses: number;
  champUses: number;
  evoUnlocks: number;
}

const emptyBucket = (): StatsBucket => ({
  games: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  totalPlies: 0,
  heroUses: 0,
  champUses: 0,
  evoUnlocks: 0,
});

interface GameReport {
  winner: Color | null;
  reason: string;
  plies: number;
  heroUsed: Record<Color, number>;
  champUsed: Record<Color, number>;
  evoUnlocked: Record<Color, number>;
}

interface SimConfig {
  gamesPerPair: number;
  level: BotLevel;
  depth: number;
  budgetMs: number;
  maxPlies: number;
  seed: number;
  compact: boolean;
}

function parseArgs(argv: string[]): SimConfig {
  let gamesPerPair = 2;
  let level: BotLevel = 1;
  let depth = 1;
  let budgetMs = 45;
  let maxPlies = 130;
  let seed = 2027;
  let compact = false;

  for (const arg of argv) {
    if (/^\d+$/.test(arg)) {
      gamesPerPair = Math.max(1, Number(arg));
    } else if (arg === '--compact') {
      compact = true;
    } else if (arg.startsWith('--level=')) {
      const v = Number(arg.slice(8));
      if (v === 1 || v === 2 || v === 3) level = v;
    } else if (arg.startsWith('--depth=')) {
      depth = Math.max(1, Math.min(5, Number(arg.slice(8)) || 1));
    } else if (arg.startsWith('--budget=')) {
      budgetMs = Math.max(5, Number(arg.slice(9)) || 45);
    } else if (arg.startsWith('--max-plies=')) {
      maxPlies = Math.max(20, Number(arg.slice(12)) || 130);
    } else if (arg.startsWith('--seed=')) {
      seed = Number(arg.slice(7)) || 2027;
    }
  }

  return { gamesPerPair, level, depth, budgetMs, maxPlies, seed, compact };
}

function playBotGame(
  white: Loadout,
  black: Loadout,
  cfg: SimConfig,
  gameSeed: number,
): GameReport {
  let s: State = newGame(white, black);
  const heroUsed: Record<Color, number> = { w: 0, b: 0 };
  const champUsed: Record<Color, number> = { w: 0, b: 0 };
  const evoUnlocked: Record<Color, number> = { w: 0, b: 0 };
  const evolvedIds = new Set<number>();

  while (!s.result && s.ply < cfg.maxPlies) {
    const mover = s.turn;
    const res = pickBotMove(s, cfg.level, {
      timeBudgetMs: cfg.budgetMs,
      maxDepth: cfg.depth,
      seed: (gameSeed ^ Math.imul(s.ply + 17, 1597334677)) >>> 0,
    });
    if (!res) break;

    const act = res.action;
    if (act.t === 'hero') heroUsed[mover]++;
    if (act.t === 'champ') champUsed[mover]++;

    const next = play(s, act);
    if (!next) break;

    // Detect newly evolved pieces on the board.
    for (let i = 0; i < 64; i++) {
      const p = next.board[i];
      if (p && !evolvedIds.has(p.id) && evolved(next, p)) {
        evolvedIds.add(p.id);
        evoUnlocked[p.c]++;
      }
    }

    s = next;
  }

  if (s.result) {
    return {
      winner: s.result.winner,
      reason: s.result.reason,
      plies: s.ply,
      heroUsed,
      champUsed,
      evoUnlocked,
    };
  }

  // Max-plies adjudication: award win on clear material/positional advantage (>= 250cp).
  const ev = evaluate(s);
  if (ev >= 250) {
    return { winner: 'w', reason: 'Adjudication', plies: s.ply, heroUsed, champUsed, evoUnlocked };
  }
  if (ev <= -250) {
    return { winner: 'b', reason: 'Adjudication', plies: s.ply, heroUsed, champUsed, evoUnlocked };
  }
  return { winner: null, reason: 'Max-Plies Remis', plies: s.ply, heroUsed, champUsed, evoUnlocked };
}

function recordSide(
  bucket: StatsBucket,
  side: Color,
  report: GameReport,
): void {
  bucket.games++;
  bucket.totalPlies += report.plies;
  if (report.winner === null) bucket.draws++;
  else if (report.winner === side) bucket.wins++;
  else bucket.losses++;
  bucket.heroUses += report.heroUsed[side];
  bucket.champUses += report.champUsed[side];
  bucket.evoUnlocks += report.evoUnlocked[side];
}

function cardLabel(slot: 'evo' | 'hero' | 'champ', k: Kind): string {
  if (slot === 'evo') return EVOS[k]?.name ?? k;
  if (slot === 'hero') return HEROES[k]?.name ?? k;
  return CHAMPS[k as 'k' | 'q']?.name ?? k;
}

function loadoutSummary(l: Loadout): string {
  if (!l.evo && !l.hero && !l.champ) return '— / — / —';
  const e = l.evo ? cardLabel('evo', l.evo) : '—';
  const h = l.hero ? cardLabel('hero', l.hero) : '—';
  const c = l.champ ? cardLabel('champ', l.champ) : '—';
  return `${e} / ${h} / ${c}`;
}

function scorePct(b: StatsBucket): string {
  if (b.games === 0) return '0.0%';
  return (((b.wins + b.draws * 0.5) / b.games) * 100).toFixed(1) + '%';
}

function avg(total: number, games: number): string {
  return games === 0 ? '0.0' : (total / games).toFixed(1);
}

function pct(total: number, games: number): string {
  return games === 0 ? '0%' : Math.round((total / games) * 100) + '%';
}

function main(): void {
  const cfg = parseArgs(process.argv.slice(2));
  const roster = cfg.compact ? COMPACT_ROSTER : FULL_ROSTER;
  const t0 = performance.now();

  const loadoutStats = new Map<string, { entry: NamedLoadout; bucket: StatsBucket }>();
  for (const entry of roster) {
    loadoutStats.set(entry.name, { entry, bucket: emptyBucket() });
  }

  const cardStats = new Map<string, { slot: string; name: string; bucket: StatsBucket }>();
  const ensureCard = (key: string, slot: string, name: string): StatsBucket => {
    let found = cardStats.get(key);
    if (!found) {
      found = { slot, name, bucket: emptyBucket() };
      cardStats.set(key, found);
    }
    return found.bucket;
  };

  let totalGames = 0;
  let whiteWins = 0;
  let blackWins = 0;
  let draws = 0;
  let totalPlies = 0;
  const reasons = new Map<string, number>();

  for (let i = 0; i < roster.length; i++) {
    for (let j = i + 1; j < roster.length; j++) {
      for (let g = 0; g < cfg.gamesPerPair; g++) {
        // Alternate colors every game so pairs play symmetrically as White & Black.
        const swap = (g & 1) === 1;
        const wEntry = swap ? roster[j] : roster[i];
        const bEntry = swap ? roster[i] : roster[j];
        const gameSeed = (cfg.seed + totalGames * 7919) >>> 0;

        const report = playBotGame(wEntry.loadout, bEntry.loadout, cfg, gameSeed);
        totalGames++;
        totalPlies += report.plies;
        if (report.winner === 'w') whiteWins++;
        else if (report.winner === 'b') blackWins++;
        else draws++;
        reasons.set(report.reason, (reasons.get(report.reason) ?? 0) + 1);

        recordSide(loadoutStats.get(wEntry.name)!.bucket, 'w', report);
        recordSide(loadoutStats.get(bEntry.name)!.bucket, 'b', report);

        for (const [side, entry] of [['w', wEntry], ['b', bEntry]] as [Color, NamedLoadout][]) {
          const lo = entry.loadout;
          if (!lo.evo && !lo.hero && !lo.champ) {
            recordSide(ensureCard('classical', 'Baseline', 'Classical'), side, report);
          } else {
            if (lo.evo) recordSide(ensureCard(`evo:${lo.evo}`, 'Evo', cardLabel('evo', lo.evo)), side, report);
            if (lo.hero) recordSide(ensureCard(`hero:${lo.hero}`, 'Hero', cardLabel('hero', lo.hero)), side, report);
            if (lo.champ) recordSide(ensureCard(`champ:${lo.champ}`, 'Champ', cardLabel('champ', lo.champ)), side, report);
          }
        }
      }
    }
  }

  const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
  const reasonSummary = [...reasons.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([r, n]) => `${r}: ${n}`)
    .join(', ');

  console.log('# Gambit Ascend — Balance Simulation Report\n');
  console.log(
    `- **Games:** ${totalGames} (${roster.length} loadouts, ${cfg.gamesPerPair} games/pair, color-swapped)`,
  );
  console.log(
    `- **Config:** level=${cfg.level}, depth=${cfg.depth}, budget=${cfg.budgetMs}ms, maxPlies=${cfg.maxPlies}, seed=${cfg.seed}`,
  );
  console.log(
    `- **Results:** White ${whiteWins} (${pct(whiteWins, totalGames)}) · Draws ${draws} (${pct(draws, totalGames)}) · Black ${blackWins} (${pct(blackWins, totalGames)})`,
  );
  console.log(`- **Avg Length:** ${avg(totalPlies, totalGames)} plies · **Elapsed:** ${elapsedSec}s`);
  console.log(`- **Outcomes:** ${reasonSummary}\n`);

  console.log('## Loadout Standings\n');
  console.log('| Loadout | Cards (Evo / Hero / Champ) | Games | W | D | L | Score% | Avg Plies | Hero% | Champ/g | Evo⚡/g |');
  console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

  const sortedLoadouts = [...loadoutStats.values()].sort((a, b) => {
    const sa = (a.bucket.wins + a.bucket.draws * 0.5) / Math.max(1, a.bucket.games);
    const sb = (b.bucket.wins + b.bucket.draws * 0.5) / Math.max(1, b.bucket.games);
    return sb - sa;
  });

  for (const { entry, bucket } of sortedLoadouts) {
    console.log(
      `| ${entry.name} | ${loadoutSummary(entry.loadout)} | ${bucket.games} | ${bucket.wins} | ${bucket.draws} | ${bucket.losses} | ${scorePct(bucket)} | ${avg(bucket.totalPlies, bucket.games)} | ${pct(bucket.heroUses, bucket.games)} | ${avg(bucket.champUses, bucket.games)} | ${avg(bucket.evoUnlocks, bucket.games)} |`,
    );
  }

  console.log('\n## Per-Card Balance & Ability Frequency\n');
  console.log('| Slot | Card | Games | W | D | L | Score% | Avg Plies | Usage / Unlocks |');
  console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

  const slotOrder: Record<string, number> = { Evo: 0, Hero: 1, Champ: 2, Baseline: 3 };
  const sortedCards = [...cardStats.values()].sort((a, b) => {
    if (slotOrder[a.slot] !== slotOrder[b.slot]) return slotOrder[a.slot] - slotOrder[b.slot];
    const sa = (a.bucket.wins + a.bucket.draws * 0.5) / Math.max(1, a.bucket.games);
    const sb = (b.bucket.wins + b.bucket.draws * 0.5) / Math.max(1, b.bucket.games);
    return sb - sa;
  });

  for (const { slot, name, bucket } of sortedCards) {
    let usage = '—';
    if (slot === 'Evo') usage = `${avg(bucket.evoUnlocks, bucket.games)} ⚡/g`;
    else if (slot === 'Hero') usage = `${pct(bucket.heroUses, bucket.games)} used`;
    else if (slot === 'Champ') usage = `${avg(bucket.champUses, bucket.games)} /g`;
    console.log(
      `| ${slot} | ${name} | ${bucket.games} | ${bucket.wins} | ${bucket.draws} | ${bucket.losses} | ${scorePct(bucket)} | ${avg(bucket.totalPlies, bucket.games)} | ${usage} |`,
    );
  }
}

main();
