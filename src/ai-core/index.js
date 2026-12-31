/* P · A · E · S AI Core — Universal Modular AI Provider Platform.
 * Architecture:
 *   AI Core
 *   ├── Provider Manager (this module + catalog.js)
 *   ├── Model Manager (model-manager.js)
 *   ├── API Adapters (adapters/{openai,anthropic,gemini,cohere}.js)
 *   ├── Local AI Manager (local-manager.js)
 *   ├── Request Router (request-router.js)
 *   ├── Fallback Manager (fallback-manager.js)
 *   ├── Key Storage (key-storage.js)
 *   ├── Connection Tester (connection-tester.js)
 *   ├── Usage Tracker (usage-tracker.js)
 *   └── Error Handler (error-handler.js) */
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { PROVIDER_CATALOG, CATALOG_MAP, API_FORMATS, AUTH_TYPES, AI_TASKS, isLocalUrl, validateProviderUrl } = require("./catalog");
const { STATUS, AiCoreError, redactSecrets, classifyNetworkError } = require("./error-handler");
const { KeyStorage } = require("./key-storage");
const { UsageTracker } = require("./usage-tracker");
const { getAdapter } = require("./adapters");
const { LocalAIManager } = require("./local-manager");
const { ModelManager } = require("./model-manager");
const { testProviderConnection } = require("./connection-tester");
const { RequestRouter } = require("./request-router");
const { FallbackManager } = require("./fallback-manager");

