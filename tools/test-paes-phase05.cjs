const {_electron}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const out=path.resolve('.tools/paes-phase05-evidence');fs.mkdirSync(out,{recursive:true});
const profile=path.join(out,'profile-'+Date.now());let app;const requests=[];
const server=http.createServer((req,res)=>{requests.push({url:req.url,headers:req.headers});res.setHeader('content-type','text/html');res.end('<title>PAES network test</title><p>Real request fixture</p>')});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
try{
 app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON||'node_modules/electron/dist/electron.exe'),args:[...(process.env.VOID_PACKAGED?[]:['.']),'--user-data-dir='+profile,'--remote-debugging-port=9335'],timeout:30000});
 const errors=[];const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));await page.waitForFunction(()=>window.void);
 const cmd=(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v]);await cmd('welcome',{reason:'skipped'});await cmd('prefs',{ecoMode:false,motion:true,designProfile:'void',clock:true});
 await page.keyboard.press('Escape');await page.waitForSelector('#nav');assert.equal(await page.title(),'P · A · E · S');
 await page.screenshot({path:path.join(out,'newtab.png')});
 await cmd('prefs',{ecoMode:true});await page.waitForFunction(()=>document.body.classList.contains('still'));
 let motion=await page.evaluate(()=>({animations:document.getAnimations().filter(a=>a.playState==='running').length,button:getComputedStyle(document.querySelector('#nav button')).transitionDuration,before:getComputedStyle(document.querySelector('#nav button'),'::before').animationName}));assert.equal(motion.animations,0);assert.equal(motion.button,'0s');
 await cmd('prefs',{ecoMode:false});await page.waitForFunction(()=>!document.body.classList.contains('still'));
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(100);assert.equal(await page.locator('#nav button').first().evaluate(e=>getComputedStyle(e).transitionDuration),'0s');await page.emulateMedia({reducedMotion:'no-preference'});
 await cmd('prefs',{protectionProfile:'strict'});let prefs=(await cmd('state')).prefs;assert.equal(prefs.referrerPolicy,'no-referrer');assert.equal(prefs.thirdPartyCookies,false);
 await cmd('go',origin+'/page?utm_source=fixture&keep=a%20b');await page.waitForTimeout(800);
 const hit=requests.find(x=>x.url==='/page?keep=a%20b');assert(hit,'Tracking parameter must be removed before the final GET');assert.equal(hit.headers['sec-gpc'],'1');
 await cmd('prefs',{protectionProfile:'standard'});await cmd('prefs',{globalPrivacyControl:false});assert.equal((await cmd('state')).prefs.protectionProfile,'custom');
 await cmd('panel','security');await page.waitForTimeout(150);await page.screenshot({path:path.join(out,'security.png')});
 await cmd('panel','performance');await page.waitForTimeout(100);await page.screenshot({path:path.join(out,'eco-settings.png')});
 await cmd('panel','');await cmd('home');await cmd('widgetUpdate',{enabled:{world:true,timer:true,notes:true}});await page.waitForTimeout(150);await page.screenshot({path:path.join(out,'widgets.png')});
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(800,650));await page.waitForTimeout(150);await page.screenshot({path:path.join(out,'narrow.png')});
 const layouts=[];
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1280,820));
 for(const id of ['chrome','firefox','edge','safari','opera','brave','vivaldi','opera-gx','arc','zen','void']){
  await cmd('prefs',{designProfile:id});assert.equal((await cmd('state')).prefs.designProfile,id);await page.waitForFunction(x=>document.body.classList.contains('profile-'+x),id);
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await page.screenshot({path:path.join(out,id+'-widgets.png')});
  await cmd('panel','security');await page.waitForTimeout(70);await page.screenshot({path:path.join(out,id+'-security.png')});
  layouts.push({id,horizontalOverflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});await cmd('panel','');
 }
 assert(layouts.every(x=>!x.horizontalOverflow));assert(!/PÂ|PAES\/|P·A·E·S\//i.test(hit.headers['user-agent']));
 assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({ok:true,motion,network:hit,errors,profile,layouts},null,2));console.log('PAES branding, Eco/reduced-motion, presets, real GPC request and tracking cleanup passed');
 if(process.env.PAES_INTERACTIVE)await new Promise(r=>setTimeout(r,120000));
}finally{server.close();if(app)await app.close()}})().catch(e=>{console.error(e);process.exitCode=1});
