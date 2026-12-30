import {_electron} from "playwright-core";import fs from "node:fs";import path from "node:path";
for(const mode of ["missing","corrupt"]){
 const dir=path.resolve(".tools/startup-fallback-"+mode+"-"+Date.now());fs.mkdirSync(dir,{recursive:true});
 if(mode==="corrupt")fs.writeFileSync(path.join(dir,"state.json"),"{broken");
 const app=await _electron.launch({executablePath:path.resolve(".tools/electron/electron.exe"),args:[".","--user-data-dir="+dir]});
 try{
  await app.firstWindow();let page;
  for(let n=0;n<100&&!page;n++){page=app.windows().find(p=>p.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,50))}
  await page.waitForFunction(()=>window.void);await page.evaluate(()=>window.void.command("welcome",{reason:"skipped"}));await page.keyboard.press("Escape");
  const state=await page.evaluate(()=>window.void.command("state"));if(!state.prefs)throw Error("No default profile");
  console.log(mode,"default profile loaded");
 }finally{const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc.exitCode===null)proc.kill()}
}
