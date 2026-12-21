const {_electron}=require("playwright-core"),fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const out=path.resolve(process.env.VOID_QA_DIR ? path.join(process.env.VOID_QA_DIR,"tab-cycle-check") : "release/Build-Logs/tab-cycle"),tmp=fs.mkdtempSync(path.resolve(".tools/tabs-"));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const app=await _electron.launch({executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),args:process.argv[2]?[]:["."],env:{...process.env,PORTABLE_EXECUTABLE_DIR:tmp}});
 try {
  const ui=await app.firstWindow();
  ui.setDefaultTimeout(5000);
  ui.on("pageerror",e=>{console.error(e.message);process.exitCode=1});
  await ui.locator("#launch").waitFor({state:"detached",timeout:14000});
  const cmd=(key,v)=>ui.evaluate(([k,v])=>window.void.command(k,v),[key,v]);
  await cmd("welcome");
  await cmd("prefs",{designProfile:"chrome"});
  for(let i=0;i<3;i++)await cmd("new");
  const tabs=ui.locator(".tabs .tab:visible");
  const ids=async()=>tabs.evaluateAll(ns=>ns.map(n=>Number(n.dataset.tab)));
  await ui.waitForTimeout(500);
  const init=await ids();
  await tabs.nth(0).dragTo(tabs.nth(2));
  await ui.waitForTimeout(350);
  assert.equal((await ids())[2],init[0],"drag reorder");
  await tabs.nth(1).locator("[data-act=select]").click();
  assert.equal((await cmd("state")).activeId,(await ids())[1]);
  await cmd("group",{id:init[0],name:"Проверка"});
  await ui.locator(".tabs .group").first().waitFor();
  await ui.locator(".tabs .group").first().click();
  await ui.waitForTimeout(200);
  assert.equal((await ids()).length,3);
  await ui.locator(".tabs .group").first().click();
  await ui.waitForTimeout(200);
  assert.equal((await ids()).length,4);
  await tabs.first().click({button:"right"});
  await ui.waitForTimeout(500);
  const popup=app.windows().find(w=>w.url().includes("popup"));
  assert(popup,"context popup");
  await popup.getByText("Закрыть вкладку",{exact:true}).first().waitFor();
  await popup.screenshot({path:path.join(out,"context.png")});
  await popup.keyboard.press("Escape").catch(()=>{});
  await ui.bringToFront();
  for(let i=0;i<24;i++)await cmd("new");
  await ui.waitForTimeout(600);
  for(const id of Object.keys(require("../src/design-profiles/profiles").designProfiles)){
   await cmd("prefs",{designProfile:id});
   await ui.waitForTimeout(420);
   const active=ui.locator(".tabs .tab.active:visible").first();
   const visible=await active.evaluate(n=>{
    const a=n.getBoundingClientRect(),b=n.closest(".tabs").getBoundingClientRect();
    return a.top>=b.top-1&&a.bottom<=b.bottom+1&&a.left>=b.left-1&&a.right<=b.right+1;
   });
   if(!visible){console.error(id,"active clipped");process.exitCode=1}
   await ui.screenshot({path:path.join(out,id+".jpg")});
  }
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("ui.html")).setFullScreen(true));
  await ui.waitForTimeout(600);
  await ui.screenshot({path:path.join(out,"full.jpg")});
  assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isFullScreen())));
  await cmd("close",(await cmd("state")).activeId);
  assert.equal((await cmd("state")).tabs.length,27);
  console.log("drag, switch, group, context, 28 tabs, fullscreen and close exercised");
 }finally{await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
