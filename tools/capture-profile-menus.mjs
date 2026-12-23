import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const profiles = process.argv.slice(2);
if (profiles.length !== 1) throw new Error('Pass exactly one profile ID per capture');
const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9338');
try {
  const pages = () => browser.contexts().flatMap(context => context.pages());
  const page = pages().find(item => item.url().endsWith('/src/ui.html'));
  if (!page) throw new Error('VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.waitForFunction(() => !document.querySelector('#launch') || document.querySelector('#launch').hidden);
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  const output = path.join(process.cwd(), '.tools', 'visual-captures');
  fs.mkdirSync(output, { recursive: true });
  for (const profile of profiles) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id, glass: false }), profile);
    await page.waitForFunction(id => document.body.classList.contains('profile-' + id), profile);
    const menuButton = page.locator('[data-act="panel"][data-val="menu"]').last();
    await menuButton.click();
    let target;
    for (let attempt = 0; attempt < 20 && !target; attempt++) {
      target = pages().find(item => item.url().endsWith('/src/popup.html'));
      if (!target) await page.waitForTimeout(100);
    }
    if (!target) throw new Error(`Menu popup did not open for ${profile}`);
    await target.locator('#root[data-kind="menu"]').waitFor();
    const file = path.join(output, `${profile}-menu.png`);
    const cdp = await target.context().newCDPSession(target);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    await cdp.detach();
    console.log(file);
    await target.evaluate(() => window.voidPopup.close());
  }
} finally {
  await browser.close();
}
