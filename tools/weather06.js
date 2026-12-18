const { _electron } = require('playwright-core');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const app = await _electron.launch({executablePath:path.resolve('.tools/electron/electron.exe'),args:['.','--user-data-dir=' + path.resolve('.tools/weather06-' + Date.now())]});
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:7000});
    await page.locator('[data-act=welcome]').first().click();
    await page.evaluate(() => window.void.command('prefs',{weather:true,weatherCity:'Екатеринбург',weatherUnit:'C',clock24:false,date:false,widgetSize:'expanded',widgetOrder:'weather-first'}));
    await page.waitForSelector('#weather');
    const r = await page.evaluate(() => window.void.command('weather'));
    console.log('Weather',r);
    assert.ok(r.error || (Number.isFinite(r.temperature) && Number.isFinite(r.humidity)));
    await page.screenshot({path:'release/Build-Logs/weather06.png'});
    console.log('Widgets',await page.locator('.widgets').getAttribute('class'),await page.locator('#date').count(),await page.locator('#time').textContent());
  } finally { await app.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
