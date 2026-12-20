const { _electron } = require("playwright-core");
const fs = require("node:fs"), path = require("node:path");
const root = fs.mkdtempSync(path.resolve(".tools/live-ext-"));
const out = path.resolve("release/Build-Logs/active-tab");
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const app = await _electron.launch({executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),
  args:process.argv[2]?[]:["."],env:{...process.env,PORTABLE_EXECUTABLE_DIR:root}});
 try {
  const ui=await app.firstWindow();
  const cmd=(key,v)=>ui.evaluate(([k,v])=>window.void.command(k,v),[key,v]);
  await ui.locator("#launch").waitFor({state:"detached",timeout:15000});
  await cmd("welcome");
  await cmd("prefs",{designProfile:"chrome",adblockEnabled:false,tracking:false});
  await cmd("go","https://example.org/");
  await ui.waitForTimeout(3000);
  const probe=()=>app.evaluate(async({webContents})=>{
    const wc=webContents.getAllWebContents().find(w=>w.getURL()==="https://example.org/");
    if(!wc) throw Error("missing target");
    const debug=wc.debugger;
    debug.attach("1.3");
    let failed="";
    debug.on("message",(_,method,params)=>{
      if(method==="Network.loadingFailed") failed=params.errorText;
    });
    try {
      await debug.sendCommand("Network.enable");
      const result=await wc.executeJavaScript(`fetch("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js",{mode:"no-cors",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(6000)}).then(()=>"received",()=>"failed")`);
      return failed || result;
    } finally {debug.detach()}
  });
  const baseline=await probe();
  console.log("before",baseline);
  app.on("window",w=>w.on("pageerror",e=>console.log("extension error",e.message.slice(0,200))));
  await app.evaluate(({dialog,session})=>{
    globalThis.workerErrors=[];
    session.fromPartition("persist:void").serviceWorkers.on("console-message",(_,d)=>{
      if(d.level>=2) globalThis.workerErrors.push(d.message.slice(0,180));
    });
    const original=dialog.showMessageBox;
    dialog.showMessageBox=(win,o)=>o?.message==="Скачать и установить расширение из Chrome Web Store?"?
      Promise.resolve({response:1}):original(win,o);
  });
  for(const id of ["eimadpbcbfnmbkopoojfekhnkhdbieeh","ddkjiahejlhfcafbddmgiahcphecmpfh"]){
   const key="cws-"+id;
   const result=await cmd("installCws",id);
   console.log(id, result);
   if(!result?.ok){process.exitCode=1;continue}
   await ui.waitForTimeout(1200);
   const [popup]=await Promise.all([app.waitForEvent("window",{timeout:8000}),ui.locator('#extToolbar [data-val="'+key+'"]').click({timeout:6000})]);
   await popup.waitForTimeout(2400);
   const state=await popup.evaluate(async()=>({text:document.body.innerText.slice(0,200),url:(await chrome.tabs.query({active:true,currentWindow:true}))[0]?.url,
    rules:await chrome.declarativeNetRequest?.getEnabledRulesets?.().catch(e=>e.message),required:chrome.runtime.getManifest().permissions}));
   console.log(state,await app.evaluate(()=>globalThis.workerErrors.splice(0,6)));
   if(!state.text || state.url!=="https://example.org/") process.exitCode=1;
   await popup.screenshot({path:path.join(out,id+".png")});
   await popup.keyboard.press("Escape").catch(()=>{});
   if(id.startsWith("ddk")){
     const blocked=await probe();
     console.log("uBOL",blocked);
     if(blocked!=="net::ERR_BLOCKED_BY_CLIENT"||blocked===baseline) process.exitCode=1;
   }
   for(const op of ["disable","enable","remove"]) {
    await cmd("addon",{id:key,op});
    console.log(op,(await cmd("state")).extensions.find(x=>x.id===key)?.enabled);
   }
  }
 }finally{await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
