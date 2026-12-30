(async()=>{
 const token=location.hash.slice(1),call=msg=>browser.runtime.sendMessage(msg),$=id=>document.getElementById(id);
 const pending=await call({type:"pending",token});if(!pending)throw Error("Запрос устарел. Откройте адрес заново.");
 $("address").textContent=pending.url;$("reason").textContent=pending.method==="GET"?"Сайт ещё не получил запрос в другой сессии. Переносится только адрес, без cookies и данных форм.":"POST-формы не переносятся. Вернитесь в исходную вкладку и повторите отправку в нужной сессии.";
 const {policy}=await call({type:"state"});
 for(const [id,title]of [["","Исходная сессия"],...policy.items.filter(x=>!x.deleting).map(x=>[x.id,x.name])]){const o=document.createElement("option");o.value=id;o.textContent=title;$("target").append(o)}$("target").value=pending.target||"";
 $("choice").hidden=pending.method!=="GET";
 const close=async()=>browser.tabs.remove((await browser.tabs.getCurrent()).id);
 $("cancel").onclick=()=>void call({type:"dismiss",token}).then(close);
 $("choice").onsubmit=e=>{e.preventDefault();void call({type:"choose",token,id:$("target").value,remember:$("remember").checked}).then(close).catch(error=>{$("status").textContent=error.message})};
})().catch(error=>{document.getElementById("status").textContent=error.message});
