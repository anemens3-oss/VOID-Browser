/* VOID AI UI Drawer, AI Control Center Panel, Synthesized Download Sounds & Edge Bookmarks Drawer */
let aiState = { enabled: true, running: false, encrypted: false, provider: "openai", providers: [], model: "", hasKey: false, hasYtKey: false, messages: [], actionLog: [] };
let aiDrawerOpen = false;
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
    if (st) aiState = st;
  } catch {}
  return aiState;
}

function renderAiMessagesHtml() {
  const msgs = aiState.messages || [];
  if (!msgs.length) {
    return (
      '<div class="aiEmpty">' +
      '<span class="aiEmptyGlyph">' + (icons.sparkles || "") + '</span>' +
      '<strong>VOID AI готов к работе</strong>' +
      '<p>Попробуйте команду или задайте вопрос:</p>' +
      '<div class="aiChips">' +
      '<button type="button" data-act="aiQuick" data-val="Найди видео на YouTube о функциях в JavaScript">YouTube: функции в JS</button>' +
      '<button type="button" data-act="aiQuick" data-val="Открой GitHub и найди документацию Electron">GitHub: Electron docs</button>' +
      '<button type="button" data-act="aiQuick" data-val="Объясни эту страницу">Объяснить страницу</button>' +
      '</div></div>'
    );
  }
  return msgs.map((m) => {
    const isUser = m.role === "user";
    const acts = Array.isArray(m.actions) && m.actions.length
      ? '<div class="aiActions">' + m.actions.map((a) =>
          '<span class="aiActionPill ' + (a.ok === false ? "err" : "") + '">' + esc(a.tool) + ' · ' + esc(a.summary || "") + '</span>'
        ).join("") + '</div>'
      : "";
    const vids = Array.isArray(m.videos) && m.videos.length
      ? '<div class="aiVideos">' + m.videos.slice(0, 4).map((v) =>
          '<button type="button" class="aiVideoCard" data-act="openUrlNewTab" data-val="' + esc(v.url) + '">' +
          '<div class="aiVidMeta"><strong class="cut">' + esc(v.title) + '</strong><small class="cut">' + esc([v.channel, v.duration, v.views].filter(Boolean).join(" · ")) + '</small></div>' +
          '</button>'
        ).join("") + '</div>'
      : "";
    return '<div class="aiMsg ' + (isUser ? "user" : m.error ? "err" : "assistant") + '">' +
      acts +
      '<div class="aiMsgBody">' + esc(m.content || "").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replaceAll("\n", "<br>") + '</div>' +
      vids +
      '</div>';
  }).join("");
}

function renderAiDrawer() {
  const el = $("aiDrawer");
  if (!el) return;
  el.hidden = !aiDrawerOpen;
  if (!aiDrawerOpen) return;
  const prov = (aiState.providers || []).find((x) => x.id === aiState.provider) || { name: aiState.provider, defaultModel: "" };
  el.innerHTML =
    '<div class="aiHead">' +
    '<span class="aiTitle">' + (icons.sparkles || "") + '<strong>VOID AI</strong><small>' + esc(prov.name) + (aiState.model ? " · " + esc(aiState.model) : "") + '</small></span>' +
    '<div class="aiHeadBtns">' +
    btn("aiOpenSettings", "settings", "Настройки ИИ") +
    btn("aiClearHist", "trash-2", "Очистить историю") +
    btn("aiCloseDrawer", "x", "Закрыть") +
    '</div></div>' +
    '<div class="aiBody" id="aiMessages">' + renderAiMessagesHtml() + '</div>' +
    '<form class="aiComposer" id="aiForm">' +
    '<input id="aiInput" type="text" placeholder="Спросите или дайте команду…" autocomplete="off"' + (aiState.running ? " disabled" : "") + '>' +
    (aiState.running
      ? '<button type="button" class="btn aiStopBtn" data-act="aiStopRun">Стоп</button>'
      : '<button type="submit" class="primary">Отправить</button>') +
    '</form>';
  const body = $("aiMessages");
  if (body) body.scrollTop = body.scrollHeight;
  $("aiInput")?.focus();
}

async function toggleAiDrawer(force) {
  aiDrawerOpen = typeof force === "boolean" ? force : !aiDrawerOpen;
  cmd("aiDrawerOpen", aiDrawerOpen);
  if (aiDrawerOpen) await refreshAiStatus();
  renderAiDrawer();
}

async function sendAiPrompt(text) {
  const q = String(text || "").trim();
  if (!q) return;
  aiDrawerOpen = true;
  cmd("aiDrawerOpen", true);
  aiState.running = true;
  aiState.messages = [...(aiState.messages || []), { role: "user", content: q }];
  renderAiDrawer();
  const res = await cmd("aiSend", q);
  if (res?.status) aiState = res.status;
  aiState.running = false;
  renderAiDrawer();
  if ($("aiSettingsLog")) render(s, true);
}

