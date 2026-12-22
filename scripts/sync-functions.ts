// Kopiert die Spiellogik für die Edge Function nach supabase/functions/_shared (Deno bündelt nur diesen Ordner sicher).
// Nicht eingecheckt (.gitignore), wird vor jedem Deploy neu erzeugt: `npm run fn:deploy`.
import { copyFileSync, mkdirSync } from 'node:fs';
for (const f of ['core/chess.ts', 'core/ranked.ts', 'core/rankedFlow.ts', 'core/glicko.ts', 'lib/clock.ts', 'lib/protocol.ts', 'lib/modes.ts']) {
  mkdirSync(`supabase/functions/_shared/${f.split('/')[0]}`, { recursive: true });
  copyFileSync(`src/${f}`, `supabase/functions/_shared/${f}`);
}
console.log('supabase/functions/_shared aktualisiert');
