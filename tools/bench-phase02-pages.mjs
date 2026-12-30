import {chromium,_electron} from "playwright-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {performance} from "node:perf_hooks";
const server=http.createServer((req,res)=>{res.setHeader("Content-Type","text/html");res.end('<!doctype html><meta charset=utf-8><title>VOID performance fixture</title><input id=q><main id=items></main><script>for(let i=0;i<2000;i++){const e=document.createElement("p");e.textContent="Row "+i;items.append(e)}window.fixtureReady=true</script>')});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
const results={conditions:"Same local HTML/JS fixture, zero installed extensions, 20 navigations per browser, warm OS cache. Page metrics only; browser UI readiness not compared.",browsers:{}};
const paths={chrome:"C:/Program Files/Google/Chrome/Application/chrome.exe",brave:"C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",firefox:"C:/Program Files/Mozilla Firefox/firefox.exe"};
try{
 for(const name of ["void","chrome","brave","firefox"]){
  if(name==="firefox"){results.browsers.firefox={status:fs.existsSync(paths.firefox)?"Requires Firefox WebDriver adapter":"Not installed"};continue}
  const profile=path.resolve(".tools/pages02-"+name+"-"+Date.now());fs.mkdirSync(profile,{recursive:true});
  let app,ctx;
  try{
   if(name==="void"){
    fs.writeFileSync(path.join(profile,"state.json"),JSON.stringify({welcomed:true,prefs:{launchSplash:false,restore:false,designProfile:"chrome"}}));
    app=await _electron.launch({executablePath:path.resolve(".tools/electron/electron.exe"),args:[".","--user-data-dir="+profile]});ctx=app.context();
    await app.firstWindow();let ui;
    for(let i=0;i<100&&!ui;i++){ui=app.windows().find(p=>p.url().endsWith("/ui.html"));if(!ui)await new Promise(r=>setTimeout(r,50))}
    await ui.waitForFunction(()=>window.void);
    await ui.evaluate(u=>window.void.command("go",u),url);
    for(let i=0;i<100&&!ctx.pages().some(p=>p.url()===url);i++)await new Promise(r=>setTimeout(r,50));
   }else ctx=await chromium.launchPersistentContext(profile,{executablePath:paths[name],headless:false});
   let page=name==="void"?ctx.pages().find(p=>p.url()===url):ctx.pages()[0];
   if(!page)throw Error("Content page unavailable");
   const samples=[];
   for(let i=0;i<20;i++){
    const start=performance.now();await page.goto(url);await page.waitForFunction(()=>window.fixtureReady);
    await page.locator("#q").fill("ready");
    const interactionMs=performance.now()-start;
    const frame=await page.evaluate(async()=>{let prev=performance.now();const intervals=[];for(let i=0;i<30;i++){const next=await new Promise(requestAnimationFrame);intervals.push(next-prev);prev=next}return intervals});
    samples.push({interactionMs,frameIntervalsMs:frame});
   }
   const sorted=samples.map(s=>s.interactionMs).sort((a,b)=>a-b);
   results.browsers[name]={status:"measured",medianPageMs:(sorted[9]+sorted[10])/2,p95PageMs:sorted[18],userAgent:await page.evaluate(()=>navigator.userAgent),samples};
   console.log(name,results.browsers[name].medianPageMs,results.browsers[name].p95PageMs);
  }catch(e){results.browsers[name]={status:"failed",error:e.message};console.log(name,e.message)}
  finally{if(app){const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc.exitCode===null)proc.kill()}else await ctx?.close();}
 }
}finally{server.close();fs.writeFileSync(".tools/performance-phase02-pages.json",JSON.stringify(results,null,2))}
