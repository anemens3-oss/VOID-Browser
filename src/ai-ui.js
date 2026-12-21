/* VOID Universal AI Provider UI, Streaming Slide-Over Drawer, Control Center (5 tabs),
 * Add/Edit Provider & Manual Model Modals, Synthesized Download Sounds & Edge Bookmarks Drawer. */
let aiState = {
  enabled: true,
  running: false,
  encrypted: false,
  localOnly: false,
  streaming: true,
  provider: "",
  model: "",
  hasKey: false,
  maskedKey: "",
  hasYtKey: false,
  maskedYtKey: "",
  providers: [],
  catalog: [],
  apiFormats: [],
  authTypes: [],
  tasks: [],
  models: [],
  router: { mode: "manual", primaryProviderId: "", primaryModel: "", taskRoutes: {}, fallbackChain: [], allowAutoFallback: true, confirmCrossProviderFallback: true },
  usage: { totalRequests: 0, totalErrors: 0, byProvider: {} },
  messages: [],
  actionLog: [],
};
let aiDrawerOpen = false;
let aiSettingsTab = "providers";
let aiModelSearch = "";
let aiModelFilter = "all";
let aiLocalScanResults = null;
let aiLocalScanning = false;
let aiStreamText = "";
let aiRecognition = null;
let aiVoiceState = '';
let aiRecognitionSession = null;
let aiRecognitionStarting = false;
const aiRecognitionKey = 'void-ai-recognition-v1';
function aiRecognitionSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(aiRecognitionKey) || '{}'); } catch {}
  return {
    lang: ['ru-RU', 'en-US'].includes(saved.lang) ? saved.lang : 'ru-RU',
    silenceSeconds: Math.max(3, Math.min(30, Number(saved.silenceSeconds) || 10)),
  };
}
function aiRecognitionStatus() {
  const session = aiRecognitionSession;
  const status = document.querySelector('#aiDrawer .aiVoiceState');
  if (!status) return;
  const elapsed = session && !session.stopping ? Math.floor((Date.now() - session.startedAt) / 1000) : 0;
  const time = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  status.textContent = session && !session.stopping ? `${aiVoiceState} · ${time}` : aiVoiceState;
}
let aiLastTestMsg = {}; // providerId -> { ok, text }
let dlSearchQuery = "";

function playDownloadSound(kind) {
  if (!kind || kind === "none") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const t0 = ctx.currentTime;
    const profiles = {
      chime: [[523.25, 0, 0.14], [659.25, 0.08, 0.16], [783.99, 0.16, 0.24]],
      ping: [[880, 0, 0.18], [1318.5, 0.05, 0.2]],
      soft: [[392, 0, 0.22], [493.88, 0.1, 0.28]],
      crystal: [[1046.5, 0, 0.12], [1318.5, 0.06, 0.14], [1568, 0.12, 0.22]],
    };
    const notes = profiles[kind] || profiles.chime;
    for (const [freq, delay, dur] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t0 + delay);
      gain.gain.setValueAtTime(0.001, t0 + delay);
      gain.gain.exponentialRampToValueAtTime(0.09, t0 + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.02);
    }
    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {}
}

async function refreshAiStatus() {
  try {
    const st = await cmd("aiStatus");
    if (st && typeof st === "object") aiState = st;
  } catch {}
  return aiState;
}

function aiStatusClass(status) {
  switch (status) {
    case "Connected": return "ok";
    case "Authentication Failed":
    case "Invalid Endpoint":
    case "Unsupported API Format":
    case "Blocked by Local Only": return "err";
    case "Rate Limited":
    case "Model Unavailable":
    case "Timeout": return "warn";
    case "Server Offline": return "off";
    default: return "idle";
  }
}

function aiStatusPill(status, latencyMs) {
  const label = status || "Untested";
  const cls = aiStatusClass(label);
  const lat = Number.isFinite(latencyMs) && latencyMs >= 0 ? ` · ${Math.round(latencyMs)} ms` : "";
  return `<span class="aiStatusPill ${cls}">${esc(label)}${esc(lat)}</span>`;
}

