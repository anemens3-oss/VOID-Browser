const { _electron } = require('playwright-core');
const path = require('node:path');
const assert = require('node:assert/strict');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const app = await _electron.launch({executablePath:path.resolve('.tools/electron/electron.exe'),args:['.','--user-data-dir=' + path.resolve('.tools/layout06-' + Date.now())]});
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:7000});
    await page.locator('[data-act=welcome]').first().click();
    for (const mode of [true,false]) {
      await page.evaluate(zen => window.void.command('prefs',{zen}),mode);
      for (const [width,height] of [[800,600],[1000,700],[1260,810]]) {
        await app.evaluate(({BrowserWindow},size) => BrowserWindow.getAllWindows()[0].setSize(...size),[width,height]);
        await pause(180);
        const bounds = await page.evaluate(() => {
          const nav = document.querySelector('#nav');
          const parts = [...nav.children].filter(x => getComputedStyle(x).display !== 'none').map(x => ({name:x.tagName + ':' + (x.title || ''), left:x.getBoundingClientRect().left,right:x.getBoundingClientRect().right}));
          const rail = document.querySelector('#rail');
          const foot = rail.querySelector('.railFoot');
          return {width:innerWidth, doc:document.documentElement.scrollWidth, parts, rail:rail.getBoundingClientRect().width, foot:foot?.getBoundingClientRect().bottom || 0,height:innerHeight};
        });
        assert.ok(bounds.doc <= bounds.width, 'horizontal overflow');
        assert.ok(bounds.parts.every((x,i) => i===0 || x.left >= bounds.parts[i-1].right-1), 'nav overlap ' + JSON.stringify(bounds));
        assert.ok(bounds.parts.at(-1).right <= bounds.width+1, 'nav clipped');
        assert.ok(bounds.foot <= bounds.height+1, 'rail footer clipped');
        console.log(mode?'Zen':'Classic',width,height,'OK',bounds.parts.length);
        if (width===800) await page.screenshot({path:'release/Build-Logs/layout-' + (mode?'zen':'classic') + '-800.png'});
      }
    }
  } finally { await app.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
