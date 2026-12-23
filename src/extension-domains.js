// Electron exposes declarativeNetRequest state but doesn't enforce every rule.
// Only handle unconditional domain blocks from uBOL's enabled static lists.
// For exceptions err on the side of allowing requests.
const fs=require("node:fs/promises"),path=require("node:path");
const ubol="ddkjiahejlhfcafbddmgiahcphecmpfh";
let generation=0, policy=null;
function matches(host,set){
  while(host){
    if(set.has(host))return true;
    const i=host.indexOf(".");
    if(i<0)break;
    host=host.slice(i+1);
  }
  return false;
}
function compile(lists,extras){
  const blocks=new Set(), allowedSites=new Set(), allowedHosts=new Set(), fragments=[];
  for(const list of [...lists,extras]) for(const rule of list){
    const c=rule.condition||{},action=rule.action?.type;
    if(action==="block" && list!==extras && Object.keys(c).length===1 && c.requestDomains){
      for(const h of c.requestDomains) blocks.add(h);
    }else if(action==="allow"||action==="allowAllRequests"){
      if(c.initiatorDomains?.length){
        for(const h of c.initiatorDomains) allowedSites.add(h);
      }else if(c.requestDomains?.length){
        for(const h of c.requestDomains) (action==="allowAllRequests"?allowedSites:allowedHosts).add(h);
      }else if(c.urlFilter){
        const part=c.urlFilter.split(/[|^*]/).sort((a,b)=>b.length-a.length)[0];
        if(part)fragments.push(part.toLowerCase());
      }else if(action==="allowAllRequests")return null;
    }
  }
  return {blocks,allowedSites,allowedHosts,fragments};
}
function shouldBlock(details,top){
  if(!policy || details.resourceType==="mainFrame")return false;
  try{
    const target=new URL(details.url),site=new URL(top);
    if(!/^https?:$/.test(site.protocol)||!matches(target.hostname,policy.blocks))return false;
    if(matches(site.hostname,policy.allowedSites)||matches(target.hostname,policy.allowedHosts))return false;
    const url=target.href.toLowerCase();
    return !policy.fragments.some(f=>url.includes(f));
  }catch{return false}
}
function clear(){generation++;policy=null}
async function refresh(ext,session){
  const epoch=++generation;
  const {WebContentsView}=require("electron");
  const view=new WebContentsView({webPreferences:{session,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  const probe=view.webContents;
  const bounded = promise => Promise.race([promise, new Promise((_,reject) => {
    const timer=setTimeout(()=>reject(Error("Тайм-аут загрузки правил")),8000);
    timer.unref();
  })]);
  try{
    probe.setWindowOpenHandler(()=>({action:"deny"}));
    // Chromium blocks direct navigation to manifest.json. Use the extension's
    // own page to access its declarativeNetRequest API.
    const page = ext.manifest.action?.default_popup || ext.manifest.browser_action?.default_popup || "popup.html";
    await bounded(probe.loadURL("chrome-extension://"+ext.id+"/"+String(page).replace(/^[/\\]+/,"")));
    const {enabled,extra}=await bounded(probe.executeJavaScript(`(async()=>{
      const api=chrome.declarativeNetRequest;
      let enabled=await api.getEnabledRulesets();
      for(let i=0;!enabled.length && i<10;i++){
        await new Promise(resolve=>setTimeout(resolve,200));
        enabled=await api.getEnabledRulesets();
      }
      const extra=[...await api.getDynamicRules(),...await api.getSessionRules()];
      return {enabled,extra};
    })()`));
    const rules=[];
    for(const entry of ext.manifest.declarative_net_request.rule_resources){
      if(!enabled.includes(entry.id))continue;
      const file=path.resolve(ext.path,entry.path.replace(/^[/\\]+/,""));
      if(!file.startsWith(path.resolve(ext.path)+path.sep))continue;
      rules.push(JSON.parse(await fs.readFile(file,"utf8")));
    }
    if(epoch===generation)policy=compile(rules,extra);
  }catch(e){
    if(epoch===generation)policy=null;
    console.warn("uBOL domain rules unavailable",e.message);
  }finally{if(!probe.isDestroyed())probe.close()}
}
module.exports={ubol,refresh,clear,shouldBlock,compile};