const TOOL_SPECS = [
  {
    name: "get_form_fields",
    description: "Read labels of editable fields on the current page. Does not read their values.",
    parameters: { type:"object", properties:{} },
  },
  {
    name: "fill_form",
    description: "Propose text for visible form fields by index. Requires user confirmation. Never submits.",
    parameters: {type:"object",properties:{fields:{type:"array",items:{type:"object",
      properties:{index:{type:"number"},value:{type:"string"}},required:["index","value"]}}},required:["fields"]},
  },
  {
    name: "list_tabs",
    description: "List currently open browser tabs (id, title, url, active).",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "new_tab",
    description: "Create and select a blank browser tab.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "go_back",
    description: "Navigate the active tab back one page.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "go_forward",
    description: "Navigate the active tab forward one page.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "open_tab",
    description: "Open a new browser tab with an http/https URL.",
    parameters: {
      type: "object",
      properties: { url: { type: "string" }, active: { type: "boolean" } },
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
    description: "Open web search results for a query in a new tab.",
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    name: "search_youtube",
    description: "Search YouTube videos by query and return top results (title, channel, duration, views, url).",
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    name: "open_youtube_video",
    description: "Open a chosen YouTube video URL (https://www.youtube.com/watch?v=...) in a new tab.",
    parameters: {
      type: "object",
      properties: { url: { type: "string" }, title: { type: "string" } },
      required: ["url"],
    },
  },
  {
    name: "get_page_text",
    description: "Read the cleaned main article text and title of the active tab.",
    parameters: { type: "object", properties: {} },
  },
];

function defaultFetch() {
  try {
    const { net } = require("electron");
    if (net && typeof net.fetch === "function") return net.fetch.bind(net);
  } catch {}
  return globalThis.fetch.bind(globalThis);
}

class VoidAICore {
  constructor(userDataDir, handlers = {}) {
    this.userDataDir = userDataDir;
    this.handlers = handlers; // { getPrefs, listTabs, openTab, navigate, switchTab, closeTab, searchWeb, getPageText, confirm, onLog, onStream, fetchFn }
    const transport = handlers.fetchFn || defaultFetch();
    this.fetchFn = (url, opts = {}) => {
      const target = new URL(url);
      if (this.config.localOnly && typeof opts.body === "string" && /"model"\s*:\s*"[^"]*[:-]cloud\b/i.test(opts.body))
        throw new Error("LOCAL ONLY");
      if (this.config.localOnly && !["127.0.0.1","localhost","[::1]"].includes(target.hostname))
        throw new Error("LOCAL ONLY");
      if (Object.values(opts.headers || {}).some(v => /sk-or-v1/i.test(String(v))) &&
          (target.origin !== "https://openrouter.ai" || !target.pathname.startsWith("/api/v1/")))
        throw new Error("Ключ OpenRouter подходит только для OpenRouter.");
      return transport(url, { ...opts, redirect: "error" });
    };
    this.configFile = path.join(userDataDir, "ai-providers.json");
    this.historyFile = path.join(userDataDir, "ai-history.json");

    this.keys = new KeyStorage(userDataDir);
    this.usage = new UsageTracker(userDataDir);
    this.local = new LocalAIManager(this.fetchFn);
    this.models = new ModelManager();
    this.router = new RequestRouter();
    this.fallback = new FallbackManager();

    this.config = {
      providers: [],
      manualModels: [],
      router: {
        mode: "manual",
        primaryProviderId: "openai",
        primaryModel: "gpt-4o-mini",
        taskRoutes: {},
        fallbackChain: [],
        allowAutoFallback: true,
        confirmCrossProviderFallback: true,
      },
      localOnly: false,
      streaming: true,
      chatSelection: null,
    };
    this.statusMap = new Map(); // providerId -> { status, error, latencyMs, checkedAt }
    this.messages = [];
    this.actionLog = [];
    this.controller = null;
    this.running = false;

    this._loadConfig();
    this._migrateLegacy();
    this._loadHistory();
  }

  _loadConfig() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.configFile, "utf8"));
      if (raw && typeof raw === "object") {
        if (Array.isArray(raw.providers)) this.config.providers = raw.providers;
        if (Array.isArray(raw.manualModels)) this.config.manualModels = raw.manualModels;
        if (raw.router && typeof raw.router === "object") {
          this.config.router = { ...this.config.router, ...raw.router };
        }
        if (typeof raw.localOnly === "boolean") this.config.localOnly = raw.localOnly;
        if (typeof raw.streaming === "boolean") this.config.streaming = raw.streaming;
        if (typeof raw.chatSelection?.providerId === "string" && typeof raw.chatSelection?.model === "string") {
          this.config.chatSelection = { providerId: raw.chatSelection.providerId, model: raw.chatSelection.model };
        }
      }
    } catch {}
  }

  _saveConfig() {
    try {
      fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
      fs.writeFileSync(this.configFile, JSON.stringify(this.config, null, 2));
    } catch {}
  }

  _migrateLegacy() {
    let changed = false;
    const p = this.handlers.getPrefs?.() || {};

    // Ensure any legacy key stored in ai-secrets.bin appears as a connected provider config
    const legacyIds = Object.keys(this.keys.data.apiKeys || {});
    const seedIds = [...new Set(["openai", ...(p.aiProvider && CATALOG_MAP[p.aiProvider] ? [p.aiProvider] : []), ...legacyIds])];

    for (const id of seedIds) {
      if (this.config.providers.some((x) => x.id === id)) continue;
      const tpl = CATALOG_MAP[id];
      if (!tpl) continue;
      this.config.providers.push(this._fromTemplate(tpl, id === p.aiProvider && p.aiModel ? { defaultModel: p.aiModel } : {}));
      changed = true;
    }

    if (p.aiProvider === "custom" && p.aiEndpoint && !this.config.providers.some((x) => x.id === "custom-legacy")) {
      const cleanUrl = validateProviderUrl(p.aiEndpoint, true);
      if (cleanUrl) {
        this.config.providers.push({
          id: "custom-legacy",
          templateId: "custom",
          name: "Custom Provider (Migrated)",
          short: "CU",
          color: "#8aa4ff",
          type: isLocalUrl(cleanUrl) ? "local" : "cloud",
          apiFormat: "openai",
          authType: isLocalUrl(cleanUrl) ? "none" : "bearer",
          baseUrl: cleanUrl.replace(/\/chat\/completions\/?$/i, ""),
          endpoint: "/chat/completions",
          modelsEndpoint: "/models",
          defaultModel: p.aiModel || "gpt-4o-mini",
          needsKey: !isLocalUrl(cleanUrl),
          enabled: true,
          extraHeaders: {},
          params: {},
          timeoutMs: 45000,
          contextLength: null,
        });
        changed = true;
      }
    }

    // Migrate old router default if unset
    if (!this.config.router.primaryProviderId || !this.config.providers.some((x) => x.id === this.config.router.primaryProviderId)) {
      const first = this.config.providers.find((x) => x.id === p.aiProvider) || this.config.providers[0];
      if (first) {
        this.config.router.primaryProviderId = first.id;
        this.config.router.primaryModel = (first.id === p.aiProvider && p.aiModel) ? p.aiModel : first.defaultModel;
        changed = true;
      }
    }

    if (changed) this._saveConfig();
  }

  _fromTemplate(tpl, overrides = {}) {
    return {
      id: overrides.id || tpl.id,
      templateId: tpl.id,
      name: overrides.name || tpl.name,
      short: tpl.short || "AI",
      color: tpl.color || "#8aa4ff",
      type: overrides.type || tpl.type,
      localKind: tpl.localKind || "",
      apiFormat: overrides.apiFormat || tpl.apiFormat || "openai",
      authType: overrides.authType || tpl.authType || (tpl.type === "local" ? "none" : "bearer"),
      host: overrides.host || tpl.host || "",
      port: Number(overrides.port ?? tpl.port ?? 0) || 0,
      baseUrl: overrides.baseUrl || tpl.baseUrl,
      endpoint: overrides.endpoint || tpl.endpoint || "/chat/completions",
      modelsEndpoint: overrides.modelsEndpoint ?? tpl.modelsEndpoint ?? "/models",
      defaultModel: overrides.defaultModel ?? tpl.defaultModel ?? "",
      needsKey: typeof overrides.needsKey === "boolean" ? overrides.needsKey : tpl.needsKey !== false,
      customAuthHeader: overrides.customAuthHeader || "",
      customAuthPrefix: overrides.customAuthPrefix || "",
      enabled: overrides.enabled !== false,
      extraHeaders: { ...(tpl.extraHeaders || {}), ...(overrides.extraHeaders || {}) },
      params: { ...(overrides.params || {}) },
      timeoutMs: Number(overrides.timeoutMs) || 45000,
      contextLength: Number(overrides.contextLength) > 0 ? Number(overrides.contextLength) : null,
    };
  }

  _loadHistory() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.historyFile, "utf8"));
      if (Array.isArray(raw?.messages)) this.messages = raw.messages.slice(-80);
      if (Array.isArray(raw?.actionLog)) this.actionLog = raw.actionLog.slice(-120);
    } catch {}
  }

  _saveHistory() {
    try {
      fs.writeFileSync(this.historyFile, JSON.stringify({
        messages: this.messages.slice(-80),
        actionLog: this.actionLog.slice(-120),
      }));
    } catch {}
  }

  getProvider(id) {
    return this.config.providers.find((x) => x.id === id) || null;
  }

  // --- Provider Manager CRUD ---
  saveProvider(input = {}) {
    const isNew = !input.id || !this.config.providers.some((x) => x.id === input.id);
    const tpl = CATALOG_MAP[input.templateId || input.id];
    const type = input.type === "local" ? "local" : (input.type === "cloud" ? "cloud" : (tpl?.type || "cloud"));

    let baseUrl = String(input.baseUrl || tpl?.baseUrl || "").trim();
    if (!baseUrl && type === "local" && input.host) {
      const host = String(input.host).trim();
      const port = Number(input.port) || 11434;
      baseUrl = `http://${host}:${port}/v1`;
    }
    const safeBase = validateProviderUrl(baseUrl, true);
    if (!safeBase) {
      return { ok: false, status: STATUS.INVALID_ENDPOINT, error: "Некорректный Base URL (используйте HTTPS или локальный HTTP)." };
    }
    if (type === "local" && !isLocalUrl(safeBase)) {
      return { ok: false, status: STATUS.INVALID_ENDPOINT, error: "Локальный провайдер должен указывать на localhost / 127.0.0.1 / .local." };
    }

    const id = isNew
      ? (input.id && !this.config.providers.some((x) => x.id === input.id)
          ? String(input.id).replace(/[^a-z0-9_-]/gi, "").slice(0, 40)
          : `${tpl?.id || "custom"}-${randomUUID().slice(0, 6)}`)
      : input.id;

    const apiFormat = ["openai", "anthropic", "gemini", "cohere"].includes(input.apiFormat)
      ? input.apiFormat
      : (tpl?.apiFormat || "openai");
    const authType = ["bearer", "x-api-key", "x-goog-api-key", "custom-header", "none"].includes(input.authType)
      ? input.authType
      : (type === "local" ? "none" : (tpl?.authType || "bearer"));

    const cleanParams = {};
    if (Number.isFinite(Number(input.temperature)) && String(input.temperature) !== "") {
      cleanParams.temperature = Math.max(0, Math.min(2, Number(input.temperature)));
    }
    if (Number.isFinite(Number(input.maxTokens)) && Number(input.maxTokens) > 0) {
      cleanParams.maxTokens = Math.min(32768, Math.round(Number(input.maxTokens)));
    }
    if (Number.isFinite(Number(input.topP)) && String(input.topP) !== "") {
      cleanParams.topP = Math.max(0, Math.min(1, Number(input.topP)));
    }

    // Separate non-secret headers vs potentially sensitive headers (Authorization / x-*key* go to KeyStorage!)
    const publicHeaders = {};
    const secretHeaders = {};
    if (input.extraHeaders && typeof input.extraHeaders === "object") {
      for (const [k, v] of Object.entries(input.extraHeaders)) {
        const hk = String(k || "").trim().replace(/[\r\n:]/g, "");
        const hv = String(v || "").trim();
        if (!hk || !hv) continue;
        if (/auth|key|token|secret/i.test(hk)) secretHeaders[hk] = hv;
        else publicHeaders[hk] = hv;
      }
    }

    const name = String(input.name || tpl?.name || "Custom Provider").trim().slice(0, 60);
    const short = tpl?.short || name.replace(/[^A-Za-zА-Яа-я0-9]/g, "").slice(0, 2).toUpperCase() || "AI";
    const entry = {
      id,
      templateId: tpl?.id || input.templateId || "custom",
      name,
      short,
      color: /^#[0-9a-f]{6}$/i.test(input.color || "") ? input.color : (tpl?.color || "#8aa4ff"),
      type,
      localKind: input.localKind || tpl?.localKind || (type === "local" ? "openai-local" : ""),
      apiFormat,
      authType,
      host: String(input.host || tpl?.host || "").slice(0, 120),
      port: Number(input.port ?? tpl?.port ?? 0) || 0,
      baseUrl: safeBase,
      endpoint: String(input.endpoint || tpl?.endpoint || (apiFormat === "anthropic" ? "/messages" : apiFormat === "cohere" ? "/v2/chat" : "/chat/completions")).slice(0, 180),
      modelsEndpoint: String(input.modelsEndpoint ?? tpl?.modelsEndpoint ?? (apiFormat === "cohere" ? "/v1/models" : "/models")).slice(0, 180),
      defaultModel: String(input.defaultModel ?? input.model ?? tpl?.defaultModel ?? "").trim().slice(0, 140),
      needsKey: type === "local" ? authType !== "none" : (typeof input.needsKey === "boolean" ? input.needsKey : authType !== "none"),
      customAuthHeader: String(input.customAuthHeader || "").trim().replace(/[\r\n:]/g, "").slice(0, 60),
      customAuthPrefix: String(input.customAuthPrefix || "").slice(0, 24),
      enabled: input.enabled !== false,
      extraHeaders: publicHeaders,
      params: cleanParams,
      timeoutMs: Math.max(3000, Math.min(180000, Number(input.timeoutMs) || 45000)),
      contextLength: Number(input.contextLength) > 0 ? Math.round(Number(input.contextLength)) : null,
    };

    if (/^sk-or-v1/i.test(String(input.apiKey || "").trim()) && (entry.templateId !== "openrouter" || safeBase !== CATALOG_MAP.openrouter.baseUrl))
      return {ok:false, status: STATUS.AUTH_FAILED, error:"Выбери OpenRouter для этого ключа."};
    this.statusMap.delete(id);
    const idx = this.config.providers.findIndex((x) => x.id === id);
    if (idx >= 0) this.config.providers[idx] = entry;
    else this.config.providers.push(entry);

    if (typeof input.apiKey === "string" && input.apiKey.trim()) {
      this.keys.setKey(id, input.apiKey.trim());
    } else if (input.clearKey) {
      this.keys.setKey(id, "");
    }
    if (Object.keys(secretHeaders).length || input.clearSecretHeaders) {
      this.keys.setHeaderSecrets(id, secretHeaders);
    }

    if (!this.config.router.primaryProviderId) {
      this.config.router.primaryProviderId = id;
      this.config.router.primaryModel = entry.defaultModel;
    }

    this._saveConfig();
    return { ok: true, provider: this._publicProvider(entry), status: this.getStatus() };
  }

  removeProvider(id) {
    this.config.providers = this.config.providers.filter((x) => x.id !== id);
    this.config.manualModels = this.config.manualModels.filter((m) => m.providerId !== id);
    this.models.removeProvider(id);
    this.statusMap.delete(id);
    this.keys.deleteProviderSecrets(id);
    if (this.config.chatSelection?.providerId === id) this.config.chatSelection = null;
    if (this.config.router.primaryProviderId === id) {
      const next = this.config.providers[0];
      this.config.router.primaryProviderId = next?.id || "";
      this.config.router.primaryModel = next?.defaultModel || "";
    }
    this.config.router.fallbackChain = (this.config.router.fallbackChain || []).filter((x) => x.providerId !== id);
    for (const [task, route] of Object.entries(this.config.router.taskRoutes || {})) {
      if (route?.providerId === id) delete this.config.router.taskRoutes[task];
    }
    this._saveConfig();
    return { ok: true, status: this.getStatus() };
  }

  toggleProvider(id, enabled) {
    const p = this.getProvider(id);
    if (!p) return { ok: false };
    p.enabled = typeof enabled === "boolean" ? enabled : !p.enabled;
    this._saveConfig();
    return { ok: true, status: this.getStatus() };
  }

  setKey(providerId, key) {
    if (!providerId) return { ok: false };
    if (/^sk-or-v1/i.test(String(key).trim()) && (this.getProvider(providerId) || CATALOG_MAP[providerId])?.baseUrl !== CATALOG_MAP.openrouter.baseUrl)
      return {ok:false, error:"Выбери OpenRouter для этого ключа."};
    this.statusMap.delete(providerId);
    this.keys.setKey(providerId, key);
    if (!this.config.providers.some((x) => x.id === providerId) && CATALOG_MAP[providerId]) {
      this.config.providers.push(this._fromTemplate(CATALOG_MAP[providerId]));
      this._saveConfig();
    }
    return { ok: true, hasKey: this.keys.hasKey(providerId), maskedKey: this.keys.getMaskedKey(providerId), encrypted: this.keys.canEncrypt() };
  }

  setYtKey(key) {
    this.keys.setYtKey(key);
    return { ok: true, hasYtKey: Boolean(this.keys.getYtKey()), maskedYtKey: this.keys.getMaskedYtKey(), encrypted: this.keys.canEncrypt() };
  }

  addManualModel(input = {}) {
    const providerId = String(input.providerId || "").trim();
    const id = String(input.id || "").trim().slice(0, 160);
    if (!providerId || !id || !this.getProvider(providerId)) {
      return { ok: false, error: "Выберите провайдера и укажите ID модели." };
    }
    this.config.manualModels = this.config.manualModels.filter((m) => !(m.providerId === providerId && m.id === id));
    this.config.manualModels.push({
      providerId,
      id,
      name: String(input.name || id).trim().slice(0, 160),
      contextWindow: Number(input.contextWindow) > 0 ? Math.round(Number(input.contextWindow)) : null,
      supportsVision: typeof input.supportsVision === "boolean" ? input.supportsVision : null,
      supportsTools: typeof input.supportsTools === "boolean" ? input.supportsTools : null,
    });
    this._saveConfig();
    return { ok: true, status: this.getStatus() };
  }

  removeManualModel(providerId, id) {
    this.config.manualModels = this.config.manualModels.filter((m) => !(m.providerId === providerId && m.id === id));
    this._saveConfig();
    return { ok: true, status: this.getStatus() };
  }

  useForChat(id,model) {
    const entry=this.getProvider(id);
    if (!entry?.enabled || (this.config.localOnly && !this.local.isLocalProvider(entry))) return false;
    if(model && !this.models.listAll(this.config.providers,this.config.manualModels).some(m=>m.providerId===id && m.id===model))return false;
    this.config.chatSelection = { providerId: id, model: model || entry.defaultModel };
    this._saveConfig();
    return true;
  }

  chatRoute() {
    const selection = this.config.chatSelection;
    const selected = this.getProvider(selection?.providerId);
    return selected?.enabled && (!this.config.localOnly || this.local.isLocalProvider(selected))
      ? { mode: "manual", primaryProviderId: selected.id, primaryModel: selection.model || selected.defaultModel }
      : this.config.router;
  }

  updateSettings(patch = {}) {
    if (patch.localOnly && !this.config.localOnly) this.stop();
    if (patch.router) this.config.chatSelection = null;
    if (typeof patch.localOnly === "boolean") this.config.localOnly = patch.localOnly;
    if (typeof patch.streaming === "boolean") this.config.streaming = patch.streaming;
    if (patch.router && typeof patch.router === "object") {
      const r = patch.router;
      if (["manual", "auto", "task"].includes(r.mode)) this.config.router.mode = r.mode;
      if (typeof r.primaryProviderId === "string") this.config.router.primaryProviderId = r.primaryProviderId;
      if (typeof r.primaryModel === "string") this.config.router.primaryModel = r.primaryModel.slice(0, 160);
      if (typeof r.allowAutoFallback === "boolean") this.config.router.allowAutoFallback = r.allowAutoFallback;
      if (typeof r.confirmCrossProviderFallback === "boolean") this.config.router.confirmCrossProviderFallback = r.confirmCrossProviderFallback;
      if (r.taskRoutes && typeof r.taskRoutes === "object") this.config.router.taskRoutes = r.taskRoutes;
      if (Array.isArray(r.fallbackChain)) {
        this.config.router.fallbackChain = r.fallbackChain
          .filter((x) => x && typeof x.providerId === "string")
          .slice(0, 8)
          .map((x) => ({ providerId: x.providerId, model: String(x.model || "").slice(0, 160) }));
      }
    }
    this._saveConfig();
    return { ok: true, status: this.getStatus() };
  }

  async connectHub({id,templateId,model,apiKey} = {}) {
    if (!Object.hasOwn(CATALOG_MAP,templateId) || !/^[a-z0-9_-]{1,40}$/i.test(id || "")) return {ok:false,status:STATUS.INVALID_ENDPOINT};
    const tpl = CATALOG_MAP[templateId];
    if (!tpl || !tpl.baseUrl || !model || typeof model !== "string") return {ok:false,status:STATUS.MODEL_UNAVAILABLE};
    if (this.config.localOnly && tpl.type !== "local") return {ok:false,status:STATUS.BLOCKED_LOCAL_ONLY};
    if (tpl.type === "local" && /(?:^|[:-])cloud(?:$|[-:])/i.test(model)) return {ok:false,status:STATUS.MODEL_UNAVAILABLE};
    const current = this.getProvider(id);
    if (current && (current.templateId !== tpl.id || current.baseUrl !== tpl.baseUrl))
      return {ok:false,status:STATUS.INVALID_ENDPOINT};
    const key = String(apiKey || "").trim() || (current ? this.keys.getKey(id) : "");
    if (/^sk-or-v1/i.test(key) && templateId !== "openrouter") return {ok:false,status:STATUS.AUTH_FAILED};
    const provider = this._fromTemplate(tpl,{defaultModel:model});
    const result = await testProviderConnection({provider,model,key,secretHeaders:{},fetchFn:this.fetchFn,secrets:[key]});
    if (!result.ok || (this.config.localOnly && tpl.type !== "local")) return {ok:false,status:result.ok ? STATUS.BLOCKED_LOCAL_ONLY : result.status};
    const saved = this.saveProvider({...current,...current?.params,id,templateId,defaultModel:model,apiKey:key,
      enabled:true,endpoint:tpl.endpoint,modelsEndpoint:tpl.modelsEndpoint,apiFormat:tpl.apiFormat,authType:tpl.authType});
    if (!saved.ok) return saved;
    this.statusMap.set(saved.provider.id,{status:STATUS.CONNECTED,checkedAt:new Date().toISOString()});
    if (this.config.router.primaryProviderId === saved.provider.id) this.updateSettings({router:{primaryModel:model}});
    return {ok:true,id:saved.provider.id};
  }

  async refreshModels(providerId) {
    const provider = this.getProvider(providerId);
    if (!provider) return { ok: false, error: "Провайдер не найден." };
    if (this.config.localOnly && !this.local.isLocalProvider(provider)) {
      return { ok: false, status: STATUS.BLOCKED_LOCAL_ONLY, error: "Режим Local Only блокирует облачные запросы." };
    }
    try {
      const res = await this.models.refreshProvider(
        provider,
        this.keys.getKey(provider.id),
        this.keys.getHeaderSecrets(provider.id),
        this.fetchFn,
        undefined,
        this.keys.allSecretValues()
      );
      return { ...res, status: this.getStatus() };
    } catch (err) {
      const norm = classifyNetworkError(err, provider.id, this.keys.allSecretValues());
      this.statusMap.set(provider.id, { status: norm.status, error: norm.message, checkedAt: new Date().toISOString() });
      return { ok: false, status: norm.status, error: norm.message, models: [], coreStatus: this.getStatus() };
    }
  }

  async testConnection(providerId, modelOverride) {
    const id = providerId || this.config.router.primaryProviderId || this.config.providers[0]?.id;
    const provider = this.getProvider(id);
    if (!provider) return { ok: false, status: STATUS.INVALID_ENDPOINT, error: "Провайдер не найден." };
    if (this.config.localOnly && !this.local.isLocalProvider(provider)) {
      const r = { ok: false, status: STATUS.BLOCKED_LOCAL_ONLY, error: "Режим Local Only запрещает обращение к облачным API." };
      this.statusMap.set(id, { ...r, checkedAt: new Date().toISOString() });
      return r;
    }
    const res = await testProviderConnection({
      provider,
      model: modelOverride || provider.defaultModel,
      key: this.keys.getKey(id),
      secretHeaders: this.keys.getHeaderSecrets(id),
      fetchFn: this.fetchFn,
      secrets: this.keys.allSecretValues(),
    });
    this.statusMap.set(id, { status: res.status, error: res.error || "", latencyMs: res.latencyMs, checkedAt: new Date().toISOString() });
    this.usage.record(id, modelOverride || provider.defaultModel, { ok: res.ok, latencyMs: res.latencyMs, status: res.status });
    return { ...res, coreStatus: this.getStatus() };
  }

  async scanLocalServers() {
    return this.local.scanDefaults();
  }

  _publicProvider(entry) {
    const st = this.statusMap.get(entry.id) || { status: STATUS.UNTESTED, error: "", latencyMs: null };
    return {
      ...entry,
      hasKey: this.keys.hasKey(entry.id),
      maskedKey: this.keys.getMaskedKey(entry.id),
      secretHeaderNames: Object.keys(this.keys.getHeaderSecrets(entry.id)),
      modelCount: this.models.countForProvider(entry.id, entry, this.config.manualModels),
      status: st.status,
      statusError: st.error || "",
      latencyMs: st.latencyMs ?? null,
    };
  }

  getStatus() {
    const prefs = this.handlers.getPrefs?.() || {};
    const primary = this.getProvider(this.config.router.primaryProviderId) || this.config.providers[0] || null;
    const allModels = this.models.listAll(this.config.providers, this.config.manualModels);
    return {
      enabled: prefs.aiEnabled !== false,
      chatProvider: this.chatRoute().primaryProviderId,
      chatModel: this.chatRoute().primaryModel,
      running: this.running,
      encrypted: this.keys.canEncrypt(),
      localOnly: this.config.localOnly,
      streaming: this.config.streaming,
      provider: primary?.id || "",
      model: this.config.router.primaryModel || primary?.defaultModel || "",
      hasKey: primary ? this.keys.hasKey(primary.id) : false,
      maskedKey: primary ? this.keys.getMaskedKey(primary.id) : "",
      hasYtKey: Boolean(this.keys.getYtKey()),
      maskedYtKey: this.keys.getMaskedYtKey(),
      providers: this.config.providers.map((p) => this._publicProvider(p)),
      catalog: PROVIDER_CATALOG,
      apiFormats: API_FORMATS,
      authTypes: AUTH_TYPES,
      tasks: AI_TASKS,
      models: allModels,
      router: this.config.router,
      usage: this.usage.summary(),
      messages: this.messages.slice(-50),
      actionLog: this.actionLog.slice(-40),
    };
  }

  clearHistory() {
    this.messages = [];
    this.actionLog = [];
    this._saveHistory();
    return { ok: true, status: this.getStatus() };
  }

  resetUsage() {
    this.usage.reset();
    return { ok: true, status: this.getStatus() };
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
    const summary = redactSecrets(typeof result === "string" ? result : JSON.stringify(result), this.keys.allSecretValues()).slice(0, 180);
    const entry = {
      time: new Date().toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      tool,
      args,
      ok,
      summary,
    };
    this.actionLog.push(entry);
    if (this.actionLog.length > 120) this.actionLog.shift();
    this.handlers.onLog?.(entry);
  }

  // --- YouTube Search (Data API v3 when key is set, else public ytInitialData HTML search) ---
  async searchYouTube(query, signal) {
    const q = String(query || "").trim().slice(0, 160);
    if (!q) return { source: "none", videos: [] };
    if (this.config.localOnly) {
      return { source: "Local Only", error: "Поиск в YouTube отключён в режиме Local Only.", videos: [] };
    }
    const ytKey = this.keys.getYtKey();
    if (ytKey) {
      try {
        // Send YouTube Data API key via X-Goog-Api-Key header (never in URL!)
        const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6&q=${encodeURIComponent(q)}`;
        const res = await this.fetchFn(apiUrl, {
          credentials: "omit",
          headers: { "X-Goog-Api-Key": ytKey },
          signal: signal || AbortSignal.timeout(10000),
        });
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

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const res = await this.fetchFn(searchUrl, {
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
          videos.push({
            id: v.videoId,
            title: String(title).slice(0, 140),
            channel: String(channel).slice(0, 80),
            duration: v.lengthText?.simpleText || "",
            views: v.viewCountText?.simpleText || "",
            url: `https://www.youtube.com/watch?v=${v.videoId}`,
            thumbnail: v.thumbnail?.thumbnails?.[0]?.url || "",
          });
          if (videos.length >= 6) break;
        }
        if (videos.length >= 6) break;
      }
      return { source: "YouTube Web Search", videos, searchUrl };
    } catch (e) {
      return { source: "fallback", error: redactSecrets(e.message, this.keys.allSecretValues()), videos: [], searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` };
    }
  }

  async executeTool(name, args = {}, signal) {
    const p = this.handlers.getPrefs?.() || {};
    try {
      switch (name) {
        case "get_form_fields": {
          if (p.aiAllowPageRead === false) return {ok:false,error:"Чтение страниц отключено"};
          if (!this.config.localOnly && !(await this.handlers.confirm?.("Разрешить передать названия полей текущей страницы AI-провайдеру?")))
            return {ok:false,error:"Отклонено пользователем"};
          const form=await this.handlers.getFormFields?.();
          return form ? {ok:true,fields:form.fields} : {ok:false,error:"Форма недоступна"};
        }
        case "fill_form": {
          if (p.aiAllowPageRead === false || !this.handlers.confirm) return {ok:false,error:"Заполнение недоступно"};
          const form=await this.handlers.getFormFields?.();
          if (!form || !Array.isArray(args.fields) || args.fields.length>20) return {ok:false,error:"Некорректная форма"};
          const fields=args.fields.filter(f=>Number.isInteger(f.index) && typeof f.value==="string" &&
            f.value.length<=1000 && form.fields.some(x=>x.index===f.index))
            .map(f=>({index:f.index,value:f.value,label:form.fields.find(x=>x.index===f.index).label}));
          if (!fields.length) return {ok:false,error:"Нет допустимых полей"};
          const preview=fields.map(f=>form.fields.find(x=>x.index===f.index).label+": "+f.value).join("\n");
          if (!(await this.handlers.confirm("Заполнить поля на "+form.url+"?\n"+preview)))
            return {ok:false,error:"Отклонено пользователем"};
          const count=await this.handlers.fillForm?.(form.url,fields);
          return {ok:typeof count==="number",count:count||0};
        }
        case "list_tabs": {
          const list = this.handlers.listTabs?.() || [];
          this._logAction(name, args, `${list.length} tabs`);
          return { ok: true, tabs: list };
        }
        case "new_tab": {
          if (p.aiAllowNav === false) return { ok: false, error: "Управление вкладками отключено" };
          const tab = this.handlers.newTab?.();
          this._logAction(name, {}, tab ? `Создана вкладка #${tab.id}` : "Не удалось создать вкладку", !!tab);
          return tab ? { ok: true, ...tab } : { ok: false, error: "Не удалось создать вкладку" };
        }
        case "go_back":
        case "go_forward": {
          if (p.aiAllowNav === false) return { ok: false, error: "Навигация ИИ отключена" };
          const direction = name === "go_back" ? "Назад" : "Вперёд";
          const ok = name === "go_back" ? this.handlers.goBack?.() : this.handlers.goForward?.();
          this._logAction(name, {}, ok ? direction : "Нет страницы для перехода", !!ok);
          return ok ? { ok: true } : { ok: false, error: "Нет страницы для перехода" };
        }
        case "open_tab": {
          if (p.aiAllowNav === false) return { ok: false, error: "Навигация ИИ отключена в настройках" };
          const url = validateProviderUrl(args.url, false);
          if (!url) return { ok: false, error: "Разрешены только безопасные HTTPS URL" };
          const r = this.handlers.openTab?.(url, args.active !== false) || {};
          this._logAction(name, { url }, `Открыта вкладка ${url}`);
          return { ok: true, ...r };
        }
        case "navigate": {
          if (p.aiAllowNav === false) return { ok: false, error: "Навигация ИИ отключена в настройках" };
          const url = validateProviderUrl(args.url, false);
          if (!url) return { ok: false, error: "Разрешены только безопасные HTTPS URL" };
          this.handlers.navigate?.(url);
          this._logAction(name, { url }, `Переход на ${url}`);
          return { ok: true, url };
        }
        case "switch_tab": {
          if (p.aiAllowNav === false) return { ok: false, error: "Управление вкладками отключено" };
          const r = this.handlers.switchTab?.(Number(args.id));
          this._logAction(name, args, r ? `Вкладка #${args.id}` : "Не найдена", !!r);
          return r ? { ok: true } : { ok: false, error: "Вкладка не найдена" };
        }
        case "close_tab": {
          if (p.aiAllowNav === false) return { ok: false, error: "Управление вкладками отключено" };
          if (!this.handlers.confirm) return { ok:false, error:"Подтверждение недоступно" };
          if (this.handlers.confirm) {
            const ok = await this.handlers.confirm(`P · A · E · S AI хочет закрыть вкладку #${args.id}. Разрешить?`);
            if (!ok) { this._logAction(name, args, "Отклонено пользователем", false); return { ok: false, error: "Отклонено пользователем" }; }
          }
          const r = this.handlers.closeTab?.(Number(args.id));
          this._logAction(name, args, r ? `Закрыта вкладка #${args.id}` : "Не найдена", !!r);
          return r ? { ok: true } : { ok: false, error: "Вкладка не найдена" };
        }
        case "search_web": {
          if (p.aiAllowNav === false) return { ok: false, error: "Поиск ИИ отключён" };
          const url = this.handlers.searchWeb?.(String(args.query || "").slice(0, 200));
          this._logAction(name, args, `Поиск: ${args.query}`);
          return { ok: true, url };
        }
        case "search_youtube": {
          const yt = await this.searchYouTube(args.query, signal);
          this._logAction(name, args, `${yt.source}: ${yt.videos.length} видео`);
          return { ok: true, ...yt };
        }
        case "open_youtube_video": {
          if (p.aiAllowNav === false) return { ok: false, error: "Навигация ИИ отключена" };
          const u = String(args.url || "");
          if (!/^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/i.test(u)) {
            return { ok: false, error: "Допустимы только ссылки на видео YouTube" };
          }
          this.handlers.openTab?.(u, true);
          this._logAction(name, { url: u, title: args.title }, `Открыто видео: ${args.title || u}`);
          return { ok: true, url: u };
        }
        case "get_page_text": {
          if (p.aiAllowPageRead === false) return { ok: false, error: "Чтение страниц для ИИ отключено в настройках" };
          if (!this.config.localOnly && !this.handlers.confirm) return { ok:false, error:"Подтверждение недоступно" };
          if (!this.config.localOnly && this.handlers.confirm) {
            const cur = (this.handlers.listTabs?.() || []).find((x) => x.active);
            const ok = await this.handlers.confirm(`Отправить текст страницы «${cur?.title || cur?.url || "страница"}» выбранному AI-провайдеру?`);
            if (!ok) { this._logAction(name, {}, "Чтение отклонено пользователем", false); return { ok: false, error: "Отклонено пользователем" }; }
          }
          const page = await this.handlers.getPageText?.();
          if (!page?.text) return { ok: false, error: "На активной вкладке нет доступного текста" };
          this._logAction(name, {}, `Прочитано ${page.text.length} симв. (${page.title || ""})`);
          return { ok: true, title: page.title, url: page.url, text: page.text.slice(0, 12000) };
        }
        default:
          return { ok: false, error: "Неизвестный инструмент: " + name };
      }
    } catch (e) {
      this._logAction(name, args, e.message, false);
      return { ok: false, error: redactSecrets(e.message, this.keys.allSecretValues()) };
    }
  }

  async _tryLocalIntent(prompt, signal) {
    const txt = prompt.trim();
    const low = txt.toLowerCase();
    const ytMatch = txt.match(/(?:youtube|ютуб|видео).{0,24}?(?:о|об|про|по|about|for)?\s+(.+)$/i);
    if (!this.config.localOnly && /(youtube|ютуб)/i.test(txt) && /(найди|поищи|открой|включи|find|search|open|play)/i.test(low) && ytMatch) {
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
    if (!this.config.localOnly && /github/i.test(low) && /(electron|документ|docs|найди|find)/i.test(low)) {
      const url = /electron/i.test(low) ? "https://www.electronjs.org/docs/latest" : "https://github.com/search?q=" + encodeURIComponent(txt);
      await this.executeTool("open_tab", { url, active: true }, signal);
      return { handled: true, reply: `Открыл в новой вкладке: ${url}` };
    }
    const urlMatch = txt.match(/https?:\/\/[^\s<>"]+/i);
    if (!this.config.localOnly && urlMatch && /(открой|перейди|open|go)/i.test(low)) {
      const r = await this.executeTool("open_tab", { url: urlMatch[0], active: true }, signal);
      return { handled: true, reply: r.ok ? `Открыл в новой вкладке: ${urlMatch[0]}` : r.error };
    }
    return { handled: false };
  }

  async _tryBrowserCommand(prompt, signal) {
    const text = prompt.trim().replace(/^(?:void|воид|войда?),?\s*/i, "").replace(/[.!?]+$/, "").trim();
    let tool;
    let args = {};
    if (/^(?:открой|создай)\s+новую?\s+вкладку$|^(?:open|create)\s+(?:a\s+)?new\s+tab$/i.test(text)) tool = "new_tab";
    else if (/^(?:закрой|удали)\s+(?:текущую\s+)?вкладку$|^close\s+(?:the\s+)?(?:current\s+)?tab$/i.test(text)) {
      const current = (this.handlers.listTabs?.() || []).find(tab => tab.active);
      if (!current) return { handled: true, reply: "Активная вкладка не найдена." };
      tool = "close_tab";
      args = { id: current.id };
    } else if (/^(?:назад|вернись назад|верни предыдущую страницу|go back|back)$/i.test(text)) tool = "go_back";
    else if (/^(?:вперёд|перейди вперёд|go forward|forward)$/i.test(text)) tool = "go_forward";
    else {
      const site = text.match(/^(?:открой|перейди на|open)\s+(youtube|ютуб|google|гугл|github|гитхаб|wikipedia|википедия)$/i)?.[1]?.toLowerCase();
      const known = { youtube: "https://www.youtube.com/", "ютуб": "https://www.youtube.com/", google: "https://www.google.com/", "гугл": "https://www.google.com/", github: "https://github.com/", "гитхаб": "https://github.com/", wikipedia: "https://www.wikipedia.org/", "википедия": "https://www.wikipedia.org/" };
      if (site) { tool = "open_tab"; args = { url: known[site] }; }
    }
    if (!tool) return { handled: false };
    const result = await this.executeTool(tool, args, signal);
    return { handled: true, reply: result.ok ? ({ new_tab: "Открыл новую вкладку.", close_tab: "Закрыл вкладку.", go_back: "Вернулся на предыдущую страницу.", go_forward: "Перешёл на следующую страницу.", open_tab: `Открыл ${args.url}` })[tool] : result.error };
  }

  async _callRouted({ task, messages, tools, signal, onDelta, hasSideEffects = false }) {
    const allModels = this.models.listAll(this.config.providers, this.config.manualModels);
    const candidates = this.router.resolve({
      task,
      routerConfig: task==="assistant" ? this.chatRoute() : this.config.router,
      providers: this.config.providers,
      models: allModels,
      hasKey: (id) => this.keys.hasKey(id),
      localOnly: this.config.localOnly,
    });
    const secrets = this.keys.allSecretValues();

    return await this.fallback.execute(candidates, {
      localOnly: this.config.localOnly,
      allowAutoFallback: this.config.router.allowAutoFallback !== false,
      hasSideEffects,
      confirmFallback: ({ fromProvider, toProvider, toModel, reason }) => {
            if (toProvider.type === "local") return Promise.resolve(true); // Local fallback never leaks externally
            if (!this.handlers.confirm) return Promise.resolve(false);
            return this.handlers.confirm(
              `Провайдер ${fromProvider.name} недоступен (${reason}). Переключить запрос на ${toProvider.name} (${toModel})? Данные будут отправлены другому провайдеру.`
            );
          },
      runOne: async ({ provider, model }) => {
        const adapter = getAdapter(provider.apiFormat || "openai");
        if (!adapter) throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, `Формат «${provider.apiFormat}» не поддерживается.`, { providerId: provider.id });
        const t0 = Date.now();
        try {
          const res = await adapter.chat({
            provider,
            key: this.keys.getKey(provider.id),
            secretHeaders: this.keys.getHeaderSecrets(provider.id),
            model,
            messages,
            tools,
            params: { ...(provider.params || {}), stream: this.config.streaming },
            stream: this.config.streaming,
            onDelta,
            fetchFn: this.fetchFn,
            signal,
            secrets,
          });
          const lat = Date.now() - t0;
          this.statusMap.set(provider.id, { status: STATUS.CONNECTED, error: "", latencyMs: lat, checkedAt: new Date().toISOString() });
          this.usage.record(provider.id, model, {
            ok: true,
            latencyMs: lat,
            inputTokens: res.usage?.inputTokens,
            outputTokens: res.usage?.outputTokens,
            status: STATUS.CONNECTED,
          });
          return res;
        } catch (err) {
          const norm = classifyNetworkError(err, provider.id, secrets);
          const lat = Date.now() - t0;
          this.statusMap.set(provider.id, { status: norm.status, error: norm.message, latencyMs: lat, checkedAt: new Date().toISOString() });
          this.usage.record(provider.id, model, { ok: false, latencyMs: lat, status: norm.status });
          throw norm;
        }
      },
    });
  }

  async send(prompt, opts = {}) {
    const p = this.handlers.getPrefs?.() || {};
    if (p.aiEnabled === false) return { ok: false, error: "P · A · E · S AI отключён в настройках." };
    const cleanPrompt = String(prompt || "").trim().slice(0, 8000);
    if (!cleanPrompt) return { ok: false, error: "Введите запрос." };

    const task = opts.task || "assistant";
    this.stop();
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.running = true;

    const actions = [];
    let videos = [];
    let usedMeta = null;
    this.messages.push({ role: "user", content: cleanPrompt, task, ts: Date.now() });

    const prevOnLog = this.handlers.onLog;
    this.handlers.onLog = (entry) => { actions.push(entry); prevOnLog?.(entry); };

    try {
      // Optionally inject context for summarize / translate / analyze / selection tasks
      let userContent = cleanPrompt;
      if (opts.selectedText) {
        userContent = `${cleanPrompt}\n\nВыделенный текст:\n"""${String(opts.selectedText).slice(0, 8000)}"""`;
      } else if (["summarize", "translate", "analyze"].includes(task)) {
        const pageRes = await this.executeTool("get_page_text", {}, signal);
        if (pageRes.ok && pageRes.text) {
          userContent = `${cleanPrompt}\n\nСтраница: ${pageRes.title || pageRes.url}\nТекст:\n"""${pageRes.text.slice(0, 10000)}"""`;
        }
      }

      // Explicit browser commands remain available without a model or network request.
      if (task === "assistant") {
        const command = await this._tryBrowserCommand(cleanPrompt, signal);
        if (command.handled) {
          const replyMsg = { role: "assistant", content: command.reply, actions, usedProviderName: "P · A · E · S Local Command", usedModel: "built-in", ts: Date.now() };
          this.messages.push(replyMsg);
          this._saveHistory();
          return { ok: true, message: replyMsg, status: this.getStatus() };
        }
      }

      // Check if any usable provider exists; if not, fall back to deterministic local intents
      const usable = this.router.resolve({
        task,
        routerConfig: task==="assistant" ? this.chatRoute() : this.config.router,
        providers: this.config.providers,
        models: this.models.listAll(this.config.providers, this.config.manualModels),
        hasKey: (id) => this.keys.hasKey(id),
        localOnly: this.config.localOnly,
      });

      if (!usable.length) {
        if (this.config.localOnly) {
          throw new AiCoreError(STATUS.BLOCKED_LOCAL_ONLY, "Режим Local Only включён, но локальный AI-сервер не настроен. Облачные API заблокированы.");
        }
        const local = await this._tryLocalIntent(cleanPrompt, signal);
        if (local.handled) {
          const replyMsg = { role: "assistant", content: local.reply, actions, videos: local.videos || [], usedProviderName: "P · A · E · S Local Intent", usedModel: "built-in", ts: Date.now() };
          this.messages.push(replyMsg);
          this._saveHistory();
          return { ok: true, message: replyMsg, status: this.getStatus() };
        }
        throw new AiCoreError(STATUS.AUTH_FAILED, "Подключи модель в AI HUB. Для локальной модели запусти Ollama или LM Studio.");
      }

      const sysPrompt =
        "You are P · A · E · S AI, the built-in browser assistant inside P · A · E · S. " +
        "Respond concisely in the user's language (Russian if asked in Russian). " +
        (task === "assistant" || task === "search"
          ? "Use the provided browser tools to perform requested actions (open tabs, search YouTube, pick the best video, open it, read/explain/translate/summarize the active page). Never pretend an action succeeded without calling its tool. "
          : "") +
        "Never ask for passwords or secrets.";

      const conv = [
        { role: "system", content: sysPrompt },
        ...this.messages.slice(-10, -1).filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userContent },
      ];

      const allowTools = task === "assistant" || task === "search" || task === "chat";
      let finalText = "";
      let sideEffectsRan = false;
      for (let turn = 0; turn < 6; turn++) {
        if (signal.aborted) throw new AiCoreError(STATUS.ABORTED, "Выполнение остановлено пользователем.");
        let streamed = "";
        const res = await this._callRouted({
          task,
          messages: conv,
          tools: allowTools ? TOOL_SPECS : undefined,
          signal,
          hasSideEffects: sideEffectsRan,
          onDelta: (piece) => {
            streamed += piece;
            this.handlers.onStream?.({ delta: piece, accumulated: streamed, turn });
          },
        });
        usedMeta = {
          usedProviderId: res.usedProviderId,
          usedProviderName: res.usedProviderName,
          usedModel: res.usedModel,
          usedType: res.usedType,
          fallbackUsed: res.fallbackUsed,
        };
        if (!res.calls?.length) {
          finalText = res.text || streamed || "";
          break;
        }
        conv.push(res.rawToolCalls ? { role: "assistant", content: res.text || "", rawToolCalls: res.rawToolCalls } : { role: "assistant", content: res.text || "[tool]" });
        for (const call of res.calls) {
          if (["new_tab", "open_tab", "navigate", "go_back", "go_forward", "close_tab", "open_youtube_video", "search_web"].includes(call.name)) sideEffectsRan = true;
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

      const replyMsg = {
        role: "assistant",
        content: finalText || "Готово.",
        actions,
        videos,
        ...(usedMeta || {}),
        ts: Date.now(),
      };
      this.messages.push(replyMsg);
      this._saveHistory();
      return { ok: true, message: replyMsg, status: this.getStatus() };
    } catch (e) {
      const msgText = signal.aborted ? "Выполнение остановлено." : redactSecrets(e.message || String(e), this.keys.allSecretValues());
      const errMsg = {
        role: "assistant",
        content: msgText,
        error: !signal.aborted,
        status: e.status || "",
        actions,
        ts: Date.now(),
      };
      this.messages.push(errMsg);
      this._saveHistory();
      return { ok: false, error: msgText, status: e.status || "", message: errMsg, coreStatus: this.getStatus() };
    } finally {
      this.handlers.onLog = prevOnLog;
      this.running = false;
      this.controller = null;
    }
  }
}

module.exports = {
  VoidAICore,
  PROVIDER_CATALOG,
  CATALOG_MAP,
  API_FORMATS,
  AUTH_TYPES,
  AI_TASKS,
  STATUS,
  TOOL_SPECS,
};
