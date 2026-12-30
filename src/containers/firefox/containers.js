const call=msg=>browser.runtime.sendMessage(msg),$=id=>document.getElementById(id);
const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const report=error=>{$("status").textContent=error.message||String(error)};
const colors={blue:"Синий",turquoise:"Бирюзовый",green:"Зелёный",yellow:"Жёлтый",orange:"Оранжевый",red:"Красный",pink:"Розовый",purple:"Фиолетовый"};
const icons={fingerprint:"Отпечаток",briefcase:"Работа",dollar:"Финансы",cart:"Покупки",circle:"Круг",gift:"Подарок",vacation:"Отдых",food:"Еда"};
function select(options,current){const e=node("select");for(const [value,name]of Object.entries(options)){const o=node("option",name);o.value=value;e.append(o)}e.value=current;return e}
function input(parent,title,value,tag="input"){const label=node("label",title),control=node(tag);control.value=value;label.append(control);parent.append(label);return control}
async function refresh(){
 const state=await call({type:"state"}),p=state.policy;
 $("enable").hidden=state.available&&p.enabled;$("content").hidden=!state.available||!p.items.length;
 $("enabled").checked=p.enabled;$("automatic").checked=p.automatic;$("askFirst").checked=p.askFirst;
 const choices=Object.fromEntries(p.items.filter(x=>!x.deleting).map(x=>[x.id,x.name]));
 for(const [id,options,value]of [["default",{"":"Обычная сессия",...choices},p.defaultId||""],["target",choices,p.defaultId||p.items[0]?.id],["moveTarget",choices,p.defaultId||p.items[0]?.id]]){const el=select(options,value);$(id).replaceChildren(...el.children);$(id).value=value||""}
 $("tab").replaceChildren(...state.tabs.filter(t=>!t.private).map(t=>{const el=node("option",(p.items.find(x=>x.storeId===t.storeId)?.name||"Обычная сессия")+" — "+(t.title||t.url).slice(0,100));el.value=t.id;return el}));
 const list=$("containers");list.replaceChildren();
 for(const row of p.items){
  const section=node("section"),head=node("h2",row.name),dot=node("span");dot.className="dot "+row.color;head.prepend(dot);section.append(head,node("p",row.description||"Отдельная сессия Gecko"));
  const identity=await browser.contextualIdentities.get(row.storeId).catch(()=>null);if(identity?.iconUrl){const image=node("img");image.src=identity.iconUrl;image.alt="";image.width=16;image.height=16;image.className="identity-icon";head.insertBefore(image,dot.nextSibling)}
  if(row.temporary)section.append(node("small","Временный. Данные удалятся после закрытия последней вкладки."));
  const details=node("details"),summary=node("summary","Настроить");details.append(summary);
  const form=node("form"),name=input(form,"Название",row.name);name.maxLength=64;
  const description=input(form,"Описание",row.description,"textarea");description.maxLength=500;
  const color=select(colors,row.color),icon=select(icons,row.icon);for(const [title,control]of [["Цвет",color],["Иконка",icon]]){const label=node("label",title);label.append(control);form.append(label)}
  const domains=input(form,"Всегда открывать домены здесь, по одному в строке",row.domains.join("\n"),"textarea");
  const sub=node("input");sub.type="checkbox";sub.checked=row.subdomains;const sl=node("label"," Включая поддомены");sl.prepend(sub);form.append(sl);
  const blocked=input(form,"Блокировать домены в этом контейнере",row.blockedDomains.join("\n"),"textarea");
  const buttons=node("div");buttons.className="actions";const save=node("button","Сохранить"),remove=node("button","Удалить контейнер и данные");remove.type="button";buttons.append(save,remove);form.append(buttons);
  form.onsubmit=e=>{e.preventDefault();void call({type:"update",id:row.id,value:{...row,name:name.value,description:description.value,color:color.value,icon:icon.value,domains:domains.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),blockedDomains:blocked.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),subdomains:sub.checked}}).then(refresh).catch(report)};
  remove.onclick=()=>{if(confirm("Удалить «"+row.name+"» и все его данные? Вкладки контейнера будут закрыты. Другие контейнеры не удаляются."))void call({type:"remove",id:row.id,confirmed:true}).then(refresh).catch(report)};
  details.append(form);section.append(details);list.append(section);
 }
 if(p.automatic&&!state.routingActive)$("status").textContent="Автоматические правила не активны: проверьте разрешения запросов сайтов.";
 if(state.routingError)$("status").textContent=state.routingError;
}
$("enable").onclick=()=>void browser.permissions.request({permissions:["contextualIdentities","cookies","tabs","nativeMessaging"]}).then(ok=>{if(!ok)throw Error("Разрешения не предоставлены.");return call({type:"initialize"})}).then(refresh).catch(report);
$("manage").onclick=()=>browser.runtime.openOptionsPage();
$("settings").onsubmit=e=>{
 e.preventDefault();const automatic=$("automatic").checked;
 const permission=automatic?browser.permissions.request({permissions:["webRequest","webRequestBlocking"],origins:["<all_urls>"]}):Promise.resolve(true);
 void permission.then(ok=>{if(!ok)throw Error("Автоматические правила не включены: нет разрешения.");return call({type:"settings",value:{enabled:$("enabled").checked,automatic,askFirst:$("askFirst").checked,defaultId:$("default").value}})}).then(()=>{$("status").textContent="Настройки сохранены.";return refresh()}).catch(report);
};
$("create").onsubmit=e=>{e.preventDefault();const f=e.currentTarget;void call({type:"create",value:{name:f.elements.name.value,temporary:f.elements.temporary.checked}}).then(()=>{f.reset();return refresh()}).catch(report)};
$("open").onsubmit=e=>{e.preventDefault();void call({type:"open",id:$("target").value,url:$("url").value||"about:blank"}).then(refresh).catch(report)};
$("move").onsubmit=e=>{e.preventDefault();if(!confirm("Пересоздать вкладку? Несохранённые формы будут потеряны. Данные авторизации не копируются."))return;void call({type:"move",tabId:Number($("tab").value),id:$("moveTarget").value,confirmed:true}).then(refresh).catch(report)};
void refresh().catch(report);
