import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9350');
try {
  const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#nav'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  const profiles = ['chrome', 'firefox', 'edge', 'safari', 'opera', 'brave', 'vivaldi', 'opera-gx', 'arc', 'zen', 'void'];
  const sizes = [[790, 520], [1280, 720], [1920, 1080], [2560, 1440]];
  const failures = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const profile of profiles) {
      await page.evaluate(id => window.void.command('prefs', { designProfile: id }), profile);
      await page.waitForFunction(id => document.body.classList.contains('profile-' + id), profile);
      const result = await page.evaluate(() => {
        const nav = document.getElementById('nav');
        const form = nav.querySelector('form');
        if (!form || getComputedStyle(nav).display === 'none') return { visible: false };
        const a = form.getBoundingClientRect();
        const overlaps = [...nav.querySelectorAll('button')].filter(button => !form.contains(button) && button.getClientRects().length).filter(button => {
          const b = button.getBoundingClientRect();
          return a.width > 0 && b.width > 0 && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        }).map(button => button.dataset.act || button.title || '?');
        const menu = nav.querySelector('[data-val="menu"]');
        const icon = menu?.querySelector('svg');
        let menuOffset = null;
        if (menu && icon && menu.getClientRects().length) {
          const m = menu.getBoundingClientRect(), i = icon.getBoundingClientRect();
          menuOffset = Math.max(Math.abs((m.left + m.right - i.left - i.right) / 2), Math.abs((m.top + m.bottom - i.top - i.bottom) / 2));
        }
        return { visible: true, formWidth: a.width, overlaps, menuOffset };
      });
      if (result.visible && (result.formWidth < 90 || result.overlaps.length || (result.menuOffset !== null && result.menuOffset > 2))) {
        failures.push({ profile, width, ...result });
      }
    }
  }
  console.log(JSON.stringify({ cases: profiles.length * sizes.length, failures }, null, 2));
  assert.equal(failures.length, 0, 'Toolbar overlap or icon misalignment detected');
} finally {
  await browser.close();
}
