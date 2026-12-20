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
  await cmd("prefs",{designProfile:"chrome"});
  await cmd("go","https://example.org/");
  await ui.waitForTimeout(3000);
  await app.evaluate(({dialog})=>{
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
    rules:typeof chrome.declarativeNetRequest?.getEnabledRulesets,required:chrome.runtime.getManifest().permissions}));
   console.log(state);
   if(!state.text || state.url!=="https://example.org/") process.exitCode=1;
   await popup.screenshot({path:path.join(out,id+".png")});
   await popup.keyboard.press("Escape").catch(()=>{});
   for(const op of ["disable","enable","remove"]) {
    await cmd("addon",{id:key,op});
    console.log(op,(await cmd("state")).extensions.find(x=>x.id===key)?.enabled);
   }
  }
 }finally{await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
