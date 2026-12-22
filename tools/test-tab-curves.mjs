import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import { PNG } from "pngjs";
let app;
try {
  app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+path.resolve(".tools/curves-"+Date.now())]});
  await app.firstWindow();let page;
  for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
  assert(page);await page.waitForFunction(()=>window.void);
  const cmd=(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v]);
  await cmd("welcome",{reason:"skipped"});await cmd("prefs",{launchSplash:false});await page.keyboard.press("Escape");
  await cmd("new");await cmd("new");
  for(const id of ["chrome","edge","void"]){
    await cmd("prefs",{designProfile:id});await page.waitForFunction(x=>document.body.classList.contains("profile-"+x),id);
    await page.evaluate(()=>document.querySelector("#strip .tab.active").scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"}));
    await page.waitForTimeout(300);
    const r=await page.evaluate(()=>{
      const tab=document.querySelector("#strip .tab.active"),nav=document.querySelector("#nav");
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,bottom:r.bottom,top:r.top,width:r.width};};
      const curves=["::before","::after"].map(p=>getComputedStyle(tab,p).clipPath);
      const pseudo=getComputedStyle(tab,"::before");
      const details=[pseudo.display,pseudo.position,pseudo.left,pseudo.bottom,pseudo.width,pseudo.height,pseudo.backgroundColor];
      return {tab:rect(tab),nav:rect(nav),curves,details,search:document.querySelector(".voidSearch")?.getBoundingClientRect().width};
    });
    assert(Math.abs(r.tab.bottom-r.nav.top)<=1,id+" tab joins toolbar");
    assert(r.curves.every(c=>c.startsWith("path(")),id+" has curved joins");
    if(id==="void")assert(r.search<=660,id+" search maximum width");
    const screenshot=await page.screenshot({path:".tools/curves-"+id+".png"});
    const png=PNG.sync.read(screenshot);
    const pixel=(x,y)=>[...png.data.subarray((Math.round(y)*png.width+Math.round(x))*4,(Math.round(y)*png.width+Math.round(x))*4+3)];
    const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
    const surface=pixel(r.tab.left+30,r.tab.bottom-2);
    const outside=pixel(r.tab.left-24,r.tab.bottom-2);
    for(const x of [r.tab.left-2,r.tab.left+r.tab.width+2]){
      const curve=pixel(x,r.tab.bottom-2);
      assert(distance(curve,surface)<18,
        id+" lower curve must match the tab surface: "+JSON.stringify({curve,surface,outside}));
    }
    console.log(id,JSON.stringify(r));
  }
}finally{if(app){const p=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);if(p.exitCode===null)p.kill();}}
