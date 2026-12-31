(async()=>{
 const ORIGIN=__ORIGIN__,root=ORIGIN+"/containers/fixture",results={};
 const check=(name,value)=>{if(!value)throw Error(name);results[name]=true;void fetch(ORIGIN+"/progress",{method:"POST",body:JSON.stringify({name})})};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const loaded=async tab=>{for(let i=0;i<150;i++){const t=await browser.tabs.get(tab.id);if(t.status==="complete"&&t.url?.includes("/containers/fixture")){const ready=await browser.tabs.executeScript(t.id,{code:"document.documentElement.dataset.fixtureReady==='true'"});if(ready[0])return t}await pause(50)}throw Error("Fixture load failed")};
 const page=async(tab,action="read",value)=>{
  await loaded(tab);await browser.tabs.executeScript(tab.id,{code:"delete document.documentElement.dataset.result;document.documentElement.dataset.request="+JSON.stringify(JSON.stringify({action,value}))});
  for(let i=0;i<150;i++){const r=await browser.tabs.executeScript(tab.id,{code:"document.documentElement.dataset.result||null"});if(r[0]){const value=JSON.parse(r[0]);if(value.error)throw Error(value.error);return value}await pause(50)}throw Error("Page storage request timed out");
 };
 const pendingFor=async tab=>{for(let i=0;i<100;i++){const pair=Object.entries(VoidContainers.pending()).find(([,x])=>x.tabId===tab.id&&x.choiceTab);if(pair)return pair;await pause(50)}throw Error("Missing container confirmation: "+JSON.stringify(VoidContainers.pending()))};
 try{
  await VoidContainers.ready;
  const seed=(await browser.storage.local.get("containerTestSeed")).containerTestSeed;
  if(!seed){
   const start=performance.now(),initial=await VoidContainers.initialize();results.timings={initializeMs:performance.now()-start};check("sixDefaults",initial.items.length===6);
   const a=initial.items[0],b=initial.items[1];results.storeA=a.storeId;results.storeB=b.storeId;
   await VoidContainers.update(a.id,{...a,name:"Личное VOID",description:"Тестовая сессия",color:"green",icon:"fingerprint"});check("renameAndColor",(await browser.contextualIdentities.get(a.storeId)).name==="Личное VOID");
   const tabStart=performance.now(),ta=await loaded(await VoidContainers.open(a.id,root)),tb=await loaded(await VoidContainers.open(b.id,root));results.timings.twoTabsToFixtureMs=performance.now()-tabStart;
   const first=await page(ta,"set","ACCOUNT_A");check("accountAStored",first.local==="ACCOUNT_A"&&first.idb==="ACCOUNT_A"&&first.cache==="ACCOUNT_A"&&first.worker==="ACCOUNT_A");
   const empty=await page(tb);check("cookiesIsolated",!empty.cookie.includes("ACCOUNT_A"));check("localStorageIsolated",empty.local===null);check("sessionStorageIsolated",empty.session===null);check("indexedDbIsolated",empty.idb===undefined);check("cacheStorageIsolated",empty.cache===null);check("serviceWorkersIsolated",empty.worker===null&&empty.registrations===0);
   const second=await page(tb,"set","ACCOUNT_B");const again=await page(ta);check("simultaneousAuth",second.network.includes("ACCOUNT_B")&&again.network.includes("ACCOUNT_A")&&!again.network.includes("ACCOUNT_B"));
   const denied=await browser.tabs.executeScript(ta.id,{code:"browser.runtime.sendMessage({type:'state'}).then(()=>false,()=>true)"});check("webPageCannotManageContainers",denied[0]);
   const smart=await browser.runtime.sendMessage("smart-tools@voidbrowser.space",{type:"containerFixture",tabId:ta.id});check("smartToolsInOwnedContainer",smart.font&&smart.media>0);
   const popup=await loaded(await VoidContainers.open(a.id,root+"?popup=1"));await fetch(ORIGIN+"/popup-request",{method:"POST"});
   let child;for(let i=0;i<100;i++){child=(await browser.tabs.query({})).find(t=>t.openerTabId===popup.id&&t.url?.includes("child=1"));if(child)break;await pause(100)}check("popupKeepsContainer",child?.cookieStoreId===a.storeId);check("popupKeepsAccount",(await page(child)).local==="ACCOUNT_A");await browser.tabs.remove([popup.id,child.id]);
   const moveSource=await loaded(await VoidContainers.open(a.id,root));const moved=await loaded(await VoidContainers.move(moveSource.id,b.id,true));const movedState=await page(moved);check("moveCreatesNewContext",moved.id!==moveSource.id&&moved.cookieStoreId===b.storeId&&movedState.local==="ACCOUNT_B"&&movedState.session===null);await browser.tabs.remove(moved.id);
   const temporary=await VoidContainers.create({name:"Временный",temporary:true});const tempTab=await loaded(await VoidContainers.open(temporary.id,root));await page(tempTab,"set","TEMPORARY");await browser.tabs.remove((await browser.tabs.query({cookieStoreId:temporary.storeId})).map(t=>t.id));
   let removed=false;for(let i=0;i<100;i++){if(!(await browser.contextualIdentities.query({})).some(x=>x.cookieStoreId===temporary.storeId)){removed=true;break}await pause(100)}check("temporaryRemovedAfterLastTab",removed);results.temporaryStore=temporary.storeId;
   const routeOrigin=ORIGIN.replace("127.0.0.1","google.test");await browser.cookies.set({url:routeOrigin,name:"routeAuth",value:"DEFAULT",storeId:"firefox-default"});await browser.cookies.set({url:routeOrigin,name:"routeAuth",value:"WORK",storeId:b.storeId});
   await VoidContainers.update(b.id,{...VoidContainers.state().items.find(x=>x.id===b.id),domains:["google.test"],subdomains:true});
   await VoidContainers.settings({enabled:true,automatic:true,askFirst:false,defaultId:null});
   await VoidContainers.update(a.id,{...VoidContainers.state().items.find(x=>x.id===a.id),blockedDomains:["google.test"]});
   check("perContainerDomainBlock",(await page(ta,"fetch",routeOrigin+"/blocked-probe")).blocked===true);
   check("otherContainerNotBlocked",(await page(tb,"fetch",routeOrigin+"/blocked-probe")).blocked===false);
   await VoidContainers.update(a.id,{...VoidContainers.state().items.find(x=>x.id===a.id),blockedDomains:[]});
   const normal=await browser.tabs.create({url:"about:blank"});await browser.tabs.update(normal.id,{url:routeOrigin+"/auto-target"});
   let routed;for(let i=0;i<100;i++){routed=(await browser.tabs.query({})).find(t=>t.cookieStoreId===b.storeId&&t.url===routeOrigin+"/auto-target");if(routed?.status==="complete")break;await pause(100)}check("automaticRuleNewContext",!!routed);
   let hits=await(await fetch(ORIGIN+"/hits")).json();check("ruleBeforeCookiesSent",hits.filter(x=>x.path==="/auto-target").length>0&&hits.filter(x=>x.path==="/auto-target").every(x=>x.cookie.includes("routeAuth=WORK")));
   await browser.cookies.set({url:routeOrigin,name:"manualAuth",value:"PERSONAL",domain:".google.test",storeId:a.storeId});
   const manual=await VoidContainers.open(a.id,routeOrigin+"/manual-redirect");let same;for(let i=0;i<100;i++){same=await browser.tabs.get(manual.id);if(same.status==="complete"&&same.url?.endsWith("/manual-final"))break;await pause(50)}hits=await(await fetch(ORIGIN+"/hits")).json();check("manualAccountSurvivesSubdomainRedirect",same?.cookieStoreId===a.storeId&&same.url?.endsWith("/manual-final")&&hits.some(x=>x.path==="/manual-final"&&x.cookie.includes("manualAuth=PERSONAL")));await browser.tabs.remove(manual.id);
   const postSource=await loaded(await browser.tabs.create({url:root}));await VoidContainers.update(b.id,{...VoidContainers.state().items.find(x=>x.id===b.id),domains:["google.test","127.0.0.1"]});void browser.tabs.executeScript(postSource.id,{code:"document.documentElement.dataset.request="+JSON.stringify(JSON.stringify({action:"post",value:ORIGIN+"/post-target"}))}).catch(()=>{});const [postToken,postRecord]=await pendingFor(postSource);let postRefused=false;try{await VoidContainers.choose(postToken,b.id,false)}catch{postRefused=true}hits=await(await fetch(ORIGIN+"/hits")).json();check("postNotReplayed",postRefused&&postRecord.method==="POST"&&!hits.some(x=>x.path==="/post-target"));await VoidContainers.dismiss(postToken);if(postRecord.choiceTab)await browser.tabs.remove(postRecord.choiceTab);check("cancelClearsPending",!VoidContainers.pending()[postToken]);await browser.tabs.remove(postSource.id);await VoidContainers.update(b.id,{...VoidContainers.state().items.find(x=>x.id===b.id),domains:["google.test"]});
   await browser.tabs.update(ta.id,{url:routeOrigin+"/cross-target"});const [token]=await pendingFor(ta);hits=await(await fetch(ORIGIN+"/hits")).json();check("crossContainerBlockedBeforeRequest",!hits.some(x=>x.path==="/cross-target"));await VoidContainers.choose(token,b.id,false);
   await pause(500);hits=await(await fetch(ORIGIN+"/hits")).json();check("confirmedCrossUsesTargetAuth",hits.filter(x=>x.path==="/cross-target").length>0&&hits.filter(x=>x.path==="/cross-target").every(x=>x.cookie.includes("routeAuth=WORK")));
   const redirect=await VoidContainers.open(a.id,ORIGIN+"/redirect");await pause(500);hits=await(await fetch(ORIGIN+"/hits")).json();check("redirectStaysInContainer",hits.some(x=>x.path==="/redirect-target"&&x.cookie.includes("ACCOUNT_A")));
   await VoidContainers.settings({enabled:true,automatic:true,askFirst:true,defaultId:null});const unknown=await browser.tabs.create({url:"about:blank"});await browser.tabs.update(unknown.id,{url:ORIGIN.replace("127.0.0.1","localhost")+"/first-visit"});const [unknownToken]=await pendingFor(unknown);check("firstVisitChooser",!!unknownToken);await VoidContainers.choose(unknownToken,null,false);
   await VoidContainers.settings({enabled:true,automatic:false,askFirst:false,defaultId:a.id});
   const ui=await browser.tabs.create({url:browser.runtime.getURL("containers.html")});let view;for(let i=0;i<100;i++){view=browser.extension.getViews({type:"tab"}).find(w=>w.location.pathname.endsWith("containers.html"));if(view?.document.querySelectorAll("#containers>section").length===6)break;await pause(50)}check("managerUi",view?.document.querySelectorAll("#containers>section").length===6);
   await fetch(ORIGIN+"/screenshot",{method:"POST",body:await browser.tabs.captureVisibleTab(ui.windowId,{format:"png"})});
   view.document.getElementById("containers").scrollIntoView();await pause(100);await fetch(ORIGIN+"/screenshot-cards",{method:"POST",body:await browser.tabs.captureVisibleTab(ui.windowId,{format:"png"})});
   await browser.windows.update(ui.windowId,{width:500,height:760});await pause(150);check("managerNarrowNoOverflow",view.document.documentElement.scrollWidth<=view.innerWidth);results.managerNarrowWidth=view.innerWidth;await fetch(ORIGIN+"/screenshot-narrow",{method:"POST",body:await browser.tabs.captureVisibleTab(ui.windowId,{format:"png"})});await browser.tabs.remove(ui.id);
   await browser.storage.local.set({containerTestSeed:{a,b,temporaryStore:temporary.storeId}});results.phase=1;
  }else{
   results.phase=2;const p=VoidContainers.state();check("metadataSurvivesRestart",p.items.some(x=>x.id===seed.a.id&&x.name==="Личное VOID")&&p.defaultId===seed.a.id);
   const ta=await loaded(await VoidContainers.open(seed.a.id,root)),tb=await loaded(await VoidContainers.open(seed.b.id,root));
   const a=await page(ta),b=await page(tb);results.restartData={a,b};check("accountsSurviveRestart",a.network.includes("ACCOUNT_A")&&b.network.includes("ACCOUNT_B"));check("storageSurvivesRestart",a.local==="ACCOUNT_A"&&a.idb==="ACCOUNT_A"&&a.cache==="ACCOUNT_A"&&a.worker==="ACCOUNT_A"&&b.local==="ACCOUNT_B");check("newTabsDoNotCopySessionStorage",a.session===null&&b.session===null);
   await VoidContainers.remove(seed.a.id,true);check("deletedIdentityAbsent",!(await browser.contextualIdentities.query({})).some(x=>x.cookieStoreId===seed.a.storeId));check("deletePreservesOtherContainer",(await page(tb)).local==="ACCOUNT_B");
   results.deletedStore=seed.a.storeId;results.temporaryStore=seed.temporaryStore;
  }
  results.ok=true;
 }catch(error){results.ok=false;results.error=error.message+" | "+(error.stack||"")}
 await fetch(ORIGIN+"/report",{method:"POST",body:JSON.stringify(results)});
})();
