const { _electron } = require('playwright-core');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const seen = [];
  const server = http.createServer((req,res) => {
    seen.push({url:req.url,cookie:req.headers.cookie || ''});
    if (req.url === '/set') res.setHeader('Set-Cookie','void_test=normal; Path=/; SameSite=Lax');
    res.setHeader('Content-Type','text/html'); res.end('<title>Local privacy test</title>OK');
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const app = await _electron.launch({executablePath:path.resolve('.tools/electron/electron.exe'),args:['.','--user-data-dir=' + path.resolve('.tools/private06-' + Date.now())]});
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:7000});
    await page.locator('[data-act=welcome]').first().click();
    const command = (name,value) => page.evaluate(([n,v]) => window.void.command(n,v),[name,value]);
    await command('go',base+'/set');
    await page.waitForFunction(() => document.querySelector('.tab')?.textContent?.includes('Local privacy test'));
    await command('go',base+'/normal-check');
    await pause(450);
    await command('private');
    await command('go',base+'/private-check');
    await pause(500);
    let state = await command('state');
    assert.ok(state.tabs.find(t => t.id===state.activeId).private);
    await command('close',state.activeId);
    await command('private');
    await command('go',base+'/new-private-check');
    await pause(500);
    assert.ok(seen.find(x => x.url==='/normal-check')?.cookie.includes('void_test=normal'));
    assert.equal(seen.find(x => x.url==='/private-check')?.cookie,'');
    assert.equal(seen.find(x => x.url==='/new-private-check')?.cookie,'');
    console.log('Private cookie separation and session reset OK',seen);
  } finally { await app.close(); server.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
