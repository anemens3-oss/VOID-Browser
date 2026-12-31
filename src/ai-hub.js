// Public descriptions belong here. Credentials and destinations stay in the main process.
const hub = { page:"catalog", filter:"free", query:"", steps:{}, notice:"", busy:false };
const hubFilters = {all:"Все модели", free:"Бесплатные", code:"Для программирования", chat:"Для общения", analysis:"Для анализа", vision:"С поддержкой изображений", local:"Локальные модели"};
const hubOffers = [
  ["gemini","Gemini","gemini-color","Gemini 3.1 Flash-Lite","Разбирает схемы и объясняет сложные тексты.","chat analysis vision","limited","aistudio.google.com/","apikey","ai.google.dev/gemini-api/docs/pricing","Войди через Google. Выбери проект или создай новый в AI Studio.","Create API key"],
  ["openrouter","OpenRouter","openrouter","Free Models Router","Подбирает доступную бесплатную модель для каждого вопроса.","chat","limited","openrouter.ai/","settings/keys","openrouter.ai/pricing","Войди и выбери личное пространство. Состав бесплатных моделей меняется.","Create Key"],
  ["groq","Groq","groq","Qwen 3.8 27B","Быстро отвечает на вопросы и помогает с кодом.","chat code","limited","console.groq.com/","keys","console.groq.com/docs/rate-limits","Создай аккаунт GroqCloud и выбери организацию.","Create API Key"],
  ["zai","GLM","zai","GLM-4.7 Flash","Проверяет рассуждения и предлагает исправления кода.","code analysis","free","z.ai/","manage-apikey/apikey-list","docs.z.ai/guides/overview/pricing","Войди в Z.ai и перейди в консоль разработчика.","Create API Key"],
  ["openai","ChatGPT / OpenAI","openai","GPT-4o mini","Редактирует тексты и объясняет изображения.","chat code vision","paid","platform.openai.com/","api-keys","openai.com/api/pricing","Создай проект в OpenAI Platform. Подписка ChatGPT не оплачивает API.","Create new secret key"],
  ["anthropic","Claude","claude-color","Claude Haiku 4.5","Находит важные детали в документах и коде.","analysis code vision","paid","platform.claude.com/","settings/keys","platform.claude.com/docs/en/about-claude/pricing","Войди в Claude Console и выбери рабочее пространство.","Create Key"],
  ["deepseek","DeepSeek","deepseek-color","DeepSeek V4 Flash","Помогает решать задачи и разбирать ошибки.","code analysis","paid","platform.deepseek.com/","api_keys","api-docs.deepseek.com/quick_start/pricing","Войди в DeepSeek Platform и проверь баланс.","Create new API key"],
  ["qwen","Qwen","qwen-color","Qwen Plus","Переводит и сравнивает тексты на разных языках.","chat analysis","paid","modelstudio.console.alibabacloud.com/","?region=ap-southeast-1#/api-key","www.alibabacloud.com/help/en/model-studio/model-pricing","Активируй Alibaba Cloud Model Studio. Выбери регион Singapore и нужное пространство.","Create API Key"],
  ["xai","Grok","grok","Grok 4.7","Помогает исследовать тему и составить план.","chat analysis","paid","console.x.ai/","team/default/api-keys","docs.x.ai/developers/models","Войди через xAI и выбери свою команду в Console.","Create API key"],
  ["mistral","Mistral","mistral-color","Mistral Small","Сокращает документы и предлагает формулировки.","chat analysis","paid","console.mistral.ai/","api-keys","docs.mistral.ai/admin/billing-usage/usage-limits/","Выбери рабочее пространство в Studio и включи оплату API.","Create new key"],
  ["kimi","Kimi","kimi-color","Kimi K3","Сравнивает документы и выделяет аргументы.","analysis code","paid","platform.moonshot.ai/","console/api-keys","platform.moonshot.ai/docs/pricing/chat","Используй международную платформу Moonshot AI. Открой Console.","Create API Key"],
  ["minimax","MiniMax","minimax-color","MiniMax M4","Составляет черновики и помогает с программированием.","chat code","paid","platform.minimax.io/","user-center/basic-information/interface-key","platform.minimax.io/docs/pricing/pay-as-you-go","Выбери международный аккаунт и раздел Pay-as-you-go.","Create new secret key"],
  ["ollama","Ollama","ollama","Установленные модели","Запускает модели на этом компьютере.","chat","local","ollama.com/","download/windows","","Скачай Ollama для Windows, запусти установщик и открой программу.","В PowerShell выполни ollama pull llama3.2. Оставь приложение открытым. Если сервер выключен, запусти ollama serve."],
  ["llama","Llama","meta-color","Llama 3.2 · Ollama","Отвечает на вопросы без облачного сервиса.","chat","local","ollama.com/","library/llama3.2","","Установи Ollama для Windows с ollama.com и открой программу.","В PowerShell введи ollama pull llama3.2 и дождись скачивания. Запусти Ollama."],
  ["lmstudio","LM Studio","lmstudio","Модели из библиотеки","Запускает загруженные модели через приложение.","chat","local","lmstudio.ai/","download","","Установи LM Studio. Во вкладке Discover выбери модель и нажми Download.","В Developer загрузи модель и нажми Start Server. Оставь порт 1234."],
  ["llamacpp","llama.cpp · Hugging Face","huggingface-color","GGUF","Запускает файл модели из Hugging Face на твоём ПК.","chat","local","github.com/ggml-org/llama.cpp/","releases","","Скачай и распакуй сборку Windows. Скачай совместимый файл GGUF на huggingface.co.","В папке программы запусти llama-server.exe -m model.gguf, заменив model.gguf на путь к скачанному файлу."],
  ["vllm","vLLM","vllm-color","Локальный сервер","Подключается к уже запущенной модели в Linux или WSL.","code chat","local","docs.vllm.ai/","en/latest/getting_started/quickstart/","","Установи vLLM в Linux по инструкции. В Windows потребуется WSL и совместимый ускоритель.","Запусти vllm serve Qwen/Qwen2.5-0.5B-Instruct и дождись запуска на порту 8000."],
].map(([id,name,logo,model,description,tags,plan,home,keys,terms,signup,create])=>({
  id,name,logo,model,description,tags:tags.split(" "),plan,home,keys:home+keys,terms,signup,create,local:plan==="local",
  template:id==="llama"?"ollama":id
}));
const hubRates = {free:"Бесплатный API",limited:"Бесплатно с лимитами",paid:"Платный API",local:"Бесплатно на ПК"};
const offerFor = id => hubOffers.find(o=>o.id===id);
const hubLogo = o => o ? `<img class="hubLogo" src="ai-logos/${o.logo}.svg" alt="">` : icons.settings;
const hubButton = (op,label,id="",cls="") => `<button type="button" class="${cls}" data-hub="${op}" data-id="${esc(id)}">${esc(label)}</button>`;
const hubLink = (path,label) => hubButton("link",label+" ↗",path,"hubLink");
function hubCard(o) {
  return `<article class="hubCard" data-offer="${o.id}">
    <header>${hubLogo(o)}<div><h3>${o.name}</h3><small>${o.model}</small></div></header>
    <p>${o.description}</p><small>${o.tags.map(k=>({chat:"Чат",analysis:"Анализ",code:"Код",vision:"Изображения"})[k]).join(" · ")}</small>
    <footer>${o.terms?hubLink(o.terms,hubRates[o.plan]):hubRates[o.plan]}${hubButton("open",hub.page==="guide"?"Инструкция":"Подключить",o.id)}</footer>
  </article>`;
}
function hubCatalog() {
  const local = hub.page==="local";
  const guide = hub.page==="guide";
  const q = hub.query.trim().toLowerCase();
  const items = hubOffers.filter(o=>local?o.local:guide||q||hub.filter==="all"||
    (hub.filter==="free"?o.plan!=="paid":hub.filter==="local"?o.local:o.tags.includes(hub.filter)));
  return (local?`<h3>LOCAL AI</h3><p>Модель работает на этом компьютере. Для скачивания нужен интернет. Выбирай модели без пометки cloud.</p>${hubButton("scan","Проверить локальные модели")}`:
    guide?"<p>Выбери сервис. API-ключ — личный код, который разрешает P · A · E · S отправлять вопросы от твоего имени. Никому его не передавай.</p>":
    `<input type="search" aria-label="Поиск по названию" placeholder="Найти модель или сервис" id="hubSearch" value="${esc(hub.query)}">
    <div class="hubFilters">${Object.entries(hubFilters).map(([k,v])=>hubButton("filter",v,k,!q&&hub.filter===k?"on":"")).join("")}</div>`)+
    `<div class="hubGrid">${items.filter(o=>local||guide||[o.name,o.model,o.id].join(" ").toLowerCase().includes(q)).map(hubCard).join("")||"<p>Совпадений нет. Попробуй другое название.</p>"}</div>`;
}

