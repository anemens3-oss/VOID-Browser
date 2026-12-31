import {spawn,spawnSync} from "node:child_process";
import fs from "node:fs";import path from "node:path";import http from "node:http";
import {deflateSync} from "node:zlib";
import {createHash} from "node:crypto";
const firefox=process.env.VOID_FIREFOX || "C:/Program Files/Mozilla Firefox/firefox.exe";
const driverPath=process.env.VOID_GECKODRIVER || ".tools/geckodriver.exe";
let report,needsInput=false,needsZoom=false,needsGesture=false,privateNoteTyped=false,previewCookie=null,mainCookieHeader=null,consentPrompts=0,otherExtension,qrFixture;
const pageDiagnostics=[];
let downloadCookie="";
function chunk(type,data){
 const tag=Buffer.from(type),body=Buffer.concat([tag,data]);let crc=0xffffffff;
 for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const length=Buffer.alloc(4),sum=Buffer.alloc(4);length.writeUInt32BE(data.length);sum.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([length,body,sum]);
}
const header=Buffer.alloc(13);header.writeUInt32BE(1,0);header.writeUInt32BE(1,4);header[8]=8;header[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(Buffer.from([0,255,255,255,255]))),chunk("IEND",Buffer.alloc(0))]);
const fixture='<!doctype html><meta charset=utf-8><title>Smart Tools fixture</title><article class=g><a href=https://blocked.example/>Blocked</a></article><article class=g><a href=https://highlight.example/>Highlight</a></article><p id=text>Hello text</p><input id=entry><img id=photo width=120 height=80 src=/pixel.png><audio src=/sample.wav></audio><div id=cookie-box role=dialog><button id=reject>Reject all</button></div><script>document.getElementById("reject").onclick=()=>document.getElementById("cookie-box").remove()</script>';
const server=http.createServer((req,res)=>{
 if(req.url==="/progress"){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{const value=JSON.parse(Buffer.concat(chunks));console.log("Gecko step",value.step);fs.appendFileSync(".tools/smart-gecko-progress.json",JSON.stringify(value)+"\n");res.end("ok")});return}
 if(req.url==="/request-input"){needsInput=true;res.end("ok");return}
 if(req.url==="/request-zoom"){needsZoom=true;res.end("ok");return}
 if(req.url==="/request-gesture"){needsGesture=true;res.end("ok");return}
 if(req.url==="/private-note-typed"){privateNoteTyped=true;res.end("ok");return}
 if(req.url==="/private-note-status"){res.end(privateNoteTyped?"done":"pending");return}
 if(req.url==="/page-diagnostic"){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{const value=JSON.parse(Buffer.concat(chunks));pageDiagnostics.push(value);console.log("Extension page diagnostic",value);res.end("ok")});return}
 if(["/screenshot/options","/screenshot/newtab","/screenshot/options-narrow","/screenshot/newtab-narrow"].includes(req.url)){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{const data=Buffer.concat(chunks).toString();if(!data.startsWith("data:image/png;base64,")||data.length>16000000){res.writeHead(400);res.end();return}fs.writeFileSync(".tools/smart-gecko-"+req.url.split("/").at(-1)+".png",Buffer.from(data.split(",")[1],"base64"));res.end("ok")});return}
 if(req.url==="/cookiecheck"){res.end(req.headers.cookie||"");return}
 if(req.url==="/context-cookie"){res.end(downloadCookie);return}
 if(req.url==="/context.png"){downloadCookie=req.headers.cookie||"";res.setHeader("Cache-Control","no-store");res.setHeader("Content-Type","image/png");res.end(png);return}
 if(req.url==="/auth-pixel.png"){mainCookieHeader=req.headers.cookie||"";res.setHeader("Content-Type","image/png");res.end(png);return}
 if(req.url==="/preview")previewCookie=req.headers.cookie||"";
 if(req.url==="/report"){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{report=JSON.parse(Buffer.concat(chunks));res.end("ok")});return}
 if(req.url==="/pixel.png"){res.setHeader("Content-Type","image/png");res.end(png);return}
 if(req.url==="/qr-fixture"){const chunks=[];req.on("data",b=>chunks.push(b));req.on("end",()=>{const value=Buffer.concat(chunks).toString();if(value.length>1000000||!value.startsWith("data:image/png;base64,")){res.writeHead(400);res.end();return}qrFixture=Buffer.from(value.split(",")[1],"base64");res.end("ok")});return}
 if(req.url==="/qr-video.png"){res.setHeader("Content-Type","image/png");res.end(qrFixture||png);return}
 if(req.url==="/sample.wav"){const b=Buffer.alloc(44+1600);b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(1600,40);res.setHeader("Content-Type","audio/wav");res.end(b);return}
 res.setHeader("Content-Type","text/html");res.end(fixture);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://google.test:"+server.address().port;
