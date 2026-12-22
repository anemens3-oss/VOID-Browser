import { _electron } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const root = path.resolve(process.env.VOID_BENCH_ROOT || '.');
const output = process.env.VOID_BENCH_OUTPUT || '.tools/stage2-metrics.json';
const profile = path.resolve('.tools/stage2-test-' + Date.now());
let ads = 0;
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/ad-test.js')) { ads++; res.writeHead(200, {'Content-Type':'text/javascript'}); return res.end('window.adLoaded=true'); }
  res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
  res.end('<!doctype html><title>Stage 2 fixture</title><div class="adsbygoogle">Ad</div><script src="/ad-test.js?'+Date.now()+'"></script><main>Test</main>');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port;
let app;
const result = { platform: process.platform, version: process.version, samples: {} };
try {
  const start = performance.now();
  app = await _electron.launch({ executablePath: path.resolve(process.env.VOID_ELECTRON || '.tools/electron/electron.exe'),
    args: [root, '--user-data-dir=' + profile] });
  console.log('Electron launched');
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.void, null, {timeout:30000});
  console.log('UI ready');
  await page.evaluate(() => window.void.command('welcome', {reason:'skipped'}));
  await page.waitForFunction(() => document.querySelector('#address'));
  result.startupMs = Math.round(performance.now() - start);
  const command = (name, value) => page.evaluate(([n,v]) => window.void.command(n,v), [name,value]);
  const sample = async name => {
    await app.evaluate(({app}) => app.getAppMetrics());
    await new Promise(r => setTimeout(r, 1500));
    result.samples[name] = await app.evaluate(({app}) => {
      const m = app.getAppMetrics();
      return {processes:m.length, workingSetMiB:Math.round(m.reduce((n,x)=>n+x.memory.workingSetSize,0)/1024),
        cpuPercent:+m.reduce((n,x)=>n+x.cpu.percentCPUUsage,0).toFixed(2)};
    });
  };
  await sample('startup');
  console.log('Startup sampled');
  if (!process.env.VOID_BENCH_BASELINE) await command('adblockAddRule', '/ad-test.js');
  await command('new');
  await command('go', url + '/one');
  await page.waitForFunction(async () => { const s=await window.void.command('state'); return s.tabs.some(t=>t.title==='Stage 2 fixture'&&!t.loading); });
  console.log('Fixture loaded');
  await new Promise(r=>setTimeout(r,700));
  if (!process.env.VOID_BENCH_BASELINE) {
    assert.equal(ads, 0, 'network ad request should be blocked');
    await command('adblockToggleSite', url);
    await command('go', url + '/two');
    await new Promise(r=>setTimeout(r,1200));
    assert.ok(ads > 0, 'site exception should allow request');
    await command('adblockToggleSite', url);
    for (const [level, gameMode] of [['standard',false],['aggressive',true],['maximum',false]]) {
      await command('prefs', {adblockLevel:level, gameMode});
      const s=await command('state');
      assert.equal(s.prefs.adblockLevel,level);
      assert.equal(s.prefs.gameMode,gameMode);
    }
  }
  for (let i=0;i<4;i++) { await command('new'); await command('go',url+'/tab'+i); }
  await new Promise(r=>setTimeout(r,1500));
  await sample('fiveTabs');
  await new Promise(r=>setTimeout(r,5000));
  await sample('idle');
  if (process.env.VOID_BENCH_YOUTUBE) {
    await command('new'); await command('go','https://www.youtube.com/watch?v=aqz-KE-bpKQ');
    await new Promise(r=>setTimeout(r,15000));
    result.youtube = await app.evaluate(async ({webContents}) => Promise.all(webContents.getAllWebContents()
      .filter(w=>w.getURL().includes('youtube.com')).map(async w=>({url:w.getURL(),loading:w.isLoading(),
        video:await w.executeJavaScript("(()=>{const v=document.querySelector('video');return v?{paused:v.paused,currentTime:v.currentTime,readyState:v.readyState}:null})()").catch(()=>null)}))));
    await sample('youtubeAttempt');
  }
  if (process.env.VOID_BENCH_LONG_MS) {
    await new Promise(r=>setTimeout(r,Number(process.env.VOID_BENCH_LONG_MS)));
    await sample('longIdle');
  }
  if (!process.env.VOID_BENCH_BASELINE) {
    const cosmetic = await app.evaluate(async ({webContents}, base) => {
      const w = webContents.getAllWebContents().find(w => w.getURL().startsWith(base));
      return w?.executeJavaScript("getComputedStyle(document.querySelector('.adsbygoogle')).display");
    }, url);
    assert.equal(cosmetic, 'none', 'cosmetic filtering should hide the fixture');
    await command('go', url + '/history-one');
    await new Promise(r=>setTimeout(r,700));
    await command('go', url + '/history-two');
    await new Promise(r=>setTimeout(r,700));
    const id = (await command('state')).activeId;
    await command('new');
    const slept = await command('autoSleepNow');
    assert.ok(slept.slept > 0);
    assert.equal((await command('state')).tabs.find(t=>t.id===id).sleeping, true);
    await command('select', id);
    await page.waitForFunction(async () => (await window.void.command('state')).back, null, {timeout:15000});
    console.log('Cosmetic filtering and sleeping tab history restoration passed');
  }
  await fs.writeFile(output, JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
} finally {
  if (app) await app.close().catch(()=>{});
  await new Promise(r=>server.close(r));
}