function renderAiSettingsPanel() {
  const provs = aiState.providers?.length ? aiState.providers : [
    { id: "openai", name: "OpenAI", defaultModel: "gpt-4o-mini", needsKey: true },
    { id: "openrouter", name: "OpenRouter", defaultModel: "openai/gpt-4o-mini", needsKey: true },
    { id: "deepseek", name: "DeepSeek", defaultModel: "deepseek-chat", needsKey: true },
    { id: "groq", name: "Groq", defaultModel: "llama-3.3-70b-versatile", needsKey: true },
    { id: "ollama", name: "Ollama (Local)", defaultModel: "llama3.1", needsKey: false },
    { id: "anthropic", name: "Anthropic Claude", defaultModel: "claude-3-5-haiku-latest", needsKey: true },
    { id: "gemini", name: "Google Gemini", defaultModel: "gemini-2.0-flash", needsKey: true },
    { id: "custom", name: "Custom HTTPS (OpenAI API)", defaultModel: "gpt-4o-mini", needsKey: true },
  ];
  const cur = provs.find((x) => x.id === p.aiProvider) || provs[0];
  const encNote = aiState.encrypted
    ? "Ключи шифруются через Windows DPAPI / safeStorage и никогда не сохраняются в state.json или Git."
    : "Хранятся локально в userData/ai-secrets.bin вне state.json и репозитория (safeStorage недоступен в текущей ОС).";
  return (
    '<div class="adblockHero"><div><strong>VOID AI · ' + (aiState.hasKey || !cur.needsKey ? "Готов" : "Нужен API-ключ") + '</strong><br><small style="color:var(--muted)">' + encNote + '</small></div>' +
    action("aiToggleDrawer", "Открыть панель ИИ", "sparkles", "", "primary") + '</div>' +
    field("aiEnabled", "Включить VOID AI") +
    '<label class="row"><span>Провайдер</span><select data-pref="aiProvider" aria-label="Провайдер ИИ">' +
    provs.map((pr) => '<option value="' + esc(pr.id) + '"' + (p.aiProvider === pr.id ? " selected" : "") + '>' + esc(pr.name) + (pr.hasKey ? " ✓" : "") + '</option>').join("") +
    '</select></label>' +
    field("aiModel", "Модель (по умолчанию: " + (cur.defaultModel || "—") + ")") +
    (p.aiProvider === "custom" ? field("aiEndpoint", "Custom HTTPS Endpoint") : "") +
    '<h3>API-ключ (' + esc(cur.name) + ')</h3>' +
    '<div class="flex"><input id="aiKeyInput" type="password" placeholder="' + (aiState.hasKey ? "Ключ сохранён (введите новый для замены)" : "sk-…") + '" autocomplete="off">' +
    '<button type="button" class="primary" data-act="aiSaveKey">Сохранить</button>' +
    (aiState.hasKey ? '<button type="button" class="btn" data-act="aiDelKey">Удалить</button>' : "") +
    '<button type="button" class="btn" data-act="aiTestConn">Проверить</button></div>' +
    '<div id="aiTestResult" style="font-size:12px;margin:6px 0 12px;color:var(--muted)"></div>' +
    '<h3>YouTube Data API v3 (необязательно)</h3>' +
    '<small style="color:var(--muted);display:block;margin-bottom:6px">Без ключа поиск видео использует открытую выдачу YouTube (YouTube Web Search). С ключом — официальный YouTube Data API v3.</small>' +
    '<div class="flex"><input id="aiYtKeyInput" type="password" placeholder="' + (aiState.hasYtKey ? "Ключ YouTube сохранён" : "AIza…") + '" autocomplete="off">' +
    '<button type="button" class="btn" data-act="aiSaveYtKey">Сохранить</button>' +
    (aiState.hasYtKey ? '<button type="button" class="btn" data-act="aiDelYtKey">Удалить</button>' : "") + '</div>' +
    '<h3>Разрешения инструментов</h3>' +
    field("aiAllowNav", "Открывать вкладки, переходить по ссылкам и искать") +
    field("aiAllowPageRead", "Читать текст активной страницы (для объяснения/пересказа)") +
    field("aiConfirmRisky", "Спрашивать подтверждение перед чтением страниц и закрытием вкладок") +
    '<div class="actionRow" style="margin-top:8px">' + action("aiClearHist", "Очистить историю и журнал", "trash-2") +
    action("resetCat", "Сбросить раздел AI", "rotate-cw", "ai") + '</div>' +
    '<h3>Журнал действий ИИ</h3>' +
    '<div id="aiSettingsLog" class="aiLogList">' +
    ((aiState.actionLog || []).slice().reverse().slice(0, 15).map((a) =>
      '<div class="aiLogRow"><code>' + esc(a.time || "") + '</code> <strong>' + esc(a.tool) + '</strong> <span class="cut">' + esc(a.summary || "") + '</span></div>'
    ).join("") || '<p class="muted">Журнал пуст.</p>') +
    '</div>'
  );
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
    '<div class="bmEdgeHead"><strong>Закладки</strong>' + btn("quickAddBookmark", "plus", "Добавить") + '</div>' +
    '<div class="bmEdgeList">' +
    (s.bookmarks.slice(0, 40).map((b) =>
      '<button type="button" class="bmEdgeRow" data-act="' + (p.bmOpenNewTab ? "openUrlNewTab" : "go") + '" data-val="' + esc(b.url) + '" title="' + esc(b.url) + '">' +
      (typeof renderSiteLogo === "function" ? renderSiteLogo(b, "bmFav") : icons.globe) +
      '<span class="cut">' + esc(b.title || b.url) + '</span></button>'
    ).join("") || '<p class="muted" style="padding:10px">Закладок нет</p>') +
    '</div>';
}
