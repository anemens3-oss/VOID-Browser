const call=msg=>browser.runtime.sendMessage(msg);
const status=document.getElementById("status"),workspace=document.getElementById("workspace");
let settings;
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const fail=e=>{status.textContent=e.message||String(e)};
const execute=(id,payload)=>call({type:"run",id,payload});
document.getElementById("settings").onclick=()=>browser.runtime.openOptionsPage();
function display(value){
 const pre=el("pre",Array.isArray(value)?value.join("\n"):String(value??"Готово"));workspace.append(pre);
}
function fileData(file){return new Promise((resolve,reject)=>{
 if(!file||file.size>5*1024*1024||!["image/png","image/jpeg"].includes(file.type))return reject(Error("Выберите PNG/JPEG до 5 MiB."));
 const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("Ошибка чтения файла"));reader.readAsDataURL(file);
})}
async function run(id){
 workspace.replaceChildren();workspace.hidden=false;status.textContent="";
 if(id==="qr"||id==="ocr"){
  const input=el("textarea");input.placeholder="Текст для QR";if(id==="qr")workspace.append(input);
  const languages=el("select");for(const value of ["eng+rus+ukr","eng","rus","ukr"]){const option=el("option",value);option.value=value;languages.append(option)}if(id==="ocr")workspace.append(languages);
  if(settings?.ocr?.options.language&&[...languages.options].some(o=>o.value===settings.ocr.options.language))languages.value=settings.ocr.options.language;
  const file=el("input");file.type="file";file.accept="image/png,image/jpeg";workspace.append(file);
  const action=el("button",id==="ocr"?"Распознать текст":"Распознать QR");workspace.append(action);
  const show=async image=>{
   const value=await execute(id,{op:id==="ocr"?"ocr":"qrDecode",image,language:languages.value});
   display(value.text??value.texts);
  };
  action.onclick=()=>void fileData(file.files[0]).then(show).catch(fail);
  const frame=el("button","Из кадра активного видео");workspace.append(frame);
  frame.onclick=()=>void call({type:"frame",id}).then(show).catch(fail);
  if(id==="qr"){
   const encode=el("button","Создать QR");workspace.append(encode);
   encode.onclick=()=>void execute(id,{op:"qrEncode",text:input.value}).then(value=>{const img=el("img");img.alt="Локальный QR-код";img.src=value.image;workspace.append(img);const save=el("a","Сохранить SVG");save.href=value.image;save.download="void-qr.svg";workspace.append(save)}).catch(fail);
  }
  return;
 }
 if(id==="links"){
  const input=el("input");input.type="url";input.placeholder="https://example.com/";workspace.append(input);
  const go=el("button","Предпросмотр без cookies");workspace.append(go);
  go.onclick=()=>{
   const url=safeUrl(input.value);if(!url){fail(Error("Введите HTTP(S) адрес без логина и пароля."));return}
   void browser.permissions.request({origins:[new URL(url).origin+"/*"]}).then(ok=>{if(!ok)throw Error("Нет разрешения");return execute(id,{url})}).then(value=>{
   const frame=el("iframe");frame.sandbox="";frame.setAttribute("title",value.title||"Link Preview");frame.style.cssText="width:100%;height:300px;border:0";
   const doc=document.implementation.createHTMLDocument("");const meta=doc.createElement("meta");meta.httpEquiv="Content-Security-Policy";meta.content="default-src 'none'; style-src 'unsafe-inline'";doc.head.append(meta);const p=doc.createElement("pre");p.style.cssText="white-space:pre-wrap;font:14px system-ui";p.textContent=value.title+"\n\n"+value.text;doc.body.append(p);frame.srcdoc=doc.documentElement.outerHTML;workspace.append(frame);
   }).catch(fail);
  };return;
 }
 if(id==="privacy"&&!confirm("Удалить выбранные в настройках данные обычного профиля сейчас?"))return;
 const value=await execute(id);
 if(id==="media"){
  const select=el("select");for(const t of ["all","video","audio","image"]){const option=el("option",t);option.value=t;select.append(option)}workspace.append(select);
  const results=el("div");workspace.append(results);
  const render=()=>{
   results.replaceChildren();
   for(const resource of value.filter(v=>select.value==="all"||v.type===select.value)){
    const row=el("section"),link=el("a",resource.type+" · "+resource.title);link.href=resource.url;link.target="_blank";link.rel="noopener noreferrer";row.append(link);
    const save=el("button","Скачать доступный ресурс");save.onclick=()=>void call({type:"downloadMedia",url:resource.url}).catch(fail);row.append(save);results.append(row);
   }
   if(!value.length)results.textContent="Прямые доступные медиа не найдены. DRM, blob и потоковые manifest не скачиваются.";
  };select.onchange=render;render();
 }else{
  const messages={
   search:"Обработано результатов: "+(value?.marked||0),
   cookies:value?.message||(value?.clicked?"Необязательные cookies отклонены.":"Решение о cookies не изменено."),
   youtube:value?.applied?"YouTube Shorts скрыты.":"Откройте страницу YouTube.",
   images:"Наведите указатель на изображение. Escape закроет предпросмотр.",
   gestures:"Alt + перетаскивание: влево — назад, вправо — вперёд, вниз — обновить.",
   text:"Сниппеты активны. Введите сокращение и пробел в текстовом поле.",
   font:"Применён шрифт "+(value?.family||""),
   dividers:"Разделитель добавлен на панель закладок.",
   zoom:"Выделите область мышью. Клик по результату или Escape закроет увеличение.",
   privacy:value?.skipped?"Категории не выбраны. Данные не удалялись.":"Выбранные данные обработаны. Удалено cookies разрешённых сайтов: "+(value?.cookiesRemoved||0)+(value?.limited?". Остальные cookies будут обработаны при следующем запуске.":""),
   newtab:"Стартовая страница открыта."
  };display(messages[id]||"Готово");
 }
}
async function init(){
 const state=await call({type:"state"}),list=document.getElementById("tools");
 settings=state;
 for(const [id,name]of TOOLS){
  const row=el("section"),button=el("button",name);button.disabled=!state[id].enabled;button.onclick=()=>void run(id).catch(fail);row.append(button,el("small",state[id].enabled?" Включён":" Выключен"));list.append(row);
 }
 const pending=await call({type:"pendingTool"});if(pending)await run(pending);
}
void init().catch(fail);
