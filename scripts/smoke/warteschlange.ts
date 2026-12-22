import { smokeQueue } from '../smoke-wait.ts';
import { STEP_MS, browser, at, ok, section, watch } from '../smoke-lib.ts';

await section('Warteschlange am Handy', () => smokeQueue(browser, watch, STEP_MS, at));
ok('Warteschlange: Fehler, Suchstatus und Ausweg nach 30 s bei 375×740 sichtbar; Kontopanel mit langem Namen heil');