function hubError(status) {
  return ({
    "Authentication Failed":"Проверь API-ключ и доступ к модели в личном кабинете.",
    "Model Unavailable":"Выбери другую модель или проверь доступ к ней в аккаунте.",
    "Rate Limited":"Лимит запросов исчерпан. Проверь баланс или повтори позже.",
    "Blocked by Local Only":"LOCAL ONLY запрещает облачные запросы.",
    "Invalid Endpoint":"Проверь адрес сервиса в дополнительных настройках.",
    "Unsupported API Format":"Не удалось получить текстовый ответ. Проверь совместимость модели.",
    Timeout:"Сервис не успел ответить. Попробуй ещё раз.",
  })[status] || "Проверь подключение к интернету или запусти локальную программу.";
}
function hubWizard(o) {
  const t = aiState.catalog?.find(x=>x.id===o.template);
  const old = aiState.providers?.find(x=>x.id===(hub.edit||o.id));
  const checked = hub.steps[o.id] ||= [];
  const step = (i,title,html)=>`<section><label><input type="checkbox" data-step="${i}" ${checked[i]?"checked":""}>${i+1}. ${title}</label><p>${html}</p></section>`;
  const models = (hub.servers?.find(x=>x.id===o.template)?.models||[]).filter(m=>!/(?:^|[:-])cloud(?:$|[-:])/i.test(m.id)&&(o.id!=="llama"||m.id.startsWith("llama")));
  const choices = o.local ? models : aiState.models?.filter(m=>m.providerId===old?.id &&
    (o.id!=="openrouter" || m.id.endsWith(":free")) )||[];
  const model = old?.hasKey || (o.local && old) ? old.defaultModel : (o.local?models[0]?.id:t?.defaultModel);
  const options = [...new Set([model,!o.local && t?.defaultModel,...choices.map(m=>m.id)].filter(Boolean))];
  const blocked = aiState.localOnly && !o.local;
  return `<div class="hubWizard">${hubButton("back","← Назад")}
    <header>${hubLogo(o)}<div><h3>${o.name}</h3>${o.description}</div></header>
    <p>Подключи ${o.name}, чтобы пользоваться моделью прямо в P · A · E · S.</p>
    ${step(0,o.local?"Установка":"Создание аккаунта",hubLink(o.home,o.id==="gemini"?"Открыть Google AI Studio":"Открыть "+o.name)+"<br>"+(o.local?"":"Нажми Sign up и подтверди почту или войди в существующий аккаунт. ")+o.signup)}
    ${step(1,o.local?"Запуск модели":"Получение API-ключа",o.local?hubLink(o.keys,"Скачать и настроить")+"<br>"+o.create:
    `${hubLink(o.keys,"Открыть API Keys")}<br>Нажми «${o.create}». Задай имя P · A · E · S, подтверди создание и скопируй ключ целиком. Храни его в секрете.`)}
    <section><strong>3. ${o.local?"Выбор модели":"Вставка ключа"}</strong>
    ${o.local?hubButton("scan","Проверить локальные модели"):`<input id="hubKey" type="password" aria-label="API-ключ" placeholder="${old?.hasKey?"Оставь пустым, чтобы сохранить ключ":"Вставь API-ключ сюда"}" autocomplete="off" spellcheck="false">`}
    ${options.length?`<label>Модель <select id="hubModel">${options.map(m=>`<option>${esc(m)}</option>`).join("")}</select></label>`:"<p>Запусти сервер с моделью и повтори поиск.</p>"}</section>
    <section><strong>4. Проверка подключения</strong><p>${blocked?"Отключи LOCAL ONLY для облачного подключения.":"P · A · E · S отправит короткий тест и проверит ответ. "+(o.local?"Если нет ответа, проверь запуск сервера.":"При ошибке проверь ключ, регион и баланс. "+hubLink(o.terms,hubRates[o.plan]))}</p>
    ${blocked||!options.length?"":hubButton("connect","Подключить "+o.name,o.id,"primary")}</section></div>`;
}
function hubMine() {
  const entries = (aiState.providers||[]).filter(x=>x.hasKey||x.type==="local"||x.status==="Connected");
  if (!entries.length) return "<p>Здесь появятся твои подключения.</p>"+hubButton("page","Выбрать модель","catalog");
  return entries.map(x=>{
    const o = offerFor(x.id)||offerFor(x.templateId);
    const primary = x.id===aiState.router?.primaryProviderId;
    const blocked = aiState.localOnly && x.type!=="local";
    const failed = x.status!=="Untested" && x.status!=="Connected";
    return `<article class="hubMine"><header>${hubLogo(o)}<div><h3>${esc(o?.name||x.name)}</h3>${esc(x.defaultModel)}${primary?" · Основная":""}</div></header>
      <p>${blocked?"Отключено в LOCAL ONLY":!x.enabled?"Отключено":failed?"Не удалось подключиться. "+hubError(x.status):x.status==="Connected"?"Подключено":"Подключение сохранено"}</p>
      <footer>${blocked?"":hubButton("use","Использовать",x.id,"primary")+hubButton("test","Проверить",x.id)+(primary?"":hubButton("default","Сделать основной",x.id))}
      ${hubButton("edit",failed?"Исправить подключение":"Настройки",x.id)}${hubButton("remove","Удалить",x.id)}</footer></article>`;
  }).join("");
}
function renderHub() {
  const pages = {catalog:"Каталог",mine:"Мои ИИ",local:"LOCAL AI",guide:"Как подключить ИИ?"};
  return `<div class="hub"><p>Выбери нейросеть, подключи её и начни пользоваться</p>
  <nav>${Object.entries(pages).map(([id,label])=>hubButton("page",label,id,hub.page===id?"on":"")).join("")}
  <label title="Запретить запросы к облачным ИИ"><input type="checkbox" id="hubOnly" ${aiState.localOnly?"checked":""}>LOCAL ONLY</label></nav>
  <div role="status">${esc(hub.busy?"Проверяем подключение…":hub.notice)}</div>
  ${hub.page==="catalog"&&!hub.detail?'<small>Лимиты зависят от аккаунта и региона. Нажми на тариф, чтобы узнать условия.</small>':""}
  ${hub.detail?hubWizard(offerFor(hub.detail)):hub.page==="mine"?hubMine():hubCatalog()}
  ${hubButton("advanced","Дополнительные настройки","","hubLink")}</div>`;
}
function paintHub() {
  if(s.panel!=="ai") return;
  if(document.querySelector(".hub")&&!hub.advanced) document.querySelector(".hub").outerHTML=renderHub();
  else render(s,true);
}
async function scanHub() {
  hub.servers = await cmd("aiScanLocal")||[];
  const list = hub.servers.filter(x=>x.online&&x.models.length);
  hub.notice = list.length?list.map(x=>x.name+" · "+x.models.map(m=>m.id).join(", ")).join(" / "):"Нет запущенных моделей. Открой локальную программу и повтори проверку.";
}
document.addEventListener("input",e=>{
  if(e.target.id!=="hubSearch") return;
  hub.query=e.target.value;
  const pos=e.target.selectionStart;
  paintHub();
  $("hubSearch").focus();
  $("hubSearch").setSelectionRange(pos,pos);
});
document.addEventListener("change",async e=>{
  if(e.target.matches(".hub [data-step]")) hub.steps[hub.detail][e.target.dataset.step]=e.target.checked;
  if(e.target.id==="hubOnly"){
    await cmd("aiUpdateSettings",{localOnly:e.target.checked});
    await refreshAiStatus();
    hub.notice=aiState.localOnly?"Запросы к облачным ИИ заблокированы.":"";
    paintHub();
  }
});
document.addEventListener("click",async e=>{
  const button = e.target.closest("[data-hub]");
  const card = e.target.closest("[data-offer]");
  if ((!button&&!card)||hub.busy) return;
  const op = button?.dataset.hub||"open";
  const id = button?.dataset.id||card?.dataset.offer;
  if(op==="link") return cmd("openUrlNewTab","https://"+id);
  const x = aiState.providers?.find(p=>p.id===id);
  hub.notice="";
  try {
    if(op==="page"||op==="back"){
      hub.detail=hub.edit="";
      hub.advanced=false;
      if(op==="page") hub.page=id;
      if(hub.page==="local"){paintHub();await scanHub();}
    }
    if(op==="filter"){hub.query="";hub.filter=id;}
    if(op==="advanced") hub.advanced=true;
    if(op==="open"||op==="edit"){
      const o=offerFor(id)||offerFor(x?.templateId);
      if(!o || (op==="edit" && x.baseUrl!==aiState.catalog.find(t=>t.id===o.template)?.baseUrl)) return openAiProviderModal(x);
      hub.detail=o.id;
      hub.edit=op==="edit"?id:"";
      if(o.local){paintHub();await scanHub();}
      else if(op==="edit" && x.hasKey && !aiState.localOnly) await cmd("aiRefreshModels",x.id);
    }
    if(op==="scan") await scanHub();
    if(op==="remove"&&confirm("Удалить подключение и сохранённый ключ?")) await cmd("aiRemoveProvider",id);
    if(op==="connect"||op==="test"){
      const o=offerFor(id);
      const apiKey=$("hubKey")?.value.trim()||"";
      const model=$("hubModel")?.value;
      if(op==="connect"&&!o.local&&!apiKey&&!aiState.providers.some(p=>p.id===(hub.edit||id)&&p.hasKey)){
        hub.notice="Вставь ключ из личного кабинета.";return;
      }
      if(/^sk-or-v1/i.test(apiKey)&&o.template!=="openrouter"){
        hub.notice="Это ключ OpenRouter. Выбери OpenRouter в каталоге.";return;
      }
      hub.busy=true;
      paintHub();
      const r=op==="test"?await cmd("aiTest",{providerId:id}):await cmd("aiConnectHub",{id:hub.edit||id,templateId:o.template,model,apiKey});
      if(r?.ok){
        hub.notice=(o?.name||x.name)+" успешно подключён. Можно начинать!";
        hub.detail=hub.edit="";
        hub.page="mine";
      }else hub.notice="Не удалось подключиться. "+hubError(r?.status);
    }
    if(op==="default"||op==="use"){
      if(!x.enabled) await cmd("aiToggleProvider",{id,enabled:true});
      if(op==="default") await cmd("aiUpdateSettings",{router:{mode:"manual",primaryProviderId:id,primaryModel:x.defaultModel}});
      else if(await cmd("aiUseForChat",id)){await cmd("panel","");await toggleAiDrawer(true);}
    }
    if(["test","connect","default","remove","use","edit"].includes(op)) await refreshAiStatus();
  } catch { hub.notice="Не удалось завершить действие. Проверь доступ к сервису и повтори попытку."; }
  finally {
    hub.busy=false;
    paintHub();
    if(["open","edit","connect","test","page","back"].includes(op))
      document.querySelector(".hub")?.closest(".wrap")?.scrollTo({top:0,behavior:"instant"});
  }
});
