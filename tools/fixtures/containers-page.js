// Served only by the isolation test's localhost origin, in the page main world.
async function database(value){return new Promise((resolve,reject)=>{
 const request=indexedDB.open("void-container-fixture",1);request.onupgradeneeded=()=>request.result.createObjectStore("values");request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction("values",value===undefined?"readonly":"readwrite"),store=tx.objectStore("values");const r=value===undefined?store.get("account"):store.put(value,"account");let result;r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>{db.close();resolve(value===undefined?result:value)};tx.onerror=()=>{db.close();reject(tx.error)}};
})}
async function operation(task){
 if(task.action==="fetch"){try{await fetch(task.value,{mode:"no-cors"});return {blocked:false}}catch{return {blocked:true}}}
 if(task.action==="post"){const form=document.createElement("form");form.method="post";form.action=task.value;document.body.append(form);form.submit();return {posted:true}}
 if(task.action==="set"){
  document.cookie="voidAccount="+encodeURIComponent(task.value)+"; Max-Age=86400; SameSite=Lax; path=/";
  localStorage.setItem("account",task.value);sessionStorage.setItem("account",task.value);await database(task.value);
  const cache=await caches.open("void-container-fixture");await cache.put("/containers/cache",new Response(task.value));
  await navigator.serviceWorker.register("/containers/sw.js",{scope:"/containers/"});const registration=await navigator.serviceWorker.ready;
  await new Promise((resolve,reject)=>{const channel=new MessageChannel();channel.port1.onmessage=()=>resolve();channel.port1.onmessageerror=reject;registration.active.postMessage({value:task.value},[channel.port2])});
 }
 const response=await(await caches.open("void-container-fixture")).match("/containers/cache");
 const registration=await navigator.serviceWorker.getRegistration("/containers/");
 let worker=null;
 if(registration?.active)worker=await new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=e=>resolve(e.data);registration.active.postMessage({read:true},[channel.port2])});
 return {cookie:document.cookie,local:localStorage.getItem("account"),session:sessionStorage.getItem("account"),idb:await database(),cache:response?await response.text():null,worker,registrations:(await navigator.serviceWorker.getRegistrations()).length,network:await(await fetch("/containers/whoami",{cache:"no-store"})).text()};
}
new MutationObserver(()=>{
 const raw=document.documentElement.dataset.request;if(!raw)return;delete document.documentElement.dataset.request;
 void operation(JSON.parse(raw)).then(result=>{document.documentElement.dataset.result=JSON.stringify(result)}).catch(error=>{document.documentElement.dataset.result=JSON.stringify({error:error.message})});
}).observe(document.documentElement,{attributes:true,attributeFilter:["data-request"]});
document.getElementById("popup").onclick=()=>window.open("/containers/fixture?child=1","_blank");
document.documentElement.dataset.fixtureReady="true";
