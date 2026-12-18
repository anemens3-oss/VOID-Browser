const { _electron } = require('playwright-core');
const path = require('node:path');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const app = await _electron.launch({executablePath:path.resolve('.tools/electron/electron.exe'),args:['.','--user-data-dir=' + path.resolve('.tools/favicon-real06-' + Date.now())]});
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:7000});
    await page.locator('[data-act=welcome]').first().click();
    for (const [site,url] of Object.entries({Google:'https://www.google.com',YouTube:'https://www.youtube.com',GitHub:'https://github.com',Reddit:'https://www.reddit.com',Wikipedia:'https://www.wikipedia.org',Gmail:'https://mail.google.com'})) {
      await page.evaluate(url => window.void.command('go',url),url);
      let state;
      for (let i=0;i<12;i++) {
        await pause(500);
        state = await page.evaluate(() => window.void.command('state'));
        const tab=state.tabs.find(x=>x.id===state.activeId);
        if (tab.favicon || tab.error) break;
      }
      const tab=state.tabs.find(x=>x.id===state.activeId);
      console.log(site,JSON.stringify({url:tab.url,icon:!!tab.favicon,error:tab.error||''}));
    }
  } finally { await app.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
