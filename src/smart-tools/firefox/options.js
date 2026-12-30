const status=document.getElementById("status"),list=document.getElementById("tools");
const call=msg=>browser.runtime.sendMessage(msg);
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const report=error=>{status.textContent=error.message||String(error)};
const labels={types:"Типы ресурсов",limit:"Максимум ресурсов",blocked:"Заблокированные домены, по одному в строке",highlighted:"Выделяемые домены, по одному в строке",minutes:"Период очистки, минут",history:"История",cache:"Кэш",cookies:"Cookies разрешённых сайтов, включая контейнеры",formData:"Данные форм",delay:"Задержка наведения, мс",threshold:"Длина жеста, px",language:"Языки OCR",snippets:"Сниппеты",apps:"Приложения",showClock:"Часы",scale:"Масштаб",maxCharacters:"Максимум символов предпросмотра",family:"Системный шрифт"};
function origin(){
 const u=new URL(document.getElementById("origin").value);
 if(!safeUrl(u.href))throw Error("Введите HTTP(S) адрес без логина/пароля.");return u.origin+"/*";
}
document.getElementById("grant").onclick=()=>{try{void browser.permissions.request({origins:[origin()]}).then(ok=>{status.textContent=ok?"Доступ предоставлен. Перезагрузите страницу.":"Доступ не предоставлен."}).catch(report)}catch(e){report(e)}};
document.getElementById("revoke").onclick=()=>{try{void browser.permissions.remove({origins:[origin()]}).then(()=>{status.textContent="Доступ отозван. Перезагрузите страницу для удаления уже подключённых скриптов."}).catch(report)}catch(e){report(e)}};
function optionsForm(parent,source){
 const readers={};
 for(const [key,value]of Object.entries(source)){
  const label=el("label",labels[key]||key);parent.append(label);
  if(["snippets","apps"].includes(key)){
   const box=el("div");label.append(box);const rows=[];
   function add(item={}){
    const row=el("div");row.className="actions";
    const a=el("input"),b=el(key==="snippets"?"textarea":"input"),remove=el("button","Удалить");remove.type="button";
    a.maxLength=key==="snippets"?40:80;b.maxLength=key==="snippets"?4096:2048;
    const [first,second]=key==="snippets"?["trigger","text"]:["title","url"];
    a.placeholder=key==="snippets"?";сокращение":"Название";b.placeholder=key==="snippets"?"Текст подстановки":"https://example.com";
    a.value=item[first]||"";b.value=item[second]||"";row.append(a,b,remove);box.append(row);
    const entry={row,a,b,first,second};rows.push(entry);remove.onclick=()=>{row.remove();rows.splice(rows.indexOf(entry),1)};
   }
   for(const item of Array.isArray(value)?value:[])add(item);
   const more=el("button","Добавить");more.type="button";label.append(more);more.onclick=()=>{if(rows.length<32)add()};
   readers[key]=()=>rows.map(r=>{
    if(!r.a.value.trim())throw Error("Укажите название или сокращение.");
    if(key==="apps"&&!safeUrl(r.b.value))throw Error("Приложению нужен HTTP(S) адрес.");
    return {[r.first]:r.a.value,[r.second]:r.b.value};
   });continue;
  }
  if(key==="types"){
   const choices=["video","audio","image"].map(type=>{const row=el("label",type),input=el("input");input.type="checkbox";input.checked=value.includes(type);row.prepend(input);label.append(row);return {type,input}});
   readers[key]=()=>choices.filter(x=>x.input.checked).map(x=>x.type);continue;
  }
  const input=el(Array.isArray(value)?"textarea":key==="language"?"select":"input");
  if(key==="language")for(const lang of ["eng+rus+ukr","eng","rus","ukr"]){const opt=el("option",lang);opt.value=lang;input.append(opt)}
  if(typeof value==="boolean"){input.type="checkbox";input.checked=value;readers[key]=()=>input.checked}
  else if(typeof value==="number"){input.type="number";input.value=value;input.min="1";input.max=key==="maxCharacters"?"20000":key==="minutes"?"1440":key==="scale"?"4":"1000";readers[key]=()=>{const n=Number(input.value);if(!Number.isFinite(n)||n<+input.min||n>+input.max)throw Error("Недопустимое значение "+labels[key]);return n}}
  else if(Array.isArray(value)){input.value=value.join("\n");readers[key]=()=>input.value.split(/\r?\n/).map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,100)}
  else{input.value=value;input.maxLength=80;readers[key]=()=>input.value}
  input.setAttribute("aria-label",labels[key]||key);label.append(input);
 }
 return ()=>Object.fromEntries(Object.entries(readers).map(([k,read])=>[k,read()]));
}
async function render(){
 const state=await call({type:"state"}),commands=await browser.commands.getAll();list.replaceChildren();
 for(const [id,name,description]of TOOLS){
  const card=el("section");card.id=id;const title=el("label"),toggle=el("input");toggle.type="checkbox";toggle.checked=state[id].enabled;
  title.append(toggle,document.createTextNode(name));card.append(title,el("small",description));
  title.className="tool-title";
  const readOptions=optionsForm(card,state[id].options);
  const key=el("input");key.placeholder="Например, Ctrl+Shift+Y";key.value=commands.find(c=>c.name===id)?.shortcut||"";key.setAttribute("aria-label",name+" — горячая клавиша");card.append(key);
  const actions=el("div");actions.className="actions";const save=el("button","Сохранить"),clearKey=el("button","Убрать сочетание");actions.append(save,clearKey);card.append(actions);
  async function commit(request){
   const opts=readOptions();const permissions=[...(PERMISSIONS[id]||[]),...(id==="privacy"&&opts.cookies?["cookies"]:[])];
   if(request&&permissions.length&&!await browser.permissions.request({permissions}))throw Error("Разрешения не предоставлены.");
   if(request&&["qr","ocr"].includes(id)){
    const host=await call({type:"nativeStatus"});
    if(id==="ocr"&&!host.ocr)throw Error("Локальный OCR runtime не установлен. Инструмент не включён.");
   }
   const next=await call({type:"state"});
   if(id==="privacy"&&toggle.checked&&Object.entries(opts).some(([k,v])=>["history","cache","cookies","formData"].includes(k)&&v===true)&&!confirm("Включить автоматическую очистку? История, кэш и формы очищаются во всём профиле. Cookies удаляются только у разрешённых сайтов, включая контейнеры, без приватных окон. Это завершит входы на этих сайтах."))throw Error("Очистка не подтверждена.");
   next[id]={enabled:toggle.checked,options:opts};
   if(key.value.trim()){
    const all=await browser.commands.getAll();
    if(all.some(c=>c.name!==id&&c.shortcut&&c.shortcut===key.value.trim()))throw Error("Сочетание уже назначено другому инструменту.");
    await browser.commands.update({name:id,shortcut:key.value.trim()});
   }
   await call({type:"save",config:next});status.textContent="Сохранено. Для постоянной работы разрешите нужный сайт.";
  }
  save.onclick=()=>void commit(toggle.checked).catch(report);
  toggle.onchange=()=>void commit(toggle.checked).catch(e=>{toggle.checked=!toggle.checked;report(e)});
  clearKey.onclick=()=>void browser.commands.reset(id).then(()=>{key.value="";status.textContent="Сочетание сброшено."}).catch(report);
  if(["ocr","qr"].includes(id)){
   const check=el("button","Проверить компонент обработки");actions.append(check);
   check.onclick=()=>void browser.permissions.request({permissions:["nativeMessaging"]}).then(ok=>{if(!ok)throw Error("Разрешение не предоставлено");return call({type:"nativeStatus"})}).then(value=>{status.textContent=value.ocr?"Локальный компонент доступен. Распознавание текста найдено.":"QR доступен. Для распознавания текста установите локальный компонент OCR."}).catch(report);
  }
  list.append(card);
 }
}
void render().catch(report);
