// Fingerabdruck der Regelversion: SHA-256 über src/core/chess.ts (Regeln und Kartenwerte). Replay-Links und Gesicherte
// Partien tragen ihn, der Online-Raum vergleicht ihn. vite.config.ts liest ihn von hier und setzt `__RULES_HASH__` in Build
// und Dev fest ein; nur ohne Vite (Tests, Skripte, die Konfiguration selbst) wird er hier aus der Datei berechnet.
function fromSource(): string {
  // ohne import von `node:*`: dieser Zweig fällt im Browser-Paket weg und darf dort nichts nachziehen
  const { getBuiltinModule } = (globalThis as unknown as { process: { getBuiltinModule(id: string): any } }).process;
  // wörtlich `import.meta.dirname`: nur so ersetzt Vite es in der gebündelten Konfiguration durch den Ordner dieser Datei
  const source: string = getBuiltinModule('node:fs').readFileSync(import.meta.dirname + '/../core/chess.ts', 'utf8').replace(/\r\n/g, '\n');
  return getBuiltinModule('node:crypto').createHash('sha256').update(source).digest('hex').slice(0, 16);
}

export const RULES_VERSION: string = typeof __RULES_HASH__ === 'string' ? __RULES_HASH__ : fromSource();
