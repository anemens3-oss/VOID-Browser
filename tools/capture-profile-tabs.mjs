import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const profiles = process.argv.slice(2);
if (!profiles.length) throw new Error('Pass profile IDs to capture');
const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9338');
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(item => item.url().endsWith('/src/ui.html'));
  if (!page) throw new Error('VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.waitForFunction(() => !document.querySelector('#launch') || document.querySelector('#launch').hidden, null, { timeout: 10000 });
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  const state = await page.evaluate(() => window.void.command('state'));
  for (let index = state.tabs.length; index < 5; index++) await page.evaluate(() => window.void.command('new'));
  const output = path.join(process.cwd(), '.tools', 'visual-captures');
  fs.mkdirSync(output, { recursive: true });
  for (const profile of profiles) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id, glass: false }), profile);
    await page.waitForFunction(id => document.body.classList.contains('profile-' + id), profile);
    await page.waitForTimeout(150);
    if (profile === 'safari') {
      const geometry = await page.evaluate(() => ({
        center: (() => { const r = document.querySelector('#nav form').getBoundingClientRect(); return r.left + r.width / 2; })(),
        viewport: innerWidth,
        tabs: [...document.querySelectorAll('#strip .tabs .tab')].map(tab => tab.getBoundingClientRect().width),
      }));
      assert.ok(Math.abs(geometry.center - geometry.viewport / 2) <= 3, 'Safari address field is off-center');
      assert.ok(geometry.tabs.length >= 5 && geometry.tabs.every(width => width >= 150), 'Safari tabs are compressed');
    }
    const file = path.join(output, `${profile}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
}
