import { smokeRoom } from '../smoke-wait.ts';
import { base, at, ok, section, known, watch } from '../smoke-lib.ts';

await section('Wartezustände im Raum', () => smokeRoom(base, known, watch, at));
ok('Leerer Raum erklärt sich mit Bot-Ausweg, dritte Person liest „Raum ist voll“ und schaut zu');
