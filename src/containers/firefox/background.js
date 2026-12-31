/* Gecko owns originAttributes/userContextId. No web data is copied by this module. */
const VoidContainers=(()=>{
 const required=["contextualIdentities","cookies","tabs","nativeMessaging"],key="voidContainers";
 const palette={blue:"#4594e8",turquoise:"#29b9c4",green:"#4ba975",yellow:"#d8b63e",orange:"#df893e",red:"#d85c62",pink:"#d46ea8",purple:"#9874ce"};
 let policy={version:1,enabled:false,automatic:false,askFirst:false,confirmCross:true,defaultId:null,items:[]},rules=[],queue=Promise.resolve();
 let pending={},exempt={},seen=[],registered=false,routingError="";const opening=new Set();
 const guarded=details=>before(details).catch(()=>{routingError="Запрос остановлен из-за ошибки правил контейнеров. Проверьте настройки.";return {cancel:true}});
 const allowed=()=>browser.permissions.contains({permissions:required});
 const item=id=>policy.items.find(x=>x.id===id);
 const byStore=store=>policy.items.find(x=>x.storeId===store);
 const safe=url=>{try{const u=new URL(url);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u:null}catch{return null}};
 const domain=value=>{const s=String(value).trim();if(!s||/[\s/@:?#*]/.test(s))throw Error("Укажите домен без пути, порта или wildcard.");return new URL("https://"+s).hostname};
 const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task};
 async function compile(next){
  const result=await browser.runtime.sendNativeMessage("space.void.smarttools",{op:"containersCompile",policy:next});
  if(!result?.ok)throw Error(result?.error||"Локальный компонент политики недоступен.");return result.data;
 }
 async function persist(next){
  const value=await compile(next);await browser.storage.local.set({[key]:value});policy=value.policy;rules=value.rules;
  await menus();await configureRouting();await Promise.allSettled((await browser.tabs.query({})).map(decorate));return structuredClone(policy);
 }
 async function sessionSave(){await browser.storage.session.set({voidContainerSession:{pending,exempt,seen}})}
 function cleanSession(){const now=Date.now();for(const [token,p]of Object.entries(pending))if(now-p.created>300000)delete pending[token];if(seen.length>1000)seen=seen.slice(-1000)}
 const ready=(async()=>{
  const saved=(await browser.storage.local.get(key))[key];if(saved?.policy?.version===1&&Array.isArray(saved.policy.items)){policy=saved.policy;rules=saved.rules||[]}
  const session=(await browser.storage.session.get("voidContainerSession")).voidContainerSession;
  if(session){pending=session.pending||{};exempt=session.exempt||{};seen=session.seen||[]}cleanSession();
  if(await allowed()){
   const actual=new Set((await browser.contextualIdentities.query({})).map(x=>x.cookieStoreId));
   const next=structuredClone(policy);next.items=next.items.filter(x=>actual.has(x.storeId));
   if(next.defaultId&&!next.items.some(x=>x.id===next.defaultId))next.defaultId=null;
   if(next.items.length!==policy.items.length)await persist(next);
   await menus();await configureRouting();
   for(const row of [...policy.items])if(row.deleting||row.temporary&&!(await browser.tabs.query({cookieStoreId:row.storeId})).length)await removeNow(row.id,true);
   await Promise.allSettled((await browser.tabs.query({})).map(decorate));
  }
 })();
 async function initialize(){await ready;return serial(async()=>{
  if(!await allowed())throw Error("Сначала разрешите управление контейнерами.");
  if(policy.enabled)return structuredClone(policy);
  const next=structuredClone(policy),created=[];next.enabled=true;
  try{
   if(!next.items.length)for(const [name,color,icon]of [["Personal","blue","fingerprint"],["Work","orange","briefcase"],["Shopping","green","cart"],["Social","pink","circle"],["Banking","purple","dollar"],["Custom","turquoise","gift"]]){
    const identity=await browser.contextualIdentities.create({name,color,icon});created.push(identity.cookieStoreId);next.items.push({id:crypto.randomUUID(),storeId:identity.cookieStoreId,name,color,icon,description:"",domains:[],blockedDomains:[],temporary:false,subdomains:false});
   }
   return await persist(next);
  }catch(error){await Promise.allSettled(created.map(id=>browser.contextualIdentities.remove(id)));throw error}
 })}
 function fields(input){return {name:String(input.name||"").trim(),description:String(input.description||""),color:String(input.color||"blue"),icon:String(input.icon||"fingerprint"),domains:(input.domains||[]).map(domain),blockedDomains:(input.blockedDomains||[]).map(domain),subdomains:input.subdomains===true,temporary:input.temporary===true}}
 async function create(input){await ready;return serial(async()=>{
  if(!policy.enabled||!await allowed())throw Error("Контейнеры не включены.");
  const row={...fields(input),id:crypto.randomUUID(),storeId:"firefox-container-4294967295"};
  await compile({...policy,items:[...policy.items,row]});
  const identity=await browser.contextualIdentities.create({name:row.name,color:row.color,icon:row.icon});row.storeId=identity.cookieStoreId;
  try{await persist({...policy,items:[...policy.items,row]});if(row.temporary)await open(row.id)}catch(error){if(!item(row.id))await browser.contextualIdentities.remove(row.storeId);throw error}return row;
 })}
 async function update(id,input){await ready;return serial(async()=>{
  const old=item(id);if(!old||old.deleting)throw Error("Контейнер не найден.");
  if(input.temporary!==old.temporary)throw Error("Временный тип задаётся при создании.");
  const row={...old,...fields(input)},next={...policy,items:policy.items.map(x=>x.id===id?row:x)};await compile(next);
  await browser.contextualIdentities.update(old.storeId,{name:row.name,color:row.color,icon:row.icon});
  try{return await persist(next)}catch(error){await browser.contextualIdentities.update(old.storeId,{name:old.name,color:old.color,icon:old.icon});throw error}
 })}
 async function removeNow(id,confirmed){
  const row=item(id);if(!row)return;
  if(!confirmed)throw Error("Удаление данных требует подтверждения.");
  if(!row.deleting)await persist({...policy,items:policy.items.map(x=>x.id===id?{...x,deleting:true}:x)});
  const tabs=await browser.tabs.query({cookieStoreId:row.storeId});if(tabs.length)await browser.tabs.remove(tabs.map(t=>t.id));
  try{await browser.contextualIdentities.get(row.storeId);await browser.contextualIdentities.remove(row.storeId)}catch(error){if((await browser.contextualIdentities.query({})).some(x=>x.cookieStoreId===row.storeId))throw error}
  const next={...policy,items:policy.items.filter(x=>x.id!==id),defaultId:policy.defaultId===id?null:policy.defaultId};
  for(const [token,p]of Object.entries(pending))if(p.target===id)delete pending[token];await sessionSave();return persist(next);
 }
 async function remove(id,confirmed){await ready;return serial(()=>removeNow(id,confirmed))}
 async function settings(input){await ready;return serial(()=>persist({...policy,enabled:input.enabled===true,automatic:input.automatic===true,askFirst:input.askFirst===true,confirmCross:true,defaultId:input.defaultId||null}))}
 async function open(id,url="about:blank",source){await ready;
  const row=item(id);if(!policy.enabled||!row||row.deleting||!await allowed())throw Error("Контейнер недоступен.");
  if(source?.incognito)throw Error("Gecko не поддерживает контейнеры в приватном окне. Данные не переносятся.");
  if((await browser.windows.get(source?.windowId||(await browser.windows.getCurrent()).id)).incognito)throw Error("Откройте обычное окно для работы с контейнерами.");
  if(url!=="about:blank"&&!safe(url))throw Error("Поддерживаются только HTTP(S) адреса без пароля.");
  const tab=await browser.tabs.create({url:"about:blank",cookieStoreId:row.storeId,...(source?.windowId?{windowId:source.windowId}:{}),...(Number.isInteger(source?.index)?{index:source.index+1}:{})});
  exempt[tab.id]=exemption(row.storeId,url);await sessionSave();
  if(url!=="about:blank")await browser.tabs.update(tab.id,{url});await decorate(tab);return browser.tabs.get(tab.id);
 }
 async function move(tabId,id,confirmed){await ready;if(!confirmed)throw Error("Пересоздание вкладки требует подтверждения.");const tab=await browser.tabs.get(tabId);if(!safe(tab.url))throw Error("Откройте веб-страницу.");if(tab.cookieStoreId===item(id)?.storeId)return tab;
  const result=await open(id,tab.url,tab);await browser.tabs.remove(tab.id);return result;
 }
 async function decorate(tab){
  const row=byStore(tab.cookieStoreId);
  await browser.browserAction.setBadgeText({tabId:tab.id,text:row?row.name.slice(0,2):""});
  if(row){await browser.browserAction.setBadgeBackgroundColor({tabId:tab.id,color:palette[row.color]});await browser.browserAction.setTitle({tabId:tab.id,title:"P · A · E · S Containers — "+row.name});if(safe(tab.url)){await browser.pageAction.setTitle({tabId:tab.id,title:row.name+" — изолированная сессия Gecko"});await browser.pageAction.show(tab.id)}}
 }
 function routeRule(host){return rules.find(r=>r.host===host||r.subdomains&&host.endsWith("."+r.host))}
 function route(host){return routeRule(host)?.id||null}
 function exemption(storeId,url){const host=safe(url)?.hostname||"",rule=routeRule(host);return {storeId,host,scope:rule?.subdomains?rule.host:host,subdomains:rule?.subdomains===true}}
 async function requestChoice(details,target,reason){
  cleanSession();if(Object.keys(pending).length>=100||details.url.length>32768)return {cancel:true};
  const old=Object.entries(pending).find(([,x])=>x.tabId===details.tabId);if(old)return {cancel:true};
  const token=crypto.randomUUID();pending[token]={tabId:details.tabId,url:details.url,method:details.method,target,reason,created:Date.now()};await sessionSave();
  // Return the network cancellation before UI creation. A form navigation must
  // not wait for a tab-creation operation that itself waits for that navigation.
  setTimeout(()=>void(async()=>{
   const source=await browser.tabs.get(details.tabId);
   const choice=await browser.tabs.create({url:browser.runtime.getURL("choice.html")+"#"+token,windowId:source.windowId,index:source.index+1});
   if(pending[token]){pending[token].choiceTab=choice.id;await sessionSave()}else await browser.tabs.remove(choice.id).catch(()=>{});
  })().catch(()=>{delete pending[token];routingError="Переход остановлен, но окно выбора недоступно. Повторите переход.";void sessionSave()}),0);
  return {cancel:true};
 }
 async function before(details){
  await ready;if(!policy.enabled||!policy.automatic||!safe(details.url)||details.incognito)return {};
  const url=safe(details.url),current=byStore(details.cookieStoreId);
  if(current?.blockedDomains.some(h=>url.hostname===h||url.hostname.endsWith("."+h)))return {cancel:true};
  if(details.type!=="main_frame"||details.tabId<0)return {};
  const source=await browser.tabs.get(details.tabId).catch(()=>null);if(!source)return {cancel:true};
  if(source.incognito)return {};
  if(source.openerTabId&&!exempt[source.id]){
   const opener=await browser.tabs.get(source.openerTabId).catch(()=>null);
   if(opener&&byStore(opener.cookieStoreId)&&opener.cookieStoreId!==source.cookieStoreId)return requestChoice(details,byStore(opener.cookieStoreId).id,"popup-context");
  }
  const manual=exempt[source.id],scope=manual?.scope||manual?.host;if(manual?.storeId===source.cookieStoreId&&(scope===url.hostname||manual.subdomains&&url.hostname.endsWith("."+scope)))return {};
  const target=route(url.hostname)||(source.cookieStoreId==="firefox-default"?policy.defaultId:null);
  if(target&&item(target)?.storeId!==source.cookieStoreId){
   if(current||details.method!=="GET")return requestChoice(details,target,"cross-container");
   const request=source.id+"|"+details.url;
   if(!opening.has(request)&&opening.size<100){opening.add(request);setTimeout(()=>void open(target,details.url,source).catch(()=>{routingError="Переход остановлен: контейнер недоступен."}).finally(()=>opening.delete(request)),0)}return {cancel:true};
  }
  if(!target&&policy.askFirst&&!current&&!seen.includes(url.hostname))return requestChoice(details,null,"first-visit");
  return {};
 }
 async function configureRouting(){
  const granted=await browser.permissions.contains({permissions:["webRequest","webRequestBlocking"],origins:["<all_urls>"]});
  if(policy.enabled&&policy.automatic&&granted&&!registered){browser.webRequest.onBeforeRequest.addListener(guarded,{urls:["http://*/*","https://*/*"]},["blocking"]);registered=true;routingError=""}
  if(registered&&(!granted||!policy.enabled||!policy.automatic)){browser.webRequest.onBeforeRequest.removeListener(guarded);registered=false;routingError=""}
 }
 async function choose(token,id,remember){await ready;const p=pending[token];if(!p||Date.now()-p.created>300000)throw Error("Запрос устарел.");
  const source=await browser.tabs.get(p.tabId);if(p.method!=="GET")throw Error("POST-формы не переносятся. Повторите отправку в исходной вкладке.");
  if(id){if(remember){const row=item(id);if(!row)throw Error("Контейнер удалён.");await update(id,{...row,domains:[...new Set([...row.domains,safe(p.url).hostname])]})}await open(id,p.url,source)}
  else{seen.push(safe(p.url).hostname);exempt[source.id]=exemption(source.cookieStoreId,p.url);await sessionSave();await browser.tabs.update(source.id,{url:p.url})}
  delete pending[token];await sessionSave();return true;
 }
 async function dismiss(token){await ready;delete pending[token];await sessionSave();return true}
 async function menus(){
  await browser.menus.removeAll();if(!policy.enabled)return;
  browser.menus.create({id:"containers",title:"P · A · E · S Containers",contexts:["link","tab"]});
  for(const row of policy.items.filter(x=>!x.deleting))browser.menus.create({id:"open:"+row.id,parentId:"containers",title:row.name,contexts:["link","tab"]});
 }
 browser.menus.onClicked.addListener((info,tab)=>{if(String(info.menuItemId).startsWith("open:"))void open(String(info.menuItemId).slice(5),info.linkUrl||tab.url,tab).catch(error=>console.warn(error.message))});
 browser.menus.onShown.addListener((info,tab)=>{if(policy.enabled)void browser.menus.update("containers",{enabled:!tab?.incognito}).then(()=>browser.menus.refresh()).catch(()=>{})});
 browser.tabs.onUpdated.addListener((id,change,tab)=>{void ready.then(()=>decorate(tab)).catch(()=>{})});
 browser.tabs.onRemoved.addListener(id=>{delete exempt[id];for(const [token,p]of Object.entries(pending))if(p.tabId===id||p.choiceTab===id)delete pending[token];void sessionSave();void ready.then(()=>serial(async()=>{for(const row of [...policy.items])if(row.temporary&&!row.deleting&&!(await browser.tabs.query({cookieStoreId:row.storeId})).length)await removeNow(row.id,true)})).catch(()=>{})});
 browser.permissions.onAdded.addListener(()=>void ready.then(configureRouting).catch(()=>{}));
 browser.permissions.onRemoved.addListener(()=>void ready.then(configureRouting).catch(()=>{}));
 // Register synchronously on event-page restart so restored navigations wait for policy.
 try{if(browser.webRequest?.onBeforeRequest){browser.webRequest.onBeforeRequest.addListener(guarded,{urls:["http://*/*","https://*/*"]},["blocking"]);registered=true}}catch{}
 browser.runtime.onMessage.addListener(async(msg,sender)=>{
  if(sender.id!==browser.runtime.id||!sender.url?.startsWith(browser.runtime.getURL("")))throw Error("Unauthorized container request");await ready;
  if(msg.type==="state")return {policy:structuredClone(policy),routingActive:registered,routingError,available:await allowed(),tabs:await browser.permissions.contains({permissions:["tabs"]})?(await browser.tabs.query({})).filter(t=>!t.incognito&&safe(t.url)).map(t=>({id:t.id,title:t.title,url:t.url,storeId:t.cookieStoreId,private:false})):[]};
  if(msg.type==="initialize")return initialize();
  if(msg.type==="create")return create(msg.value);
  if(msg.type==="update")return update(msg.id,msg.value);
  if(msg.type==="remove")return remove(msg.id,msg.confirmed===true);
  if(msg.type==="settings")return settings(msg.value);
  if(msg.type==="open")return open(msg.id,msg.url||"about:blank");
  if(msg.type==="move")return move(msg.tabId,msg.id,msg.confirmed===true);
  if(msg.type==="pending"){cleanSession();return pending[msg.token]||null}
  if(msg.type==="choose")return choose(msg.token,msg.id,msg.remember===true);
  if(msg.type==="dismiss")return dismiss(msg.token);
  throw Error("Unknown container request");
 });
 return {ready,initialize,create,update,remove,settings,open,move,choose,dismiss,route,before,state:()=>structuredClone(policy),pending:()=>structuredClone(pending)};
})();
