import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
const server=http.createServer((_,res)=>res.end("<!doctype html><title>QR test</title>"));
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
let app;
try {
  app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+path.resolve(".tools/overlay-test-"+Date.now())]});
  await app.firstWindow();let page;
  for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
  assert(page); await page.waitForFunction(()=>window.void);
  const cmd=(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v]);
  await cmd("welcome",{reason:"skipped"});await cmd("prefs",{launchSplash:false});await page.keyboard.press("Escape");
  const ids=["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"];
  const homeRect=()=>page.evaluate(()=>{
    const r=document.querySelector("#surface > .home").getBoundingClientRect();
    return [r.x,r.y,r.width,r.height].map(Math.round);
  });
  for(const id of ids){
    await cmd("prefs",{designProfile:id,clock:false,weather:false});
    await page.waitForFunction(x=>document.body.classList.contains("profile-"+x),id);
    await cmd("widgetUpdate",{enabled:{world:false,timer:false,stopwatch:false,calendar:false,notes:false}});
    await page.waitForTimeout(300);
    const before=await homeRect();
    await cmd("widgetUpdate",{enabled:{world:true,timer:true}});
    await page.locator(".wDock").waitFor();
    assert.deepEqual(await homeRect(),before,id+" home must not move");
    const dock=await page.locator(".wDock").evaluate(e=>({position:getComputedStyle(e).position,border:getComputedStyle(e.querySelector(".wItem")).borderTopWidth}));
    assert.equal(dock.position,"absolute");assert.equal(dock.border,"0px");
    if(id==="void"){
      const widths=await page.evaluate(()=>[document.querySelector(".voidSearch").getBoundingClientRect().width,document.querySelector(".voidHero").getBoundingClientRect().width]);
      assert(widths[0]<=661 && widths[0]<=widths[1],"VOID search remains within its 660px limit");
    }
    await cmd("go",url);
    await page.waitForFunction(async u=>(await window.void.command("state")).tabs.some(t=>t.url===u),url);
    await cmd("browserMenu",{x:100,y:10,width:30,height:30});
    let popup;
    for(let i=0;i<100&&!popup;i++){popup=app.windows().find(w=>w.url().endsWith("/popup.html"));if(!popup)await new Promise(r=>setTimeout(r,100));}
    assert(popup,id+" menu");
    await popup.locator('[data-op="qr"]:not([disabled])').click();
    await page.locator("#pageQrImage:not([hidden])").waitFor();
    await cmd("panel","");await cmd("home");
    console.log(id+" overlay and QR menu passed");
  }
}finally{
  if(app){const p=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);if(p.exitCode===null)p.kill();}
  await new Promise(r=>server.close(r));
}