const dir=path.resolve(".tools/smart-gecko-test");fs.cpSync("src/smart-tools/firefox",dir,{recursive:true});
const manifest=JSON.parse(fs.readFileSync(path.join(dir,"manifest.json")));
manifest.permissions.push(origin+"/*","bookmarks","downloads","browsingData","tabs","nativeMessaging","cookies","contextualIdentities","<all_urls>");
manifest.background.scripts.push("self-test.js");fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify(manifest));
// Diagnostic code exists only in this temporary addon copy. It exercises the
// product's real input handler without asking Marionette to enter privileged DOM.
for(const name of ["newtab","options"]){
 fs.appendFileSync(path.join(dir,name+".html"),'\n<script src="test-page.js"></script>');
}
fs.writeFileSync(path.join(dir,"test-page.js"),`
(async()=>{
 if(!location.pathname.endsWith("newtab.html"))return;
 const tab=await browser.tabs.getCurrent();if(!tab.incognito)return;
 for(let i=0;i<100;i++){
  if(document.getElementById("status").textContent.startsWith("Инкогнито")){
   const notes=document.getElementById("notes");notes.value="PRIVATE NOTE MUST NOT PERSIST";notes.dispatchEvent(new Event("input",{bubbles:true}));
   await fetch(${JSON.stringify(origin)}+"/private-note-typed",{method:"POST"});return;
  }
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error("Private page not ready: "+document.getElementById("status").textContent);
})().catch(error=>fetch(${JSON.stringify(origin)}+"/page-diagnostic",{method:"POST",body:JSON.stringify({error:error.message,page:location.pathname})}))
`);
fs.writeFileSync(path.join(dir,"self-test.js"),`
(async()=>{
 const results={};
 if((await browser.storage.session.get("smartTestStarted")).smartTestStarted)return;
 await browser.storage.session.set({smartTestStarted:true});
 const check=(name,value)=>{if(!value)throw Error(name);results[name]=true;void fetch(${JSON.stringify(origin)}+"/progress",{method:"POST",body:JSON.stringify({step:name})})};
 const testDownload=async(tab,value)=>{
  await browser.tabs.executeScript(tab.id,{code:"new Promise((resolve,reject)=>{const image=document.createElement('img');image.onload=()=>resolve(true);image.onerror=reject;image.src='/context.png';document.body.append(image)})"});
  const id=await downloadMedia(${JSON.stringify(origin)}+"/context.png",await browser.tabs.get(tab.id),false);
  try{
   let completed=false;for(let i=0;i<100;i++){const item=(await browser.downloads.search({id}))[0];if(item.state==="complete"){completed=true;break}if(item.state==="interrupted")throw Error("Media download interrupted");await new Promise(r=>setTimeout(r,50))}
   if(!completed)throw Error("Media download deadline exceeded");
   return(await(await fetch(${JSON.stringify(origin)}+"/context-cookie")).text()).includes("voidFixture="+value);
  }finally{await browser.downloads.removeFile(id).catch(()=>{});await browser.downloads.erase({id})}
 };
 try{
  await loaded;
  const c=defaults();for(const item of Object.values(c))item.enabled=true;
  c.search.options.blocked=["blocked.example"];c.search.options.highlighted=["highlight.example"];c.font.options.family="Courier New";
  await save(c);
  const tab=await browser.tabs.create({url:${JSON.stringify(origin)}+"/fixture"});
  for(let i=0;i<100;i++){if((await browser.tabs.get(tab.id)).status==="complete")break;await new Promise(r=>setTimeout(r,50))}
  await apply(await browser.tabs.get(tab.id),true);
  const denied=await browser.tabs.executeScript(tab.id,{code:"browser.runtime.sendMessage({type:'state'}).then(()=>false,()=>true)"});check("websiteCannotReadToolSettings",denied[0]===true);
  const media=await run("media",await browser.tabs.get(tab.id));check("mediaDetection",media.some(x=>x.type==="image")&&media.some(x=>x.type==="audio"));
  const font=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.getElementById('text')).fontFamily"});check("fontControl",font[0].includes("Courier New"));
  const search=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.querySelector('article')).display"});check("searchFilter",search[0]==="none");
  const highlighted=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.querySelectorAll('article')[1]).outlineStyle"});check("searchHighlight",highlighted[0]==="solid");
  await fetch(${JSON.stringify(origin)}+"/request-input",{method:"POST"});
  let inserted=false;
  for(let i=0;i<100;i++){const value=await browser.tabs.executeScript(tab.id,{code:"document.getElementById('entry').value"});if(value[0]==="Здравствуйте! "){inserted=true;break}await new Promise(r=>setTimeout(r,100))}
  check("quickTextTrustedInput",inserted);
  check("cookieRejectWithConsent",(await run("cookies",await browser.tabs.get(tab.id))).clicked==="reject");
  const hover=await browser.tabs.executeScript(tab.id,{code:"(async()=>{const image=document.getElementById('photo');image.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));await new Promise(r=>setTimeout(r,300));const shown=!!document.querySelector('[data-tool=image-preview]');image.dispatchEvent(new PointerEvent('pointerout',{bubbles:true}));return shown&&!document.querySelector('[data-tool=image-preview]')})()"});
  check("imagePreviewAndCleanup",hover[0]);
  await run("zoom",await browser.tabs.get(tab.id));await fetch(${JSON.stringify(origin)}+"/request-zoom",{method:"POST"});
  let zoomed=false;
  for(let i=0;i<100;i++){const value=await browser.tabs.executeScript(tab.id,{code:"!!document.querySelector('[data-tool=zoom-result]')"});if(value[0]){zoomed=true;break}await new Promise(r=>setTimeout(r,100))}
  check("areaZoomFromTrustedSelection",zoomed);
  await browser.tabs.executeScript(tab.id,{code:"document.querySelector('[data-tool=zoom-result]').click()"});
  const divider=await run("dividers",await browser.tabs.get(tab.id));check("bookmarkDivider",divider.type==="separator");await browser.bookmarks.remove(divider.id);
  const encoded=await run("qr",await browser.tabs.get(tab.id),{op:"qrEncode",text:"VOID GECKO QR TEST"});check("nativeQrEncode",encoded.image.startsWith("data:image/svg+xml;base64,"));
  const image=new Image();image.src=encoded.image;await image.decode();const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;canvas.getContext("2d").drawImage(image,0,0);
  const decoded=await run("qr",await browser.tabs.get(tab.id),{op:"qrDecode",image:canvas.toDataURL("image/png")});check("nativeQrDecode",decoded.texts.includes("VOID GECKO QR TEST"));
  results.ocrRecognition={};
  for(const [language,text]of [["eng","HELLO VOID"],["rus","ПРИВЕТ МИР"],["ukr","ПРИВІТ СВІТ"]]){
   const page=document.createElement("canvas");page.width=1000;page.height=180;const ctx=page.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,page.width,page.height);ctx.fillStyle="black";ctx.font="bold 64px Arial";ctx.fillText(text,20,110);
   const start=performance.now();const value=await run("ocr",await browser.tabs.get(tab.id),{op:"ocr",language,image:page.toDataURL("image/png")});
   check("windowsOcr_"+language,value.text.trim().includes(text));results.ocrRecognition[language]={text:value.text.trim(),elapsedMs:performance.now()-start};
  }
  await fetch(${JSON.stringify(origin)}+"/qr-fixture",{method:"POST",body:canvas.toDataURL("image/png")});
  const makeVideo=async data=>{
   const image=document.createElement("img");image.src=data;await image.decode();
   const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;canvas.getContext("2d").drawImage(image,0,0);
   const video=document.createElement("video");video.id="void-test-qr-video";video.muted=true;video.srcObject=canvas.captureStream(1);document.body.append(video);await video.play();
   for(let i=0;i<100;i++){if(video.readyState>=2)return true;await new Promise(r=>setTimeout(r,50))}return false;
  };
  await browser.tabs.executeScript(tab.id,{code:"("+makeVideo.toString()+")('/qr-video.png')"});
  const videoFrame=await browser.tabs.sendMessage(tab.id,{type:"frame"});
  const fromVideo=await run("qr",await browser.tabs.get(tab.id),{op:"qrDecode",image:videoFrame});check("qrFromVideoFrame",fromVideo.texts.includes("VOID GECKO QR TEST"));
  await browser.tabs.executeScript(tab.id,{code:"(()=>{const video=document.getElementById('void-test-qr-video');for(const track of video.srcObject.getTracks())track.stop();video.remove()})()"});
  await browser.cookies.set({url:${JSON.stringify(origin)},name:"voidFixture",value:"private-value"});
  check("mainCookiePresent",(await browser.cookies.get({url:${JSON.stringify(origin)},name:"voidFixture"}))?.value==="private-value");
  await browser.tabs.executeScript(tab.id,{code:"new Promise(resolve=>{const image=document.createElement('img');image.onload=()=>resolve(true);image.onerror=()=>resolve(false);image.src='/auth-pixel.png';document.body.append(image)})"});
  const previewResult=await run("links",await browser.tabs.get(tab.id),{url:${JSON.stringify(origin)}+"/preview"});check("anonymousLinkPreview",previewResult.text.includes("Hello text"));
  await browser.storage.local.set({smartNotes:"Saved note"});const page=await run("newtab",await browser.tabs.get(tab.id));
  let newtabReady=false;
  for(let i=0;i<100;i++){const value=await browser.tabs.get(page.id);if(value.url?.includes("newtab.html")){newtabReady=true;break}await new Promise(r=>setTimeout(r,50))}
  check("smartNewTabCreated",newtabReady);
  await browser.tabs.remove(page.id);
  const identity=await browser.contextualIdentities.create({name:"VOID test",color:"blue",icon:"fingerprint"});
  const container=await browser.tabs.create({url:${JSON.stringify(origin)}+"/container",cookieStoreId:identity.cookieStoreId});
  for(let i=0;i<100;i++){const value=await browser.tabs.get(container.id);if(value.status==="complete"&&value.url?.endsWith("/container"))break;await new Promise(r=>setTimeout(r,50))}
  await apply(await browser.tabs.get(container.id),true);
  const containerFont=await browser.tabs.executeScript(container.id,{code:"getComputedStyle(document.getElementById('text')).fontFamily"});check("firefoxContainerFont",containerFont[0].includes("Courier New"));
  await browser.cookies.set({url:${JSON.stringify(origin)},name:"voidFixture",value:"container",storeId:identity.cookieStoreId});
  check("containerCookieIsolation",(await browser.cookies.get({url:${JSON.stringify(origin)},name:"voidFixture"})).value==="private-value");
  check("mediaDownloadUsesContainerCookies",await testDownload(container,"container"));
  await browser.tabs.remove(container.id);await browser.contextualIdentities.remove(identity.cookieStoreId);
  const privateWindow=await browser.windows.create({url:${JSON.stringify(origin)}+"/private",incognito:true});
  let privateTab;
  for(let i=0;i<100;i++){privateTab=(await browser.tabs.query({windowId:privateWindow.id}))[0];if(privateTab?.status==="complete"&&privateTab.url?.endsWith("/private"))break;await new Promise(r=>setTimeout(r,50))}
  await apply(privateTab,true);check("privateMediaDetection",(await run("media",privateTab)).some(x=>x.type==="image"));
  await browser.cookies.set({url:${JSON.stringify(origin)},name:"voidFixture",value:"private",storeId:privateTab.cookieStoreId});
  check("mediaDownloadUsesPrivateCookies",await testDownload(privateTab,"private"));
  const privatePage=await run("newtab",privateTab);check("newtabKeepsPrivateWindow",privatePage.incognito===true);
  let privateTyped=false;for(let i=0;i<100;i++){if(await(await fetch(${JSON.stringify(origin)}+"/private-note-status")).text()==="done"){privateTyped=true;break}await new Promise(r=>setTimeout(r,100))}
  check("privateNoteInputHandler",privateTyped);await new Promise(r=>setTimeout(r,500));
  check("privateNotesNotPersisted",(await browser.storage.local.get("smartNotes")).smartNotes==="Saved note");
  localStorage.setItem("voidPrivacyCanary","preserve-extension-data");
  check("noPrivacyAlarmWhenNoDataSelected",!(await browser.alarms.get("void-privacy")));
  c.privacy.options.cache=true;await save(c);check("privacyAlarmCreated",!!(await browser.alarms.get("void-privacy")));
  c.privacy.options.cookies=true;await save(c);await run("privacy");check("privacyCookieDeletion",!(await browser.cookies.get({url:${JSON.stringify(origin)},name:"voidFixture"})));
  await browser.cookies.set({url:${JSON.stringify(origin)},name:"voidFixture",value:"scheduled-test"});
  browser.alarms.create("void-privacy",{when:Date.now()+1500});
  let scheduled=false;for(let i=0;i<100;i++){if(!(await browser.cookies.get({url:${JSON.stringify(origin)},name:"voidFixture"}))){scheduled=true;break}await new Promise(r=>setTimeout(r,100))}
  check("privacyScheduledCookieDeletion",scheduled);
  check("privacyPreservesExtensionLocalStorage",localStorage.getItem("voidPrivacyCanary")==="preserve-extension-data");localStorage.removeItem("voidPrivacyCanary");
  check("privacyPreservesPrivateCookies",(await browser.cookies.get({url:${JSON.stringify(origin)},name:"voidFixture",storeId:privateTab.cookieStoreId}))?.value==="private");
  await browser.windows.remove(privateWindow.id);
  c.privacy.enabled=false;await save(c);check("privacyAlarmRemoved",!(await browser.alarms.get("void-privacy")));
  c.images.enabled=false;c.font.enabled=false;await save(c);const restored=await browser.tabs.executeScript(tab.id,{code:"getComputedStyle(document.getElementById('text')).fontFamily"});check("fontDisableCleanup",!restored[0].includes("Courier New"));
  for(const suffix of ["/gesture-before","/fixture"]){
   await browser.tabs.update(tab.id,{active:true,url:${JSON.stringify(origin)}+suffix});
   for(let i=0;i<100;i++){const value=await browser.tabs.get(tab.id);if(value.status==="complete"&&value.url?.endsWith(suffix))break;await new Promise(r=>setTimeout(r,50))}
  }
  await apply(await browser.tabs.get(tab.id),true);await fetch(${JSON.stringify(origin)}+"/request-gesture",{method:"POST"});
  let navigated=false;for(let i=0;i<100;i++){if((await browser.tabs.get(tab.id)).url?.endsWith("/gesture-before")){navigated=true;break}await new Promise(r=>setTimeout(r,100))}
  check("mouseGestureTrustedBack",navigated);
  results.realSites={};
  c.font.enabled=true;await save(c);
  for(const [name,url]of [["wikipedia","https://www.wikipedia.org/"],["youtube","https://www.youtube.com/"]]){
   let live;
   try{
    live=await browser.tabs.create({url,active:true});let ready=false;
    for(let i=0;i<150;i++){const value=await browser.tabs.get(live.id);if(value.status==="complete"&&value.url?.startsWith("https://")){ready=true;break}await new Promise(r=>setTimeout(r,100))}
    if(!ready)throw Error("Live site load deadline exceeded");
    const target=await browser.tabs.get(live.id);await apply(target,true);
    if(name==="wikipedia"){
     const media=await run("media",target);
     const font=await browser.tabs.executeScript(target.id,{code:"(()=>{const p=document.createElement('p');p.textContent='VOID font probe';document.body.append(p);const value=getComputedStyle(p).fontFamily;p.remove();return value})()"});
     results.realSites[name]={status:"loaded",mediaCount:media.length,fontApplied:font[0].includes("Courier New")};
    }else{
     const shorts=await browser.tabs.executeScript(target.id,{code:"[...document.querySelectorAll('ytd-reel-shelf-renderer,ytd-rich-shelf-renderer[is-shorts]')].map(e=>getComputedStyle(e).display)"});
     results.realSites[name]={status:"loaded",shortsObserved:shorts[0].length,allObservedShortsHidden:shorts[0].length>0&&shorts[0].every(s=>s==='none')};
     const fixture=await browser.tabs.executeScript(target.id,{code:"(()=>{const e=document.createElement('ytd-reel-shelf-renderer');e.id='void-shorts-fixture';e.textContent='Synthetic Shorts test';document.body.append(e);return getComputedStyle(e).display})()"});
     check("youtubeSyntheticShortsHidden",fixture[0]==="none");
     c.youtube.enabled=false;await save(c);
     const clean=await browser.tabs.executeScript(target.id,{code:"(()=>{const e=document.getElementById('void-shorts-fixture');const shown=getComputedStyle(e).display!=='none';e.remove();return shown})()"});check("youtubeDisableCleanup",clean[0]);
     c.youtube.enabled=true;await save(c);
    }
   }catch(error){results.realSites[name]={status:"unverified",error:error.message}}
   finally{if(live)await browser.tabs.remove(live.id)}
  }
  const viewFor=async name=>{
   for(let i=0;i<100;i++){const view=browser.extension.getViews({type:"tab"}).find(w=>w.location.pathname.endsWith(name+".html")&&w.document.readyState==="complete");if(view)return view;await new Promise(r=>setTimeout(r,50))}
   throw Error("Own extension page did not load: "+name);
  };
  const capture=async(name,tab)=>{await browser.tabs.update(tab.id,{active:true});await new Promise(r=>setTimeout(r,200));const image=await browser.tabs.captureVisibleTab(tab.windowId,{format:"png"});await fetch(${JSON.stringify(origin)}+"/screenshot/"+name,{method:"POST",body:image})};
  const optionsTab=await browser.tabs.create({url:browser.runtime.getURL("options.html")});const optionsView=await viewFor("options");
  for(let i=0;i<100&&optionsView.document.querySelectorAll('#tools > section').length!==15;i++)await new Promise(r=>setTimeout(r,50));
  check("settingsCards",optionsView.document.querySelectorAll('#tools > section').length===15);await capture("options",optionsTab);
  await browser.windows.update(optionsTab.windowId,{width:420,height:760});await new Promise(r=>setTimeout(r,250));
  check("settingsNarrowNoOverflow",optionsView.document.documentElement.scrollWidth<=optionsView.innerWidth);await capture("options-narrow",optionsTab);
  results.settingsNarrowWidth=optionsView.innerWidth;await browser.windows.update(optionsTab.windowId,{width:1366,height:768});await browser.tabs.remove(optionsTab.id);
  const notesTab=await run("newtab",await browser.tabs.get(tab.id));const notesView=await viewFor("newtab");
  for(let i=0;i<100&&notesView.document.getElementById("notes").value!=="Saved note";i++)await new Promise(r=>setTimeout(r,50));
  check("newtabNotesRestored",notesView.document.getElementById("notes").value==="Saved note");
  const notesInput=notesView.document.getElementById("notes");notesInput.value="Saved via real input handler";notesInput.dispatchEvent(new notesView.Event("input",{bubbles:true}));
  await new Promise(r=>setTimeout(r,500));check("newtabInputAutosaved",(await browser.storage.local.get("smartNotes")).smartNotes==="Saved via real input handler");
  await capture("newtab",notesTab);await browser.windows.update(notesTab.windowId,{width:420,height:760});await new Promise(r=>setTimeout(r,250));
  check("newtabNarrowNoOverflow",notesView.document.documentElement.scrollWidth<=notesView.innerWidth);await capture("newtab-narrow",notesTab);
  results.newtabNarrowWidth=notesView.innerWidth;await browser.windows.update(notesTab.windowId,{width:1366,height:768});await browser.tabs.remove(notesTab.id);
  const reopened=await run("newtab",await browser.tabs.get(tab.id));const reopenedView=await viewFor("newtab");
  for(let i=0;i<100&&reopenedView.document.getElementById("notes").value!=="Saved via real input handler";i++)await new Promise(r=>setTimeout(r,50));
  check("newtabNotesSurviveReopen",reopenedView.document.getElementById("notes").value==="Saved via real input handler");await browser.tabs.remove(reopened.id);
  await save(defaults());
  results.optionsUrl=browser.runtime.getURL("options.html");
  results.panelUrl=browser.runtime.getURL("panel.html");
  results.ok=true;
 }catch(error){results.ok=false;results.error=error.message+" | "+(error.stack||"")}
 await fetch(${JSON.stringify(origin)}+"/report",{method:"POST",body:JSON.stringify(results)});
})()
`);
const syntax=spawnSync(process.execPath,["--check",path.join(dir,"self-test.js")],{stdio:"inherit"});
if(syntax.status!==0)throw Error("Generated Gecko test script is invalid");
if(process.env.VOID_PREPARE_ONLY){server.close();console.log("Generated Gecko test syntax passed");process.exit(0)}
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
 session=await api("/session",{capabilities:{alwaysMatch:{"browserName":"firefox",unhandledPromptBehavior:"ignore","moz:firefoxOptions":{binary:path.resolve(firefox),args:["-headless"],prefs:{"network.dns.localDomains":"google.test","privacy.userContext.enabled":true}}}}});
 try{
  const response=await fetch("https://addons.mozilla.org/api/v5/addons/addon/ublock-origin/",{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error("AMO HTTP "+response.status);
  const addon=await response.json(),file=addon.current_version.file,url=new URL(file.url);
  if(url.hostname!=="addons.mozilla.org"&&url.hostname!=="addons.mozilla.net")throw Error("Unexpected AMO host");
  const download=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!download.ok)throw Error("XPI HTTP "+download.status);
  const bytes=Buffer.from(await download.arrayBuffer());if(bytes.length>10*1024*1024)throw Error("XPI too large");
  if(file.hash&&file.hash!=="sha256:"+createHash("sha256").update(bytes).digest("hex"))throw Error("AMO checksum mismatch");
  fs.writeFileSync(".tools/ublock-signed.xpi",bytes);
  const id=await api("/session/"+session.sessionId+"/moz/addon/install",{path:path.resolve(".tools/ublock-signed.xpi"),temporary:false});
  otherExtension={name:"uBlock Origin",version:addon.current_version.version,id,status:"signed-addon-installed"};
 }catch(error){otherExtension={name:"uBlock Origin",status:"unverified",error:error.message}}
 await api("/session/"+session.sessionId+"/moz/addon/install",{path:path.resolve(process.env.VOID_SMART_TEST_XPI || ".tools/smart-gecko-test.xpi"),temporary:true,allowPrivateBrowsing:true});
 for(let i=0;i<600&&!report;i++){
  if(needsInput){
   needsInput=false;
   const handles=await api("/session/"+session.sessionId+"/window/handles");
   await api("/session/"+session.sessionId+"/window",{handle:handles.at(-1)});
   const element=await api("/session/"+session.sessionId+"/element",{using:"css selector",value:"#entry"});
   await api("/session/"+session.sessionId+"/element/"+element["element-6066-11e4-a52e-4f735466cecf"]+"/value",{text:";hello "});
  }
  if(needsZoom||needsGesture){
   const gesture=needsGesture;needsZoom=false;needsGesture=false;
   const handles=await api("/session/"+session.sessionId+"/window/handles");await api("/session/"+session.sessionId+"/window",{handle:handles.at(-1)});
   if(gesture)await api("/session/"+session.sessionId+"/actions",{actions:[{type:"key",id:"keyboard",actions:[{type:"keyDown",value:"\uE00A"}]}]});
   await api("/session/"+session.sessionId+"/actions",{actions:[{type:"pointer",id:"mouse",parameters:{pointerType:"mouse"},actions:[{type:"pointerMove",origin:"viewport",x:gesture?400:100,y:150,duration:0},{type:"pointerDown",button:0},{type:"pointerMove",origin:"viewport",x:gesture?100:350,y:gesture?150:260,duration:250},{type:"pointerUp",button:0}]}]});
   if(gesture)await api("/session/"+session.sessionId+"/actions",{actions:[{type:"key",id:"keyboard",actions:[{type:"keyUp",value:"\uE00A"}]}]});
  }
  try{const text=await api("/session/"+session.sessionId+"/alert/text");if(text.startsWith("P · A · E · S Smart Tools:")){await api("/session/"+session.sessionId+"/alert/accept",{});consentPrompts++}}catch{}
  await new Promise(r=>setTimeout(r,100));
 }
 if(!report)throw Error("Gecko tool tests timed out");
 report.previewCookieOmitted=previewCookie===null?null:previewCookie==="";
 report.mainTabCookieSent=mainCookieHeader?.includes("voidFixture")??null;
 report.cookieConsentPrompts=consentPrompts;
 report.otherExtension=otherExtension;
 report.pageDiagnostics=pageDiagnostics;
 if(previewCookie){report.ok=false;report.error="Link Preview sent cookies";}
 fs.writeFileSync(".tools/smart-gecko-results.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.ok)throw Error(report.error);
}catch(error){
 report ||= {};report.ok=false;report.controllerError=error.message;
 fs.writeFileSync(".tools/smart-gecko-results.json",JSON.stringify(report,null,2));
 throw error;
}finally{
 if(session)await fetch("http://127.0.0.1:"+port+"/session/"+session.sessionId,{method:"DELETE"}).catch(()=>{});
 driver.kill();server.close();
}
