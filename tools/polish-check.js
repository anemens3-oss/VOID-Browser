const {_electron}=require("playwright-core"),fs=require("fs"),path=require("path"),assert=require("assert");
const out=path.resolve(process.env.VOID_QA_DIR ? path.join(process.env.VOID_QA_DIR,"polish-check") : "release/Build-Logs/r5"),tmp=fs.mkdtempSync(path.resolve(".tools/polish-"));
fs.mkdirSync(out,{recursive:true});
const user=path.join(tmp,"VOID Profile");
fs.mkdirSync(user);
const sizes=[[214,126],[408,328]];
const custom=sizes.map(([w,h],i)=>{
 const id="sample"+i,dir=path.join(tmp,id);
 fs.mkdirSync(dir);
 fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify({name:id,version:"1.0",manifest_version:3,action:{default_popup:"index.html"}}));
 fs.writeFileSync(path.join(dir,"index.html"),'<!doctype html><style>body{margin:0;width:'+w+'px;height:'+h+'px;background:white}</style><button>Sample</button>');
 return {id,dir,name:id,enabled:true,pinned:true,version:"1.0"};
});
fs.writeFileSync(path.join(user,"addons.json"),JSON.stringify({custom}));
(async()=>{
const app=await _electron.launch({executablePath:path.resolve(process.argv[2]||".tools/electron/electron.exe"),args:process.argv[2]?[]:["."],env:{...process.env,PORTABLE_EXECUTABLE_DIR:tmp}});
try{
 const ui=await app.firstWindow();
 ui.setDefaultTimeout(6000);
 ui.on("pageerror",e=>console.error(e.message));
 await ui.locator("#launch").waitFor({state:"detached",timeout:14000});
 const cmd=(key,v)=>ui.evaluate(([k,v])=>window.void.command(k,v),[key,v]);
 await cmd("welcome");
 await cmd("prefs",{designProfile:"chrome",bookmarksBar:true});
 await ui.locator("#bookmarksBar").waitFor();
 await ui.screenshot({path:path.join(out,"initial.png")});
 await cmd("addBookmark",{title:"ДлинноеНазвание".repeat(12),url:"https://example.org/"});
 await ui.locator(".bmScroll button").first().waitFor();
 for(const [i,expected] of sizes.entries()){
  const icon=ui.locator('#extToolbar [data-val=sample'+i+']');
  const [p]=await Promise.all([app.waitForEvent("window",{timeout:8000}),icon.click()]);
  await p.locator("button").waitFor({timeout:5000});
  await p.waitForTimeout(500);
  const rect=await p.evaluate(()=>[innerWidth,innerHeight,screenX,screenY]);
  const pos=await icon.evaluate(b=>[screenX+b.getBoundingClientRect().right,screenY+b.getBoundingClientRect().bottom]);
  console.log("popup",i,rect,pos);
  assert.deepEqual(rect.slice(0,2),expected);
  assert(Math.abs(rect[2]+rect[0]-pos[0])<10 && Math.abs(rect[3]-pos[1])<14);
  await p.bringToFront();
  await Promise.all([p.waitForEvent("close",{timeout:3000}),p.keyboard.press("Escape").catch(()=>{})]);
 }
 const before=await cmd("state");
 await ui.locator('#nav [data-act=openCws]').click();
 await ui.waitForFunction(()=>document.querySelector("#address").value.includes("chromewebstore.google.com"));
 const after=await cmd("state");
 assert.equal(after.tabs.length,before.tabs.length+1);
 await ui.locator(".tab").first().locator("button").first().click();
 assert.equal((await cmd("state")).activeId,before.activeId);
 await cmd("close",after.activeId);
 await cmd("new");
 console.log("store and return OK");
 for(let i=0;i<5;i++) await cmd("new");
 const results=[];
 for(const [width,height] of [[1920,1080],[1600,900],[1366,768],[1280,720],[1024,768],[790,620]]){
  await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes("ui.html")).setContentSize(...size),[width,height]);
  for(const id of Object.keys(require("../src/design-profiles/profiles").designProfiles)){
   await cmd("prefs",{designProfile:id,glass:true,alpha:60,blur:14});
   await ui.locator("body.profile-"+id).waitFor();
   await ui.waitForFunction(()=>document.querySelector("#designProfileStyle").sheet);
   await ui.waitForTimeout(250);
   const state=await ui.evaluate(()=>({w:innerWidth,h:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,clipped:[...document.querySelectorAll("#nav>button,#bookmarksBar>button,#address")].filter(b=>b.offsetWidth&&b.getBoundingClientRect().right>innerWidth+1).map(b=>b.title||b.id)}));
   const spill=await ui.locator('.home button[data-act="go"] > .cut').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>n.parentElement.getBoundingClientRect().width+1).length);
   assert.equal(spill,0,"label overflow "+id+" "+width);
   results.push({id,...state,spill});
   await ui.screenshot({path:path.join(out,id+"-"+width+".jpg"),quality:73});
   if([790,1920].includes(width)){
    const activeTab=ui.locator(".tabs .tab.active").first();
    await activeTab.evaluate(el=>el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"}));
    const cross=activeTab.locator('[data-act=close]');
    await cross.hover();
    assert.equal(await cross.evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
    const inactive=ui.locator(".tabs .tab:not(.active)").first();
    await inactive.hover();
    await ui.waitForTimeout(170);
    await ui.waitForFunction(()=>[...document.querySelectorAll(".tabs .tab:not(.active)")].some(el=>el.matches(":hover")&&getComputedStyle(el).backgroundColor==="rgba(0, 0, 0, 0)"),null,{timeout:2500}).catch(async()=>{
      throw Error(id+" hover: "+await inactive.evaluate(el=>[el.matches(":hover"),getComputedStyle(el).backgroundColor]));
    });
    await activeTab.evaluate(el=>el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"}));
    const checks=await ui.evaluate(()=>[...document.querySelectorAll("button:has(> svg:only-child)")].flatMap(b=>{
     const r=b.getBoundingClientRect(),s=b.firstElementChild.getBoundingClientRect();
     return r.width && s.width && (Math.abs(r.left+r.width/2-s.left-s.width/2)>1 || Math.abs(r.top+r.height/2-s.top-s.height/2)>1)?[b.title]:[];
    }));
    if(checks.length)console.log(id,"offset",checks);
    await cmd("panel","studio");
    await ui.locator("#gradCanvas").waitFor();
    await ui.waitForTimeout(360);
    const gutter=await ui.locator(".control .wrap").evaluate(async el=>{
      await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));
      return el.parentElement.getBoundingClientRect().right-el.getBoundingClientRect().right;
    });
    if(Math.abs(gutter)>5){console.error(id,"gutter",gutter);process.exitCode=1;}
    await ui.screenshot({path:path.join(out,id+"-studio-"+width+".jpg")});
    await ui.locator("#gradCanvas").evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await ui.waitForTimeout(180);
    await ui.screenshot({path:path.join(out,id+"-gradient-"+width+".jpg")});
    await cmd("panel","");
   }
  }
  console.log(width,results.slice(-11).filter(r=>r.overflow||r.clipped.length));
 }
 fs.writeFileSync(path.join(out,"sizes.json"),JSON.stringify(results,null,2));
 await cmd("panel","studio");
 await ui.locator('[data-pref=grain]').press("End");
 await ui.waitForTimeout(300);
 assert.equal((await cmd("state")).prefs.grain,16);
 await ui.locator('[data-grad-type=linear]').click();
 await ui.waitForTimeout(250);
 await ui.locator("#gradAngle").press("Home");
 await ui.waitForTimeout(300);
 const state=await cmd("state");
 assert.equal(state.spaces[state.space].gradient.angle,0);
 console.log("grain, gradient angle and tab hover OK");
}finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
