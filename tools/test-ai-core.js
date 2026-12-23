/* Comprehensive test suite for VOID AI Core using REAL local node:http mock servers.
 * Never claims live external API connectivity — tests every adapter, SSE streaming,
 * error taxonomy, secret redaction, migration, Local Only, fallback, abort & persistence. */
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");

// Node test runner has no Electron safeStorage. Supply an encrypted, process-local
// test backend; production continues to require the OS-backed Electron backend.
const testKey = crypto.randomBytes(32);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'electron') return { safeStorage: {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'test-only',
    encryptString(value) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', testKey, iv);
      const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]);
    },
    decryptString(payload) {
      const decipher = crypto.createDecipheriv('aes-256-gcm', testKey, payload.subarray(0, 12));
      decipher.setAuthTag(payload.subarray(12, 28));
      return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString('utf8');
    },
  } };
  return originalLoad.call(this, request, parent, isMain);
};

const { VoidAICore, PROVIDER_CATALOG, API_FORMATS, AI_TASKS, STATUS } = require("../src/ai-core");
const { redactSecrets } = require("../src/ai-core/error-handler");
const { LocalAIManager } = require("../src/ai-core/local-manager");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err.stack || err.message}`);
  }
}

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "void-ai-test-"));
}

function startServer(handler) {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      try {
        await handler(req, res, body);
      } catch (e) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: String(e) }));
      }
    });
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      resolve({ server: srv, port: addr.port, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function closeServer(srv) {
  return new Promise((resolve) => srv.close(() => resolve()));
}

async function getClosedPort() {
  const s = await startServer((_req, res) => res.end("ok"));
  const port = s.port;
  await closeServer(s.server);
  return port;
}

async function run() {
  console.log("=== VOID AI Core Test Suite (local mock HTTP servers) ===");

  const servers = [];
  const tempDirs = [];
  const track = (s) => (servers.push(s.server), s);
  const trackDir = (d) => (tempDirs.push(d), d);

  try {
    // 1. Catalog verification
    await test("Hub pins OpenRouter, keeps the working key and blocks external local-only requests",async()=>{
      const calls=[];
      const core=new VoidAICore(makeTempDir(),{fetchFn:async(url,opts)=>{
        calls.push(url);
        assert.equal(opts.redirect,"error");
        if(opts.headers.Authorization==="Bearer sk-or-v1-rejected") return new Response("denied",{status:401});
        return Response.json(url.endsWith("models")?{data:[{id:"openrouter/free"}]}:{choices:[{message:{content:"OK"}}]});
      }});
      const args={id:"openrouter",templateId:"openrouter",model:"openrouter/free",apiKey:"sk-or-v1-test"};
      assert.equal((await core.connectHub({...args,id:"openai",templateId:"openai"})).ok,false);
      assert.equal(calls.length,0);
      assert.equal((await core.connectHub(args)).ok,true);
      assert.deepEqual(calls,["https://openrouter.ai/api/v1/models","https://openrouter.ai/api/v1/chat/completions"]);
      assert.equal((await core.connectHub({...args,apiKey:"sk-or-v1-rejected"})).ok,false);
      assert.equal(core.keys.getKey("openrouter"),args.apiKey);
      assert.throws(()=>core.fetchFn("https://api.openai.com/v1/models",{headers:{Authorization:"Bearer "+args.apiKey}}));
      core.updateSettings({localOnly:true});
      const n=calls.length;
      assert.throws(()=>core.fetchFn("https://api.openai.com/v1/models"));
      assert.equal((await core.connectHub(args)).ok,false);
      assert.equal((await core.refreshModels("openrouter")).ok,false);
      assert.equal(calls.length,n);
    });
    await test("Catalog contains 23 cloud + 8 local providers, 4 formats, 11 tasks", () => {
      const cloud = PROVIDER_CATALOG.filter((p) => p.type === "cloud");
      const local = PROVIDER_CATALOG.filter((p) => p.type === "local");
      assert.equal(cloud.length, 23, `expected 23 cloud, got ${cloud.length}`);
      assert.equal(local.length, 8, `expected 8 local, got ${local.length}`);
      assert.equal(API_FORMATS.length, 4);
      assert.equal(AI_TASKS.length, 11);
      for (const reqId of ["openai", "openrouter", "gemini", "anthropic", "groq", "deepseek", "qwen", "mistral", "xai", "together", "fireworks", "cerebras", "sambanova", "nvidia", "cohere", "perplexity", "huggingface", "github-models", "siliconflow", "novita", "ollama", "lmstudio", "llamacpp", "localai", "vllm", "jan", "koboldcpp"]) {
        assert.ok(PROVIDER_CATALOG.some((p) => p.id === reqId), `missing ${reqId}`);
      }
    });

    // 2. Redact secrets
    await test("Secret redaction strips Bearer, sk-, AIza, hf_, ghp_, gsk_, xai-, query keys & custom secrets", () => {
      const sample = "err Authorization: Bearer supersecret12345 sk-abcdefghijklm AIzaSyD1234567890abcd hf_1234567890ab ghp_1234567890ab gsk_1234567890ab xai-1234567890ab ?api_key=MYKEY123 custom=MY_CUSTOM_9999";
      const red = redactSecrets(sample, ["MY_CUSTOM_9999"]);
      for (const forbidden of ["supersecret12345", "sk-abcdefghijklm", "AIzaSyD1234567890abcd", "hf_1234567890ab", "ghp_1234567890ab", "gsk_1234567890ab", "xai-1234567890ab", "MYKEY123", "MY_CUSTOM_9999"]) {
        assert.ok(!red.includes(forbidden), `secret leaked: ${forbidden} in ${red}`);
      }
    });

    // 3. OpenAI-compatible adapter (non-stream, stream SSE, tool calls, models, OpenRouter headers)
    const oaSeen = { headers: null, body: null };
    const oaSrv = track(await startServer((req, res, body) => {
      oaSeen.headers = req.headers;
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
          data: [
            { id: "gpt-mock", name: "GPT Mock", context_length: 32768, architecture: { modality: "text+image->text" }, supported_parameters: ["tools"] },
            { id: "bare-mock" },
          ],
        }));
        return;
      }
      if (req.url === "/v1/chat/completions") {
        const j = JSON.parse(body || "{}");
        oaSeen.body = j;
        if (j.messages?.some((m) => m.role === "tool")) {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ choices: [{ message: { content: "Tool done!" } }], usage: { prompt_tokens: 12, completion_tokens: 5 } }));
          return;
        }
        if (j.messages?.some((m) => String(m.content).includes("USE_TOOL"))) {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ choices: [{ message: { content: "", tool_calls: [{ id: "tc1", type: "function", function: { name: "list_tabs", arguments: "{}" } }] } }] }));
          return;
        }
        if (j.stream) {
          res.setHeader("Content-Type", "text/event-stream");
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Привет, " } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "мир!" } }], usage: { prompt_tokens: 4, completion_tokens: 2 } })}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ choices: [{ message: { content: "OK-OPENAI" } }], usage: { prompt_tokens: 3, completion_tokens: 1 } }));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    await test("OpenAI/OpenRouter adapter: models, no fabricated metadata, SSE stream, extra headers, tool call", async () => {
      const dir = trackDir(makeTempDir());
      const deltas = [];
      const core = new VoidAICore(dir, {
        fetchFn: globalThis.fetch,
        getPrefs: () => ({ aiEnabled: true }),
        listTabs: () => [{ id: 1, title: "Test", url: "https://example.com", active: true }],
        onStream: (c) => deltas.push(c.delta),
      });
      const saved = core.saveProvider({
        id: "or-mock",
        templateId: "openrouter",
        name: "OpenRouter Mock",
        type: "local",
        apiFormat: "openai",
        authType: "bearer",
        baseUrl: `${oaSrv.base}/v1`,
        defaultModel: "gpt-mock",
        apiKey: "sk-test-or-1234567890",
        extraHeaders: { "X-Title": "VOID Browser", "X-Secret-Header": "sec_hdr_987654" },
      });
      assert.equal(saved.ok, true);
      // Verify sensitive header never written to ai-providers.json!
      const rawCfg = fs.readFileSync(path.join(dir, "ai-providers.json"), "utf8");
      assert.ok(!rawCfg.includes("sec_hdr_987654"), "secret header leaked into ai-providers.json");
      assert.ok(!rawCfg.includes("sk-test-or-1234567890"), "API key leaked into ai-providers.json");

      const mr = await core.refreshModels("or-mock");
      assert.equal(mr.ok, true);
      assert.equal(mr.models.length, 2);
      const m1 = mr.models.find((m) => m.id === "gpt-mock");
      const m2 = mr.models.find((m) => m.id === "bare-mock");
      assert.equal(m1.contextWindow, 32768);
      assert.equal(m1.supportsVision, true);
      assert.equal(m1.supportsTools, true);
      // MUST NOT fabricate unknown capabilities!
      assert.equal(m2.contextWindow, null);
      assert.equal(m2.supportsVision, null);
      assert.equal(m2.supportsTools, null);

      core.updateSettings({ router: { primaryProviderId: "or-mock", primaryModel: "gpt-mock" }, streaming: true });
      const r = await core.send("Скажи привет", { task: "chat" });
      assert.equal(r.ok, true);
      assert.equal(r.message.content, "Привет, мир!");
      assert.deepEqual(deltas, ["Привет, ", "мир!"]);
      assert.equal(oaSeen.headers["x-title"], "VOID Browser");
      assert.equal(oaSeen.headers["x-secret-header"], "sec_hdr_987654");
      assert.equal(oaSeen.headers.authorization, "Bearer sk-test-or-1234567890");

      // Tool call roundtrip
      core.updateSettings({ streaming: false });
      const tr = await core.send("USE_TOOL", { task: "assistant" });
      assert.equal(tr.ok, true);
      assert.equal(tr.message.content, "Tool done!");
      assert.ok(tr.message.actions.some((a) => a.tool === "list_tabs"));
    });

    // 4. Gemini adapter: x-goog-api-key header, NO key= in URL, streaming SSE & models
    let gemUrl = "";
    let gemKeyHdr = "";
    const gemSrv = track(await startServer((req, res, body) => {
      gemUrl = req.url;
      gemKeyHdr = req.headers["x-goog-api-key"] || "";
      if (req.url === "/v1beta/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
          models: [{ name: "models/gemini-2.0-flash", displayName: "Gemini 2.0 Flash", inputTokenLimit: 1048576, supportedGenerationMethods: ["generateContent"] }],
        }));
        return;
      }
      if (req.url.includes(":streamGenerateContent")) {
        res.setHeader("Content-Type", "text/event-stream");
        res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gem-" }] } }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Stream" }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 } })}\n\n`);
        res.end();
        return;
      }
      if (req.url.includes(":generateContent")) {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "OK-GEMINI" }] } }] }));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    await test("Gemini adapter passes x-goog-api-key header and NEVER puts key in URL", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.saveProvider({
        id: "gem-mock", templateId: "gemini", name: "Gemini Mock", type: "local",
        apiFormat: "gemini", authType: "x-goog-api-key", baseUrl: `${gemSrv.base}/v1beta`,
        modelsEndpoint: "/models", defaultModel: "gemini-2.0-flash", apiKey: "AIzaMockSecretKey1234567",
      });
      const mr = await core.refreshModels("gem-mock");
      assert.equal(mr.ok, true);
      assert.equal(mr.models[0].id, "gemini-2.0-flash");
      assert.equal(mr.models[0].contextWindow, 1048576);
      assert.ok(!gemUrl.includes("key="), `key leaked in Gemini URL: ${gemUrl}`);
      assert.equal(gemKeyHdr, "AIzaMockSecretKey1234567");

      core.updateSettings({ router: { primaryProviderId: "gem-mock", primaryModel: "gemini-2.0-flash" }, streaming: true });
      const res = await core.send("test", { task: "chat" });
      assert.equal(res.ok, true);
      assert.equal(res.message.content, "Gem-Stream");
      assert.ok(!gemUrl.includes("key="), `key leaked in Gemini stream URL: ${gemUrl}`);
      assert.equal(gemKeyHdr, "AIzaMockSecretKey1234567");
    });

    // 5. Anthropic adapter
    let antHdr = "";
    const antSrv = track(await startServer((req, res) => {
      antHdr = req.headers["x-api-key"] || "";
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: [{ id: "claude-mock", display_name: "Claude Mock" }] }));
        return;
      }
      if (req.url === "/v1/messages") {
        res.setHeader("Content-Type", "text/event-stream");
        res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "Claude-" } })}\n\n`);
        res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "OK" } })}\n\n`);
        res.end();
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    await test("Anthropic adapter: x-api-key, /v1/models & SSE streaming", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.saveProvider({
        id: "ant-mock", templateId: "anthropic", name: "Claude Mock", type: "local",
        apiFormat: "anthropic", authType: "x-api-key", baseUrl: `${antSrv.base}/v1`,
        endpoint: "/messages", modelsEndpoint: "/models", defaultModel: "claude-mock",
        apiKey: "sk-ant-mock-99999999", extraHeaders: { "anthropic-version": "2023-06-01" },
      });
      const mr = await core.refreshModels("ant-mock");
      assert.equal(mr.ok, true);
      assert.equal(mr.models[0].id, "claude-mock");
      core.updateSettings({ router: { primaryProviderId: "ant-mock", primaryModel: "claude-mock" }, streaming: true });
      const res = await core.send("hi", { task: "chat" });
      assert.equal(res.ok, true);
      assert.equal(res.message.content, "Claude-OK");
      assert.equal(antHdr, "sk-ant-mock-99999999");
    });

    // 6. Cohere v2 adapter
    const cohSrv = track(await startServer((req, res) => {
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ models: [{ name: "command-r-mock", context_length: 128000 }] }));
        return;
      }
      if (req.url === "/v2/chat") {
        res.setHeader("Content-Type", "text/event-stream");
        res.write(`data: ${JSON.stringify({ type: "content-delta", delta: { message: { content: { text: "Cohere-" } } } })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content-delta", delta: { message: { content: { text: "OK" } } } })}\n\n`);
        res.end();
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    await test("Cohere v2 adapter: /v1/models & /v2/chat SSE", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.saveProvider({
        id: "coh-mock", templateId: "cohere", name: "Cohere Mock", type: "local",
        apiFormat: "cohere", authType: "bearer", baseUrl: cohSrv.base,
        endpoint: "/v2/chat", modelsEndpoint: "/v1/models", defaultModel: "command-r-mock", apiKey: "coh-secret-123456",
      });
      const mr = await core.refreshModels("coh-mock");
      assert.equal(mr.ok, true);
      assert.equal(mr.models[0].id, "command-r-mock");
      core.updateSettings({ router: { primaryProviderId: "coh-mock", primaryModel: "command-r-mock" }, streaming: true });
      const res = await core.send("hi", { task: "chat" });
      assert.equal(res.ok, true);
      assert.equal(res.message.content, "Cohere-OK");
    });

    // 7. Ollama /api/tags & LM Studio & llama.cpp /props
    const ollSrv = track(await startServer((req, res) => {
      if (req.url === "/api/tags") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ models: [{ name: "llama3.1:8b", size: 4700000000 }] }));
        return;
      }
      if (req.url === "/v1/chat/completions") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ choices: [{ message: { content: "OK-OLLAMA" } }] }));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    const lcpSrv = track(await startServer((req, res) => {
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: [{ id: "qwen2.5-gguf" }] }));
        return;
      }
      if (req.url === "/props") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ default_generation_settings: { n_ctx: 8192 } }));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    }));

    await test("Local AI: Ollama /api/tags, llama.cpp /v1/models + /props enrichment, LocalAIManager.probeServer", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.saveProvider({
        id: "ollama-mock", templateId: "ollama", name: "Ollama Mock", type: "local", localKind: "ollama",
        apiFormat: "openai", authType: "none", baseUrl: `${ollSrv.base}/v1`, defaultModel: "llama3.1:8b",
      });
      const om = await core.refreshModels("ollama-mock");
      assert.equal(om.ok, true);
      assert.equal(om.models[0].id, "llama3.1:8b");
      assert.equal(om.models[0].source, "ollama-tags");
      assert.equal(om.models[0].contextWindow, null);
      const ot = await core.testConnection("ollama-mock");
      assert.equal(ot.ok, true);
      assert.equal(ot.status, STATUS.CONNECTED);

      core.saveProvider({
        id: "lcp-mock", templateId: "llamacpp", name: "llama.cpp Mock", type: "local", localKind: "llamacpp",
        apiFormat: "openai", authType: "none", baseUrl: `${lcpSrv.base}/v1`, defaultModel: "qwen2.5-gguf",
      });
      const lm = await core.refreshModels("lcp-mock");
      assert.equal(lm.ok, true);
      assert.equal(lm.models[0].contextWindow, 8192);

      const mgr = new LocalAIManager(globalThis.fetch);
      const probe = await mgr.probeServer({ id: "ollama", name: "Ollama", localKind: "ollama", baseUrl: `${ollSrv.base}/v1` });
      assert.equal(probe.online, true);
      assert.deepEqual(probe.models.map((m) => m.id), ["llama3.1:8b"]);
    });

    // 8. Exact error status taxonomy + Connection Tester real generation check
    const errSrv = track(await startServer((req, res) => {
      if (req.url === "/models-only/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: [{ id: "fake-model" }] }));
        return;
      }
      if (req.url.startsWith("/e401")) { res.statusCode = 401; res.end(JSON.stringify({ error: "bad key sk-leaktest123456789" })); return; }
      if (req.url.startsWith("/e404model")) { res.statusCode = 404; res.end(JSON.stringify({ error: "The model foo does not exist" })); return; }
      if (req.url.startsWith("/e404ep")) { res.statusCode = 404; res.end("Not found"); return; }
      if (req.url.startsWith("/e429")) { res.statusCode = 429; res.end("rate limit"); return; }
      if (req.url.startsWith("/e503")) { res.statusCode = 503; res.end("temporarily unavailable"); return; }
      if (req.url.startsWith("/ebadjson")) { res.setHeader("Content-Type", "text/html"); res.end("<html>nope</html>"); return; }
      res.statusCode = 500;
      res.end("boom");
    }));
    const closedPort = await getClosedPort();

    await test("Connection Tester verifies REAL generation & returns exact STATUS taxonomy", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      const cases = [
        ["c-model-only", `${errSrv.base}/models-only/v1`, STATUS.SERVER_OFFLINE],
        ["c-401", `${errSrv.base}/e401`, STATUS.AUTH_FAILED],
        ["c-404m", `${errSrv.base}/e404model`, STATUS.MODEL_UNAVAILABLE],
        ["c-404e", `${errSrv.base}/e404ep`, STATUS.INVALID_ENDPOINT],
        ["c-429", `${errSrv.base}/e429`, STATUS.RATE_LIMITED],
        ["c-503", `${errSrv.base}/e503`, STATUS.SERVER_OFFLINE],
        ["c-badj", `${errSrv.base}/ebadjson`, STATUS.UNSUPPORTED_FORMAT],
        ["c-off", `http://127.0.0.1:${closedPort}/v1`, STATUS.SERVER_OFFLINE],
      ];
      for (const [id, baseUrl, expected] of cases) {
        core.saveProvider({ id, name: id, type: "local", apiFormat: "openai", authType: "none", baseUrl, defaultModel: "m1" });
        const r = await core.testConnection(id);
        assert.equal(r.ok, false, `${id} should fail`);
        assert.equal(r.status, expected, `${id}: expected ${expected}, got ${r.status} (${r.error})`);
        assert.ok(!String(r.error || "").includes("sk-leaktest123456789"), "secret leaked in error message");
      }
    });

    // 9. Local Only mode strictly blocks cloud calls & cloud fallbacks & YouTube search
    await test("Local Only blocks cloud providers, cloud testConnection, cloud fallback & YouTube search", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.setKey("openai", "sk-cloud-secret-123456");
      core.updateSettings({ localOnly: true, router: { primaryProviderId: "openai", primaryModel: "gpt-4o-mini" } });

      const t = await core.testConnection("openai");
      assert.equal(t.ok, false);
      assert.equal(t.status, STATUS.BLOCKED_LOCAL_ONLY);

      const s = await core.send("Hello cloud", { task: "chat" });
      assert.equal(s.ok, false);
      assert.equal(s.status, STATUS.BLOCKED_LOCAL_ONLY);

      const yt = await core.searchYouTube("javascript");
      assert.equal(yt.videos.length, 0);
      assert.equal(yt.source, "Local Only");
    });

    // 10. Fallback chain + cross-provider consent + no duplicate after side effects
    await test("Fallback chain switches offline->online, respects consent decline & blocks duplicate side effects", async () => {
      const dir = trackDir(makeTempDir());
      let consentCalls = 0;
      let allowConsent = true;
      const core = new VoidAICore(dir, {
        fetchFn: globalThis.fetch,
        getPrefs: () => ({ aiEnabled: true }),
        confirm: async () => { consentCalls++; return allowConsent; },
      });
      core.saveProvider({ id: "fb-off", name: "Offline Primary", type: "local", apiFormat: "openai", authType: "none", baseUrl: `http://127.0.0.1:${closedPort}/v1`, defaultModel: "m1" });
      core.saveProvider({ id: "fb-ok", name: "Online Local Fallback", type: "local", apiFormat: "openai", authType: "none", baseUrl: `${ollSrv.base}/v1`, defaultModel: "llama3.1:8b" });
      core.updateSettings({
        streaming: false,
        router: {
          mode: "manual",
          primaryProviderId: "fb-off",
          primaryModel: "m1",
          fallbackChain: [{ providerId: "fb-ok", model: "llama3.1:8b" }],
          allowAutoFallback: true,
          confirmCrossProviderFallback: true,
        },
      });
      const r = await core.send("ping fallback", { task: "chat" });
      assert.equal(r.ok, true);
      assert.equal(r.message.fallbackUsed, true);
      assert.equal(r.message.usedProviderId, "fb-ok");
      assert.equal(consentCalls, 0, "local fallback should not prompt cloud consent");

      // Side-effect guard directly via FallbackManager
      let called = 0;
      await assert.rejects(() => core.fallback.execute(
        [
          { provider: { id: "a", name: "A", type: "cloud" }, model: "m1" },
          { provider: { id: "b", name: "B", type: "cloud" }, model: "m2" },
        ],
        {
          hasSideEffects: true,
          runOne: async () => { called++; throw Object.assign(new Error("offline"), { status: STATUS.SERVER_OFFLINE, retryable: true }); },
        }
      ));
      assert.equal(called, 1, "must not retry second provider after side effects");

      // Consent decline skips secondary cloud provider
      allowConsent = false;
      let triedB = false;
      await assert.rejects(() => core.fallback.execute(
        [
          { provider: { id: "c1", name: "C1", type: "cloud" }, model: "m1" },
          { provider: { id: "c2", name: "C2", type: "cloud" }, model: "m2" },
        ],
        {
          confirmFallback: async () => false,
          runOne: async ({ provider }) => {
            if (provider.id === "c2") triedB = true;
            throw Object.assign(new Error("down"), { status: STATUS.SERVER_OFFLINE, retryable: true });
          },
        }
      ));
      assert.equal(triedB, false, "declined cloud fallback must be skipped");
    });

    // 11. Legacy migration + persistence across restart
    await test("Legacy prefs/secrets migration & full persistence across restart", async () => {
      const dir = trackDir(makeTempDir());
      fs.writeFileSync(path.join(dir, "ai-secrets.bin"), JSON.stringify({ apiKeys: { groq: "gsk_legacy_1234567890" }, ytApiKey: "AIzaLegacyYT1234567890" }));
      const core1 = new VoidAICore(dir, {
        fetchFn: globalThis.fetch,
        getPrefs: () => ({ aiEnabled: true, aiProvider: "custom", aiEndpoint: `http://127.0.0.1:${ollSrv.port}/v1/chat/completions`, aiModel: "custom-m1" }),
      });
      assert.ok(core1.getProvider("groq"), "legacy groq key should migrate into provider list");
      assert.ok(core1.getProvider("custom-legacy"), "legacy custom endpoint should migrate");
      assert.equal(core1.keys.getKey("groq"), "gsk_legacy_1234567890");
      assert.equal(core1.keys.getYtKey(), "AIzaLegacyYT1234567890");
      core1.addManualModel({ providerId: "groq", id: "llama-custom-99", name: "Llama 99", contextWindow: 65536, supportsVision: false, supportsTools: true });
      assert.equal(core1.useForChat("custom-legacy"), true);
      core1.updateSettings({ localOnly: true });

      // Simulate restart
      const core2 = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      assert.equal(core2.config.localOnly, true);
      assert.equal(core2.keys.getKey("groq"), "gsk_legacy_1234567890");
      assert.ok(core2.config.manualModels.some((m) => m.id === "llama-custom-99"));
      assert.equal(core2.config.chatSelection.providerId, "custom-legacy");
      assert.equal(core2.chatRoute().primaryProviderId, "custom-legacy");
      assert.equal(core2.keys.getMaskedKey("groq").includes("legacy"), false);
      assert.ok(core2.keys.getMaskedKey("groq").includes("7890"));
    });

    // 12. AbortController cancellation
    const slowSrv = track(await startServer((req, res) => {
      if (req.url === "/v1/chat/completions") {
        res.setHeader("Content-Type", "text/event-stream");
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Start..." } }] })}\n\n`);
        const t = setTimeout(() => { try { res.end(); } catch {} }, 5000);
        req.on("close", () => clearTimeout(t));
      }
    }));

    await test("Abort/Stop cancels an in-flight streaming request cleanly", async () => {
      const dir = trackDir(makeTempDir());
      const core = new VoidAICore(dir, { fetchFn: globalThis.fetch, getPrefs: () => ({ aiEnabled: true }) });
      core.saveProvider({ id: "slow", name: "Slow", type: "local", apiFormat: "openai", authType: "none", baseUrl: `${slowSrv.base}/v1`, defaultModel: "s1" });
      core.updateSettings({ router: { primaryProviderId: "slow", primaryModel: "s1" }, streaming: true });
      const p = core.send("slow query", { task: "chat" });
      setTimeout(() => core.stop(), 120);
      const r = await p;
      assert.equal(r.ok, false);
      assert.equal(core.running, false);
      assert.match(r.error, /остановлен|отмен/i);
    });

    // 13. YouTube Data API v3 uses X-Goog-Api-Key header (not URL)
    await test("Form filling requires consent and only accepts listed fields", async () => {
      let accepted=false, writes=0;
      const core=new VoidAICore(trackDir(makeTempDir()),{
        getPrefs:()=>({aiAllowPageRead:true,aiConfirmRisky:false}),
        confirm:async()=>accepted,
        getFormFields:async()=>({url:"https://example.com/",fields:[{index:2,label:"Имя"}]}),
        fillForm:async(url,fields)=>{writes++;assert.equal(url,"https://example.com/");assert.equal(fields[0].label,"Имя");return fields.length;}
      });
      assert.equal((await core.executeTool("get_form_fields")).ok,false);
      assert.equal((await core.executeTool("fill_form",{fields:[{index:2,value:"Анна"}]})).ok,false);
      assert.equal(writes,0); accepted=true;
      assert.equal((await core.executeTool("get_form_fields")).ok,true);
      assert.equal((await core.executeTool("fill_form",{fields:[{index:2,value:"Анна"},{index:3,value:"x"}]})).count,1);
      assert.equal(writes,1);
    });

    await test("YouTube Data API v3 sends X-Goog-Api-Key header and NO key= in URL", async () => {
      const dir = trackDir(makeTempDir());
      let seenUrl = "";
      let seenHdr = "";
      const fakeFetch = async (url, opts) => {
        seenUrl = String(url);
        seenHdr = opts?.headers?.["X-Goog-Api-Key"] || "";
        return {
          ok: true,
          json: async () => ({ items: [{ id: { videoId: "abc123" }, snippet: { title: "Demo Vid", channelTitle: "Ch" } }] }),
        };
      };
      const core = new VoidAICore(dir, { fetchFn: fakeFetch, getPrefs: () => ({ aiEnabled: true }) });
      core.setYtKey("AIzaFakeYTKeyHeaderOnly99");
      const yt = await core.searchYouTube("test");
      assert.equal(yt.source, "YouTube Data API v3");
      assert.equal(yt.videos.length, 1);
      assert.ok(!seenUrl.includes("key="), `YouTube key leaked in URL: ${seenUrl}`);
      assert.equal(seenHdr, "AIzaFakeYTKeyHeaderOnly99");
    });

  } finally {
    for (const s of servers) await closeServer(s).catch(() => {});
    for (const d of tempDirs) fs.rmSync(d, { recursive: true, force: true });
  }

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
