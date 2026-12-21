const {_electron}=require("playwright-core"),fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const out=path.resolve(process.env.VOID_QA_DIR ? path.join(process.env.VOID_QA_DIR,"menu-check") : "release/Build-Logs/r52"),tmp=fs.mkdtempSync(path.resolve(".tools/menu-"));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const app=await _electron.launch({executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),args:process.argv[2]?[]:["."],env:{...process.env,PORTABLE_EXECUTABLE_DIR:tmp}});
 try{
  const ui=await app.firstWindow();
  const cmd=(key,v)=>ui.evaluate(([k,v])=>window.void.command(k,v),[key,v]);
  await ui.locator("#launch").waitFor({state:"detached",timeout:14000});
  await cmd("welcome");
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1280,850));
  for(const id of ["chrome","vivaldi",...Object.keys(require("../src/design-profiles/profiles").designProfiles).filter(id=>!["chrome","vivaldi"].includes(id))]){
   await cmd("prefs",{designProfile:id});
   await ui.waitForTimeout(420);
   await cmd("debugPopup",{kind:"menu",pos:{x:900,y:45}});
   await ui.waitForTimeout(500);
   const p=app.windows().find(w=>w.url().includes("popup.html"));
   await p.locator("body.profile-"+id+" #root[data-kind=menu]").waitFor({timeout:3000});
   console.log(id,await p.evaluate(()=>[innerWidth,innerHeight,document.querySelector("#root").scrollHeight]));
   await p.screenshot({path:path.join(out,id+".png")});
   if(["chrome","vivaldi"].includes(id)){
    await p.locator("[data-val=tools]").click({timeout:2000});
    await p.locator("[data-val=back]").click({timeout:2000});
    await p.waitForTimeout(220);
    assert(await p.locator("[data-op=quit]").isVisible());
   }
   await cmd("escape");
   await ui.bringToFront();
  }
 }finally{await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
