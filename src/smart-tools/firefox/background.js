let config=defaults();
let pendingTool=null;
const loaded=browser.storage.local.get("smartTools").then(value=>{for(const [id]of TOOLS){const x=value.smartTools?.[id];if(x&&typeof x.enabled==="boolean")config[id]={enabled:x.enabled,options:{...DEFAULTS[id],...x.options}}}});
const host="space.void.smarttools";
const pageTools=["search","cookies","youtube","images","gestures","text","font","zoom"];
async function native(payload){
 if(JSON.stringify(payload).length>7*1024*1024)throw Error("Изображение слишком большое для локальной обработки.");
 const result=await browser.runtime.sendNativeMessage(host,payload);
 if(!result?.ok)throw Error(result?.error||"Native host failed");return result.data;
}
async function apply(tab,explicit=false){
 await loaded;if(!tab?.id||!safeUrl(tab.url))return;
 if(!explicit&&!await browser.permissions.contains({origins:[new URL(tab.url).origin+"/*"]}))return;
 const message={type:"configure",config:Object.fromEntries(pageTools.map(id=>[id,config[id]]))};
 try{await browser.tabs.sendMessage(tab.id,message);return}catch{}
 if(!explicit&&!pageTools.some(id=>config[id].enabled))return;
 await browser.tabs.executeScript(tab.id,{file:"content.js",runAt:"document_idle"});
 await browser.tabs.sendMessage(tab.id,message);
}
async function active(){return(await browser.tabs.query({active:true,currentWindow:true}))[0]}
async function downloadMedia(url,tab,saveAs=true){
 const resources=await run("media",tab);
 if(!safeUrl(url)||!resources.some(item=>item.url===url))throw Error("Ресурс больше не доступен на активной странице.");
 if(!tab.cookieStoreId)throw Error("Не удалось определить контейнер вкладки. Проверьте разрешения инструмента.");
 return browser.downloads.download({url,saveAs,incognito:tab.incognito===true,cookieStoreId:tab.cookieStoreId});
}
async function cleanup(){
 const p=config.privacy;if(!p.enabled)return;
 const chosen=Object.fromEntries(["history","cache","cookies","formData"].filter(k=>p.options[k]===true).map(k=>[k,true]));
 if(!Object.keys(chosen).length)return {skipped:true};
 const categories=Object.keys(chosen);let cookiesRemoved=0,limited=false;
 if(chosen.cookies){
  // browsingData's bulk cookie removal can also clear extension localStorage.
  // The cookies API limits access to explicitly permitted origins and stores.
  const stores=await browser.cookies.getAllCookieStores();
  for(const store of stores){
   if(store.id==="firefox-private")continue;
   const cookies=await browser.cookies.getAll({storeId:store.id});if(cookies.length>2000)limited=true;
   for(const cookie of cookies.slice(0,2000)){
    const url=(cookie.secure?"https://":"http://")+cookie.domain.replace(/^\./,"")+cookie.path;
    const context={...(cookie.firstPartyDomain!==undefined?{firstPartyDomain:cookie.firstPartyDomain}:{}),...(cookie.partitionKey?{partitionKey:cookie.partitionKey}:{})};
    if(await browser.cookies.remove({url,name:cookie.name,storeId:store.id,...context}))cookiesRemoved++;
   }
  }
  delete chosen.cookies;
 }
 if(Object.keys(chosen).length)await browser.browsingData.remove({since:0},chosen);
 return {categories,cookiesRemoved,limited};
}
async function schedule(){
 await browser.alarms.clear("void-privacy");
 if(config.privacy.enabled&&Object.keys(config.privacy.options).some(k=>["history","cache","cookies","formData"].includes(k)&&config.privacy.options[k]===true))
  browser.alarms.create("void-privacy",{periodInMinutes:Math.max(1,Math.min(1440,Number(config.privacy.options.minutes)||60))});
}
async function save(next){
 for(const [id]of TOOLS){
  const row=next[id];if(!row||typeof row.enabled!=="boolean")throw Error("Invalid tool settings");
  if(JSON.stringify(row.options).length>65536)throw Error("Settings too large");
 }
 config=next;await browser.storage.local.set({smartTools:config});await schedule();
 const tabs=await browser.tabs.query({});
 await Promise.allSettled(tabs.map(tab=>apply(tab)));
}
async function preview(url){
 const safe=safeUrl(url);if(!safe)throw Error("Only HTTP(S) without credentials");
 if(!await browser.permissions.contains({origins:[new URL(safe).origin+"/*"]}))throw Error("Разрешите адрес предпросмотра в настройках.");
 const response=await fetch(safe,{credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("HTTP "+response.status);
 if(!response.headers.get("content-type")?.includes("text/html"))throw Error("Only HTML previews");
 const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>512*1024)throw Error("Preview exceeds 512 KiB");text+=decoder.decode(r.value,{stream:true})}}
 finally{await reader.cancel().catch(()=>{})}
 const doc=new DOMParser().parseFromString(text,"text/html");
 doc.querySelectorAll("script,style,noscript,template,form").forEach(e=>e.remove());
 return {url:safe,title:doc.title,text:(doc.body?.textContent||"").replace(/\s+/g," ").trim().slice(0,Math.min(20000,config.links.options.maxCharacters||12000))};
}
async function run(id,tab,payload={}){
 await loaded;if(!config[id]?.enabled)throw Error("Инструмент выключен.");
 tab ||= await active();
 if(id==="privacy")return cleanup();
 if(id==="qr"||id==="ocr"){
  if(!(id==="qr"?["qrEncode","qrDecode"]:["ocr"]).includes(payload.op))throw Error("Invalid operation for tool");
  return native(payload);
 }
 if(id==="newtab")return browser.tabs.create({url:browser.runtime.getURL("newtab.html"),...(tab?.windowId?{windowId:tab.windowId}:{})});
 if(id==="dividers")return browser.bookmarks.create({parentId:"toolbar_____",type:"separator"});
 if(id==="links")return preview(payload.url||tab.url);
 if(!safeUrl(tab?.url))throw Error("Откройте HTTP(S) страницу.");
 await apply(tab,true);
 return browser.tabs.sendMessage(tab.id,{type:"run",id,options:config[id].options});
}
browser.runtime.onMessage.addListener(async(msg,sender)=>{
 await loaded;
 const ownPage=sender.id===browser.runtime.id&&sender.url?.startsWith(browser.runtime.getURL(""));
 if(sender.tab&&!ownPage){
  if(msg.type==="gesture"&&config.gestures.enabled){
   const tab=sender.tab;
   if(msg.direction==="L")return browser.tabs.goBack(tab.id);
   if(msg.direction==="R")return browser.tabs.goForward(tab.id);
   if(msg.direction==="D")return browser.tabs.reload(tab.id);
   return;
  }
  if(msg.type==="capture"&&config.zoom.enabled){
   const tab=(await browser.tabs.query({active:true,windowId:sender.tab.windowId}))[0];
   if(tab.id!==sender.tab.id)throw Error("Tab is not active");
   return browser.tabs.captureVisibleTab(tab.windowId,{format:"png"});
  }
  throw Error("Unsupported content request");
 }
 if(!ownPage)throw Error("Unauthorized");
 if(msg.type==="state")return config;
 if(msg.type==="pendingTool"){const id=pendingTool;pendingTool=null;return id}
 if(msg.type==="save"){await save(msg.config);return true}
 if(msg.type==="run")return run(msg.id,null,msg.payload);
 if(msg.type==="downloadMedia")return downloadMedia(msg.url,await active());
 if(msg.type==="frame"){if(!["ocr","qr"].includes(msg.id)||!config[msg.id].enabled)throw Error("Tool disabled");const tab=await active();await apply(tab,true);return browser.tabs.sendMessage(tab.id,{type:"frame"})}
 if(msg.type==="nativeStatus")return native({op:"status"});
 throw Error("Unknown request");
});
browser.tabs.onUpdated.addListener((id,change,tab)=>{if(change.status==="complete")void apply(tab).catch(()=>{})});
browser.permissions.onRemoved.addListener(removed=>{
 if(removed.origins?.length)
  void browser.tabs.query({}).then(tabs=>Promise.allSettled(tabs.map(tab=>browser.tabs.sendMessage(tab.id,{type:"permissionRevoked",origins:removed.origins})))).catch(()=>{});
 if(removed.permissions?.length)void loaded.then(async()=>{
  for(const [id,permissions]of Object.entries(PERMISSIONS))if(permissions.some(p=>removed.permissions.includes(p)))config[id].enabled=false;
  if(removed.permissions.includes("cookies")&&config.privacy.options.cookies)config.privacy.enabled=false;
  await save(config);
 }).catch(()=>{});
});
browser.tabs.onCreated.addListener(tab=>{
 void loaded.then(async()=>{
  if(config.newtab.enabled&&!tab.incognito&&["about:newtab","about:home"].includes(tab.url||tab.pendingUrl))
   await browser.tabs.update(tab.id,{url:browser.runtime.getURL("newtab.html")});
 }).catch(()=>{});
});
browser.alarms.onAlarm.addListener(alarm=>{if(alarm.name==="void-privacy")void loaded.then(cleanup).catch(()=>{})});
async function openTool(id){
 if(!config[id]?.enabled)return;
 if(["qr","ocr","media","links"].includes(id)){pendingTool=id;await browser.browserAction.openPopup();return}
 await run(id);
}
browser.commands.onCommand.addListener(id=>{void loaded.then(()=>openTool(id)).catch(e=>console.warn("Smart Tools:",e.message))});
browser.menus.onClicked.addListener((info,tab)=>{
 const id=String(info.menuItemId).replace("void-smart-","");
 if(!config[id]?.enabled)return;
 if(["qr","ocr","media","links"].includes(id)){void openTool(id).catch(()=>browser.runtime.openOptionsPage());return}
 void run(id,tab).catch(e=>console.warn("Smart Tools:",e.message));
});
browser.runtime.onInstalled.addListener(()=>{
 browser.menus.create({id:"void-smart",title:"P · A · E · S Smart Tools",contexts:["all"]});
 for(const [id,name]of TOOLS)browser.menus.create({id:"void-smart-"+id,parentId:"void-smart",title:name,contexts:["all"]});
});
void loaded.then(schedule).catch(()=>{});
