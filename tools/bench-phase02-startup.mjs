import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import os from "node:os";
const runs=Number(process.env.VOID_BENCH_RUNS || 20);
if(runs<20)throw Error("At least 20 repetitions required");
const label=process.argv[2] || "baseline";
const root=path.resolve(".tools/performance-phase02-"+label);
fs.mkdirSync(root,{recursive:true});
const results=[];
for(let i=0;i<runs;i++){
  const profile=path.join(root,"profile-"+i);
  fs.mkdirSync(profile,{recursive:true});
  // Realistic large history, no secrets. Same fixture for before/after.
  fs.writeFileSync(path.join(profile,"state.json"),JSON.stringify({
    welcomed:true,prefs:{launchSplash:false,restore:false,designProfile:"chrome"},
    history:Array.from({length:5000},(_,n)=>({url:"https://example.test/"+n,title:"History fixture "+n,time:Date.now()-n*1000})),
    bookmarks:[],tabs:[]
  }));
  let app;
  const start=performance.now();
  try{
    app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),args:[...(process.env.VOID_PACKAGED ? [] : [process.env.VOID_APP_ROOT || "."]),"--user-data-dir="+profile],env:{...process.env,VOID_STARTUP_TRACE:path.join(profile,"startup-trace.json")}});
    const driverConnectedMs=performance.now()-start;
    await app.firstWindow();const firstWindowObservedMs=performance.now()-start;
    let page;
    for(let n=0;n<100&&!page;n++){page=app.windows().find(p=>p.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,20));}
    if(!page)throw Error("No UI");
    await page.waitForFunction(()=>window.void && document.querySelector("#address") && document.querySelector("#surface.landing"));
    await page.locator("#address").fill("VOID startup interaction");
    if(await page.locator("#address").inputValue()!=="VOID startup interaction")throw Error("Input not ready");
    for(let n=0;n<100;n++){
      if(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible() && w.webContents.getURL().endsWith("/ui.html"))))break;
      if(n===99)throw Error("Native window was never shown");
      await new Promise(r=>setTimeout(r,20));
    }
    const interactiveMs=performance.now()-start;
    const metrics=await app.evaluate(({app})=>({engine:process.versions.chrome,electron:process.versions.electron,processes:app.getAppMetrics().map(m=>({type:m.type,workingSetKB:m.memory.workingSetSize,cpuPercent:m.cpu.percentCPUUsage}))}));
    const traceFile=path.join(profile,"startup-trace.json");
    for(let n=0;n<100&&!fs.existsSync(traceFile);n++)await new Promise(r=>setTimeout(r,20));
    if(!fs.existsSync(traceFile))throw Error("Startup trace missing");
    results.push({run:i+1,driverConnectedMs,firstWindowObservedMs,interactiveMs,...metrics,startup:fs.existsSync(traceFile)?JSON.parse(fs.readFileSync(traceFile,"utf8")):null});
    console.log(label,i+1,Math.round(interactiveMs));
  } finally{
    if(app){const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc.exitCode===null)proc.kill();}
  }
}
const values=results.map(r=>r.interactiveMs).sort((a,b)=>a-b);
const report={label,runs,mode:"fresh profile, warm OS cache; NOT OS-cold startup",engine:"Electron/Chromium, NOT VOID Gecko",
measurement:"Time from before automation launch to observed usable address input. Includes Playwright overhead. First window is driver observation, not native show event. Gecko readiness unavailable.",
hardware:{platform:os.platform(),release:os.release(),cpu:os.cpus()[0].model,logicalCPUs:os.cpus().length,ramBytes:os.totalmem()},
medianMs:(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2,p95Ms:values[Math.ceil(.95*values.length)-1],results};
fs.writeFileSync(path.join(root,"results.json"),JSON.stringify(report,null,2));
console.log(JSON.stringify({medianMs:report.medianMs,p95Ms:report.p95Ms,file:path.join(root,"results.json")}));
