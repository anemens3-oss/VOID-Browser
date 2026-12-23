import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9343');
try {
  const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#rail'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  const output = path.join(process.cwd(), '.tools', 'visual-captures');
  fs.mkdirSync(output, { recursive: true });
  const setPrefs = async prefs => {
    await page.evaluate(value => window.void.command('prefs', value), prefs);
    await page.waitForFunction(collapsed => document.body.classList.contains('compact') === collapsed, !!prefs.collapsed);
    await page.waitForTimeout(350);
  };
  await setPrefs({ designProfile: 'edge', verticalTabs: true, collapsed: false, glass: false });
  const read = () => page.evaluate(() => {
    const rect = id => { const r = document.getElementById(id).getBoundingClientRect(); return { left:r.left, top:r.top, width:r.width, height:r.height }; };
    return { classes: document.body.className, rail: rect('rail'), nav: rect('nav'), navChildren: document.querySelector('#nav').children.length, strip: rect('strip') };
  });
  const before = await read();
  await page.screenshot({ path: path.join(output, 'edge-before-collapse.png') });
  await page.locator('#rail [data-act="collapse"]').click();
  await page.waitForFunction(() => document.body.classList.contains('compact'));
  await page.waitForTimeout(350);
  const collapsed = await read();
  await page.screenshot({ path: path.join(output, 'edge-collapsed.png') });
  await page.locator('#rail [data-act="collapse"]').click();
  await page.waitForFunction(() => !document.body.classList.contains('compact'));
  await page.waitForTimeout(350);
  const expanded = await read();
  await page.screenshot({ path: path.join(output, 'edge-expanded.png') });
  assert.equal(collapsed.navChildren, 3, 'Collapsed Edge toolbar must keep side layout');
  assert.equal(collapsed.rail.width, 56, 'Collapsed Edge rail must be 56px');
  assert.equal(expanded.navChildren, 3, 'Expanded Edge toolbar must keep side layout');
  assert.equal(expanded.rail.width, before.rail.width, 'Expanded rail width must be restored');
  console.log(JSON.stringify({ before, collapsed, expanded }, null, 2));
} finally {
  await browser.close();
}
