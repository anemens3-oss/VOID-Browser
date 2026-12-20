const { _electron } = require("playwright-core");
const { spawn } = require("node:child_process");
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const executablePath = path.resolve(process.argv[2]||".tools/InstallCheckR4/VoidCheckR4.exe");
const env = {...process.env,PORTABLE_EXECUTABLE_DIR:fs.mkdtempSync(path.resolve(".tools/url-check-"))};
(async()=>{
  const first="https://example.org/?void=first",second="http://example.org/?void=second";
  const app=await _electron.launch({executablePath,args:["--",first],env});
  try{
    await app.firstWindow();
    let ui;
    for(let i=0;i<60&&!ui;i++) {
      ui=app.windows().find(w=>w.url().endsWith("/ui.html"));
      if(!ui) await new Promise(resolve=>setTimeout(resolve,150));
    }
    if(!ui)throw Error("No shell window");
    await ui.locator("#launch").waitFor({state:"detached"});
    await ui.evaluate(()=>window.void.command("welcome"));
    const urls=()=>ui.evaluate(async()=> (await window.void.command("state")).tabs.map(t=>t.url));
    console.log("cold",await urls());
    assert((await urls()).some(url=>url.includes("void=first")));
    const child=spawn(executablePath,["--",second],{env,windowsHide:true,stdio:"ignore"});
    child.unref();
    for(let n=0;n<40;n++){
      if((await urls()).some(url=>url.includes("void=second"))) break;
      await ui.waitForTimeout(250);
    }
    const warm=await urls();
    console.log("warm",warm);
    assert(warm.some(url=>url.includes("void=second")));
    assert(warm.some(url=>url.includes("void=first")));
  }finally{await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
