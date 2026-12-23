import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9350');
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(item => item.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  page.on('pageerror', error => console.error('UI PAGE ERROR', error.message));
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  await page.setViewportSize({ width: 1296, height: 850 });
  await page.evaluate(async () => {
    const state = await window.void.command('state');
    for (const tab of state.tabs) if (tab.id !== state.activeId) await window.void.command('close', tab.id);
    await window.void.command('go', 'https://example.com');
    for (let index = 0; index < 4; index++) await window.void.command('new');
  });
  await page.waitForFunction(() => document.querySelectorAll('#strip .tabs .tab').length === 5);
  const output = path.join(process.cwd(), '.tools', 'visual-captures', 'stage1');
  fs.mkdirSync(output, { recursive: true });
  const profiles = ['chrome', 'firefox', 'edge', 'safari', 'opera', 'brave', 'vivaldi', 'opera-gx', 'arc', 'zen', 'void'];
  const results = [];
  for (const profile of profiles) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id, verticalTabs: ['arc', 'zen', 'void'].includes(id) }), profile);
    await page.waitForFunction(id => document.body.classList.contains(`profile-${id}`), profile);
    const metrics = await page.evaluate(() => {
      const strip = document.querySelector('#strip');
      const rail = document.querySelector('#rail');
      const visible = strip && getComputedStyle(strip).display !== 'none' ? strip : rail;
      const tabs = [...visible.querySelectorAll('.tabs .tab')];
      return {
        count: tabs.length,
        widths: tabs.map(tab => Math.round(tab.getBoundingClientRect().width)),
        active: tabs.find(tab => tab.classList.contains('active'))?.getBoundingClientRect().toJSON(),
        stripHeight: Math.round(visible.getBoundingClientRect().height),
        overflow: visible.querySelector('.tabs')?.scrollWidth > visible.querySelector('.tabs')?.clientWidth + 1,
      };
    });
    assert.equal(metrics.count, 5, `${profile}: expected five tabs`);
    results.push({ profile, ...metrics });
    await page.screenshot({ path: path.join(output, `${profile}-five-tabs.png`) });
  }
  await page.evaluate(() => window.void.command('prefs', { designProfile: 'chrome', verticalTabs: false, tabDoubleClickClose: true }));
  await page.waitForFunction(() => document.body.classList.contains('profile-chrome'));
  const before = await page.evaluate(() => window.void.command('state'));
  const first = page.locator('#strip .tabs .tab').first();
  const center = await first.locator('[data-act=select]').boundingBox();
  assert.ok(center, 'tab select button missing');
  const point = { x: center.x + Math.min(center.width / 2, 55), y: center.y + center.height / 2 };
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(120);
  await page.mouse.click(point.x, point.y);
  await page.waitForFunction(count => document.querySelectorAll('#strip .tabs .tab').length === count - 1, before.tabs.length);
  const afterClose = await page.evaluate(() => window.void.command('state'));
  assert.ok(!afterClose.tabs.some(tab => tab.id === before.tabs[0].id), 'double-click did not close the target tab');
  await page.evaluate(() => window.void.command('undo'));
  await page.reload();
  await page.waitForFunction(() => window.void && document.querySelector('#strip'));
  await page.waitForFunction(count => document.querySelectorAll('#strip .tabs .tab').length === count, before.tabs.length);
  const restored = await page.evaluate(() => window.void.command('state'));
  assert.equal(restored.tabs.length, before.tabs.length, 'closed tab did not restore');
  const moveIds = restored.tabs.slice(0, 2).map(tab => tab.id);
  await page.locator('#strip .tabs .tab').first().dragTo(page.locator('#strip .tabs .tab').nth(1));
  const reordered = await page.evaluate(() => window.void.command('state'));
  assert.equal(reordered.tabs[1].id, moveIds[0], 'drag did not reorder tabs');
  await page.evaluate(id => window.void.command('pin', id), moveIds[0]);
  const pinned = await page.evaluate(() => window.void.command('state'));
  assert.ok(pinned.tabs.find(tab => tab.id === moveIds[0]).pin, 'pin did not update tab state');
  const groupedIds = [moveIds[1], restored.tabs[2].id];
  for (const id of groupedIds) await page.evaluate(tabId => window.void.command('group', { id: tabId, name: 'Research' }), id);
  await page.evaluate(id => window.void.command('group', { id, name: 'Reading', color: '#81c784' }), groupedIds[0]);
  const grouped = await page.evaluate(() => window.void.command('state'));
  assert.ok(groupedIds.every(id => grouped.tabs.find(tab => tab.id === id)?.group === 'Reading'), 'group rename did not update all members');
  assert.ok(groupedIds.every(id => grouped.tabs.find(tab => tab.id === id)?.groupColor === '#81c784'), 'group color did not update all members');
  await page.evaluate(async id => { await window.void.command('select', id); await window.void.command('panel', 'group'); }, groupedIds[0]);
  await page.waitForFunction(() => !!document.querySelector('.groupPalette'));
  await page.locator('input[name="groupColor"][value="#ffb74d"]').check();
  await page.locator('[data-act="group"]').click();
  await page.waitForFunction(async id => (await window.void.command('state')).tabs.find(tab => tab.id === id)?.groupColor === '#ffb74d', groupedIds[0]);
  const blank = await page.evaluate(async () => { await window.void.command('new'); return (await window.void.command('state')).activeId; });
  await page.evaluate(id => window.void.command('close', id), blank);
  await page.evaluate(() => window.void.command('undo'));
  const blankRestored = await page.evaluate(() => window.void.command('state'));
  assert.ok(blankRestored.tabs.some(tab => tab.active && !tab.url), 'blank tab did not restore');
  console.log('Interaction checks: double-click close, restore page and blank tab, drag reorder, pin, group rename and color passed');
  await page.setViewportSize({ width: 790, height: 520 });
  const countNow = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  for (let count = countNow; count < 20; count++) await page.evaluate(() => window.void.command('new'));
  await page.waitForFunction(() => document.querySelectorAll('#strip .tabs .tab').length === 20);
  for (const profile of ['chrome', 'brave', 'opera']) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id, verticalTabs: false }), profile);
    await page.waitForFunction(id => document.body.classList.contains(`profile-${id}`), profile);
    const narrow = await page.evaluate(() => {
      const strip = document.querySelector('#strip');
      const tabs = strip.querySelector('.tabs');
      const add = strip.querySelector(':scope > button[data-act=new]');
      const a = tabs.getBoundingClientRect(), b = add.getBoundingClientRect();
      return { count: tabs.querySelectorAll('.tab').length, overflow: tabs.scrollWidth > tabs.clientWidth + 1, addVisible: b.width > 0 && b.left >= a.right - 1 && b.right <= window.innerWidth, minWidth: Math.min(...[...tabs.querySelectorAll('.tab:not([data-pin=true])')].map(tab => tab.getBoundingClientRect().width)) };
    });
    assert.equal(narrow.count, 20, `${profile}: narrow tab count`);
    assert.ok(narrow.overflow, `${profile}: 20 tabs should scroll`);
    assert.ok(narrow.addVisible, `${profile}: new-tab button overlaps the scroller`);
    assert.ok(narrow.minWidth >= 95, `${profile}: tabs collapsed to ${narrow.minWidth}px`);
    await page.screenshot({ path: path.join(output, `${profile}-narrow-20-tabs.png`) });
  }
  await page.evaluate(() => window.void.command('prefs', { designProfile: 'chrome', verticalTabs: false }));
  await page.locator('#strip > button[data-act=new]').click();
  await page.waitForFunction(async () => (await window.void.command('state')).tabs.length === 21);
  const activeNew = (await page.evaluate(() => window.void.command('state'))).activeId;
  await page.locator(`#strip .tab[data-tab="${activeNew}"] [data-act=close]`).click();
  await page.waitForFunction(async () => (await window.void.command('state')).tabs.length === 20);
  console.log('New-tab and close buttons passed at narrow width');
  const sourceId = (await page.evaluate(() => window.void.command('state'))).tabs.find(tab => tab.url)?.id;
  assert.ok(sourceId, 'tab context source missing');
  await page.locator(`#strip .tab[data-tab="${sourceId}"]`).click({ button: 'right' });
  let popup;
  for (let attempt = 0; attempt < 20 && !popup; attempt++) {
    popup = browser.contexts().flatMap(context => context.pages()).find(item => item.url().endsWith('/src/popup.html'));
    if (!popup) await page.waitForTimeout(100);
  }
  assert.ok(popup, 'tab context menu did not open');
  await popup.waitForFunction(() => document.getElementById('root')?.dataset.kind === 'context');
  await popup.locator('[data-op="tabDup"]').click();
  await page.waitForFunction(async () => (await window.void.command('state')).tabs.length === 21);
  console.log('Tab context menu duplicate action passed');
  console.log(JSON.stringify(results.map(({ profile, count, widths, stripHeight, overflow }) => ({ profile, count, minWidth: Math.min(...widths), maxWidth: Math.max(...widths), stripHeight, overflow }))));
} finally {
  await browser.close();
}
