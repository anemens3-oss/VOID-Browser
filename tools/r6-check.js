const {_electron}=require("playwright-core"),fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const out=path.resolve("release/R6-QA"),tmp=fs.mkdtempSync(path.resolve(".tools/r6-"));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const started=Date.now();
 const app=await _electron.launch({executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),args:process.argv[2]?[]:["."],env:{...process.env,PORTABLE_EXECUTABLE_DIR:tmp}});
 const log={errors:[],warnings:[],profiles:[]};
 try{
  const ui=await app.firstWindow();
  ui.setDefaultTimeout(6500);
  ui.on("pageerror",e=>log.errors.push(e.message));
  ui.on("console",m=>{if(["error","warning"].includes(m.type()))log.warnings.push(m.text().slice(0,200))});
  const cmd=(key,v)=>ui.evaluate(([k,v])=>window.void.command(k,v),[key,v]);
  await ui.locator("#launch").waitFor({state:"detached",timeout:14000});
  await cmd("welcome");
  await ui.locator("#address").waitFor();
  log.startupMs=Date.now()-started;
  const shot=name=>ui.screenshot({path:path.join(out,name+".png")});
  await shot("initial");
  const size=(w,h)=>app.evaluate(({BrowserWindow},args)=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("ui.html")).setContentSize(...args),[w,h]);
  for(let i=0;i<5;i++)await cmd("new");
  for(const [w,h] of [[1280,800],[800,640]]){
   await size(w,h);
   for(const id of Object.keys(require("../src/design-profiles/profiles").designProfiles)){
    await cmd("prefs",{designProfile:id});
    await ui.locator("body.profile-"+id).waitFor();
    await ui.waitForTimeout(420);
    const check=await ui.evaluate(()=>{
      const all=[...document.querySelectorAll("button,input,select")].filter(n=>n.offsetWidth);
      const cut=all.filter(n=>n.closest("#nav,.home,#rail")&&n.getBoundingClientRect().right>innerWidth+2);
      return {overflow:document.documentElement.scrollWidth-innerWidth,clipped:cut.map(n=>n.id||n.title),unnamed:all.filter(n=>!n.getAttribute("aria-label")&&!n.title&&!n.innerText&&!n.placeholder&&!n.value).length,compact:all.filter(n=>n.offsetWidth<44||n.offsetHeight<44).length};
    });
    log.profiles.push({id,w,...check});
    await shot(id+w);
   }
  }
  await ui.locator('[data-act=aiToggleDrawer]:visible').first().click();
  await ui.locator("#aiInput").waitFor();
  await shot("chat-empty");
  const file=ui.locator("#chatFile");
  await file.setInputFiles({name:"notes.md",mimeType:"text/plain",buffer:Buffer.from("Test text")});
  await ui.waitForFunction(()=>document.querySelector("#aiInput").value==="Test text");
  await ui.locator("#aiInput").press("Enter");
  await ui.waitForTimeout(600);
  await shot("chat-error");
  await ui.evaluate(()=>{
    aiState.messages=[{role:"user",content:"Как прочитать заголовок страницы?"},{role:"assistant",content:"**Заголовок** доступен в свойстве `document.title`.\n```js\nconst title = document.title;\nconsole.log(title);\n```\n[Документация](https://developer.mozilla.org/) <i>текст</i>"}];
    renderAiDrawer();
  });
  assert.equal(await ui.locator(".snippet code").count(),1);
  assert.equal(await ui.locator(".aiMsgBody i").count(),0);
  await shot("chat-code");
  await ui.locator("[data-act=aiCloseDrawer]").click();
  const elapsed=[];
  for(let i=0;i<6;i++){
    const start=Date.now();
    await ui.locator(".tabs .tab:visible").nth(i).locator("[data-act=select]").click();
    elapsed.push(Date.now()-start);
  }
  log.switchClickMs=elapsed;
  log.frameMs=await ui.evaluate(async()=>{let a=performance.now();for(let i=0;i<30;i++)await new Promise(r=>requestAnimationFrame(r));return (performance.now()-a)/30});
  log.processes=await app.evaluate(({app})=>app.getAppMetrics().map(m=>({type:m.type,kb:m.memory.workingSetSize,cpu:m.cpu.percentCPUUsage})));
  console.log(log.startupMs,log.errors,log.warnings.slice(0,2),log.profiles.filter(p=>p.overflow||p.clipped.length));
  assert.equal(log.errors.length,0);
 }finally{fs.writeFileSync(path.join(out,"results.json"),JSON.stringify(log,null,2));await app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
