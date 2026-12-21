import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9340');
try {
  const pages = () => browser.contexts().flatMap(context => context.pages());
  const page = pages().find(item => item.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  for (const popup of pages().filter(item => item.url().endsWith('/src/popup.html'))) {
    await popup.evaluate(() => window.voidPopup.close());
  }
  await page.waitForTimeout(400);
  for (const profile of ['chrome', 'edge']) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id, glass: false }), profile);
    await page.waitForFunction(id => document.body.classList.contains('profile-' + id), profile);
    await page.locator('[data-act="panel"][data-val="menu"]').last().click();
    let popup;
    for (let attempt = 0; attempt < 20 && !popup; attempt++) {
      popup = pages().find(item => item.url().endsWith('/src/popup.html'));
      if (!popup) await page.waitForTimeout(100);
    }
    assert.ok(popup, `${profile}: popup not found`);
    await popup.waitForFunction(() => document.getElementById('root')?.dataset.kind === 'menu');
    if (profile === 'chrome') {
      await popup.locator('[data-op="sub"][data-val="tools"]').evaluate(el => el.click());
      assert.equal(await popup.locator('[data-op="panel"][data-val="import"]').count(), 1);
      await popup.locator('[data-op="sub"][data-val="back"]').evaluate(el => el.click());
      await popup.locator('[data-op="sub"][data-val="help"]').evaluate(el => el.click());
      assert.equal(await popup.locator('[data-op="checkUpdates"]').count(), 1);
      await popup.evaluate(() => window.voidPopup.close());
    } else {
      const labels = await popup.locator('#root[data-kind="menu"] > .p-item .p-label').allTextContents();
      assert.deepEqual(labels.slice(0, 3), ['Новая вкладка', 'Новое окно', 'Новое окно InPrivate']);
      await popup.locator('[data-op="sub"][data-val="tools"]').evaluate(el => el.click());
      assert.equal(await popup.locator('[data-op="panel"][data-val="import"]').count(), 1);
      await popup.evaluate(() => window.voidPopup.close());
    }
    await page.waitForTimeout(450);
    console.log(`${profile}: menu actions verified`);
  }
} finally {
  await browser.close();
}
