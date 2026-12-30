(() => {
 if(globalThis.__voidSmartTools)return;
 const mounted=new Map();
 let config={};
 const okUrl=text=>{try{const u=new URL(text,location.href);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}};
 function overlay(interactive=false){
  const host=document.createElement("void-smart-overlay");
  Object.assign(host.style,{position:"fixed",inset:"0",zIndex:"2147483646",pointerEvents:interactive?"auto":"none"});
  const root=host.attachShadow({mode:"closed"}),style=document.createElement("style");
  style.textContent=":host{font:14px system-ui;color:#eee}img,canvas{max-width:90vw;max-height:85vh;object-fit:contain;background:#151719;border-radius:8px;box-shadow:0 12px 40px #0008}button{background:#25282b;color:#eee;border:0;padding:8px;border-radius:5px}";
  root.append(style);document.documentElement.append(host);
  return {host,root,stop:()=>host.remove()};
 }
 function css(text){const node=document.createElement("style");node.textContent=text;document.documentElement.append(node);return()=>node.remove()}
 function events(){const ac=new AbortController();return {on:(type,fn)=>document.addEventListener(type,fn,{capture:true,signal:ac.signal}),stop:()=>ac.abort()}}
 const factories={
  search(options){
   const token=[...crypto.getRandomValues(new Uint32Array(2))].map(n=>n.toString(16)).join("-"),owned=new Set();
   const matches=(host,entries)=>Array.isArray(entries)&&entries.some(d=>typeof d==="string"&&(host===d.toLowerCase()||host.endsWith("."+d.toLowerCase())));
   const remove=css('[data-void-smart-block="'+token+'"]{display:none!important}[data-void-smart-highlight="'+token+'"]{outline:2px solid #68b7a3!important;outline-offset:3px}');
   function scan(){
    for(const node of owned)if(!node.isConnected)owned.delete(node);
    for(const link of [...document.querySelectorAll("a[href]")].slice(0,1000)){
     const result=link.closest("li.b_algo,.g,.result,article,[data-testid='result']");if(!result||owned.size>=500)continue;
     try{
      let url=new URL(link.href);
      if(url.pathname==="/url"&&url.searchParams.get("q"))url=new URL(url.searchParams.get("q"));
      const block=matches(url.hostname,options.blocked),highlight=matches(url.hostname,options.highlighted);
      if(block){result.setAttribute("data-void-smart-block",token);owned.add(result)}
      if(highlight){result.setAttribute("data-void-smart-highlight",token);owned.add(result)}
     }catch{}
    }
   }
   let timer;const observer=new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=undefined;scan()},150)});
   if(/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/.test(location.hostname)){observer.observe(document.body,{childList:true,subtree:true});scan()}
   return {run:()=>({marked:owned.size}),stop(){observer.disconnect();clearTimeout(timer);remove();for(const n of owned){if(n.getAttribute("data-void-smart-block")===token)n.removeAttribute("data-void-smart-block");if(n.getAttribute("data-void-smart-highlight")===token)n.removeAttribute("data-void-smart-highlight")}}};
  },
  cookies(){
   return {run(){
    const labels=/^(reject all|reject optional cookies|decline all|отклонить все|отклонить необязательные|только необходимые|відхилити всі|лише необхідні)$/i;
    const buttons=[...document.querySelectorAll("[role=dialog] button,#onetrust-banner-sdk button,[id*=cookie] button,[class*=cookie] button")].filter(b=>labels.test(b.textContent.trim())&&b.getClientRects().length&&!b.disabled);
    if(!buttons.length)return {matched:0,message:"Кнопка отказа не найдена. Уведомление не изменено."};
    if(confirm("VOID Smart Tools: отклонить необязательные cookies на "+location.hostname+"?")){buttons[0].click();return {matched:1,clicked:"reject"}}
    return {matched:buttons.length,clicked:false};
   },stop(){}};
  },
  youtube(){
   const remove=location.hostname==="www.youtube.com"||location.hostname==="m.youtube.com"?css("ytd-reel-shelf-renderer,ytd-reel-item-renderer,ytd-rich-shelf-renderer[is-shorts],ytd-rich-item-renderer:has(a[href^='/shorts/']),ytd-guide-entry-renderer:has(a[href='/shorts']){display:none!important}"):()=>{};
   return {run:()=>({applied:location.hostname.endsWith("youtube.com")}),stop:remove};
  },
  images(options){
   const e=events();let timer,view;
   const hide=()=>{clearTimeout(timer);view?.stop();view=null};
   e.on("pointerover",event=>{
    const img=event.target.closest?.("img");if(!img||!okUrl(img.currentSrc||img.src))return;
    hide();timer=setTimeout(()=>{view=overlay();view.host.dataset.tool="image-preview";const enlarged=new Image();enlarged.src=img.currentSrc||img.src;Object.assign(enlarged.style,{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:Math.min(innerWidth*.85,Math.max(img.naturalWidth||1,img.getBoundingClientRect().width*2))+"px"});view.root.append(enlarged)},Math.max(100,Math.min(1000,options.delay||180)));
   });
   e.on("pointerout",hide);e.on("scroll",hide);e.on("keydown",event=>{if(event.key==="Escape")hide()});
   return {run:()=>({active:true}),stop(){hide();e.stop()}};
  },
  gestures(options){
   const e=events();let start=null;
   e.on("pointerdown",event=>{if(event.button===0&&event.altKey)start={x:event.clientX,y:event.clientY}});
   e.on("pointerup",event=>{
    if(!start)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;start=null;
    if(Math.hypot(dx,dy)<Math.max(20,Math.min(200,options.threshold||40)))return;
    event.preventDefault();
    if(!event.isTrusted)return;
    const direction=Math.abs(dx)>Math.abs(dy)?(dx<0?"L":"R"):(dy>0?"D":"U");
    if(direction!=="U")void browser.runtime.sendMessage({type:"gesture",direction}).catch(()=>{});
   });
   e.on("pointercancel",()=>{start=null});
   return {run:()=>({active:true,gesture:"Alt + drag: left/back, right/forward, down/reload"}),stop(){start=null;e.stop()}};
  },
  text(options){
   const e=events();
   e.on("input",event=>{
    if(!event.isTrusted)return;const node=event.target;
    if(!node.matches?.("textarea,input[type=text],input[type=search],input:not([type])")||node.readOnly||node.disabled||/password|one-time-code|cc-/.test(node.autocomplete||""))return;
    const end=node.selectionStart;if(end!==node.selectionEnd||end==null||node.value[end-1]!==" ")return;
    const before=node.value.slice(0,end-1);
    const item=(Array.isArray(options.snippets)?options.snippets:[]).slice(0,32).find(s=>typeof s.trigger==="string"&&s.trigger.length>0&&s.trigger.length<=40&&typeof s.text==="string"&&s.text.length<=4096&&before.endsWith(s.trigger));
    if(!item)return;
    const start=end-1-item.trigger.length;
    if(start>0&&!/\s/.test(node.value[start-1]))return;
    node.setRangeText(item.text+" ",start,end,"end");node.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertReplacementText",data:item.text+" "}));
   });
   return {run:()=>({active:true}),stop:e.stop};
  },
  zoom(options){return {run:()=>zoom(options),stop(){zoomStop?.()}}},
  font(options){
   const family=String(options.family||"Arial");
   if(!/^[\p{L}\p{N} _-]{1,80}$/u.test(family))throw Error("Invalid font family");
   const remove=css('body :is(p,span,div,input,textarea,select,li,h1,h2,h3,h4,label){font-family:'+JSON.stringify(family)+',sans-serif!important}');
   return {run:()=>({family}),stop:remove};
  }
 };
 function configure(next){
  for(const [id]of Object.entries(factories)){
   const row=next[id]||{enabled:false},key=JSON.stringify(row);
   if(mounted.get(id)?.key===key)continue;
   mounted.get(id)?.stop();mounted.delete(id);
   if(row.enabled){try{mounted.set(id,{...factories[id](row.options||{}),key})}catch(error){console.warn("VOID Smart Tool "+id+": "+error.message)}}
  }
  config=next;
 }
 function media(options){
  const found=new Map(),types=new Set(options.types||["video","audio","image"]);
  for(const node of [...document.querySelectorAll("video,audio,img")].slice(0,500)){
   if(node.mediaKeys)continue;
   if(node.tagName==="IMG"&&(!node.complete||!node.naturalWidth))continue;
   if(node.tagName!=="IMG"&&node.readyState<1)continue;
   const type=node.tagName==="VIDEO"?"video":node.tagName==="AUDIO"?"audio":"image";
   if(!types.has(type))continue;
   const url=okUrl(node.currentSrc||node.src);if(!url||/\.(m3u8|mpd)(?:[?#]|$)/i.test(url))continue;
   found.set(url,{url,type,title:(node.title||node.alt||url.split("/").pop()||type).slice(0,120)});
   if(found.size>=Math.max(1,Math.min(100,options.limit||100)))break;
  }
  return [...found.values()];
 }
 function frame(){
  const video=[...document.querySelectorAll("video")].find(v=>v.readyState>=2&&!v.mediaKeys);
  if(!video)throw Error("Нет доступного видеокадра. DRM не поддерживается.");
  const ratio=Math.min(1,1024/Math.max(video.videoWidth,video.videoHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.round(video.videoWidth*ratio);canvas.height=Math.round(video.videoHeight*ratio);
  canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  try{return canvas.toDataURL("image/png")}catch{throw Error("Сайт запрещает чтение видеокадра (CORS).")}
 }
 let zoomStop;
 function zoom(options){
  zoomStop?.();const view=overlay(true),e=events();let start;
  Object.assign(view.host.style,{cursor:"crosshair",background:"#0002"});
  const rect=document.createElement("div");Object.assign(rect.style,{position:"absolute",border:"2px solid white",pointerEvents:"none"});view.root.append(rect);
  const close=()=>{view.stop();e.stop();zoomStop=null};zoomStop=close;
  view.host.addEventListener("pointerdown",event=>{start={x:event.clientX,y:event.clientY};event.preventDefault()});
  view.host.addEventListener("pointermove",event=>{if(!start)return;Object.assign(rect.style,{left:Math.min(start.x,event.clientX)+"px",top:Math.min(start.y,event.clientY)+"px",width:Math.abs(start.x-event.clientX)+"px",height:Math.abs(start.y-event.clientY)+"px"})});
  view.host.addEventListener("pointerup",async event=>{
   if(!start)return;
   const x=Math.min(start.x,event.clientX),y=Math.min(start.y,event.clientY),w=Math.abs(start.x-event.clientX),h=Math.abs(start.y-event.clientY);
   close();if(w<5||h<5)return;
   try{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const data=await browser.runtime.sendMessage({type:"capture"}),img=new Image();img.src=data;await img.decode();
    const scale=img.width/innerWidth,canvas=document.createElement("canvas"),factor=Math.max(1,Math.min(4,Number(options.scale)||2));
    canvas.width=Math.min(2048,Math.round(w*factor));canvas.height=Math.min(2048,Math.round(h*factor));
    canvas.getContext("2d").drawImage(img,x*scale,y*scale,w*scale,h*scale,0,0,canvas.width,canvas.height);
    const output=overlay(true);output.host.dataset.tool="zoom-result";output.host.style.background="#0009";const panel=document.createElement("div");Object.assign(panel.style,{display:"grid",placeItems:"center",height:"100%"});panel.append(canvas);output.root.append(panel);
    const keys=events();const dismiss=()=>{output.stop();keys.stop();zoomStop=null};
    output.host.addEventListener("click",dismiss,{once:true});keys.on("keydown",event=>{if(event.key==="Escape")dismiss()});zoomStop=dismiss;
   }catch(error){alert("Area Zoom: "+error.message)}
  });
  e.on("keydown",event=>{if(event.key==="Escape")close()});
  return {selecting:true};
 }
 browser.runtime.onMessage.addListener(msg=>{
  if(msg.type==="permissionRevoked"&&msg.origins.some(p=>p==="<all_urls>"||p===location.origin+"/*")){configure({});zoomStop?.();return Promise.resolve(true)}
  if(msg.type==="configure"){configure(msg.config);return Promise.resolve(true)}
  if(msg.type==="frame")return Promise.resolve(frame());
  if(msg.type==="run"){
   if(msg.id==="media")return Promise.resolve(media(msg.options||{}));
   if(msg.id==="zoom")return Promise.resolve(zoom(msg.options||{}));
   const tool=mounted.get(msg.id);if(!tool)throw Error("Tool is not enabled on this page");
   return Promise.resolve(tool.run());
  }
 });
 globalThis.__voidSmartTools=true;
 addEventListener("pagehide",()=>{for(const t of mounted.values())t.stop();mounted.clear();zoomStop?.()});
 addEventListener("pageshow",event=>{if(event.persisted)configure(config)});
})();
