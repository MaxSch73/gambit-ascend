// Messbasis für die Bot-Suche: erreichte Tiefe und Knoten bei festem Zeitbudget auf einem festen Stellungsset.
//
//   npm run bench -- [--ms=850] [--level=3]
//
// Die Stellungen kommen aus tests/positions.ts (dasselbe Set wie der Perft-Test).
import { pickBotMove, type BotLevel } from '../src/lib/bot.ts';
import { benchPositions } from '../tests/positions.ts';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ms = Number(arg('ms', '850'));
const level = Number(arg('level', '3')) as BotLevel;

pickBotMove(benchPositions()[0].s, level, { timeBudgetMs: 200, maxDepth: 64 }); // JIT aufwärmen
let depth = 0, nodes = 0;
const rows: string[] = [];
for (const { name, s } of benchPositions()) {
  const r = pickBotMove(s, level, { timeBudgetMs: ms, maxDepth: 64 })!;
  depth += r.depth;
  nodes += r.nodes;
  rows.push(`${name.padEnd(22)} Tiefe ${String(r.depth).padStart(2)}  Knoten ${String(r.nodes).padStart(8)}`);
}
const n = rows.length;
console.log(rows.join('\n'));
console.log(`\nØ Tiefe ${(depth / n).toFixed(2)}, Ø Knoten ${(nodes / n).toFixed(0)} bei ${ms} ms, Stufe ${level}`);
