import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {spawn,spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
const out=path.resolve('.tools/container-evidence');fs.mkdirSync(out,{recursive:true});
let report,needPopup=false;const hits=[];
const pageScript=fs.readFileSync('tools/fixtures/containers-page.js'),worker=fs.readFileSync('tools/fixtures/containers-worker.js');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/report'||u.pathname==='/progress'){
  const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{const value=JSON.parse(Buffer.concat(chunks));if(u.pathname==='/report')report=value;else{console.log('Container step',value.name);fs.appendFileSync(path.join(out,'progress.jsonl'),JSON.stringify(value)+'\n')}res.end('ok')});return;
 }
 if(u.pathname==='/popup-request'){needPopup=true;res.end('ok');return}
 if(['/screenshot','/screenshot-cards','/screenshot-narrow'].includes(u.pathname)){const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{const image=Buffer.concat(chunks).toString();if(image.startsWith('data:image/png;base64,')&&image.length<16000000)fs.writeFileSync(path.join(out,u.pathname==='/screenshot'?'manager.png':u.pathname.slice(1)+'.png'),Buffer.from(image.split(',')[1],'base64'));res.end('ok')});return}
 if(u.pathname==='/hits'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(hits));return}
 hits.push({path:u.pathname,cookie:req.headers.cookie||''});res.setHeader('Cache-Control','no-store');
 if(u.pathname==='/containers/page.js'){res.setHeader('Content-Type','text/javascript');res.end(pageScript);return}
 if(u.pathname==='/containers/sw.js'){res.setHeader('Content-Type','text/javascript');res.end(worker);return}
 if(u.pathname==='/containers/whoami'){res.end(req.headers.cookie||'');return}
 if(u.pathname==='/redirect'){res.writeHead(302,{Location:'/redirect-target'});res.end();return}
 if(u.pathname==='/manual-redirect'){res.writeHead(302,{Location:'http://www.google.test:'+server.address().port+'/manual-final'});res.end();return}
 if(u.pathname==='/pixel.png'){res.setHeader('Content-Type','image/png');res.end(fs.readFileSync('src/branding/void-logo-1.png'));return}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset=utf-8><title>VOID Container Fixture</title><p>Local account isolation</p><img src=/pixel.png><button id=popup>Open popup</button><script src=/containers/page.js></script>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
