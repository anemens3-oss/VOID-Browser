/* VOID AI — Secure, multi-provider AI assistant with controlled browser tool execution.
 * - API keys (LLM + optional YouTube Data API v3) are encrypted via Electron safeStorage
 *   in userData/ai-secrets.bin and NEVER returned in plaintext to the renderer or saved in state.json.
 * - Zero arbitrary shell execution or filesystem access.
 * - Supports OpenAI-compatible (OpenAI, OpenRouter, DeepSeek, Groq, Ollama, Custom HTTPS),
 *   Anthropic Messages API, and Google Gemini API.
 * - Includes YouTube search (Data API v3 when key is set, else public YouTube search HTML parser). */
const fs = require("node:fs");
const path = require("node:path");
const { safeStorage, net } = require("electron");

const PROVIDERS = Object.freeze({
  openai: {
    id: "openai",
    name: "OpenAI",
    url: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini",
    kind: "openai",
    needsKey: true,
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "openai/gpt-4o-mini",
    kind: "openai",
    needsKey: true,
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    url: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat",
    kind: "openai",
    needsKey: true,
  },
  groq: {
    id: "groq",
    name: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile",
    kind: "openai",
    needsKey: true,
  },
  ollama: {
    id: "ollama",
    name: "Ollama (Local)",
    url: "http://127.0.0.1:11434/v1/chat/completions",
    defaultModel: "llama3.1",
    kind: "openai",
    needsKey: false,
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    url: "https://api.anthropic.com/v1/messages",
    defaultModel: "claude-3-5-haiku-latest",
    kind: "anthropic",
    needsKey: true,
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/models",
    defaultModel: "gemini-2.0-flash",
    kind: "gemini",
    needsKey: true,
  },
  custom: {
    id: "custom",
    name: "Custom HTTPS (OpenAI API)",
    url: "",
    defaultModel: "gpt-4o-mini",
    kind: "openai",
    needsKey: true,
  },
});

const TOOL_SPECS = [
  {
    name: "list_tabs",
    description: "List currently open browser tabs (id, title, url, active).",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "open_tab",
    description: "Open a new browser tab with an http/https URL.",
    parameters: {
      type: "object",
      properties: { url: { type: "string", description: "Target HTTPS URL." }, active: { type: "boolean" } },
      required: ["url"],
    },
  },
  {
    name: "navigate",
    description: "Navigate the active tab to an http/https URL.",
    parameters: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
    },
  },
  {
    name: "switch_tab",
    description: "Switch focus to an open tab by numeric id.",
    parameters: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "close_tab",
    description: "Close an open tab by numeric id (requires user confirmation if enabled).",
    parameters: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "search_web",
    description: "Open web search results for a query in a new tab using the user's search engine.",
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    name: "search_youtube",
    description: "Search YouTube videos by query and return top results (title, channel, duration, views, url). Does not open a tab yet.",
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    name: "open_youtube_video",
    description: "Open a chosen YouTube video URL (https://www.youtube.com/watch?v=...) in a new browser tab.",
    parameters: {
      type: "object",
      properties: { url: { type: "string" }, title: { type: "string" } },
      required: ["url"],
    },
  },
  {
    name: "get_page_text",
    description: "Read the cleaned main article text and title of the active tab (for explain/summarize/translate).",
    parameters: { type: "object", properties: {} },
  },
];

