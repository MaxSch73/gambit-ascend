import assert from 'node:assert/strict';
import { t } from '../../src/lib/i18n.ts';
import { STEP_MS, at, browser, ok, section, watch } from '../smoke-lib.ts';
import { SUPABASE, USER, returning, withOnlineBuild } from '../smoke-online.ts';

// Konto-Fenster am Handy: Registrieren und Umbenennen zeigen die Namensregel vorher und schicken ungültige Namen nicht ab.
// Der angemeldete Spieler hat einen älteren Namen, der die Regel nicht erfüllt.
const OLD_NAME = 'Jörg Alt';
await section('Konto', () => withOnlineBuild(async (base) => {
  const tr = t('de');
  const open = async (signedIn: boolean) => {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    ctx.setDefaultTimeout(STEP_MS);
    await returning(ctx, signedIn);
    const sent: string[] = [];
    await ctx.route(SUPABASE + '/**', (route) => {
      const req = route.request(), url = req.url();
      if (url.includes('/auth/v1/signup')) {
        sent.push(req.postDataJSON().data.name);
        return route.fulfill({ json: { ...USER, identities: [] } });
      }
      if (url.includes('/rest/v1/profiles') && req.method() === 'PATCH') {
        const { name } = req.postDataJSON();
        sent.push(name);
        return name === 'SysAdmin' ? route.fulfill({ status: 400, json: { code: '23514', message: 'name gesperrt' } }) : route.fulfill({ status: 204 });
      }
      if (url.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: USER.id, name: OLD_NAME, rating: 1200, rd: 350, games: 0, wins: 0, draws: 0, losses: 0 } });
      return route.fulfill({ json: null });
    });
    const page = watch(await ctx.newPage(), signedIn ? 'konto' : 'registrieren');
    await page.goto(base);
    await page.locator('header.top').getByRole('button', { name: signedIn ? '1200?' : tr.accSignIn }).click();
    return { ctx, page, sent, dialog: page.getByRole('dialog') };
  };

  at('Registrieren');
  {
    const { ctx, page, sent, dialog } = await open(false);
    await dialog.getByRole('tab', { name: tr.accSignUp }).click();
    await dialog.getByText(tr.accNameHintPaused).or(dialog.getByText(tr.accNameHint)).waitFor();
    await dialog.getByLabel(tr.yourName).fill('Max Muster');
    await dialog.getByLabel(tr.accEmail).fill('neu@example.com');
    await dialog.getByLabel(tr.accPassword, { exact: true }).fill('geheim123');
    await dialog.getByRole('button', { name: tr.accCreate }).click();
    await dialog.getByText(tr.accErrName).waitFor();
    assert.deepEqual(sent, [], 'ungültiger Name abgeschickt');
    await dialog.getByLabel(tr.yourName).fill('Max_Muster');
    await dialog.getByRole('button', { name: tr.accCreate }).click();
    await dialog.getByText(tr.accMailTitle).waitFor();
    assert.deepEqual(sent, ['Max_Muster']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seite breiter als das Fenster');
    await ctx.close();
  }

  at('Umbenennen');
  {
    const { ctx, page, sent, dialog } = await open(true);
    const name = dialog.getByLabel(tr.yourName), save = dialog.getByRole('button', { name: tr.accRename });
    await dialog.getByText(tr.accNameHintPaused).or(dialog.getByText(tr.accNameHint)).waitFor();
    assert.equal(await name.inputValue(), OLD_NAME);
    await name.fill('Max Muster');
    await save.click();
    await dialog.getByText(tr.accErrName).waitFor();
    assert.deepEqual(sent, [], 'ungültiger Name abgeschickt');
    await name.fill('SysAdmin');
    await save.click();
    await dialog.getByText(tr.accNameBlocked).waitFor();
    await name.fill('Joerg');
    await save.click();
    await dialog.getByText(tr.accSaved).waitFor();
    assert.deepEqual(sent, ['SysAdmin', 'Joerg']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seite breiter als das Fenster');
    await ctx.close();
  }
}));
ok('Konto: Registrieren und Umbenennen prüfen den Namen vor dem Absenden, gesperrte Namen werden erklärt');