function pack(source,dir,extra,permissions){
 fs.cpSync(source,dir,{recursive:true});const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
 m.permissions=[...new Set([...m.permissions,...permissions])];m.background.scripts.push(extra.name);fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(m));fs.writeFileSync(path.join(dir,extra.name),extra.code);
 const syntax=spawnSync(process.execPath,['--check',path.join(dir,extra.name)],{stdio:'inherit'});if(syntax.status!==0)throw Error('Generated test syntax failed');
 const result=spawnSync('pwsh',['-NoProfile','-Command',"Compress-Archive -Path (Join-Path $env:VOID_ADDON_DIR '*') -DestinationPath $env:VOID_ADDON_ZIP -Force"],{env:{...process.env,VOID_ADDON_DIR:dir,VOID_ADDON_ZIP:dir+'.zip'},stdio:'inherit',windowsHide:true});if(result.status!==0)throw Error('Test packaging failed');fs.copyFileSync(dir+'.zip',dir+'.xpi');return dir+'.xpi';
}
const container=pack('src/containers/firefox',path.resolve('.tools/containers-test'),{name:'containers-test.js',code:fs.readFileSync('tools/fixtures/containers-self-test.js','utf8').replaceAll('__ORIGIN__',JSON.stringify(origin))},['cookies','tabs','nativeMessaging','webRequest','webRequestBlocking','<all_urls>']);
const smart=pack('src/smart-tools/firefox',path.resolve('.tools/containers-smart-test'),{name:'container-bridge.js',code:`browser.runtime.onMessageExternal.addListener(async(msg,sender)=>{if(sender.id!=='containers@voidbrowser.space'||msg.type!=='containerFixture')throw Error('Denied');await loaded;const c=defaults();c.media.enabled=true;c.font.enabled=true;c.font.options.family='Courier New';await save(c);const tab=await browser.tabs.get(msg.tabId);const media=await run('media',tab);const value=await run('font',tab);return {media:media.length,font:value.family==='Courier New'}})`},['tabs','downloads','cookies','<all_urls>']);
const port=4478,driver=spawn(path.resolve(process.env.VOID_GECKODRIVER||'.tools/driver/geckodriver.exe'),['--port',String(port)],{stdio:'ignore',windowsHide:true});
let session;async function api(route,body){const res=await fetch('http://127.0.0.1:'+port+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const result=await res.json();if(result.value?.error)throw Error(JSON.stringify(result.value));return result.value}
const profile=path.resolve('.tools/container-engine-profile-'+Date.now());fs.mkdirSync(profile);const results=[];
const belongs=(name,id)=>new RegExp('(?:\\^|&)userContextId='+id+'(?:&|$)').test(name);
function storedData(stores){
 const base=path.join(profile,'storage/default');
 return stores.map(store=>{const id=store.replace('firefox-container-','');return {store,origins:(fs.existsSync(base)?fs.readdirSync(base):[]).filter(name=>belongs(name,id)).map(name=>{
  const dir=path.join(base,name),files=fs.readdirSync(dir,{recursive:true}).filter(file=>fs.statSync(path.join(dir,file)).isFile());
  let cache=null;const file=path.join(dir,'cache/caches.sqlite');if(fs.existsSync(file)){const db=new DatabaseSync(file,{readOnly:true});try{cache=Object.fromEntries(['caches','entries','storage','request_headers','response_headers','response_url_list','security_info'].map(table=>[table,db.prepare('SELECT count(*) AS n FROM '+table).get().n]))}finally{db.close()}}
  return {origin:name,files,cache};
 })}});
}
try{
 for(let i=0;i<100;i++){try{await api('/status');break}catch{await new Promise(r=>setTimeout(r,100))}}
 for(const phase of [1,2]){
  report=null;session=await api('/session',{capabilities:{alwaysMatch:{browserName:'firefox','moz:firefoxOptions':{binary:process.env.VOID_FIREFOX||'C:/Program Files/Mozilla Firefox/firefox.exe',args:['-headless','-profile',profile],prefs:{'network.dns.localDomains':'google.test,www.google.test','privacy.userContext.enabled':true}}}}});
  if(path.resolve(session.capabilities['moz:profile']).toLowerCase()!==profile.toLowerCase())throw Error('Driver did not use the isolated requested profile');
  if(phase===1&&fs.existsSync('.tools/ublock-signed.xpi'))await api('/session/'+session.sessionId+'/moz/addon/install',{path:path.resolve('.tools/ublock-signed.xpi'),temporary:false});
  await api('/session/'+session.sessionId+'/moz/addon/install',{path:smart,temporary:true});
  await api('/session/'+session.sessionId+'/moz/addon/install',{path:container,temporary:true});
  for(let i=0;i<1200&&!report;i++){
   if(needPopup){needPopup=false;const handles=await api('/session/'+session.sessionId+'/window/handles');for(const handle of handles){await api('/session/'+session.sessionId+'/window',{handle});const url=await api('/session/'+session.sessionId+'/url');if(url.endsWith('?popup=1')){const el=await api('/session/'+session.sessionId+'/element',{using:'css selector',value:'#popup'});await api('/session/'+session.sessionId+'/element/'+el['element-6066-11e4-a52e-4f735466cecf']+'/click',{});break}}}
   await new Promise(r=>setTimeout(r,100));
  }
  if(!report)throw Error('Container test timeout');results.push(report);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(report,null,2));
  if(!report.ok||report.phase!==phase)throw Error(report.error||'Profile persistence phase mismatch');
  if(phase===2){
   // contextualIdentities.remove resolves before Gecko's clear-data service has
   // completed. Observe that service while the engine is still running; quitting
   // first can interrupt its asynchronous cleanup.
   const base=path.join(profile,'storage/default'),ids=[report.deletedStore,report.temporaryStore].map(id=>id.replace('firefox-container-',''));
   let names=[];for(let i=0;i<200;i++){names=fs.existsSync(base)?fs.readdirSync(base).filter(name=>ids.some(id=>new RegExp('(?:\\^|&)userContextId='+id+'(?:&|$)').test(name))):[];if(!names.length)break;await new Promise(r=>setTimeout(r,100))}
   const inventory=names.map(name=>({origin:name,files:fs.readdirSync(path.join(base,name),{recursive:true}).map(file=>{const stat=fs.statSync(path.join(base,name,file));return {file,bytes:stat.size,directory:stat.isDirectory()}})}));
   fs.writeFileSync(path.join(out,'cleanup-before-quit.json'),JSON.stringify(inventory,null,2));
  }
  await fetch('http://127.0.0.1:'+port+'/session/'+session.sessionId,{method:'DELETE'});session=null;
  if(phase===1){const baseline=storedData([report.storeA,report.storeB]);fs.writeFileSync(path.join(out,'storage-before.json'),JSON.stringify(baseline,null,2));if(baseline.some(row=>!row.origins.some(o=>o.cache?.entries>0&&o.files.some(f=>f.startsWith('idb')))))throw Error('Missing populated storage baseline for deletion proof')}
 }
 const deleted=[results[1].deletedStore,results[1].temporaryStore],remaining=storedData(deleted);
 // Gecko may retain an empty Cache Storage schema and quota metadata. Verify
 // actual records/bodies, not just directory names. Never remove engine files.
 const residual=remaining.some(row=>row.origins.some(o=>o.files.some(f=>!['.metadata-v2','cache/.padding','cache/caches.sqlite','cache/caches.sqlite-shm','cache/caches.sqlite-wal'].includes(f.replaceAll('\\','/')))||o.cache&&Object.values(o.cache).some(n=>n!==0)));
 const cookies=new DatabaseSync(path.join(profile,'cookies.sqlite'),{readOnly:true});let remainingCookies;try{remainingCookies=cookies.prepare('SELECT originAttributes FROM moz_cookies').all().filter(row=>deleted.some(store=>belongs(row.originAttributes,store.replace('firefox-container-','')))).length}finally{cookies.close()}
 fs.writeFileSync(path.join(out,'deletion.json'),JSON.stringify({deletedStores:deleted,remaining,remainingCookies,logicalDataRemoved:!residual&&remainingCookies===0},null,2));if(residual||remainingCookies)throw Error('Deleted container still has web data');
 console.log('Real Gecko isolation, restart and deletion passed');
}finally{if(session)await fetch('http://127.0.0.1:'+port+'/session/'+session.sessionId,{method:'DELETE'}).catch(()=>{});driver.kill();server.close()}
