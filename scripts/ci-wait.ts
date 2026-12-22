// Wartet auf die CI eines PRs: npm run ci-wait -- <pr>. Exit 0 nur, wenn der Check „build“ für den lokalen HEAD grün ist.
// Ersetzt `gh pr checks --watch`: das meldet Erfolg, solange „build“ noch gar nicht angelegt ist, und kennt den Commit nicht.
import { execFileSync } from 'node:child_process';

type View = { headRefOid: string; mergeable: string; statusCheckRollup: { name?: string; status?: string; conclusion?: string; detailsUrl?: string }[] };
const pr = process.argv[2];
if (!/^\d+$/.test(pr ?? '')) { console.log('Aufruf: npm run ci-wait -- <pr>'); process.exit(2); }
const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const head = run('git', 'rev-parse', 'HEAD');
const end = Date.now() + 25 * 60_000; // Job-Grenze in deploy.yml plus Wartezeit auf einen Runner

for (;;) {
  const v: View = JSON.parse(run('gh', 'pr', 'view', pr, '--json', 'headRefOid,mergeable,statusCheckRollup'));
  const build = v.headRefOid === head ? v.statusCheckRollup.find((c) => c.name === 'build') : undefined;
  if (build?.status === 'COMPLETED') {
    console.log(`build ${build.conclusion} für ${head.slice(0, 7)}  ${build.detailsUrl}`);
    process.exit(build.conclusion === 'SUCCESS' ? 0 : 1);
  }
  if (v.headRefOid === head && v.mergeable === 'CONFLICTING') { console.log('Konflikte mit main, die CI läuft nicht an: origin/main hineinholen'); process.exit(1); }
  if (Date.now() > end) { console.log(v.headRefOid === head ? 'Zeit abgelaufen, build nicht fertig' : `Zeit abgelaufen, der PR steht auf ${v.headRefOid.slice(0, 7)} statt ${head.slice(0, 7)} (gepusht?)`); process.exit(1); }
  await new Promise((r) => setTimeout(r, 10_000));
}
