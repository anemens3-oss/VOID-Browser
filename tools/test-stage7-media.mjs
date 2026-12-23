import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
const video=await fs.readFile("src/branding/void-startup-1.mp4");
const rate=16000, samples=rate*10, audio=Buffer.alloc(44+samples*2);
audio.write("RIFF",0);audio.writeUInt32LE(audio.length-8,4);audio.write("WAVEfmt ",8);
audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);
audio.writeUInt32LE(rate,24);audio.writeUInt32LE(rate*2,28);audio.writeUInt16LE(2,32);
audio.writeUInt16LE(16,34);audio.write("data",36);audio.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++)audio.writeInt16LE(Math.round(400*Math.sin(2*Math.PI*440*i/rate)),44+i*2);
const server=http.createServer((req,res)=>{
 if(req.url.startsWith("/audio.wav")){res.writeHead(200,{"Content-Type":"audio/wav","Content-Length":audio.length});return res.end(audio);}
 if(req.url.startsWith("/video.mp4")) {
  const match=/bytes=(\d+)-(\d*)/.exec(req.headers.range||"");
  if(match){const a=+match[1],b=Math.min(match[2]?+match[2]:video.length-1,video.length-1);
   res.writeHead(206,{"Content-Type":"video/mp4","Accept-Ranges":"bytes","Content-Range":`bytes ${a}-${b}/${video.length}`,"Content-Length":b-a+1});return res.end(video.subarray(a,b+1));}
  res.writeHead(200,{"Content-Type":"video/mp4","Content-Length":video.length});return res.end(video);
 }
 res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
 res.end('<!doctype html><title>Media fixture '+req.url+'</title>' +
  (req.url.startsWith("/two") ? '<audio controls loop src="/audio.wav"></audio>' : '<video controls loop src="/video.mp4"></video>'));
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let app;
try {
 app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON||".tools/electron/electron.exe"),
  args:[".","--user-data-dir="+path.resolve(".tools/stage7-profile-"+Date.now()),"--autoplay-policy=no-user-gesture-required"]});
 await app.firstWindow();
 let page;
 for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
 assert.ok(page);
 await page.waitForFunction(()=>window.void && typeof cmd==="function");
 const command=(name,value)=>page.evaluate(([n,v])=>window.void.command(n,v),[name,value]);
 const state=()=>command("state");
 const wait=async(fn,label,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){const s=await state();if(fn(s))return s;await new Promise(r=>setTimeout(r,200));}throw Error("Timeout: "+label);};
 await command("welcome",{reason:"skipped"});
 const pageScript=async url=>{
  for(let i=0;i<100;i++){
   const found=await app.evaluate(({webContents},u)=>webContents.getAllWebContents().find(w=>w.getURL()===u)?.id,url);
   if(found){return await app.evaluate(({webContents},id)=>webContents.fromId(id).executeJavaScript("document.querySelector('video,audio').play().then(()=>true)"),found);}
   await new Promise(r=>setTimeout(r,200));
  }throw Error("Page not loaded "+url);
 };
 await command("go",base+"/one"); await pageScript(base+"/one");
 let s=await wait(s=>s.media.some(m=>m.playing),"first playback");
 const first=s.media[0].tabId;
 const videoCheck=await app.evaluate(async({webContents},url)=>{
  const wc=webContents.getAllWebContents().find(w=>w.getURL()===url);
  return Promise.race([wc.executeJavaScript(`(async()=>{
   const v=document.querySelector("video"), result={};
   const bounded=p=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject({name:"Timeout"}),3000))]);
   try {await bounded(v.requestFullscreen());result.fullscreen=!!document.fullscreenElement;await bounded(document.exitFullscreen());}
   catch(e){result.fullscreenError=e.name;}
   try {await bounded(v.requestPictureInPicture());result.pip=!!document.pictureInPictureElement;await bounded(document.exitPictureInPicture());}
   catch(e){result.pipError=e.name;}
   return result;
  })()`,true),new Promise(resolve=>setTimeout(()=>resolve({error:"capability test timeout"}),10000))]);
 },base+"/one");
 console.log("Video capabilities",JSON.stringify(videoCheck));
 const pipResult=await Promise.race([command("mediaAction",{id:first,op:"pip"}),new Promise(r=>setTimeout(()=>r("timeout"),10000))]);
 console.log("Media panel PiP",pipResult);
 if(pipResult===true) await command("mediaAction",{id:first,op:"pip"});
 await command("mediaAction",{id:first,op:"seek",value:1});
 await command("mediaAction",{id:first,op:"volume",value:0.35});
 await wait(s=>s.media.some(m=>m.tabId===first&&Math.abs(m.volume-0.35)<0.02),"volume");
 await command("mediaAction",{id:first,op:"mute"});
 await wait(s=>s.media.some(m=>m.tabId===first&&m.muted),"mute");
 await command("mediaAction",{id:first,op:"mute"});
 await wait(s=>s.media.some(m=>m.tabId===first&&!m.muted),"unmute");
 await command("new"); await command("go",base+"/two"); await pageScript(base+"/two");
 s=await wait(s=>s.media.filter(m=>m.playing).length===2,"two playing sources");
 const second=s.media.find(m=>m.tabId!==first).tabId;
 await command("mediaAction",{id:first,op:"pauseOthers"});
 s=await wait(s=>s.media.some(m=>m.tabId===second&&!m.playing),"pause other");
 assert.equal(s.media.find(m=>m.tabId===first).playing,true);
 await command("mediaAction",{id:first,op:"toggle"});
 await wait(s=>s.media.some(m=>m.tabId===first&&!m.playing),"pause");
 await command("mediaAction",{id:first,op:"toggle"});
 await wait(s=>s.media.some(m=>m.tabId===first&&m.playing),"resume");
 await command("select",first);
 s=await wait(s=>s.media.some(m=>m.tabId===first&&m.active),"active source");
 await command("mediaMenu",{x:100,y:50,height:30});
 let popup;
 for(let i=0;i<60&&!popup;i++){popup=app.windows().find(w=>w.url().endsWith("/popup.html"));if(!popup)await new Promise(r=>setTimeout(r,200));}
 assert.ok(popup);
 await popup.locator(".p-media-source").first().waitFor();
 await popup.locator(".p-media-source").nth(1).click();
 assert.equal(await popup.locator(".p-media-source[aria-current=true]").count(),1);
 await popup.screenshot({path:".tools/stage7-media-popup.png"});
 const saved=path.resolve(".tools/stage7-saved-"+Date.now()+".html");
 await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},saved);
 await popup.evaluate(()=>window.voidPopup.action("savePage"));
 assert.ok((await fs.stat(saved)).size>0,"Saved page is empty");
 await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0});});
 const tabCount=(await state()).tabs.length;
 await popup.evaluate(()=>window.voidPopup.action("translateSelection","Тестовая фраза"));
 await popup.evaluate(()=>window.voidPopup.action("translatePage"));
 assert.equal((await state()).tabs.length,tabCount,"Translation sent without consent");
 await popup.locator("body").press("Escape");
 await new Promise(r=>setTimeout(r,450));
 for(const profile of ["chrome","firefox","edge","safari","opera","opera-gx","brave","vivaldi","arc","zen","void"]){
   await command("prefs",{designProfile:profile});
   await command("mediaMenu",{x:100,y:50,height:30});
   await popup.waitForFunction(p=>document.body.classList.contains("profile-"+p),profile);
   assert.ok(await popup.locator(".p-media-card").isVisible(),profile);
   await popup.locator("body").press("Escape");
   await new Promise(r=>setTimeout(r,450));
 }
 if(process.env.VOID_MEDIA_SOAK_SECONDS){
  const seconds=Math.min(300,Math.max(1,Number(process.env.VOID_MEDIA_SOAK_SECONDS)));
  const sample=()=>app.evaluate(({app})=>app.getAppMetrics().reduce((a,m)=>({ram:a.ram+m.memory.workingSetSize,cpu:a.cpu+m.cpu.percentCPUUsage}),{ram:0,cpu:0}));
  const before=await sample(); await new Promise(r=>setTimeout(r,seconds*1000)); const after=await sample();
  s=await state();assert.ok(s.media.some(m=>m.tabId===first&&m.playing),"Playback stopped during soak");
  console.log("Playback soak",JSON.stringify({seconds,before,after,ramUnit:"KiB"}));
 }
 await command("close",second);
 await wait(s=>!s.media.some(m=>m.tabId===second),"closed source removed");
 await command("close",first);
 await wait(s=>!s.media.length,"all sources removed");
 console.log("PASS: real local video, two sources, pause/resume, pause others, active tab, popup selection, close cleanup");
 if(process.env.VOID_TEST_YOUTUBE){
  await command("new");await command("go","https://www.youtube.com/watch?v=aqz-KE-bpKQ");
  let yt;
  try {yt=await wait(s=>s.media.some(m=>m.source.endsWith("youtube.com")&&m.playing),"YouTube playback",45000);}
  catch {yt=await state();}
  console.log("YouTube observation",JSON.stringify({tab:yt.tabs.find(t=>t.id===yt.activeId),media:yt.media.map(({source,playing,title})=>({source,playing,title}))}));
 }
} finally {
 if(app){const child=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(child.exitCode===null)child.kill();}
 await new Promise(r=>server.close(r));
}
