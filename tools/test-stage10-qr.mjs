import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import fs from "node:fs/promises";

const server=http.createServer((req,res)=>{
  res.writeHead(200,{"Content-Type":"text/html"});
  res.end("<!doctype html><title>QR test "+req.url+"</title>");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let app;
try{
  app=await _electron.launch({
    executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+path.resolve(".tools/stage10-profile-"+Date.now())]
  });
  await app.firstWindow();
  let page;
  for(let i=0;i<100&&!page;i++){
    page=app.windows().find(w=>w.url().endsWith("/ui.html"));
    if(!page)await new Promise(r=>setTimeout(r,200));
  }
  assert(page);
  const command=(name,value)=>page.evaluate(([n,v])=>window.void.command(n,v),[name,value]);
  await command("welcome",{reason:"skipped"});
  async function navigate(url){
    await command("go",url);
    await page.waitForFunction(u=>document.querySelector("#address")?.value===u,url,{timeout:20000});
  }
  async function image(){
    await page.waitForFunction(()=>{const i=document.querySelector("#pageQrImage");return i&&!i.hidden&&i.complete&&i.naturalWidth>0;},null,{timeout:20000});
    return page.locator("#pageQrImage").getAttribute("src");
  }
  await navigate(base+"/first");
  // The popup opens the panel directly, without running the toolbar action.
  await command("panel","qr");
  const first=await image();
  assert(first.startsWith("data:image/png;base64,"));
  await fs.writeFile(".tools/stage10-qr.png",Buffer.from(first.split(",")[1],"base64"));
  await page.locator('[data-act="qrZoom"]').click();
  await page.locator("#pageQrDialog[open]").waitFor();
  await page.locator('[data-act="qrClose"]').click();
  await page.locator('[data-act="qrCopy"]').click();
  assert.equal(await app.evaluate(({clipboard})=>clipboard.readText()),base+"/first");
  const saved=path.resolve(".tools/stage10-qr-save.png");
  await app.evaluate(({dialog},f)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:f});},saved);
  await page.locator('[data-act="qrSave"]').click();
  await page.waitForFunction(()=>document.querySelector("#pageQrStatus")?.textContent.includes("сохранён"));
  assert.deepEqual(await fs.readFile(saved),Buffer.from(first.split(",")[1],"base64"));
  await command("panel","qr");
  await navigate(base+"/second");
  await command("panel","qr");
  const second=await image();
  assert.notEqual(first,second,"QR must update when the page changes");
  console.log("QR panel rendered and updated for two page URLs");
}finally{
  if(app){
    const child=app.process();
    await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);
    if(child.exitCode===null)child.kill();
  }
  await new Promise(r=>server.close(r));
}
