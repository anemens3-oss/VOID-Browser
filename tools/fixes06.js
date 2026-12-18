const { _electron } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const icon = fs.readFileSync('src/void-symbol.png');
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.png') { res.writeHead(200, {'Content-Type':'image/png'}); res.end(icon); return; }
    res.writeHead(200, {'Content-Type':'text/html'});
    res.end('<!doctype html><title>VOID Favicon Test</title><link rel="icon" href="/favicon.png"><h1>Local page</h1>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const profile = path.resolve('.tools/fixes06-' + Date.now());
  const open = () => _electron.launch({ executablePath:path.resolve('.tools/electron/electron.exe'), args:['.', '--user-data-dir=' + profile] });
  let app;
  try {
    app = await open();
    let page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached', timeout:7000});
    await page.locator('[data-act=welcome]').first().click();
    await page.locator('[data-val=studio]').first().click();
    const palette = {};
    for (const style of ['Dark','Light','Monochrome','Graphite','Custom']) {
      await page.locator('[data-pref=style]').selectOption(style);
      await page.waitForFunction(value => document.body.classList.contains(value), style);
      palette[style] = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    }
    console.log('Palettes', palette);
    assert.equal(new Set(Object.values(palette)).size, 5);
    await page.locator('[data-pref=customBg]').fill('#123456');
    await page.locator('[data-pref=customBg]').dispatchEvent('change');
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(18, 52, 86)');
    await page.locator('.wrap [data-act=panel][data-val=""]').first().click();
    await page.locator('#address').fill('http://127.0.0.1:' + port + '/');
    await page.locator('#address').press('Enter');
    await page.waitForFunction(() => !!document.querySelector('.tab .favicon'), null, {timeout:8000});
    let state = await page.evaluate(() => window.void.command('state'));
    assert.ok(state.tabs.find(t => t.url.includes('127.0.0.1'))?.favicon?.startsWith('data:image/png;base64,'));
    console.log('Favicon active', state.tabs.find(t => t.url.includes('127.0.0.1')).favicon.length);
    await app.close(); app = null;
    await pause(500);
    app = await open(); page = await app.firstWindow();
    await page.waitForFunction(() => !!window.void?.command, null, {timeout:8000});
    await page.locator('#launch').waitFor({state:'detached',timeout:7000});
    state = await page.evaluate(() => window.void.command('state'));
    assert.ok(state.tabs.find(t => t.url.includes('127.0.0.1'))?.favicon?.startsWith('data:image/png;base64,'));
    console.log('Favicon restored', true);
  } finally { if (app) await app.close(); server.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
