import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
let app;
const profile=path.resolve(".tools/layout15-"+Date.now());
async function launch(){
  app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+profile]});
  await app.firstWindow();let page;
  for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
  assert(page);await page.waitForFunction(()=>window.void);
  return {page,cmd:(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v])};
}
async function close(){if(app){const p=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);if(p.exitCode===null)p.kill();app=null;}}
try {
  let {page,cmd}=await launch();
  await cmd("welcome",{reason:"skipped"});await cmd("prefs",{launchSplash:false});await page.keyboard.press("Escape");
  await cmd("new");await cmd("new");
  let state=await cmd("state");
  const ids=state.tabs.filter(t=>t.space===state.space).map(t=>t.id);
  await cmd("group",{id:ids.at(-1),name:"Работа",color:"#81c784"});
  await cmd("moveGroup",{name:"Работа",beforeId:ids[0]});
  await page.waitForFunction(()=>document.querySelector('[data-drag-group="Работа"]'));
  const groupFirst=await page.locator("#strip .tabs").evaluate(e=>e.firstElementChild?.getAttribute("data-drag-group"));
  assert.equal(groupFirst,"Работа");
  const profiles=["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"];
  for(const id of profiles){
    await cmd("prefs",{designProfile:id});await page.waitForFunction(x=>document.body.classList.contains("profile-"+x),id);
    await cmd("widgetUpdate",{enabled:{world:true,timer:true}});
    await page.waitForTimeout(250);
    if(process.env.VOID_VISUAL){
      fs.mkdirSync(".tools/stage15-visual",{recursive:true});
      await page.screenshot({path:".tools/stage15-visual/"+id+".png",animations:"disabled"});
    }
    const r=await page.evaluate(()=>{
      const dock=document.querySelector(".wDock"),list=document.querySelector("#strip .tabs"),space=document.querySelector("#strip .classicSpace");
      const rect=dock?.getBoundingClientRect();
      const overlaps=rect?.width>0 && [...document.querySelectorAll("#surface .home form, #surface .home button, #surface .home a, #surface .home input")]
        .some(e=>{const r=e.getBoundingClientRect();return r.width && r.height && r.left<rect.right && r.right>rect.left && r.top<rect.bottom && r.bottom>rect.top;});
      return {dock:dock?.getBoundingClientRect().width,list:list&&{width:list.clientWidth,scroll:list.scrollWidth,overflow:list.dataset.overflow},
        space:space&&getComputedStyle(space).marginLeft,overlaps};
    });
    if(r.dock)assert(r.dock<=421,id+" compact widgets");
    assert(!r.overlaps,id+" widgets must not cover home controls");
    if(r.list && r.list.scroll<=r.list.width+1)assert.equal(r.list.overflow,"false",id+" no unnecessary scroll");
    if(r.space)assert.equal(r.space,"0px",id+" space button in flow");
    console.log(id,JSON.stringify(r));
  }
  await cmd("prefs",{designProfile:"chrome"});
  const extra=[];
  for(let i=0;i<12;i++){
    await cmd("new");const st=await cmd("state");extra.push(st.tabs.findLast(t=>t.active)?.id || st.tabs.at(-1).id);
  }
  await page.waitForFunction(()=>document.querySelector("#strip .tabs")?.dataset.overflow==="true");
  for(const id of extra)await cmd("close",id);
  await page.waitForFunction(()=>document.querySelector("#strip .tabs")?.dataset.overflow==="false");
  await cmd("prefs",{designProfile:"void",colorScheme:"ocean",theme:"dark",style:"Dark"});
  await page.waitForFunction(()=>document.body.classList.contains("scheme-ocean"));
  const color=()=>page.locator("#surface").evaluate(e=>getComputedStyle(e).getPropertyValue("--bg").trim());
  const ocean=await color();
  await cmd("prefs",{colorScheme:"ruby"});await page.waitForFunction(()=>document.body.classList.contains("scheme-ruby"));
  assert.notEqual(await color(),ocean,"VOID palette must change");
  await page.waitForTimeout(700);
  await page.screenshot({path:".tools/stage15-void-ruby.png"});
  await close();({page,cmd}=await launch());
  assert.equal((await cmd("state")).prefs.colorScheme,"ruby");
  console.log("Stage 15 layout and palette persistence passed");
}finally{await close();}