function validEndpoint(url, allowLocal = false) {
  try {
    const u = new URL(String(url || ""));
    if (u.protocol === "https:") return u.href;
    if (allowLocal && u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return u.href;
    return "";
  } catch {
    return "";
  }
}

class VoidAI {
  constructor(userDataDir, handlers) {
    this.userDataDir = userDataDir;
    this.handlers = handlers; // { getPrefs, listTabs, openTab, navigate, switchTab, closeTab, searchWeb, getPageText, confirm, onLog }
    this.secretsFile = path.join(userDataDir, "ai-secrets.bin");
    this.historyFile = path.join(userDataDir, "ai-history.json");
    this.secrets = { apiKeys: {}, ytApiKey: "" };
    this.messages = [];
    this.actionLog = [];
    this.controller = null;
    this.running = false;
    this._loadSecrets();
    this._loadHistory();
  }

  _canEncrypt() {
    try { return Boolean(safeStorage && safeStorage.isEncryptionAvailable()); } catch { return false; }
  }

  _loadSecrets() {
    try {
      if (!fs.existsSync(this.secretsFile)) return;
      const raw = fs.readFileSync(this.secretsFile);
      let json = "";
      if (this._canEncrypt() && raw[0] !== 0x7b) {
        json = safeStorage.decryptString(raw);
      } else {
        json = raw.toString("utf8");
      }
      const parsed = JSON.parse(json);
      if (parsed && typeof parsed === "object") {
        this.secrets.apiKeys = parsed.apiKeys && typeof parsed.apiKeys === "object" ? parsed.apiKeys : {};
        this.secrets.ytApiKey = typeof parsed.ytApiKey === "string" ? parsed.ytApiKey : "";
      }
    } catch {
      this.secrets = { apiKeys: {}, ytApiKey: "" };
    }
  }

  _saveSecrets() {
    try {
      const payload = JSON.stringify(this.secrets);
      if (this._canEncrypt()) {
        fs.writeFileSync(this.secretsFile, safeStorage.encryptString(payload), { mode: 0o600 });
      } else {
        // Warn clearly if OS keyring is unavailable; still keep outside state.json & repo
        fs.writeFileSync(this.secretsFile, payload, { mode: 0o600 });
      }
      return true;
    } catch {
      return false;
    }
  }

  _loadHistory() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.historyFile, "utf8"));
      if (Array.isArray(raw?.messages)) this.messages = raw.messages.slice(-60);
      if (Array.isArray(raw?.actionLog)) this.actionLog = raw.actionLog.slice(-100);
    } catch {}
  }

  _saveHistory() {
    try {
      fs.writeFileSync(this.historyFile, JSON.stringify({
        messages: this.messages.slice(-60),
        actionLog: this.actionLog.slice(-100),
      }));
    } catch {}
  }

  getStatus() {
    const p = this.handlers.getPrefs();
    const prov = PROVIDERS[p.aiProvider] || PROVIDERS.openai;
    return {
      enabled: p.aiEnabled !== false,
      running: this.running,
      encrypted: this._canEncrypt(),
      provider: prov.id,
      providers: Object.values(PROVIDERS).map(({ id, name, defaultModel, needsKey }) => ({
        id, name, defaultModel, needsKey, hasKey: Boolean(this.secrets.apiKeys[id]),
      })),
      model: p.aiModel || prov.defaultModel,
      hasKey: Boolean(this.secrets.apiKeys[prov.id]),
      hasYtKey: Boolean(this.secrets.ytApiKey),
      messages: this.messages.slice(-40),
      actionLog: this.actionLog.slice(-30),
    };
  }

  setKey(provider, key) {
    const id = PROVIDERS[provider] ? provider : "openai";
    const clean = String(key || "").trim();
    if (!clean) delete this.secrets.apiKeys[id];
    else this.secrets.apiKeys[id] = clean;
    this._saveSecrets();
    return { ok: true, hasKey: Boolean(this.secrets.apiKeys[id]), encrypted: this._canEncrypt() };
  }

  setYtKey(key) {
    const clean = String(key || "").trim();
    this.secrets.ytApiKey = clean;
    this._saveSecrets();
    return { ok: true, hasYtKey: Boolean(clean), encrypted: this._canEncrypt() };
  }

  clearHistory() {
    this.messages = [];
    this.actionLog = [];
    this._saveHistory();
    return { ok: true };
  }

  stop() {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
    this.running = false;
    return { ok: true };
  }

  _logAction(tool, args, result, ok = true) {
    const entry = {
      time: new Date().toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      tool,
      args,
      ok,
      summary: typeof result === "string" ? result.slice(0, 180) : JSON.stringify(result).slice(0, 180),
    };
    this.actionLog.push(entry);
    if (this.actionLog.length > 100) this.actionLog.shift();
    this.handlers.onLog?.(entry);
  }

  async searchYouTube(query, signal) {
    const q = String(query || "").trim().slice(0, 160);
    if (!q) return { source: "none", videos: [] };
    // 1. Official YouTube Data API v3 when user configured a key
    if (this.secrets.ytApiKey) {
      try {
        const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6&q=${encodeURIComponent(q)}&key=${encodeURIComponent(this.secrets.ytApiKey)}`;
        const res = await net.fetch(apiUrl, { credentials: "omit", signal: signal || AbortSignal.timeout(10000) });
        if (res.ok) {
          const json = await res.json();
          const videos = (json.items || [])
            .filter((x) => x.id?.videoId)
            .map((x) => ({
              id: x.id.videoId,
              title: String(x.snippet?.title || "").slice(0, 140),
              channel: String(x.snippet?.channelTitle || "").slice(0, 80),
              duration: "",
              views: "",
              url: `https://www.youtube.com/watch?v=${x.id.videoId}`,
              thumbnail: x.snippet?.thumbnails?.medium?.url || "",
            }));
          if (videos.length) return { source: "YouTube Data API v3", videos };
        }
      } catch {}
    }

    // 2. Public YouTube search HTML ytInitialData extraction (no API key required)
    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const res = await net.fetch(searchUrl, {
        credentials: "omit",
        headers: { "Accept-Language": "ru,en;q=0.9" },
        signal: signal || AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/s) || html.match(/ytInitialData\s*=\s*(\{.+?\});/s);
      if (!match) return { source: "YouTube Web Search", videos: [], searchUrl };
      const data = JSON.parse(match[1]);
      const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const videos = [];
      for (const sec of sections) {
        const items = sec?.itemSectionRenderer?.contents || [];
        for (const it of items) {
          const v = it.videoRenderer;
          if (!v?.videoId) continue;
          const title = (v.title?.runs || []).map((r) => r.text).join("") || v.title?.simpleText || "";
          const channel = (v.ownerText?.runs || []).map((r) => r.text).join("") || "";
          const duration = v.lengthText?.simpleText || "";
          const views = v.viewCountText?.simpleText || "";
          videos.push({
            id: v.videoId,
            title: String(title).slice(0, 140),
            channel: String(channel).slice(0, 80),
            duration,
            views,
            url: `https://www.youtube.com/watch?v=${v.videoId}`,
            thumbnail: v.thumbnail?.thumbnails?.[0]?.url || "",
          });
          if (videos.length >= 6) break;
        }
        if (videos.length >= 6) break;
      }
      return { source: "YouTube Web Search", videos, searchUrl };
    } catch (e) {
      return { source: "fallback", error: e.message, videos: [], searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` };
    }
  }

  async executeTool(name, args = {}, signal) {
    const p = this.handlers.getPrefs();
    try {
      switch (name) {
        case "list_tabs": {
          const list = this.handlers.listTabs();
          this._logAction(name, args, `${list.length} tabs`);
          return { ok: true, tabs: list };
        }
        case "open_tab": {
          if (!p.aiAllowNav) return { ok: false, error: "Навигация ИИ отключена в настройках" };
          const url = validEndpoint(args.url, false);
          if (!url) return { ok: false, error: "Разрешены только безопасные HTTPS URL" };
          const r = this.handlers.openTab(url, args.active !== false);
          this._logAction(name, { url }, `Открыта вкладка ${url}`);
          return { ok: true, ...r };
        }
        case "navigate": {
          if (!p.aiAllowNav) return { ok: false, error: "Навигация ИИ отключена в настройках" };
          const url = validEndpoint(args.url, false);
          if (!url) return { ok: false, error: "Разрешены только безопасные HTTPS URL" };
          this.handlers.navigate(url);
          this._logAction(name, { url }, `Переход на ${url}`);
          return { ok: true, url };
        }
        case "switch_tab": {
          if (!p.aiAllowNav) return { ok: false, error: "Управление вкладками отключено" };
          const r = this.handlers.switchTab(Number(args.id));
          this._logAction(name, args, r ? `Вкладка #${args.id}` : "Не найдена", !!r);
          return r ? { ok: true } : { ok: false, error: "Вкладка не найдена" };
        }
        case "close_tab": {
          if (!p.aiAllowNav) return { ok: false, error: "Управление вкладками отключено" };
          if (p.aiConfirmRisky !== false) {
            const ok = await this.handlers.confirm(`VOID AI хочет закрыть вкладку #${args.id}. Разрешить?`);
            if (!ok) {
              this._logAction(name, args, "Отклонено пользователем", false);
              return { ok: false, error: "Отклонено пользователем" };
            }
          }
          const r = this.handlers.closeTab(Number(args.id));
          this._logAction(name, args, r ? `Закрыта вкладка #${args.id}` : "Не найдена", !!r);
          return r ? { ok: true } : { ok: false, error: "Вкладка не найдена" };
        }
        case "search_web": {
          if (!p.aiAllowNav) return { ok: false, error: "Поиск ИИ отключён" };
          const url = this.handlers.searchWeb(String(args.query || "").slice(0, 200));
          this._logAction(name, args, `Поиск: ${args.query}`);
          return { ok: true, url };
        }
        case "search_youtube": {
          const yt = await this.searchYouTube(args.query, signal);
          this._logAction(name, args, `${yt.source}: ${yt.videos.length} видео`);
          return { ok: true, ...yt };
        }
        case "open_youtube_video": {
          if (!p.aiAllowNav) return { ok: false, error: "Навигация ИИ отключена" };
          const u = String(args.url || "");
          if (!/^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/i.test(u)) {
            return { ok: false, error: "Допустимы только ссылки на видео YouTube" };
          }
          this.handlers.openTab(u, true);
          this._logAction(name, { url: u, title: args.title }, `Открыто видео: ${args.title || u}`);
          return { ok: true, url: u };
        }
        case "get_page_text": {
          if (!p.aiAllowPageRead) return { ok: false, error: "Чтение страниц для ИИ отключено в настройках" };
          if (p.aiConfirmRisky !== false) {
            const cur = this.handlers.listTabs().find((x) => x.active);
            const ok = await this.handlers.confirm(`Отправить текст текущей страницы «${cur?.title || cur?.url || "страница"}» выбранному ИИ-провайдеру?`);
            if (!ok) {
              this._logAction(name, {}, "Чтение отклонено пользователем", false);
              return { ok: false, error: "Пользователь запретил передачу содержимого страницы" };
            }
          }
          const page = await this.handlers.getPageText();
          if (!page?.text) return { ok: false, error: "На активной вкладке нет доступного текста" };
          this._logAction(name, {}, `Прочитано ${page.text.length} симв. (${page.title || ""})`);
          return { ok: true, title: page.title, url: page.url, text: page.text.slice(0, 12000) };
        }
        default:
          return { ok: false, error: "Неизвестный инструмент: " + name };
      }
    } catch (e) {
      this._logAction(name, args, e.message, false);
      return { ok: false, error: e.message };
    }
  }

  async _callLLM(chatMessages, signal) {
    const p = this.handlers.getPrefs();
    const prov = PROVIDERS[p.aiProvider] || PROVIDERS.openai;
    const model = String(p.aiModel || prov.defaultModel).trim();
    const key = this.secrets.apiKeys[prov.id] || "";
    if (prov.needsKey && !key) {
      throw new Error(`Добавьте API-ключ для ${prov.name} в настройках VOID AI (или выберите Ollama).`);
    }

    if (prov.kind === "anthropic") {
      const sys = chatMessages.find((m) => m.role === "system")?.content || "";
      const msgs = chatMessages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "tool" ? "user" : m.role,
        content: m.role === "tool" ? `Tool ${m.name} result: ${m.content}` : m.content,
      }));
      const res = await net.fetch(prov.url, {
        method: "POST",
        credentials: "omit",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: sys,
          messages: msgs,
          tools: TOOL_SPECS.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || `Anthropic HTTP ${res.status}`);
      const text = (json.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
      const calls = (json.content || []).filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input || {} }));
      return { text, calls };
    }

    if (prov.kind === "gemini") {
      const url = `${prov.url}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const contents = chatMessages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.role === "tool" ? `Tool ${m.name} result: ${m.content}` : String(m.content || "") }],
      }));
      const sys = chatMessages.find((m) => m.role === "system")?.content || "";
      const res = await net.fetch(url, {
        method: "POST",
        credentials: "omit",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
          contents,
          tools: [{ functionDeclarations: TOOL_SPECS }],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || `Gemini HTTP ${res.status}`);
      const parts = json.candidates?.[0]?.content?.parts || [];
      const text = parts.filter((x) => x.text).map((x) => x.text).join("\n");
      const calls = parts.filter((x) => x.functionCall).map((x, idx) => ({
        id: "gem_" + idx,
        name: x.functionCall.name,
        args: x.functionCall.args || {},
      }));
      return { text, calls };
    }

    // OpenAI-compatible
    const url = prov.id === "custom" ? validEndpoint(p.aiEndpoint, true) : prov.url;
    if (!url) throw new Error("Укажите корректный HTTPS endpoint для Custom-провайдера.");
    const headers = { "Content-Type": "application/json" };
    if (key) headers.Authorization = `Bearer ${key}`;
    const body = {
      model,
      messages: chatMessages.map((m) => {
        if (m.role === "tool") return { role: "tool", tool_call_id: m.tool_call_id, name: m.name, content: m.content };
        if (m.tool_calls) return { role: "assistant", content: m.content || null, tool_calls: m.tool_calls };
        return { role: m.role, content: m.content };
      }),
      tools: TOOL_SPECS.map((t) => ({ type: "function", function: t })),
    };
    const res = await net.fetch(url, { method: "POST", credentials: "omit", signal, headers, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error?.message || `LLM HTTP ${res.status}`);
    const msg = json.choices?.[0]?.message || {};
    const calls = (msg.tool_calls || []).map((tc) => {
      let args = {};
      try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}
      return { id: tc.id || "call_" + Date.now(), name: tc.function?.name, args };
    });
    return { text: msg.content || "", calls, rawToolCalls: msg.tool_calls };
  }

  async testConnection() {
    const p = this.handlers.getPrefs();
    const prov = PROVIDERS[p.aiProvider] || PROVIDERS.openai;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await this._callLLM([{ role: "user", content: "Reply with exactly: OK" }], ctrl.signal);
      return { ok: true, reply: (r.text || "OK").slice(0, 80), provider: prov.name, model: p.aiModel || prov.defaultModel };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    } finally {
      clearTimeout(timer);
    }
  }

  // Built-in deterministic browser actions that work even without an LLM API key!
  async _tryLocalIntent(prompt, signal) {
    const txt = prompt.trim();
    const low = txt.toLowerCase();
    // Example 1: «Найди видео на YouTube об функциях в JavaScript» / «find youtube video ...»
    const ytMatch = txt.match(/(?:youtube|ютуб|видео).{0,24}?(?:о|об|про|по|about|for)?\s+(.+)$/i);
    if (/(youtube|ютуб)/i.test(txt) && /(найди|поищи|открой|включи|find|search|open|play)/i.test(low) && ytMatch) {
      const q = ytMatch[1].replace(/[«»"'.?!]+$/g, "").trim();
      if (q.length >= 2) {
        const yt = await this.executeTool("search_youtube", { query: q }, signal);
        const videos = yt.videos || [];
        if (videos.length) {
          const top = videos[0];
          await this.executeTool("open_youtube_video", { url: top.url, title: top.title }, signal);
          return {
            handled: true,
            reply: `Найдено через ${yt.source} (${videos.length} видео) и открыто в новой вкладке:\n**${top.title}**${top.channel ? " — " + top.channel : ""}${top.duration ? " (" + top.duration + ")" : ""}\n${top.url}`,
            videos,
          };
        }
        const sUrl = yt.searchUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
        await this.executeTool("open_tab", { url: sUrl, active: true }, signal);
        return { handled: true, reply: `Открыл поиск на YouTube по запросу «${q}».`, videos: [] };
      }
    }
    // Example 2: «Открой GitHub и найди документацию Electron»
    if (/github/i.test(low) && /(electron|документ|docs|найди|find)/i.test(low)) {
      const url = /electron/i.test(low)
        ? "https://www.electronjs.org/docs/latest"
        : "https://github.com/search?q=" + encodeURIComponent(txt);
      await this.executeTool("open_tab", { url, active: true }, signal);
      return { handled: true, reply: `Открыл в новой вкладке: ${url}` };
    }
    // Direct URL open
    const urlMatch = txt.match(/https?:\/\/[^\s<>"]+/i);
    if (urlMatch && /(открой|перейди|open|go)/i.test(low)) {
      const r = await this.executeTool("open_tab", { url: urlMatch[0], active: true }, signal);
      return { handled: true, reply: r.ok ? `Открыл в новой вкладке: ${urlMatch[0]}` : r.error };
    }
    return { handled: false };
  }

  async send(prompt) {
    const p = this.handlers.getPrefs();
    if (p.aiEnabled === false) return { ok: false, error: "VOID AI отключён в настройках." };
    const cleanPrompt = String(prompt || "").trim().slice(0, 4000);
    if (!cleanPrompt) return { ok: false, error: "Введите запрос." };

    this.stop();
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.running = true;

    const actions = [];
    let videos = [];
    this.messages.push({ role: "user", content: cleanPrompt, ts: Date.now() });

    const onLogPrev = this.handlers.onLog;
    this.handlers.onLog = (entry) => { actions.push(entry); onLogPrev?.(entry); };

    try {
      const prov = PROVIDERS[p.aiProvider] || PROVIDERS.openai;
      const hasKey = !prov.needsKey || Boolean(this.secrets.apiKeys[prov.id]);

      // If no API key yet, try real local browser intents (YouTube search + open, GitHub/Electron docs, URLs)
      if (!hasKey) {
        const local = await this._tryLocalIntent(cleanPrompt, signal);
        if (local.handled) {
          videos = local.videos || [];
          const replyMsg = { role: "assistant", content: local.reply, actions, videos, ts: Date.now() };
          this.messages.push(replyMsg);
          this._saveHistory();
          return { ok: true, message: replyMsg, status: this.getStatus() };
        }
        throw new Error(`Добавьте API-ключ для ${prov.name} в настройках VOID AI (или выберите локальную Ollama). Прямые команды вроде «Найди видео на YouTube о функциях в JavaScript» работают и без ключа.`);
      }

      const systemPrompt =
        "You are VOID AI, the built-in browser assistant inside VOID Browser. " +
        "Respond concisely in the user's language (Russian if asked in Russian). " +
        "Use the provided browser tools to actually perform actions (open tabs, search YouTube, pick the best video, open it, read/explain/translate/summarize the active page). " +
        "Never pretend you performed an action without calling its tool. Never request passwords or sensitive secrets.";

      const conv = [
        { role: "system", content: systemPrompt },
        ...this.messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      ];

      let finalText = "";
      for (let turn = 0; turn < 6; turn++) {
        if (signal.aborted) throw new Error("Задача остановлена пользователем");
        const res = await this._callLLM(conv, signal);
        if (!res.calls?.length) {
          finalText = res.text || "";
          break;
        }
        if (res.rawToolCalls) {
          conv.push({ role: "assistant", content: res.text || "", tool_calls: res.rawToolCalls });
        } else {
          conv.push({ role: "assistant", content: res.text || "[tool call]" });
        }
        for (const call of res.calls) {
          const toolRes = await this.executeTool(call.name, call.args, signal);
          if (call.name === "search_youtube" && Array.isArray(toolRes.videos)) videos = toolRes.videos;
          conv.push({
            role: "tool",
            tool_call_id: call.id,
            name: call.name,
            content: JSON.stringify(toolRes).slice(0, 14000),
          });
        }
      }

      const replyMsg = { role: "assistant", content: finalText || "Готово.", actions, videos, ts: Date.now() };
      this.messages.push(replyMsg);
      this._saveHistory();
      return { ok: true, message: replyMsg, status: this.getStatus() };
    } catch (e) {
      const errText = signal.aborted ? "Выполнение остановлено." : (e.message || String(e));
      const errMsg = { role: "assistant", content: errText, error: !signal.aborted, actions, ts: Date.now() };
      this.messages.push(errMsg);
      this._saveHistory();
      return { ok: false, error: errText, message: errMsg, status: this.getStatus() };
    } finally {
      this.handlers.onLog = onLogPrev;
      this.running = false;
      this.controller = null;
    }
  }
}

module.exports = { VoidAI, PROVIDERS };
