import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
const profile=path.resolve(".tools/tab-finish-test-"+Date.now());
let app;
async function launch() {
  app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+profile]});
  await app.firstWindow();let page;
  for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
  assert(page);
  await page.waitForFunction(()=>window.void);
  const cmd=(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v]);
  return {page,cmd};
}
async function close(){if(app){const p=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);if(p.exitCode===null)p.kill();app=null;}}
try {
  let {page,cmd}=await launch();
  await cmd("welcome",{reason:"skipped"});
  await cmd("prefs",{launchSplash:false});
  await page.keyboard.press("Escape");
  await cmd("new");await cmd("new");
  await cmd("widgetUpdate",{enabled:{timer:true}});
  for(const id of ["chrome","edge","void"]){
    await cmd("prefs",{designProfile:id});
    await page.waitForFunction(x=>document.body.classList.contains("profile-"+x),id);
    await page.waitForTimeout(500);
    const r=await page.evaluate(()=>{
      const tab=document.querySelector("#strip .tab.active"),nav=document.querySelector("#nav");
      const dock=document.querySelector(".wDock"),home=document.querySelector("#surface > .home");
      const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
      const color=e=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=getComputedStyle(e).backgroundColor;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].join(",");};
      return {tab:rect(tab),nav:rect(nav),dock:rect(dock),home:rect(home),tabColor:color(tab),navColor:color(nav),
        gap:getComputedStyle(document.querySelector("#strip .tabs")).gap};
    });
    assert(Math.abs(r.tab.bottom-r.nav.top)<=1,id+" tab must meet toolbar");
    assert.equal(r.tabColor,r.navColor,id+" shared surface");
    assert.equal(r.gap,"8px");
    assert(r.dock.bottom<=r.home.top,id+" widgets above home");
  }
  await cmd("prefs",{designProfile:"void",tabStyle:"floating",tabRadius:16,voidTabWidth:260,voidTabHeight:28});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector("#strip .tab.active")).borderTopLeftRadius==="16px");
  await page.evaluate(()=>toggleAiDrawer(true));
  await page.locator("#aiDrawer .aiEmpty").waitFor();
  assert.equal(await page.locator("#aiDrawer .aiEmpty p").evaluate(e=>getComputedStyle(e).marginBottom),"12px");
  await close();
  ({page,cmd}=await launch());
  const prefs=(await cmd("state")).prefs;
  assert.equal(prefs.tabStyle,"floating");assert.equal(prefs.voidTabWidth,260);
  assert.equal(prefs.voidTabHeight,28);assert.equal(prefs.tabRadius,16);
  console.log("Joined tabs, top widgets, VOID tab settings persistence and AI spacing passed");
}finally{await close();}