function aiFmtText(raw) {
  // Tokenize before rendering. No HTML or executable URL schemes from messages.
  return String(raw||"").split(/(`{3}[\s\S]*?`{3})/g).map((part,i)=>{
    if(i%2){
      const code=part.slice(3,-3).replace(/^[\w#+.-]*\n/,"");
      return '<div class="snippet"><button type="button" data-chat="code">Копировать код</button><pre><code>'+esc(code)+'</code></pre></div>';
    }
    return part.split(/(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|`[^`\n]+`|\*\*[^*]+\*\*)/gi).map(token=>{
      const link=token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/i);
      if(link)return '<button class="chatLink" data-act="openUrlNewTab" data-val="'+esc(link[2])+'" title="'+esc(link[2])+'">'+esc(link[1])+'</button>';
      if(token.startsWith("`")&&token.endsWith("`")&&token.length>1)return "<code>"+esc(token.slice(1,-1))+"</code>";
      if(token.startsWith("**")&&token.endsWith("**"))return "<strong>"+esc(token.slice(2,-2))+"</strong>";
      return esc(token).replaceAll("\n","<br>");
    }).join("");
  }).join("");
}
function chatConnections(){
  return (aiState.providers||[]).filter(x=>x.enabled&&(x.hasKey||!x.needsKey)&&(!aiState.localOnly||x.type==="local"));
}

function aiPrimaryMeta() {
  const prov = (aiState.providers || []).find((x) => x.id === (aiState.chatProvider || aiState.router?.primaryProviderId || aiState.provider));
  return {
    name: prov?.name || aiState.provider || "Не настроен",
    model: prov && prov.id!==aiState.router?.primaryProviderId ? prov.defaultModel : aiState.router?.primaryModel || aiState.model || prov?.defaultModel || "",
    type: prov?.type || "",
  };
}

function renderAiMessagesHtml() {
  const msgs = aiState.messages || [];
  let html = "";
  if (!msgs.length && !aiStreamText && !aiState.running) {
    html = '<div class="aiEmpty"><strong>С чего начнём?</strong><p>'+
      (chatConnections().length?"Задай вопрос или выбери действие для открытой страницы.":"Выбери модель в AI HUB. Можно подключить локальную модель без ключа.")+
      '</p><button data-act="aiOpenSettings">'+(chatConnections().length?"Управление моделями":"Подключить модель")+'</button></div>';
  } else {
    html = msgs.map((m,index) => {
      const isUser = m.role === "user";
      const acts = Array.isArray(m.actions) && m.actions.length
        ? '<div class="aiActions">' + m.actions.map((a) =>
            '<span class="aiActionPill ' + (a.ok === false ? "err" : "") + '">' + esc(a.tool) + " · " + esc(a.summary || "") + "</span>"
          ).join("") + "</div>"
        : "";
      const meta = !isUser && m.usedProviderName
        ? '<div class="aiUsedMeta"><span>' + esc(m.usedProviderName) + (m.usedModel ? " · " + esc(m.usedModel) : "") + "</span>" +
          (m.usedType === "local" ? '<span class="aiMiniTag local">Local</span>' : "") +
          (m.fallbackUsed ? '<span class="aiMiniTag warn">Fallback</span>' : "") +
          (m.status ? '<span class="aiMiniTag err">' + esc(m.status) + "</span>" : "") +
          "</div>"
        : "";
      const vids = Array.isArray(m.videos) && m.videos.length
        ? '<div class="aiVideos">' + m.videos.slice(0, 4).map((v) =>
            '<button type="button" class="aiVideoCard" data-act="openUrlNewTab" data-val="' + esc(v.url) + '">' +
            '<div class="aiVidMeta"><strong class="cut">' + esc(v.title) + '</strong><small class="cut">' + esc([v.channel, v.duration, v.views].filter(Boolean).join(" · ")) + "</small></div>" +
            "</button>"
          ).join("") + "</div>"
        : "";
      return '<div class="aiMsg ' + (isUser ? "user" : m.error ? "err" : "assistant") + '">' +
        acts +
        '<div class="aiMsgBody">' + aiFmtText(m.content) + "</div>" +
        vids + meta + '<div class="msgTools"><button data-chat="copy" data-index="'+index+'">Копировать</button>'+
        (!isUser && !m.error ? '<button data-chat="speak" data-index="'+index+'">Озвучить</button>' : '') +
        (!isUser && !aiState.running && msgs[index-1]?.role==="user" && !m.actions?.length?
          '<button data-chat="retry" data-index="'+(index-1)+'">Повторить</button>':"")+"</div>"+
        "</div>";
    }).join("");
  }
  if (aiState.running) {
    html += '<div class="aiMsg assistant aiStreaming" id="aiStreamBubble"><div class="aiMsgBody" id="aiStreamText">' +
      (aiStreamText ? aiFmtText(aiStreamText) : '<span class="aiWaitDot">Генерация ответа…</span>') +
      "</div></div>";
  }
  return html;
}

function renderAiDrawer() {
  const el = $("aiDrawer");
  if (!el) return;
  el.hidden = !aiDrawerOpen;
  if (!aiDrawerOpen) return;
  const previous=$("aiInput")?.value||"";
  const choices=chatConnections();
  const picker=choices.length?'<select id="chatProvider" aria-label="Сервис и модель" '+(aiState.running?"disabled":"")+'>'+choices.map(x=>{
    const models=new Set([x.defaultModel,...(aiState.models||[]).filter(m=>m.providerId===x.id).map(m=>m.id)]);
    if(x.id===aiState.chatProvider)models.add(aiState.chatModel);
    return '<optgroup label="'+esc(x.name)+'">'+[...models].filter(Boolean).map(model=>
      '<option data-provider="'+esc(x.id)+'" value="'+esc(model)+'" '+(aiState.chatProvider===x.id&&aiState.chatModel===model?"selected":"")+'>'+esc(x.name+" / "+model)+'</option>').join("")+'</optgroup>';
  }).join("")+'</select>':"";
  el.innerHTML =
    '<div class="aiHead"><strong>VOID AI</strong><small class="aiHeadModel">'+esc(aiPrimaryMeta().name)+(aiState.localOnly?' · На устройстве':'')+'</small>'+
    '<div class="aiHeadBtns">' +
    btn("aiVoiceSettings", "audio-lines", "Настройки озвучки") +
    '<button type="button" data-act="aiVoiceStop" title="Остановить озвучку" aria-label="Остановить озвучку">■</button>' +
    btn("aiOpenSettings", "settings", "AI HUB") +
    btn("aiClearHist", "trash-2", "Очистить историю") +
    btn("aiCloseDrawer", "x", "Закрыть") +
    "</div></div>" +
    picker + '<div class="aiQuickRow">' +
    '<button type="button" data-act="aiTaskQuick" data-val="summarize">Пересказать</button>' +
    '<button type="button" data-act="aiTaskQuick" data-val="translate">Перевести</button>' +
    '<button type="button" data-act="aiTaskQuick" data-val="analyze">Объяснить</button>' +
    "</div>" +
    '<div class="aiBody" id="aiMessages">' + renderAiMessagesHtml() + "</div>" +
    '<form class="aiComposer" id="aiForm">' +
    '<input type="file" id="chatFile" accept=".txt,.md,.csv,.json" hidden><button type="button" data-chat="file" title="Вставить текст файла" aria-label="Вставить текст файла">'+icons.plus+'</button>'+
    '<textarea id="aiInput" rows="2" maxlength="8000" aria-label="Сообщение" placeholder="Напиши сообщение…" '+(aiState.running?"disabled":"")+'>'+esc(previous)+'</textarea>'+
    '<button type="button" data-chat="'+(aiRecognitionSession&&!aiRecognitionSession.stopping?'voiceStop':'voiceInput')+'" aria-label="'+(aiRecognitionSession&&!aiRecognitionSession.stopping?'Остановить запись':'Голосовой ввод')+'">'+(aiRecognitionSession&&!aiRecognitionSession.stopping?'Стоп записи':'Говорить')+'</button>'+
    (aiState.running
      ? '<button type="button" class="btn aiStopBtn" data-act="aiStopRun">Стоп</button>'
      : '<button type="submit" class="primary">Отправить</button>') +
    "</form>" + (aiRecognitionSession&&!aiRecognitionSession.stopping?'<div class="aiRecording" aria-label="Идёт запись"><span class="aiWave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span>Микрофон включён</span></div>':'') + '<div class="aiVoiceState" role="status">'+esc(aiVoiceState)+'</div>';
  aiRecognitionStatus();
  const body = $("aiMessages");
  if (body) body.scrollTop = body.scrollHeight;
  if (!aiState.running) $("aiInput")?.focus();
}

function handleAiStreamChunk(payload) {
  if (!payload) return;
  aiStreamText = typeof payload.accumulated === "string" ? payload.accumulated : (aiStreamText + (payload.delta || ""));
  const el = $("aiStreamText");
  if (el) {
    const body = $("aiMessages");
    const follow=body&&body.scrollHeight-body.scrollTop-body.clientHeight<60;
    el.innerHTML = aiFmtText(aiStreamText);
    if(follow)body.scrollTop=body.scrollHeight;
  } else if (aiDrawerOpen && aiState.running) {
    renderAiDrawer();
  }
}

async function toggleAiDrawer(force) {
  aiDrawerOpen = typeof force === "boolean" ? force : !aiDrawerOpen;
  if (!aiDrawerOpen) stopAiVoiceInput();
  cmd("aiDrawerOpen", aiDrawerOpen);
  if (aiDrawerOpen) await refreshAiStatus();
  renderAiDrawer();
}

async function startAiVoiceInput() {
  if (aiRecognitionSession || aiRecognitionStarting) return;
  aiRecognitionStarting = true;
  try { await toggleAiDrawer(true); } finally { aiRecognitionStarting = false; }
  if (aiRecognitionSession) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    aiVoiceState = 'Голосовой ввод недоступен в этой сборке.';
    renderAiDrawer();
    return;
  }
  if (localStorage.getItem('void-ai-stt-consent') !== 'yes') {
    const agreed = confirm('Включить голосовой ввод? Распознавание Chromium может использовать сетевой сервис. Запись начнётся только после нажатия кнопки и остановится по вашей команде или после настроенной паузы.');
    if (!agreed) return;
    localStorage.setItem('void-ai-stt-consent', 'yes');
  }
  const settings = aiRecognitionSettings();
  const session = { base: $("aiInput")?.value.trim() || '', confirmed: '', segmentText: '', startedAt: Date.now(), lastResultAt: Date.now(), stopping: false, timer: null };
  aiRecognitionSession = session;
  aiVoiceState = 'Слушаю…';
  renderAiDrawer();
  const refresh = () => {
    if (aiRecognitionSession !== session || session.stopping) return;
    if (Date.now() - session.startedAt >= 10 * 60_000) {
      aiVoiceState = 'Достигнут предел 10 минут. Проверьте текст перед отправкой.';
      stopAiVoiceInput();
    } else if (Date.now() - session.lastResultAt >= settings.silenceSeconds * 1000) {
      aiVoiceState = 'Пауза в речи. Проверьте текст перед отправкой.';
      stopAiVoiceInput();
    } else aiRecognitionStatus();
  };
  session.timer = setInterval(refresh, 1000);
  const startSegment = () => {
    if (session.stopping || aiRecognitionSession !== session) return;
    try {
      const rec = new SR();
      aiRecognition = rec;
      rec.lang = settings.lang;
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;
      session.segmentText = '';
      rec.onresult = ev => {
        if (aiRecognitionSession !== session) return;
        let final = '', interim = '';
        for (const result of Array.from(ev.results || [])) {
          const words = result[0]?.transcript?.trim() || '';
          if (result.isFinal) final += (final ? ' ' : '') + words;
          else interim += (interim ? ' ' : '') + words;
        }
        session.segmentText = [final, interim].filter(Boolean).join(' ').trim();
        const inp = $("aiInput");
        if (inp) inp.value = [session.base, session.confirmed, final, interim].filter(Boolean).join(' ').trim();
        session.lastResultAt = Date.now();
        aiVoiceState = interim ? 'Распознаю…' : 'Слушаю…';
        aiRecognitionStatus();
      };
      rec.onerror = ev => {
        if (aiRecognitionSession !== session) return;
        const fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(ev.error);
        if (fatal) {
          aiVoiceState = ev.error === 'not-allowed' ? 'Нет доступа к микрофону.' : `Распознавание прервано: ${ev.error}.`;
          stopAiVoiceInput();
        }
      };
      rec.onend = () => {
        if (aiRecognition === rec) aiRecognition = null;
        if (aiRecognitionSession !== session) return;
        session.confirmed = [session.confirmed, session.segmentText].filter(Boolean).join(' ').trim();
        session.segmentText = '';
        if (session.stopping) {
          clearInterval(session.timer);
          aiRecognitionSession = null;
          renderAiDrawer();
        } else if (Date.now() - session.lastResultAt < settings.silenceSeconds * 1000) {
          setTimeout(startSegment, 250);
        } else {
          aiVoiceState = 'Запись завершена. Проверьте текст перед отправкой.';
          stopAiVoiceInput();
        }
      };
      rec.start();
    } catch {
      aiVoiceState = 'Не удалось запустить микрофон.';
      stopAiVoiceInput();
    }
  };
  startSegment();
}

function stopAiVoiceInput() {
  const session = aiRecognitionSession;
  if (!session || session.stopping) return;
  session.stopping = true;
  clearInterval(session.timer);
  if (aiVoiceState === 'Слушаю…' || aiVoiceState === 'Распознаю…') aiVoiceState = 'Запись остановлена. Проверьте текст перед отправкой.';
  if (aiRecognition) {
    try { aiRecognition.stop(); } catch { aiRecognitionSession = null; aiRecognition = null; }
  } else aiRecognitionSession = null;
  setTimeout(() => {
    if (aiRecognitionSession === session && session.stopping) {
      aiRecognitionSession = null;
      aiRecognition = null;
      renderAiDrawer();
    }
  }, 2000);
  renderAiDrawer();
}

async function sendAiPrompt(text, opts = {}) {
  const q = String(text || "").trim();
  if (!q) return;
  stopAiVoiceInput();
  aiDrawerOpen = true;
  cmd("aiDrawerOpen", true);
  aiState.running = true;
  aiStreamText = "";
  const label = opts.selectedText ? `${q}\n«${String(opts.selectedText).slice(0, 120)}${opts.selectedText.length > 120 ? "…" : ""}»` : q;
  aiState.messages = [...(aiState.messages || []), { role: "user", content: label, task: opts.task || "assistant" }];
  renderAiDrawer();
  const payload = opts.task || opts.selectedText ? { prompt: q, task: opts.task, selectedText: opts.selectedText } : q;
  const res = await cmd("aiSend", payload);
  aiStreamText = "";
  if (res?.status && typeof res.status === "object") aiState = res.status;
  else if (res?.coreStatus && typeof res.coreStatus === "object") aiState = res.coreStatus;
  aiState.running = false;
  renderAiDrawer();
  if (window.voidVoice?.settings.autoSpeak) {
    const reply = (aiState.messages || []).at(-1);
    if (reply?.role === 'assistant' && !reply.error) window.voidVoice.speak(reply.content);
  }
  if ($("aiSettingsLog") || s.panel === "ai") render(s, true);
}

function showAiVoiceSettings() {
  const voice = window.voidVoice;
  if (!voice) return;
  document.getElementById('aiVoiceDialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'aiVoiceDialog';
  const current = voice.settings;
  const recognition = aiRecognitionSettings();
  const selectedVoiceURI = current.voiceURI || voice.preferredVoice()?.voiceURI || '';
  const options = voice.voices().map(v => '<option value="'+esc(v.voiceURI)+'" data-lang="'+esc(v.lang)+'" '+
    (v.voiceURI === selectedVoiceURI ? 'selected' : '')+'>'+esc(v.name+' · '+v.lang+(v.localService?' · локальный':''))+'</option>').join('');
  dialog.innerHTML = '<div class="aiVoiceHead"><strong>Голос VOID</strong><button type="button" data-voice="close" aria-label="Закрыть">×</button></div>'+
    '<p>Выберите голос и прослушайте образец. Озвучка работает на этом компьютере; качество зависит от установленного голоса.</p>'+
    '<label>Голос<select id="aiVoiceChoice"><option value="">Не выбран</option>'+options+'</select></label>'+
    '<label>Скорость <output id="aiVoiceRateValue">'+esc(current.rate.toFixed(1))+'</output><input id="aiVoiceRate" type="range" min="0.7" max="1.3" step="0.1" value="'+esc(current.rate)+'"></label>'+
    '<label>Громкость <output id="aiVoiceVolumeValue">'+Math.round(current.volume*100)+'%</output><input id="aiVoiceVolume" type="range" min="0" max="1" step="0.1" value="'+esc(current.volume)+'"></label>'+
    '<label class="aiVoiceCheck"><input id="aiVoiceAuto" type="checkbox" '+(current.autoSpeak?'checked':'')+'> Автоматически озвучивать ответы</label>'+
    '<label>Язык распознавания<select id="aiRecognitionLang"><option value="ru-RU" '+(recognition.lang==='ru-RU'?'selected':'')+'>Русский</option><option value="en-US" '+(recognition.lang==='en-US'?'selected':'')+'>English</option></select></label>'+
    '<label>Остановить после паузы, секунд <output id="aiSilenceValue">'+recognition.silenceSeconds+'</output><input id="aiSilenceSeconds" type="range" min="3" max="30" step="1" value="'+recognition.silenceSeconds+'"></label>'+
    '<p>Распознавание Chromium может использовать сетевой сервис. Запись включается только вручную и продолжается не более 10 минут.</p>'+
    '<div class="aiVoiceActions"><button type="button" data-voice="preview">Прослушать образец</button><button type="button" data-voice="stop">Стоп</button></div><p id="aiVoiceStatus" role="status"></p>';
  document.body.append(dialog);
  dialog.showModal();
  refreshAiVoiceChoices();
}

function refreshAiVoiceChoices() {
  const choice = document.querySelector('#aiVoiceDialog #aiVoiceChoice');
  if (!choice || !window.voidVoice) return;
  const selected = choice.value || window.voidVoice.settings.voiceURI || window.voidVoice.preferredVoice()?.voiceURI;
  choice.innerHTML = '<option value="">Не выбран</option>' + window.voidVoice.voices().map(v =>
    '<option value="'+esc(v.voiceURI)+'" data-lang="'+esc(v.lang)+'">'+esc(v.name+' · '+v.lang+(v.localService?' · локальный':''))+'</option>'
  ).join('');
  if ([...choice.options].some(option => option.value === selected)) choice.value = selected;
}
window.speechSynthesis?.addEventListener('voiceschanged', refreshAiVoiceChoices);

// --- AI Settings 5-Tab Views ---
function renderAiProvidersTab() {
  const provs = aiState.providers || [];
  const cards = provs.map((pr) => {
    const keyInfo = pr.type === "local" && !pr.needsKey
      ? "Ключ не требуется"
      : pr.hasKey
        ? `Ключ: ${esc(pr.maskedKey || "••••")}`
        : "Ключ не задан";
    const tMsg = aiLastTestMsg[pr.id];
    const errLine = tMsg
      ? `<div class="aiCardNote ${tMsg.ok ? "ok" : "err"}">${esc(tMsg.text)}</div>`
      : pr.statusError
        ? `<div class="aiCardNote err">${esc(pr.statusError)}</div>`
        : "";
    return (
      `<div class="aiProvCard${pr.enabled === false ? " disabled" : ""}">` +
      '<div class="aiProvTop">' +
      hubLogo(offerFor(pr.templateId)) +
      '<div class="aiProvTitle">' +
      `<strong>${esc(pr.name)}</strong>` +
      `<small class="cut">${esc(pr.defaultModel || "модель не задана")} · ${esc(pr.apiFormat || "openai")}</small>` +
      "</div>" +
      `<label class="aiSwitch" title="Включить / отключить провайдер"><input type="checkbox" data-act="aiToggleProv" data-val="${esc(pr.id)}"${pr.enabled !== false ? " checked" : ""}><span></span></label>` +
      "</div>" +
      '<div class="aiProvMeta">' +
      `<span class="aiMiniTag ${pr.type === "local" ? "local" : "cloud"}">${pr.type === "local" ? "Local" : "Cloud"}</span>` +
      aiStatusPill(pr.status, pr.latencyMs) +
      `<span class="aiMetaItem">${pr.modelCount || 0} мод.</span>` +
      `<span class="aiMetaItem">${keyInfo}</span>` +
      "</div>" +
      errLine +
      '<div class="aiProvBtns">' +
      `<button type="button" class="btn sm" data-act="aiTestProv" data-val="${esc(pr.id)}">Проверить</button>` +
      `<button type="button" class="btn sm" data-act="aiRefreshProv" data-val="${esc(pr.id)}">Модели</button>` +
      `<button type="button" class="btn sm" data-act="aiEditProv" data-val="${esc(pr.id)}">Изменить</button>` +
      `<button type="button" class="btn sm danger" data-act="aiDelProv" data-val="${esc(pr.id)}">Удалить</button>` +
      "</div></div>"
    );
  }).join("");

  return (
    '<div class="aiSectionHead">' +
    `<div><strong>Подключённые провайдеры (${provs.length})</strong><br><small class="muted">В каталоге доступно ${aiState.catalog?.length || 28} встроенных шаблонов (20 облачных + 8 локальных) и Custom API.</small></div>` +
    '<button type="button" class="primary" data-act="aiOpenAddProv">+ Добавить провайдер</button>' +
    "</div>" +
    `<div class="aiProvGrid">${cards || '<p class="muted">Провайдеры не добавлены. Нажмите «+ Добавить провайдер».</p>'}</div>`
  );
}

function renderAiModelsTab() {
  const all = aiState.models || [];
  const provs = aiState.providers || [];
  const q = aiModelSearch.trim().toLowerCase();
  const list = all.filter((m) => {
    if (aiModelFilter === "cloud" && m.type !== "cloud") return false;
    if (aiModelFilter === "local" && m.type !== "local") return false;
    if (!["all", "cloud", "local"].includes(aiModelFilter) && m.providerId !== aiModelFilter) return false;
    if (q && !`${m.id} ${m.name} ${m.providerName}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const rows = list.slice(0, 120).map((m) => {
    const ctx = m.contextWindow
      ? (m.contextWindow >= 1024 && m.contextWindow % 1024 === 0
          ? `${m.contextWindow / 1024}k`
          : m.contextWindow >= 1000 ? `${Math.round(m.contextWindow / 1000)}k` : String(m.contextWindow))
      : "—";
    const vis = m.supportsVision === true ? "✓" : m.supportsVision === false ? "✕" : "—";
    const tls = m.supportsTools === true ? "✓" : m.supportsTools === false ? "✕" : "—";
    const delBtn = m.source === "manual"
      ? `<button type="button" class="btn sm danger" data-act="aiDelModel" data-val="${esc(m.providerId + "::" + m.id)}">✕</button>`
      : "";
    return (
      `<tr><td class="aiTdModel"><strong class="cut">${esc(m.name || m.id)}</strong><small class="cut">${esc(m.id)}</small></td>` +
      `<td>${esc(m.providerName || m.providerId)}</td>` +
      `<td><span class="aiMiniTag ${m.type === "local" ? "local" : "cloud"}">${m.type === "local" ? "Local" : "Cloud"}</span></td>` +
      `<td>${esc(ctx)}</td><td>${vis}</td><td>${tls}</td>` +
      `<td><span class="aiMetaItem">${esc(m.source || "configured")}</span></td>` +
      `<td>${delBtn}</td></tr>`
    );
  }).join("");

  return (
    '<div class="aiSectionHead">' +
    `<div><strong>Каталог моделей (${list.length}/${all.length})</strong><br><small class="muted">«—» означает, что провайдер не передал характеристику через API (данные не выдумываются).</small></div>` +
    '<button type="button" class="primary" data-act="aiOpenAddModel">+ Добавить модель</button>' +
    "</div>" +
    '<div class="aiFilterBar">' +
    `<input id="aiModelSearchInput" type="search" placeholder="Поиск модели или провайдера…" value="${esc(aiModelSearch)}">` +
    `<select id="aiModelFilterSelect" aria-label="Фильтр моделей">` +
    `<option value="all"${aiModelFilter === "all" ? " selected" : ""}>Все модели</option>` +
    `<option value="cloud"${aiModelFilter === "cloud" ? " selected" : ""}>Только Cloud</option>` +
    `<option value="local"${aiModelFilter === "local" ? " selected" : ""}>Только Local</option>` +
    provs.map((pr) => `<option value="${esc(pr.id)}"${aiModelFilter === pr.id ? " selected" : ""}>${esc(pr.name)}</option>`).join("") +
    "</select></div>" +
    '<div class="aiTableWrap"><table class="aiTable"><thead><tr>' +
    "<th>Модель</th><th>Провайдер</th><th>Тип</th><th>Контекст</th><th>Vision</th><th>Tools</th><th>Источник</th><th></th>" +
    `</tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted" style="text-align:center;padding:18px">Модели не найдены. Нажмите «Модели» на карточке провайдера или добавьте вручную.</td></tr>'}</tbody></table></div>`
  );
}

function renderAiRouterTab() {
  const r = aiState.router || {};
  const provs = aiState.providers || [];
  const tasks = aiState.tasks || [];
  const fb = Array.isArray(r.fallbackChain) ? r.fallbackChain : [];
  const provOpts = (sel) => provs.map((pr) => `<option value="${esc(pr.id)}"${pr.id === sel ? " selected" : ""}>${esc(pr.name)} (${pr.type === "local" ? "Local" : "Cloud"})</option>`).join("");

  const fbRows = fb.map((item, i) => {
    const pr = provs.find((x) => x.id === item.providerId);
    return (
      '<div class="aiFbRow">' +
      `<span class="aiFbIdx">${i + 1}</span>` +
      `<strong>${esc(pr?.name || item.providerId)}</strong>` +
      `<small class="cut">${esc(item.model || pr?.defaultModel || "default")}</small>` +
      `<span class="aiMiniTag ${pr?.type === "local" ? "local" : "cloud"}">${pr?.type === "local" ? "Local" : "Cloud"}</span>` +
      '<div class="aiFbBtns">' +
      `<button type="button" class="btn sm" data-act="aiFbUp" data-val="${i}"${i === 0 ? " disabled" : ""}>↑</button>` +
      `<button type="button" class="btn sm" data-act="aiFbDown" data-val="${i}"${i === fb.length - 1 ? " disabled" : ""}>↓</button>` +
      `<button type="button" class="btn sm danger" data-act="aiFbDel" data-val="${i}">✕</button>` +
      "</div></div>"
    );
  }).join("");

  const taskRows = tasks.map((t) => {
    const rt = r.taskRoutes?.[t.id] || {};
    return (
      `<div class="aiTaskRow"><span>${esc(t.label)}</span>` +
      `<select data-ai-task-prov="${esc(t.id)}" aria-label="Провайдер для ${esc(t.label)}">` +
      `<option value="">По умолчанию</option>${provOpts(rt.providerId || "")}</select>` +
      `<input type="text" data-ai-task-model="${esc(t.id)}" placeholder="Модель" value="${esc(rt.model || "")}">` +
      "</div>"
    );
  }).join("");

  return (
    "<h3>Smart Model Router</h3>" +
    '<label class="row"><span>Режим маршрутизации</span><select data-ai-router="mode" aria-label="Режим маршрутизации">' +
    `<option value="manual"${r.mode === "manual" ? " selected" : ""}>Manual (основная модель)</option>` +
    `<option value="auto"${r.mode === "auto" ? " selected" : ""}>Auto (по подтверждённым возможностям)</option>` +
    `<option value="task"${r.mode === "task" ? " selected" : ""}>Task-based (выбор по задаче)</option>` +
    "</select></label>" +
    '<label class="row"><span>Основной провайдер</span><select data-ai-router="primaryProviderId" aria-label="Основной провайдер">' +
    provOpts(r.primaryProviderId || "") + "</select></label>" +
    '<label class="row"><span>Основная модель</span><input type="text" data-ai-router="primaryModel" value="' + esc(r.primaryModel || "") + '" placeholder="Оставьте пустым для defaultModel"></label>' +
    "<h3>Резервная цепочка (Fallback)</h3>" +
    '<label class="row"><span>Автоматически переключаться при сбое</span><input type="checkbox" role="switch" data-act="aiToggleFbAuto"' + (r.allowAutoFallback !== false ? " checked" : "") + "></label>" +
    '<label class="row"><span>Спрашивать согласие перед отправкой данных другому облачному провайдеру</span><input type="checkbox" role="switch" data-act="aiToggleFbConfirm"' + (r.confirmCrossProviderFallback !== false ? " checked" : "") + "></label>" +
    `<div class="aiFbList">${fbRows || '<p class="muted" style="margin:6px 0">Резервная цепочка пуста.</p>'}</div>` +
    '<div class="flex" style="margin-top:8px">' +
    `<select id="aiFbAddProv" aria-label="Резервный провайдер">${provOpts("")}</select>` +
    '<input id="aiFbAddModel" type="text" placeholder="Модель (необязательно)">' +
    '<button type="button" class="btn" data-act="aiFbAdd">+ Добавить в цепочку</button></div>' +
    "<h3>Маршруты по задачам (11 функций VOID)</h3>" +
    `<div class="aiTaskGrid">${taskRows}</div>`
  );
}

function renderAiLocalTab() {
  const scanRows = Array.isArray(aiLocalScanResults)
    ? aiLocalScanResults.map((srv) => {
        const mods = srv.models?.length
          ? srv.models.slice(0, 4).map((m) => (typeof m === "string" ? m : (m?.id || m?.name || ""))).filter(Boolean).join(", ")
          : "модели не обнаружены";
        return (
          `<div class="aiLocalCard ${srv.online ? "online" : ""}">` +
          '<div class="aiLocalMeta">' +
          `<strong>${esc(srv.name)}</strong>` +
          `<small class="cut">${esc(srv.baseUrl)} · ${srv.online ? `Онлайн (${srv.latencyMs} ms) · ${esc(mods)}` : "Офлайн"}</small>` +
          "</div>" +
          `<span class="aiStatusPill ${srv.online ? "ok" : "off"}">${srv.online ? "Online" : "Offline"}</span>` +
          `<button type="button" class="btn sm${srv.online ? " primary" : ""}" data-act="aiConnectLocal" data-val="${esc(srv.id)}">Подключить</button>` +
          "</div>"
        );
      }).join("")
    : '<p class="muted">Нажмите «Сканировать», чтобы проверить Ollama, LM Studio, llama.cpp, vLLM, Jan и KoboldCpp на этом ПК.</p>';

  return (
    `<div class="aiLocalHero${aiState.localOnly ? " active" : ""}">` +
    '<div><strong>Режим Local Only (Offline / Local AI)</strong><br>' +
    '<small class="muted">При включении ВСЕ облачные запросы, облачный Fallback и облачный поиск YouTube полностью блокируются.</small></div>' +
    `<label class="aiSwitch lg"><input type="checkbox" data-act="aiToggleLocalOnly"${aiState.localOnly ? " checked" : ""}><span></span></label>` +
    "</div>" +
    '<div class="aiSectionHead" style="margin-top:14px">' +
    "<div><strong>Локальные AI-серверы</strong><br><small class=\"muted\">Автоматическое сканирование портов на 127.0.0.1.</small></div>" +
    `<button type="button" class="primary" data-act="aiScanLocal"${aiLocalScanning ? " disabled" : ""}>${aiLocalScanning ? "Сканирование…" : "Сканировать серверы"}</button>` +
    "</div>" +
    `<div class="aiLocalList">${scanRows}</div>` +
    "<h3>Краткая инструкция подключения</h3>" +
    '<div class="aiGuide">' +
    "<div><strong>Ollama</strong> — <code>ollama serve</code> и <code>ollama pull llama3.1</code> (порт <code>11434</code>, каталог <code>/api/tags</code>).</div>" +
    "<div><strong>LM Studio</strong> — вкладка <em>Local Server</em> → Start Server (порт <code>1234</code>, <code>/v1/models</code>).</div>" +
    "<div><strong>llama.cpp</strong> — <code>llama-server -m model.gguf --port 8080</code> (<code>/v1/models</code> + <code>/props</code>).</div>" +
    "<div><strong>vLLM</strong> — <code>vllm serve &lt;model&gt; --port 8000</code> (OpenAI-compatible <code>/v1</code>).</div>" +
    "</div>"
  );
}

function renderAiSecurityTab() {
  const u = aiState.usage || { totalRequests: 0, totalErrors: 0, byProvider: {} };
  const encNote = aiState.encrypted
    ? "Шифрование активно: Windows DPAPI / Electron safeStorage (ai-secrets.bin вне state.json и Git)."
    : "Защищённое хранилище недоступно: новые API-ключи не будут сохранены. Уже сохранённые ключи останутся без изменений.";
  const uRows = Object.entries(u.byProvider || {}).map(([pid, row]) => {
    const pr = (aiState.providers || []).find((x) => x.id === pid);
    const tok = row.hasTokenCounts ? `${row.inputTokens || 0} / ${row.outputTokens || 0}` : "—";
    return `<tr><td>${esc(pr?.name || pid)}</td><td>${row.requests || 0}</td><td>${row.errors || 0}</td><td>${row.avgLatencyMs || 0} ms</td><td>${esc(tok)}</td><td>${esc(row.lastStatus || "—")}</td></tr>`;
  }).join("");

  return (
    `<div class="aiSecBanner"><strong>Безопасность ключей</strong><br><small class="muted">${encNote}</small><br><small class="muted">Ключи Gemini и YouTube передаются строго через HTTP-заголовки (<code>x-goog-api-key</code> / <code>X-Goog-Api-Key</code>), никогда в URL.</small></div>` +
    "<h3>YouTube Data API v3 (необязательно)</h3>" +
    '<small class="muted" style="display:block;margin-bottom:6px">Без ключа поиск видео использует открытую выдачу YouTube Web Search.</small>' +
    '<div class="flex"><input id="aiYtKeyInput" type="password" placeholder="' + (aiState.hasYtKey ? `Сохранён (${esc(aiState.maskedYtKey || "••••")})` : "AIza…") + '" autocomplete="off">' +
    '<button type="button" class="btn primary" data-act="aiSaveYtKey">Сохранить</button>' +
    (aiState.hasYtKey ? '<button type="button" class="btn danger" data-act="aiDelYtKey">Удалить</button>' : "") + "</div>" +
    "<h3>Производительность и разрешения инструментов</h3>" +
    '<label class="row"><span>Потоковая генерация ответов (SSE Streaming)</span><input type="checkbox" role="switch" data-act="aiToggleStreaming"' + (aiState.streaming !== false ? " checked" : "") + "></label>" +
    field("aiAllowNav", "Открывать вкладки, переходить по ссылкам и искать") +
    field("aiAllowPageRead", "Читать текст активной страницы (пересказ / перевод / объяснение)") +
    field("aiConfirmRisky", "Спрашивать подтверждение перед чтением страниц и закрытием вкладок") +
    '<div class="aiSectionHead" style="margin-top:12px">' +
    `<h3>Статистика запросов (${u.totalRequests || 0} всего · ${u.totalErrors || 0} ошибок)</h3>` +
    '<button type="button" class="btn sm" data-act="aiResetUsage">Сбросить</button></div>' +
    '<div class="aiTableWrap"><table class="aiTable"><thead><tr><th>Провайдер</th><th>Запросы</th><th>Ошибки</th><th>Ср. задержка</th><th>Токены (вх/исх)</th><th>Статус</th></tr></thead><tbody>' +
    (uRows || '<tr><td colspan="6" class="muted" style="text-align:center;padding:12px">Статистика пока пуста.</td></tr>') +
    "</tbody></table></div>" +
    '<div class="actionRow" style="margin-top:10px">' +
    action("aiClearHist", "Очистить историю и журнал", "trash-2") +
    action("resetCat", "Сбросить настройки AI", "rotate-cw", "ai") + "</div>" +
    "<h3>Журнал действий ИИ</h3>" +
    '<div id="aiSettingsLog" class="aiLogList">' +
    ((aiState.actionLog || []).slice().reverse().slice(0, 15).map((a) =>
      '<div class="aiLogRow"><code>' + esc(a.time || "") + "</code> <strong>" + esc(a.tool) + '</strong> <span class="cut">' + esc(a.summary || "") + "</span></div>"
    ).join("") || '<p class="muted">Журнал пуст.</p>') +
    "</div>"
  );
}

function renderAiSettingsPanel() {
  if (!hub.advanced) return renderHub();
  const meta = aiPrimaryMeta();
  const tabs = [
    ["providers", "Провайдеры"],
    ["models", "Модели"],
    ["router", "Маршрутизатор"],
    ["local", "Локальный ИИ"],
    ["security", "Ключи и расход"],
  ];
  let tabBody = "";
  if (aiSettingsTab === "models") tabBody = renderAiModelsTab();
  else if (aiSettingsTab === "router") tabBody = renderAiRouterTab();
  else if (aiSettingsTab === "local") tabBody = renderAiLocalTab();
  else if (aiSettingsTab === "security") tabBody = renderAiSecurityTab();
  else tabBody = renderAiProvidersTab();

  return (
    '<button class="btn" data-hub="back">← AI HUB</button><div class="adblockHero">' +
    '<div><strong>VOID AI Core · ' + esc(meta.name) + (meta.model ? " · " + esc(meta.model) : "") + "</strong>" +
    (aiState.localOnly ? ' <span class="aiDrawerBadge local">Offline / Local AI</span>' : "") +
    '<br><small class="muted">Единая модульная система провайдеров для чата, поиска, пересказа, перевода и выделенного текста.</small></div>' +
    action("aiToggleDrawer", "Открыть панель ИИ", "sparkles", "", "primary") + "</div>" +
    field("aiEnabled", "Включить VOID AI") +
    '<div class="aiTabs" role="tablist">' +
    tabs.map(([id, lbl]) =>
      `<button type="button" role="tab" aria-selected="${aiSettingsTab === id}" class="aiTabBtn${aiSettingsTab === id ? " active" : ""}" data-act="aiTab" data-val="${id}">${lbl}</button>`
    ).join("") +
    "</div>" +
    `<div class="aiTabBody">${tabBody}</div>`
  );
}

// --- Add / Edit Provider Modal ---
function openAiProviderModal(existing = null, preTemplateId = "") {
  document.querySelector("dialog.aiDlg")?.remove();
  const catalog = aiState.catalog || [];
  const dlg = document.createElement("dialog");
  dlg.className = "aiDlg";
  const isEdit = !!existing;
  const tpl = !isEdit && preTemplateId ? catalog.find((c) => c.id === preTemplateId) : null;
  const seed = existing || tpl || {
    type: "cloud", apiFormat: "openai", authType: "bearer",
    baseUrl: "", endpoint: "/chat/completions", modelsEndpoint: "/models",
    defaultModel: "", timeoutMs: 45000, extraHeaders: {}, params: {},
  };

  function headerLines(obj) {
    return Object.entries(obj || {}).map(([k, v]) => `${k}: ${v}`).join("\n");
  }

  const catHtml = isEdit ? "" : (
    '<div class="aiCatWrap">' +
    '<div class="aiCatHead"><input id="aiCatSearch" type="search" placeholder="Поиск среди 28 провайдеров…">' +
    '<button type="button" class="btn sm" id="aiCatCustom">Custom Provider</button></div>' +
    '<div class="aiCatGrid" id="aiCatGrid">' +
    catalog.map((c) =>
      `<button type="button" class="aiCatItem" data-tpl="${esc(c.id)}" data-search="${esc((c.name + " " + c.id + " " + c.type).toLowerCase())}">` +
      hubLogo(offerFor(c.id)) +
      `<span class="cut"><strong>${esc(c.name)}</strong><small>${c.type === "local" ? "Local" : "Cloud"}</small></span></button>`
    ).join("") +
    "</div></div>"
  );

  dlg.innerHTML =
    `<form id="aiProvForm" method="dialog">` +
    `<h3>${isEdit ? `Изменить провайдер: ${esc(existing.name)}` : "Добавить AI-провайдер"}</h3>` +
    catHtml +
    '<div class="aiFormGrid">' +
    `<label><span>Название</span><input name="name" required value="${esc(seed.name || "")}" placeholder="Например: OpenRouter"></label>` +
    `<label><span>Тип</span><select name="type"><option value="cloud"${seed.type !== "local" ? " selected" : ""}>Cloud</option><option value="local"${seed.type === "local" ? " selected" : ""}>Local</option></select></label>` +
    `<label><span>Формат API</span><select name="apiFormat">` +
    (aiState.apiFormats || [{ id: "openai", name: "OpenAI-compatible" }, { id: "anthropic", name: "Anthropic Messages" }, { id: "gemini", name: "Google Gemini" }, { id: "cohere", name: "Cohere v2" }])
      .map((f) => `<option value="${esc(f.id)}"${seed.apiFormat === f.id ? " selected" : ""}>${esc(f.name)}</option>`).join("") +
    `</select></label>` +
    `<label><span>Авторизация</span><select name="authType">` +
    (aiState.authTypes || [{ id: "bearer", name: "Bearer" }, { id: "x-api-key", name: "x-api-key" }, { id: "x-goog-api-key", name: "x-goog-api-key" }, { id: "custom-header", name: "Custom header" }, { id: "none", name: "No auth" }])
      .map((a) => `<option value="${esc(a.id)}"${seed.authType === a.id ? " selected" : ""}>${esc(a.name)}</option>`).join("") +
    `</select></label>` +
    `<label class="aiSpan2"><span>Base URL</span><input name="baseUrl" required value="${esc(seed.baseUrl || "")}" placeholder="https://api.openai.com/v1 или http://127.0.0.1:11434/v1"></label>` +
    `<label><span>API Endpoint</span><input name="endpoint" value="${esc(seed.endpoint || "/chat/completions")}" placeholder="/chat/completions"></label>` +
    `<label><span>Models Endpoint</span><input name="modelsEndpoint" value="${esc(seed.modelsEndpoint ?? "/models")}" placeholder="/models"></label>` +
    `<label><span>Модель по умолчанию</span><input name="defaultModel" value="${esc(seed.defaultModel || "")}" placeholder="gpt-4o-mini / llama3.1"></label>` +
    `<label><span>API-ключ ${seed.type === "local" ? "(необязательно)" : ""}</span><input name="apiKey" type="password" autocomplete="off" placeholder="${existing?.hasKey ? `Сохранён (${existing.maskedKey}) — введите для замены` : "sk-… / AIza…"}"></label>` +
    `<label id="aiCustomHdrRow" hidden><span>Custom Auth Header</span><input name="customAuthHeader" value="${esc(seed.customAuthHeader || "")}" placeholder="X-Api-Key"></label>` +
    `<label id="aiCustomPrefRow" hidden><span>Custom Auth Prefix</span><input name="customAuthPrefix" value="${esc(seed.customAuthPrefix || "")}" placeholder="Bearer "></label>` +
    `<label><span>Host (Local)</span><input name="host" value="${esc(seed.host || "")}" placeholder="127.0.0.1"></label>` +
    `<label><span>Port (Local)</span><input name="port" type="number" value="${seed.port || ""}" placeholder="11434"></label>` +
    `<label><span>Timeout (мс)</span><input name="timeoutMs" type="number" min="3000" max="180000" value="${seed.timeoutMs || 45000}"></label>` +
    `<label><span>Context Length (если известно)</span><input name="contextLength" type="number" value="${seed.contextLength || ""}" placeholder="Авто"></label>` +
    `<label><span>Temperature</span><input name="temperature" type="number" step="0.1" min="0" max="2" value="${seed.params?.temperature ?? ""}" placeholder="По умолчанию"></label>` +
    `<label><span>Max Tokens</span><input name="maxTokens" type="number" min="1" max="32768" value="${seed.params?.maxTokens ?? ""}" placeholder="По умолчанию"></label>` +
    `<label class="aiSpan2"><span>Доп. HTTP-заголовки (Key: Value, по одному на строку; секретные шифруются)</span><textarea name="extraHeaders" rows="2" placeholder="X-Title: VOID Browser">${esc(headerLines(seed.extraHeaders))}</textarea></label>` +
    (existing?.hasKey ? `<label class="aiSpan2 aiInlineChk"><input type="checkbox" name="clearKey"><span>Удалить сохранённый API-ключ</span></label>` : "") +
    "</div>" +
    '<div id="aiProvFormErr" class="aiCardNote err" hidden></div>' +
    '<div class="dlgBtns">' +
    '<button type="button" class="btn" value="cancel" id="aiProvCancel">Отмена</button>' +
    '<button type="submit" class="primary">Сохранить</button>' +
    "</div></form>";

  document.body.appendChild(dlg);
  const form = dlg.querySelector("#aiProvForm");
  let chosenTemplateId = existing?.templateId || tpl?.id || "custom";

  const syncAuthRows = () => {
    const isCustom = form.elements.authType.value === "custom-header";
    dlg.querySelector("#aiCustomHdrRow").hidden = !isCustom;
    dlg.querySelector("#aiCustomPrefRow").hidden = !isCustom;
  };
  syncAuthRows();
  form.elements.authType.addEventListener("change", syncAuthRows);

  // Catalog search & fill
  const catSearch = dlg.querySelector("#aiCatSearch");
  catSearch?.addEventListener("input", () => {
    const q = catSearch.value.trim().toLowerCase();
    dlg.querySelectorAll(".aiCatItem").forEach((b) => {
      b.hidden = Boolean(q && !b.dataset.search.includes(q));
    });
  });
  dlg.querySelector("#aiCatCustom")?.addEventListener("click", () => {
    chosenTemplateId = "custom";
    form.elements.name.value = "";
    form.elements.type.value = "cloud";
    form.elements.apiFormat.value = "openai";
    form.elements.authType.value = "bearer";
    form.elements.baseUrl.value = "";
    form.elements.endpoint.value = "/chat/completions";
    form.elements.modelsEndpoint.value = "/models";
    form.elements.defaultModel.value = "";
    form.elements.host.value = "";
    form.elements.port.value = "";
    syncAuthRows();
    form.elements.name.focus();
  });
  dlg.querySelectorAll(".aiCatItem").forEach((b) => {
    b.addEventListener("click", () => {
      const c = catalog.find((x) => x.id === b.dataset.tpl);
      if (!c) return;
      chosenTemplateId = c.id;
      form.elements.name.value = c.name;
      form.elements.type.value = c.type;
      form.elements.apiFormat.value = c.apiFormat || "openai";
      form.elements.authType.value = c.authType || (c.type === "local" ? "none" : "bearer");
      form.elements.baseUrl.value = c.baseUrl || "";
      form.elements.endpoint.value = c.endpoint || "/chat/completions";
      form.elements.modelsEndpoint.value = c.modelsEndpoint ?? "/models";
      form.elements.defaultModel.value = c.defaultModel || "";
      form.elements.host.value = c.host || "";
      form.elements.port.value = c.port || "";
      form.elements.extraHeaders.value = headerLines(c.extraHeaders);
      syncAuthRows();
    });
  });

  dlg.querySelector("#aiProvCancel").onclick = () => dlg.close();
  dlg.addEventListener("close", () => dlg.remove());
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = dlg.querySelector("#aiProvFormErr");
    errEl.hidden = true;
    const hdrObj = {};
    for (const line of String(form.elements.extraHeaders.value || "").split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx > 0) hdrObj[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    const payload = {
      id: existing?.id,
      templateId: chosenTemplateId,
      name: form.elements.name.value.trim(),
      type: form.elements.type.value,
      apiFormat: form.elements.apiFormat.value,
      authType: form.elements.authType.value,
      baseUrl: form.elements.baseUrl.value.trim(),
      endpoint: form.elements.endpoint.value.trim(),
      modelsEndpoint: form.elements.modelsEndpoint.value.trim(),
      defaultModel: form.elements.defaultModel.value.trim(),
      apiKey: form.elements.apiKey.value,
      clearKey: !!form.elements.clearKey?.checked,
      customAuthHeader: form.elements.customAuthHeader.value.trim(),
      customAuthPrefix: form.elements.customAuthPrefix.value,
      host: form.elements.host.value.trim(),
      port: Number(form.elements.port.value || 0),
      timeoutMs: Number(form.elements.timeoutMs.value || 45000),
      contextLength: form.elements.contextLength.value ? Number(form.elements.contextLength.value) : null,
      temperature: form.elements.temperature.value,
      maxTokens: form.elements.maxTokens.value,
      extraHeaders: hdrObj,
      enabled: existing ? existing.enabled !== false : true,
    };
    const res = await cmd("aiSaveProvider", payload);
    if (!res?.ok) {
      errEl.textContent = res?.error || "Не удалось сохранить провайдер.";
      errEl.hidden = false;
      return;
    }
    if (res.status) aiState = res.status;
    dlg.close();
    render(s, true);
  });
  dlg.showModal();
}

function openAiModelModal() {
  document.querySelector("dialog.aiDlg")?.remove();
  const provs = aiState.providers || [];
  if (!provs.length) return;
  const dlg = document.createElement("dialog");
  dlg.className = "aiDlg narrow";
  dlg.innerHTML =
    '<form id="aiModelForm" method="dialog"><h3>Добавить модель вручную</h3>' +
    '<div class="aiFormGrid">' +
    `<label class="aiSpan2"><span>Провайдер</span><select name="providerId">${provs.map((pr) => `<option value="${esc(pr.id)}">${esc(pr.name)}</option>`).join("")}</select></label>` +
    '<label class="aiSpan2"><span>ID модели</span><input name="id" required placeholder="gpt-4o / qwen2.5-coder:7b"></label>' +
    '<label class="aiSpan2"><span>Отображаемое имя</span><input name="name" placeholder="Необязательно"></label>' +
    '<label><span>Контекстное окно</span><input name="contextWindow" type="number" placeholder="Неизвестно"></label>' +
    '<label><span>Vision (изображения)</span><select name="supportsVision"><option value="">Неизвестно</option><option value="true">Да</option><option value="false">Нет</option></select></label>' +
    '<label class="aiSpan2"><span>Tools (вызов функций)</span><select name="supportsTools"><option value="">Неизвестно</option><option value="true">Да</option><option value="false">Нет</option></select></label>' +
    "</div>" +
    '<div id="aiModelErr" class="aiCardNote err" hidden></div>' +
    '<div class="dlgBtns"><button type="button" class="btn" id="aiModelCancel">Отмена</button><button type="submit" class="primary">Добавить</button></div></form>';
  document.body.appendChild(dlg);
  dlg.querySelector("#aiModelCancel").onclick = () => dlg.close();
  dlg.addEventListener("close", () => dlg.remove());
  dlg.querySelector("#aiModelForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const toBool = (val) => val === "true" ? true : val === "false" ? false : null;
    const res = await cmd("aiAddModel", {
      providerId: f.providerId.value,
      id: f.id.value.trim(),
      name: f.name.value.trim(),
      contextWindow: f.contextWindow.value ? Number(f.contextWindow.value) : null,
      supportsVision: toBool(f.supportsVision.value),
      supportsTools: toBool(f.supportsTools.value),
    });
    if (!res?.ok) {
      const err = dlg.querySelector("#aiModelErr");
      err.textContent = res?.error || "Ошибка";
      err.hidden = false;
      return;
    }
    if (res.status) aiState = res.status;
    dlg.close();
    render(s, true);
  });
  dlg.showModal();
}

let bmEdgeTimer = null;
let lastBmEdgeState = false;
function renderBmEdgeDrawer(open = false) {
  const el = $("bmEdgeDrawer");
  if (!el) return;
  const shouldOpen = !!(open && p?.bmEdgeSidebar && s?.bookmarks);
  if (lastBmEdgeState !== shouldOpen) {
    lastBmEdgeState = shouldOpen;
    cmd("bmEdgeOpen", shouldOpen);
  }
  if (!p?.bmEdgeSidebar || !s?.bookmarks) { el.hidden = true; return; }
  el.hidden = !open;
  if (!open) return;
  el.innerHTML =
    '<div class="bmEdgeHead"><strong>Закладки</strong>' + btn("quickAddBookmark", "plus", "Добавить") + "</div>" +
    '<div class="bmEdgeList">' +
    (s.bookmarks.slice(0, 40).map((b) =>
      '<button type="button" class="bmEdgeRow" data-act="' + (p.bmOpenNewTab ? "openUrlNewTab" : "go") + '" data-val="' + esc(b.url) + '" title="' + esc(b.url) + '">' +
      (typeof renderSiteLogo === "function" ? renderSiteLogo(b, "bmFav") : icons.globe) +
      '<span class="cut">' + esc(b.title || b.url) + "</span></button>"
    ).join("") || '<p class="muted" style="padding:10px">Закладок нет</p>') +
    "</div>";
}

document.addEventListener("keydown",event=>{
  if(event.target.id==="aiInput"&&event.key==="Enter"&&!event.shiftKey&&!event.isComposing){
    event.preventDefault();
    if(!aiState.running)$("aiForm").requestSubmit();
  }
});
document.addEventListener("change",async event=>{
  const field=event.target;
  if (field.closest('#aiVoiceDialog')) {
    const dialog = field.closest('#aiVoiceDialog');
    const choice = dialog.querySelector('#aiVoiceChoice');
    const selected = choice.selectedOptions[0];
    window.voidVoice?.save({
      voiceURI: choice.value,
      lang: selected?.dataset.lang || '',
      rate: dialog.querySelector('#aiVoiceRate').value,
      volume: dialog.querySelector('#aiVoiceVolume').value,
      autoSpeak: dialog.querySelector('#aiVoiceAuto').checked,
    });
    localStorage.setItem(aiRecognitionKey, JSON.stringify({
      lang: dialog.querySelector('#aiRecognitionLang').value,
      silenceSeconds: Number(dialog.querySelector('#aiSilenceSeconds').value),
    }));
    return;
  }
  if(field.id==="chatProvider"&&await cmd("aiUseForChat",{id:field.selectedOptions[0].dataset.provider,model:field.value})){
    await refreshAiStatus();renderAiDrawer();
  }
  if(field.id==="chatFile"&&field.files.length){
    const file=field.files[0],input=$("aiInput");
    field.value="";
    if(file.size>32000 || !/\.(txt|md|csv|json)$/i.test(file.name))return alert("Выбери небольшой текстовый файл до 32 КБ.");
    const text=await file.text();
    if(input.value.length+text.length+1>8000)return alert("Вместе с сообщением можно отправить до 8 000 символов.");
    input.value+=(input.value?"\n":"")+text;
    input.focus();
  }
});
document.addEventListener('input', event => {
  const dialog = event.target.closest('#aiVoiceDialog');
  if (!dialog) return;
  if (event.target.id === 'aiVoiceRate') dialog.querySelector('#aiVoiceRateValue').textContent = Number(event.target.value).toFixed(1);
  if (event.target.id === 'aiVoiceVolume') dialog.querySelector('#aiVoiceVolumeValue').textContent = Math.round(Number(event.target.value) * 100) + '%';
  if (event.target.id === 'aiSilenceSeconds') dialog.querySelector('#aiSilenceValue').textContent = event.target.value;
});
document.addEventListener("click",async event=>{
  const voiceAction = event.target.closest('[data-voice]');
  if (voiceAction) {
    const dialog = voiceAction.closest('#aiVoiceDialog');
    const op = voiceAction.dataset.voice;
    if (op === 'close') { window.voidVoice?.stop(); dialog.close(); dialog.remove(); return; }
    if (op === 'stop') { window.voidVoice?.stop(); dialog.querySelector('#aiVoiceStatus').textContent = 'Озвучка остановлена.'; return; }
    if (op === 'preview') {
      const sample = window.voidVoice?.settings.lang.startsWith('en') ? 'Hello. I am VOID, your browser assistant.' : 'Здравствуйте. Я VOID, ваш помощник в браузере.';
      const result = window.voidVoice?.speak(sample);
      dialog.querySelector('#aiVoiceStatus').textContent = result?.ok ? 'Воспроизводится образец.' : result?.error || 'Озвучка недоступна.';
      return;
    }
  }
  const b=event.target.closest("[data-chat]");
  if(!b)return;
  const op=b.dataset.chat, msg=aiState.messages?.[Number(b.dataset.index)];
  if(op==="file")return $("chatFile").click();
  if(op==="voiceInput")return startAiVoiceInput();
  if(op==="voiceStop")return stopAiVoiceInput();
  if(op==="speak"&&msg){
    const result = window.voidVoice?.speak(msg.content);
    if (!result?.ok) showAiVoiceSettings();
    return;
  }
  if(op==="retry"&&msg&&!aiState.running)return sendAiPrompt(msg.content,{task:msg.task});
  const text=op==="code"?b.parentElement.querySelector("code").textContent:msg?.content;
  if(!text)return;
  const original=b.textContent;
  try{await navigator.clipboard.writeText(text);b.textContent="Скопировано"}catch{b.textContent="Нет доступа"}
  setTimeout(()=>{b.textContent=original},1400);
});
