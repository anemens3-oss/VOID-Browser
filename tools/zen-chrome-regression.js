const { _electron } = require('playwright-core');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

async function run() {
  const packaged = process.argv.slice(2).find(arg => arg.toLowerCase().endsWith('.exe'));
  const server = http.createServer((_,response) => {response.writeHead(200,{'content-type':'text/html'});response.end('<!doctype html><title>Chrome test</title><body style="background:white">test</body>');});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const app = await _electron.launch({executablePath:path.resolve(packaged || '.tools/electron/electron.exe'),
    args:[...(packaged ? [] : ['.']),'--user-data-dir=' + path.resolve('.tools/zen-chrome-' + Date.now())]});
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:12000});
    if (await page.locator('#welcome').isVisible()) await page.locator('[data-act="welcome"]').first().click();
    await app.evaluate(({Menu}) => {
      const original = Menu.prototype.popup;
      Menu.prototype.popup = function(options) {
        globalThis.__lastPopup = {x:options.x,y:options.y};
        return original.call(this,options);
      };
    });
    await page.evaluate(() => window.void.command('prefs',{designProfile:'zen'}));
    await page.locator('body.profile-zen').waitFor();
    await page.locator('#rail .logo').click();
    await page.waitForFunction(() => window.void.command('state').then(s => s.prefs.designProfile === 'zen'));
    const menu = await app.evaluate(() => globalThis.__lastPopup);
    if (!menu || menu.x > 100 || menu.y > 55) throw Error('Zen menu opened away from its button: ' + JSON.stringify(menu));
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.void.command('prefs',{designProfile:'chrome'}));
    await page.locator('body.profile-chrome').waitFor();
    await page.locator('#nav [data-val="menu"]').click();
    const chromeMenu = await app.evaluate(() => globalThis.__lastPopup);
    if (!chromeMenu || chromeMenu.x < 900 || chromeMenu.y > 120) throw Error('Top toolbar menu is misplaced: ' + JSON.stringify(chromeMenu));
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.void.command('prefs',{designProfile:'zen'}));
    await page.locator('body.profile-zen').waitFor();
    await page.evaluate(target => window.void.command('go',target),url);
    await page.waitForTimeout(500);
    const isWeb = await page.evaluate(() => document.body.classList.contains('zenWeb'));
    if (!isWeb) throw Error('Zen web content class missing');
    const surface = await page.locator('#surface').boundingBox();
    const view = await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()
      .find(w => w.webContents.getURL().endsWith('ui.html')).contentView.children[0]?.getBounds());
    if (!view || Math.abs(surface.y - 32) > 2 || view.y !== 32) throw Error('Window chrome overlaps web content: ' + JSON.stringify({surface,view}));
    const dir = path.resolve('release/Build-Logs/zen-chrome'); fs.mkdirSync(dir,{recursive:true});
    await page.screenshot({path:path.join(dir,packaged ? 'web-packaged.png' : 'web.png')});
    console.log(JSON.stringify({zenMenu:menu,chromeMenu,webSurfaceY:surface.y,webViewY:view.y}));
  } finally { await app.close(); await new Promise(resolve => server.close(resolve)); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
