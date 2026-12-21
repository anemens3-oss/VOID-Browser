import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright-core';

const endpoint = process.env.VOID_TEST_CDP || 'http://127.0.0.1:9337';
const server = http.createServer((_request, response) => {
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end('<!doctype html><title>History filter fixture</title><p>VOID test</p>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const fixtureUrl = `http://127.0.0.1:${server.address().port}/history-fixture`;
const browser = await chromium.connectOverCDP(endpoint);
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(item => item.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  await page.evaluate(() => window.void.command('prefs', { designProfile: 'brave', braveToolbarHidden: false }));
  await page.waitForSelector('body.profile-brave #nav');
  assert.notEqual(await page.locator('#nav').evaluate(element => getComputedStyle(element).display), 'none');
  await page.locator('#strip [data-act="toggleBraveToolbar"]').click();
  await page.waitForFunction(() => document.body.classList.contains('braveToolbarHidden'));
  assert.equal(await page.locator('#nav').evaluate(element => getComputedStyle(element).display), 'none');
  assert.equal((await page.evaluate(() => window.void.command('state'))).prefs.braveToolbarHidden, true);
  await page.locator('#strip [data-act="toggleBraveToolbar"]').click();
  await page.waitForFunction(() => !document.body.classList.contains('braveToolbarHidden'));
  assert.notEqual(await page.locator('#nav').evaluate(element => getComputedStyle(element).display), 'none');
  await page.evaluate(url => window.void.command('go', url), fixtureUrl);
  await page.waitForFunction(url => document.querySelector('#address')?.value === url, fixtureUrl);
  await page.evaluate(() => window.void.command('panel', 'history'));
  await page.waitForSelector('#historyFilter');
  assert.equal(await page.locator('#historyFilter').getAttribute('type'), 'search');
  await page.locator('#historyFilter').fill('history-fixture');
  assert.equal(await page.locator('[data-history-row]:not([hidden])').count(), 1);
  await page.locator('#historyFilter').fill('no-such-history-page');
  assert.equal(await page.locator('[data-history-row]:not([hidden])').count(), 0);
  assert.equal(await page.locator('#historyFilterEmpty').isVisible(), true);
  console.log('PASS: Brave toolbar hides/restores with saved preference; visited page filters in history');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
