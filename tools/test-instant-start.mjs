import {_electron} from "playwright-core";import fs from "node:fs";import path from "node:path";import assert from "node:assert/strict";
for(const design of ["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"]){
const root=path.resolve(".tools/no-splash-"+design+"-"+Date.now());fs.mkdirSync(root,{recursive:true});
const trace=path.join(root,"startup.json");
fs.writeFileSync(path.join(root,"state.json"),JSON.stringify({welcomed:true,prefs:{launchSplash:true,restore:false,designProfile:design}}));
const app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),args:[...(process.env.VOID_PACKAGED?[]:["."]),"--user-data-dir="+root],env:{...process.env,VOID_STARTUP_TRACE:trace}});
try{
 await app.firstWindow();let page;
 for(let i=0;i<100&&!page;i++){page=app.windows().find(p=>p.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,50))}
 await page.waitForFunction(()=>window.void && document.querySelector("#address"));
 for(let i=0;i<100&&!fs.existsSync(trace);i++)await new Promise(r=>setTimeout(r,50));
 assert(fs.existsSync(trace),"Missing painted/show trace");
 const r=JSON.parse(fs.readFileSync(trace));assert(r.milestones.windowShownMs>=r.milestones.uiPaintedMs);
 assert.equal(await page.locator("#launch,#launchVideo").count(),0);
 assert.equal((await page.evaluate(()=>window.void.command("state"))).prefs.launchSplash,false);
 assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("/ui.html")).isVisible()));
 await page.locator("#address").fill("ready without splash");
 assert.equal(await page.locator("#address").inputValue(),"ready without splash");
 console.log(design,JSON.stringify(r.milestones));
}finally{const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc.exitCode===null)proc.kill()}
}
