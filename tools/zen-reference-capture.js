const { _electron } = require('playwright-core');
const path = require('node:path');
const fs = require('node:fs');
const { PNG } = require('pngjs');

const packaged = process.argv[2];
const out = path.resolve('release/Build-Logs/zen-reference', packaged ? 'packaged' : 'source');
const reference = 'E:\\VOID_ASSET_LIBRARY\\01_ZEN\\28_SCREENSHOTS\\zen_main_window.png';

async function main() {
  fs.mkdirSync(out, { recursive:true });
  const app = await _electron.launch({ executablePath:path.resolve(packaged || '.tools/electron/electron.exe'),
    args:[...(packaged ? [] : ['.']), '--user-data-dir=' + path.resolve('.tools/zen-reference-' + Date.now())] });
  try {
    const page = await app.firstWindow();
    await page.locator('#launch').waitFor({state:'detached',timeout:12000});
    if (await page.locator('#welcome').isVisible()) await page.locator('[data-act="welcome"]').first().click();
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setContentSize(1426,893));
    await page.evaluate(async () => {
      await window.void.command('prefs', {designProfile:'zen',theme:'dark',clock:false,date:false,links:false,recent:false,downloads:false,width:188});
      await window.void.command('noWall');
      await window.void.command('panel','');
    });
    await page.locator('body.profile-zen').waitFor();
    await page.waitForTimeout(500);
    const shot = path.join(out,'void-zen.png');
    await page.screenshot({path:shot});
    const ref = PNG.sync.read(fs.readFileSync(reference));
    const actual = PNG.sync.read(fs.readFileSync(shot));
    if (ref.width !== actual.width || ref.height !== actual.height)
      throw Error(`Unmatched dimensions ${ref.width}x${ref.height} and ${actual.width}x${actual.height}`);
    const overlay = new PNG({width:ref.width,height:ref.height});
    const diff = new PNG({width:ref.width,height:ref.height});
    let sum = 0;
    for (let i=0;i<ref.data.length;i+=4) {
      let d=0;
      for (let c=0;c<3;c++) {
        overlay.data[i+c] = Math.round((ref.data[i+c]+actual.data[i+c])/2);
        d += Math.abs(ref.data[i+c]-actual.data[i+c]);
      }
      overlay.data[i+3]=255;
      const intensity=Math.round(d/3);
      diff.data[i]=intensity; diff.data[i+1]=Math.round(intensity*.18); diff.data[i+2]=Math.round(intensity*.18); diff.data[i+3]=255;
      sum+=d;
    }
    fs.writeFileSync(path.join(out,'overlay.png'),PNG.sync.write(overlay));
    fs.writeFileSync(path.join(out,'pixel-diff.png'),PNG.sync.write(diff));
    const regionError = ([x0,y0,x1,y1]) => {
      let total=0;
      for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) {
        const i=(y*ref.width+x)*4;
        for (let c=0;c<3;c++) total+=Math.abs(ref.data[i+c]-actual.data[i+c]);
      }
      return +(total/((x1-x0)*(y1-y0)*3)).toFixed(2);
    };
    console.log(JSON.stringify({reference,shot,width:ref.width,height:ref.height,
      meanAbsoluteChannelError:+(sum/(ref.width*ref.height*3)).toFixed(2),
      regions:{sidebar:regionError([0,0,188,893]),header:regionError([188,0,1426,95]),home:regionError([350,150,1240,390])},
      note:'Color error only; content, brand, locale, transient popup and window chrome differ.'}));
    await page.locator('#rail .logo').click();
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.void.command('panel',''));
    await page.mouse.move(600,500);
    await page.evaluate(() => document.activeElement?.blur());
    await page.evaluate(() => window.void.command('prefs',{collapsed:true}));
    await page.locator('body.zenCompact').waitFor();
    await page.waitForTimeout(300);
    const hidden = await page.locator('#rail').evaluate(el => el.getBoundingClientRect().right);
    if (hidden > 12) throw Error('Compact rail did not retract: ' + hidden);
    await page.screenshot({path:path.join(out,'compact-hidden.png')});
    await page.mouse.move(2,100);
    await page.waitForTimeout(350);
    const shown = await page.locator('#rail').evaluate(el => el.getBoundingClientRect().left);
    if (shown < -2) throw Error('Compact rail did not reveal on edge hover: ' + shown);
    await page.screenshot({path:path.join(out,'compact-revealed.png')});
    await page.locator('#rail [data-act="collapse"]').click();
    await page.waitForFunction(() => !document.body.classList.contains('zenCompact'));
    console.log(JSON.stringify({compactHiddenRight:hidden,compactHoverLeft:shown,restored:true}));
  } finally { await app.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
