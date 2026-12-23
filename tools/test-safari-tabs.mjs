import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9350');
try {
  const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  await page.evaluate(() => window.void.command('prefs', { designProfile: 'safari', verticalTabs: false }));
  await page.waitForFunction(() => document.body.classList.contains('profile-safari'));
  await page.evaluate(async () => {
    const state = await window.void.command('state');
    for (const tab of state.tabs) if (tab.id !== state.activeId) await window.void.command('close', tab.id);
  });
  await page.waitForFunction(() => document.querySelectorAll('#strip .tabs .tab').length === 1);
  const output = path.join(process.cwd(), '.tools', 'visual-captures');
  fs.mkdirSync(output, { recursive: true });
  const checkpoints = new Set([1, 2, 5, 10, 20]);
  const results = [];
  for (let count = 1; count <= 20; count++) {
    if (count > 1) await page.evaluate(() => window.void.command('new'));
    if (!checkpoints.has(count)) continue;
    await page.waitForFunction(n => document.querySelectorAll('#strip .tabs .tab').length === n, count);
    const layout = await page.evaluate(() => {
      const tabs = [...document.querySelectorAll('#strip .tabs .tab')];
      const list = document.querySelector('#strip .tabs');
      return {
        count: tabs.length,
        widths: tabs.map(el => Math.round(el.getBoundingClientRect().width)),
        closeRight: tabs.every(el => {
          const tab = el.getBoundingClientRect(), close = el.querySelector('button:last-child').getBoundingClientRect();
          return close.left >= tab.left + 100 && close.right <= tab.right + 1 && Math.abs(close.top + close.height / 2 - (tab.top + tab.height / 2)) <= 2;
        }),
        overflow: list.scrollWidth > list.clientWidth + 1,
      };
    });
    assert.ok(layout.widths.every(width => width >= 156 && width <= 209), `${count} tabs: invalid width ${layout.widths}`);
    assert.ok(layout.closeRight, `${count} tabs: close button misplaced`);
    if (count === 20) assert.ok(layout.overflow, '20 tabs should scroll horizontally');
    results.push(layout);
    if (count === 1 || count === 5 || count === 20) await page.screenshot({ path: path.join(output, `safari-${count}-tabs.png`) });
  }
  const activeBefore = (await page.evaluate(() => window.void.command('state'))).activeId;
  await page.locator('#strip .tabs .tab').first().locator('button:last-child').click();
  await page.waitForFunction(() => document.querySelectorAll('#strip .tabs .tab').length === 19);
  const activeAfter = (await page.evaluate(() => window.void.command('state'))).activeId;
  assert.equal(activeAfter, activeBefore, 'Closing a background tab activated another tab');
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
