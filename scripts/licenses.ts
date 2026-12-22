// Vite-Plugin: schreibt lizenzen.txt in den Build, aus den Lizenzdateien der Figuren und Schriften (src/assets)
// und der Pakete in node_modules, deren Code ausgeliefert wird.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
const read = (path: string): string => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();
const list = (path: string): string[] => readdirSync(path).sort();
const rule = '='.repeat(78);
const section = (title: string, ...body: string[]): string => [rule, title, rule, '', body.join('\n\n')].join('\n');

function pieceSets(): string[] {
  return list(root + 'src/assets/pieces').map((set) => {
    const dir = `${root}src/assets/pieces/${set}/`;
    return section(`Figuren / pieces: ${set}`, ...['LICENSE', 'COPYING'].filter((f) => existsSync(dir + f)).map((f) => read(dir + f)));
  });
}

function fonts(): string[] {
  const dir = root + 'src/assets/fonts/';
  const files = list(dir);
  return files.filter((f) => !f.startsWith('LICENSE-')).map((font) => {
    const license = files.find((f) => f.startsWith('LICENSE-') && font.startsWith(f.slice('LICENSE-'.length, -'.txt'.length)));
    if (!license) throw new Error('Keine Lizenzdatei zur Schrift ' + font);
    return section(`Schrift / font: ${font}`, read(dir + license));
  });
}

function library(dir: string): string {
  const pkg = JSON.parse(read(dir + '/package.json'));
  const files = list(dir).filter((f) => /^(licen[cs]e|copying|copyright|notice)/i.test(f));
  if (!files.length) throw new Error('Keine Lizenzdatei im Paket ' + pkg.name);
  const repo: string = pkg.repository?.url ?? pkg.repository ?? '';
  // Vites Lizenzdatei führt auch die Pakete seines Node-Werkzeugs auf; ausgeliefert werden nur Helfer aus Vite selbst.
  const texts = files.map((f) => read(`${dir}/${f}`).split('# Licenses of bundled dependencies')[0]!.trim());
  return section(`${pkg.name} ${pkg.version} (${pkg.license})`, ...(repo ? [repo] : []), ...texts);
}

export function licenses(): Plugin {
  return {
    name: 'licenses',
    apply: 'build',
    generateBundle(_, bundle) {
      const dirs = new Set(Object.keys(JSON.parse(read(root + 'package.json')).dependencies).map((name) => root + 'node_modules/' + name));
      dirs.add(root + 'node_modules/svelte');
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        for (const id of item.moduleIds) {
          const dir = id.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/)?.[0];
          if (dir) dirs.add(dir);
          else if (id.startsWith('\0vite/')) dirs.add(root + 'node_modules/vite');
        }
      }
      const source = [
        'Gambit Ascend: Urheber und Lizenzen der fremden Bestandteile\nAuthors and licences of third-party components',
        ...pieceSets(),
        ...fonts(),
        section('Eröffnungsnamen / opening names', 'lichess-org/chess-openings, CC0 1.0 (Public Domain)\nhttps://github.com/lichess-org/chess-openings'),
        ...[...dirs].sort((a, b) => a.split('node_modules/')[1]!.localeCompare(b.split('node_modules/')[1]!)).map(library),
      ].join('\n\n\n');
      this.emitFile({ type: 'asset', fileName: 'lizenzen.txt', source: source + '\n' });
    },
  };
}
