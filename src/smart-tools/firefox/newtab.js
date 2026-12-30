(async()=>{
 const config=await browser.runtime.sendMessage({type:"state"});
 const state=config.newtab;
 if(!state.enabled){document.getElementById("status").textContent="Smart New Tab выключен.";return}
 document.getElementById("search").onsubmit=e=>{e.preventDefault();const q=document.getElementById("query").value;location.href=safeUrl(q)||"https://www.google.com/search?q="+encodeURIComponent(q)};
 const add=(target,title,url)=>{const safe=safeUrl(url);if(!safe)return;const a=document.createElement("a");a.textContent=title||safe;a.href=safe;a.style.cssText="display:inline-block;margin:8px";document.getElementById(target).append(a)};
 for(const app of (state.options.apps||[]).slice(0,32))add("apps",app.title,app.url);
 try{const tree=await browser.bookmarks.getRecent(20);for(const b of tree)add("bookmarks",b.title,b.url)}catch{}
 const current=await browser.tabs.getCurrent(),privateTab=current?.incognito===true;
 const notes=document.getElementById("notes");
 if(!privateTab)notes.value=(await browser.storage.local.get("smartNotes")).smartNotes||"";
 else document.getElementById("status").textContent="Инкогнито: заметки не сохраняются.";
 let timer;
 notes.oninput=()=>{clearTimeout(timer);if(!privateTab)timer=setTimeout(()=>browser.storage.local.set({smartNotes:notes.value}),300)};
 addEventListener("pagehide",()=>{clearTimeout(timer);if(!privateTab)void browser.storage.local.set({smartNotes:notes.value})},{once:true});
 function tick(){document.getElementById("clock").textContent=state.options.showClock?new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}
 tick();const clockTimer=setInterval(()=>{if(!document.hidden)tick()},15000);addEventListener("pagehide",()=>clearInterval(clockTimer),{once:true});
})().catch(error=>{document.getElementById("status").textContent=error.message});
