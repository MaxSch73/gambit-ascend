// Je Datei höchstens ein Import und ein `import type` aus demselben Modul: node --no-warnings tests/imports.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const twice: string[] = [];
for (const dir of ['src', 'scripts', 'tests'])
  for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(ts|svelte)$/.test(f)) continue;
    const seen = new Set<string>();
    for (const m of readFileSync(`${dir}/${f}`, 'utf8').matchAll(/^\s*import (type )?[^'";]*?from ['"]([^'"]+)['"]/gm)) {
      const key = (m[1] ?? '') + m[2];
      if (seen.has(key)) twice.push(`${dir}/${f}: ${key}`);
      seen.add(key);
    }
  }
assert.deepEqual(twice, [], 'Doppelte Importe');
console.log('ok keine doppelten Importe');
