import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const endpoint = process.env.VOID_TEST_CDP || 'http://127.0.0.1:9344';
const browser = await chromium.connectOverCDP(endpoint);
try {
  const page = browser.contexts().flatMap(context => context.pages())
    .find(target => target.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => document.getElementById('appBg')?.style.backgroundImage.length > 1000);
  const result = await page.evaluate(async () => {
    const bg = document.getElementById('appBg');
    const wall = s.spaces[s.space].wall;
    if (!wall.startsWith('wall-')) throw Error('Use an isolated test profile with custom PNG wallpaper');
    const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    const direct = [], cached = [];
    for (let i = 0; i < 10; i++) {
      let start = performance.now();
      await Promise.all(Array.from({ length: 20 }, () => window.void.command('wallData')));
      direct.push(performance.now() - start);
      start = performance.now();
      await Promise.all(Array.from({ length: 20 }, () => wallpaperData(wall)));
      cached.push(performance.now() - start);
    }
    const before = bg.style.backgroundImage;
    const start = performance.now();
    for (let i = 0; i < 20; i++) render({ ...s }, false);
    return {
      wallBytes: Math.round((before.length - 7) * 3 / 4),
      imageCssCharacters: before.length,
      directMedianMs: median(direct),
      cachedMedianMs: median(cached),
      render20Ms: performance.now() - start,
      imageRetained: bg.style.backgroundImage === before,
      direct, cached,
    };
  });
  assert.ok(result.imageRetained, 'Wallpaper was lost after repeated renders');
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
