import { smokeUpdate } from '../smoke-update.ts';
import { outDir, STEP_MS, browser, at, section, watch } from '../smoke-lib.ts';

await section('Update nach Deploy (Service Worker)', () => smokeUpdate(browser, outDir, watch, STEP_MS, at));
