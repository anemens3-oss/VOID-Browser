import {spawn,spawnSync} from "node:child_process";
import fs from "node:fs";import path from "node:path";import http from "node:http";
import {deflateSync} from "node:zlib";
const firefox=process.env.VOID_FIREFOX || "C:/Program Files/Mozilla Firefox/firefox.exe";
const driverPath=process.env.VOID_GECKODRIVER || ".tools/geckodriver.exe";
let report,needsInput=false;
function chunk(type,data){
 const tag=Buffer.from(type),body=Buffer.concat([tag,data]);let crc=0xffffffff;
 for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const length=Buffer.alloc(4),sum=Buffer.alloc(4);length.writeUInt32BE(data.length);sum.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([length,body,sum]);
}
const header=Buffer.alloc(13);header.writeUInt32BE(1,0);header.writeUInt32BE(1,4);header[8]=8;header[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(Buffer.from([0,255,255,255,255]))),chunk("IEND",Buffer.alloc(0))]);
const fixture='<!doctype html><meta charset=utf-8><title>Smart Tools fixture</title><article class=g><a href=https://blocked.example/>Blocked</a></article><article class=g><a href=https://highlight.example/>Highlight</a></article><p id=text>Hello text</p><input id=entry><img id=photo src=/pixel.png><audio src=/sample.wav></audio>';
const server=http.createServer((req,res)=>{
 if(req.url==="/request-input"){needsInput=true;res.end("ok");return}
 if(req.url==="/report"){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{report=JSON.parse(Buffer.concat(chunks));res.end("ok")});return}
 if(req.url==="/pixel.png"){res.setHeader("Content-Type","image/png");res.end(png);return}
 if(req.url==="/sample.wav"){const b=Buffer.alloc(44+1600);b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(1600,40);res.setHeader("Content-Type","audio/wav");res.end(b);return}
 res.setHeader("Content-Type","text/html");res.end(fixture);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://google.test:"+server.address().port;
const dir=path.resolve(".tools/smart-gecko-test");fs.cpSync("src/smart-tools/firefox",dir,{recursive:true});
const manifest=JSON.parse(fs.readFileSync(path.join(dir,"manifest.json")));
manifest.permissions.push(origin+"/*","bookmarks","downloads","browsingData","tabs","nativeMessaging","<all_urls>");
manifest.background.scripts.push("self-test.js");fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify(manifest));
fs.writeFileSync(path.join(dir,"self-test.js"),`
(async()=>{
 const results={};
 const check=(name,value)=>{if(!value)throw Error(name);results[name]=true};
 try{
  await loaded;
  const c=defaults();for(const item of Object.values(c))item.enabled=true;
  c.search.options.blocked=["blocked.example"];c.search.options.highlighted=["highlight.example"];c.font.options.family="Courier New";
  await save(c);
  const tab=await browser.tabs.create({url:${JSON.stringify(origin)}+"/fixture"});
  for(let i=0;i<100;i++){if((await browser.tabs.get(tab.id)).status==="complete")break;await new Promise(r=>setTimeout(r,50))}
  await apply(await browser.tabs.get(tab.id),true);
  const media=await run("media",await browser.tabs.get(tab.id));check("mediaDetection",media.some(x=>x.type==="image")&&media.some(x=>x.type==="audio"));
  const font=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.getElementById('text')).fontFamily"});check("fontControl",font[0].includes("Courier New"));
  const search=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.querySelector('article')).display"});check("searchFilter",search[0]==="none");
  await fetch(${JSON.stringify(origin)}+"/request-input",{method:"POST"});
  let inserted=false;
  for(let i=0;i<100;i++){const value=await browser.tabs.executeScript(tab.id,{code:"document.getElementById('entry').value"});if(value[0]==="Здравствуйте! "){inserted=true;break}await new Promise(r=>setTimeout(r,100))}
  check("quickTextTrustedInput",inserted);
  check("cookieNoSilentDecision",(await run("cookies",await browser.tabs.get(tab.id))).matched===0);
  const divider=await run("dividers",await browser.tabs.get(tab.id));check("bookmarkDivider",divider.type==="separator");await browser.bookmarks.remove(divider.id);
  const encoded=await run("qr",await browser.tabs.get(tab.id),{op:"qrEncode",text:"VOID GECKO QR TEST"});check("nativeQrEncode",encoded.image.startsWith("data:image/svg+xml;base64,"));
  const image=new Image();image.src=encoded.image;await image.decode();const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;canvas.getContext("2d").drawImage(image,0,0);
  const decoded=await run("qr",await browser.tabs.get(tab.id),{op:"qrDecode",image:canvas.toDataURL("image/png")});check("nativeQrDecode",decoded.texts.includes("VOID GECKO QR TEST"));
  const previewResult=await run("links",await browser.tabs.get(tab.id),{url:${JSON.stringify(origin)}+"/preview"});check("anonymousLinkPreview",previewResult.text.includes("Hello text"));
  await browser.storage.local.set({smartNotes:"Saved note"});const page=await run("newtab",await browser.tabs.get(tab.id));check("smartNewTabCreated",page.url?.includes("newtab.html")||page.pendingUrl?.includes("newtab.html"));
  await browser.tabs.remove(page.id);
  check("noPrivacyAlarmWhenNoDataSelected",!(await browser.alarms.get("void-privacy")));
  c.privacy.options.cache=true;await save(c);check("privacyAlarmCreated",!!(await browser.alarms.get("void-privacy")));
  c.privacy.enabled=false;await save(c);check("privacyAlarmRemoved",!(await browser.alarms.get("void-privacy")));
  c.images.enabled=false;c.font.enabled=false;await save(c);const restored=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.getElementById('text')).fontFamily"});check("fontDisableCleanup",!restored[0].includes("Courier New"));
  await browser.storage.local.set({smartTools:defaults()});
  results.ok=true;
 }catch(error){results.ok=false;results.error=error.stack||error.message}
 await fetch(${JSON.stringify(origin)}+"/report",{method:"POST",body:JSON.stringify(results)});
})()
`);
const zip=dir+".zip",xpi=dir+".xpi";
const packed=spawnSync("pwsh",["-NoProfile","-Command","Compress-Archive -Path (Join-Path $env:VOID_TEST_DIR '*') -DestinationPath $env:VOID_TEST_ZIP -Force"],{env:{...process.env,VOID_TEST_DIR:dir,VOID_TEST_ZIP:zip},stdio:"inherit",windowsHide:true});
if(packed.status!==0)throw Error("Test addon packaging failed");
fs.renameSync(zip,xpi);
const port=4477,driver=spawn(path.resolve(driverPath),["--port",String(port)],{stdio:"ignore",windowsHide:true});
let session;
async function api(route,body){
 const res=await fetch("http://127.0.0.1:"+port+route,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
 const value=await res.json();if(value.value?.error)throw Error(JSON.stringify(value.value));return value.value;
}
try{
 for(let i=0;i<100;i++){try{await api("/status");break}catch{await new Promise(r=>setTimeout(r,100))}}
 session=await api("/session",{capabilities:{alwaysMatch:{"browserName":"firefox","moz:firefoxOptions":{binary:path.resolve(firefox),args:["-headless"],prefs:{"network.dns.localDomains":"google.test"}}}}});
 await api("/session/"+session.sessionId+"/moz/addon/install",{path:path.resolve(process.env.VOID_SMART_TEST_XPI || ".tools/smart-gecko-test.xpi"),temporary:true});
 for(let i=0;i<600&&!report;i++){
  if(needsInput){
   needsInput=false;
   const handles=await api("/session/"+session.sessionId+"/window/handles");
   await api("/session/"+session.sessionId+"/window",{handle:handles.at(-1)});
   const element=await api("/session/"+session.sessionId+"/element",{using:"css selector",value:"#entry"});
   await api("/session/"+session.sessionId+"/element/"+element["element-6066-11e4-a52e-4f735466cecf"]+"/value",{text:";hello "});
  }
  await new Promise(r=>setTimeout(r,100));
 }
 if(!report)throw Error("Gecko tool tests timed out");
 fs.writeFileSync(".tools/smart-gecko-results.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.ok)throw Error(report.error);
}finally{
 if(session)await fetch("http://127.0.0.1:"+port+"/session/"+session.sessionId,{method:"DELETE"}).catch(()=>{});
 driver.kill();server.close();
}
