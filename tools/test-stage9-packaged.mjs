import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";

const exe=process.argv[2], profile=process.argv[3];
if(!exe || !profile) throw Error("Installed executable and isolated profile required");
const server=http.createServer((_,res)=>{
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
  res.end("<!doctype html><title>VOID Stage 9 test</title><h1>Local navigation test</h1>");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
let app;
async function launch(){
  app=await _electron.launch({executablePath:path.resolve(exe),args:["--user-data-dir="+path.resolve(profile)],timeout:60000});
  await app.firstWindow();
  for(let i=0;i<100;i++){
    const page=app.windows().find(w=>w.url().endsWith("/ui.html"));
    if(page){
      await page.waitForFunction(()=>!!window.void);
      let visible=false;
      for(let j=0;j<100;j++){
        visible=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.webContents.getURL().endsWith('/ui.html')&&w.isVisible()));
        if(visible)break;
        await new Promise(r=>setTimeout(r,100));
      }
      assert(visible,"Packaged first-run window must show before the test skips onboarding");
      console.log("Packaged browser window visible before test interaction");
      return page;
    }
    await new Promise(r=>setTimeout(r,200));
  }
  throw Error("Browser UI not found");
}
async function close(){
  if(!app)return;
  const child=app.process();
  await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,5000))]);
  if(child.exitCode===null)child.kill();
  app=null;
}
try{
  let page=await launch();
  const command=(name,value)=>page.evaluate(([n,v])=>window.void.command(n,v),[name,value]);
  await command("welcome",{reason:"skipped"});
  await command("go",url);
  let state;
  for(let i=0;i<100;i++){
    state=await command("state");
    if(state.tabs.some(t=>t.url===url && t.title.includes("VOID Stage 9")))break;
    await new Promise(r=>setTimeout(r,200));
  }
  assert(state.tabs.some(t=>t.url===url && t.title.includes("VOID Stage 9")),"Local page did not load");
  await command("panel","qr");
  await page.waitForFunction(()=>{
    const img=document.querySelector("#pageQrImage");
    return img && !img.hidden && img.complete && img.naturalWidth>0;
  },null,{timeout:20000});
  await command("panel","qr");
  const count=state.tabs.length;
  await command("new");
  assert.equal((await command("state")).tabs.length,count+1);
  const ai=await command("aiStatus");
  assert(ai && Array.isArray(ai.providers),"AI status unavailable");
  await page.evaluate(()=>toggleAiDrawer(true));
  await page.locator("#aiInput").waitFor({state:"visible"});
  await page.evaluate(()=>toggleAiDrawer(false));
  await close();
  page=await launch();
  state=await command("state");
  assert(state.tabs.some(t=>t.url===url),"Tabs were not restored");
  console.log("Installed app: navigation, tabs, AI panel and restart persistence passed");
}finally{
  await close();
  await new Promise(r=>server.close(r));
}
