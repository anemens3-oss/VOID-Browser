/* OpenAI-compatible API Adapter.
 * Serves OpenAI, OpenRouter, Groq, DeepSeek, Qwen, Mistral, xAI, Together, Fireworks,
 * Cerebras, SambaNova, NVIDIA NIM, Perplexity, Hugging Face, GitHub Models, SiliconFlow,
 * Novita, Ollama, LM Studio, llama.cpp, LocalAI, vLLM, Jan, KoboldCpp, Custom. */
const { STATUS, AiCoreError, classifyNetworkError } = require("../error-handler");
const { joinUrl, buildHeaders, combineSignal, readSse, fetchOrThrow } = require("./common");

function normalizeOpenAiModel(m, provider) {
  if (!m || typeof m !== "object") return null;
  const id = String(m.id || m.name || m.model || "").trim();
  if (!id) return null;
  // ONLY report metadata genuinely returned by the server — never fabricate!
  const ctx = Number(m.context_length || m.context_window || m.max_context_length || m.top_provider?.context_length || 0);
  const arch = String(m.architecture?.modality || m.modality || "").toLowerCase();
  const vision = typeof m.supports_vision === "boolean" ? m.supports_vision
    : (arch ? arch.includes("image") : null);
  const tools = typeof m.supports_tools === "boolean" ? m.supports_tools
    : (Array.isArray(m.supported_parameters) ? m.supported_parameters.includes("tools") : null);
  return {
    id,
    name: String(m.name || m.display_name || id),
    providerId: provider.id,
    providerName: provider.name,
    type: provider.type,
    contextWindow: ctx > 0 ? ctx : null,
    supportsVision: vision,
    supportsTools: tools,
    available: true,
    source: "api",
  };
}

function buildOpenAiMessages(messages) {
  return messages.map((m) => {
    if (m.role === "tool") return { role: "tool", tool_call_id: m.tool_call_id, name: m.name, content: String(m.content || "") };
    if (m.rawToolCalls) return { role: "assistant", content: m.content || null, tool_calls: m.rawToolCalls };
    return { role: m.role, content: String(m.content || "") };
  });
}

async function listModels({ provider, key, secretHeaders, fetchFn, signal, secrets }) {
  const modelsUrl = provider.localKind === "ollama"
    ? joinUrl(provider.baseUrl.replace(/\/v1\/?$/i, ""), "/api/tags")
    : provider.modelsEndpoint
      ? joinUrl(provider.baseUrl, provider.modelsEndpoint)
      : "";
  if (!modelsUrl) return { models: [], supported: false };

  const headers = buildHeaders(provider, key, secretHeaders);
  delete headers["Content-Type"];
  const res = await fetchOrThrow(fetchFn, modelsUrl, {
    method: "GET",
    headers,
    signal: combineSignal(signal, provider.timeoutMs || 10000),
  }, provider.id, secrets);

  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Сервер вернул некорректный JSON списка моделей.", { providerId: provider.id });
  });

  if (provider.localKind === "ollama" && Array.isArray(json?.models)) {
    return {
      supported: true,
      models: json.models.filter(m=>!m.remote_host&&!m.remote_model).map((m) => ({
        id: String(m.name || m.model || ""),
        name: String(m.name || m.model || ""),
        providerId: provider.id,
        providerName: provider.name,
        type: "local",
        contextWindow: null,
        supportsVision: null,
        supportsTools: null,
        available: true,
        source: "ollama-tags",
        sizeBytes: Number(m.size || 0) || null,
      })).filter((x) => x.id),
    };
  }

  const rawList = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : Array.isArray(json) ? json : null;
  if (!rawList) {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Формат ответа /models не распознан.", { providerId: provider.id });
  }
  const models = rawList.map((m) => normalizeOpenAiModel(m, provider)).filter(Boolean);

  // Best-effort llama.cpp /props context length enrichment (never throws, never invents)
  if (provider.localKind === "llamacpp" && models.length) {
    try {
      const pRes = await fetchFn(joinUrl(provider.baseUrl.replace(/\/v1\/?$/i, ""), "/props"), {
        credentials: "omit",
        headers,
        signal: combineSignal(signal, 2500),
      });
      if (pRes.ok) {
        const props = await pRes.json();
        const nCtx = Number(props?.default_generation_settings?.n_ctx || 0);
        if (nCtx > 0) models.forEach((m) => { if (!m.contextWindow) m.contextWindow = nCtx; });
      }
    } catch {}
  }

  return { supported: true, models };
}

async function chat({ provider, key, secretHeaders, model, messages, tools, params = {}, stream = false, onDelta, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.endpoint || "/chat/completions");
  const headers = buildHeaders(provider, key, secretHeaders);
  const body = {
    model,
    messages: buildOpenAiMessages(messages),
    stream: Boolean(stream && typeof onDelta === "function"),
  };
  if (Array.isArray(tools) && tools.length) {
    body.tools = tools.map((t) => ({ type: "function", function: t }));
  }
  if (Number.isFinite(params.temperature)) body.temperature = params.temperature;
  if (Number.isFinite(params.maxTokens) && params.maxTokens > 0) body.max_tokens = Math.round(params.maxTokens);
  if (Number.isFinite(params.topP)) body.top_p = params.topP;
  if (params.stream && typeof onDelta === "function" && body.stream) {
    body.stream_options = { include_usage: true };
  }

  const res = await fetchOrThrow(fetchFn, url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: combineSignal(signal, provider.timeoutMs || 45000),
  }, provider.id, secrets);

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (body.stream && ct.includes("event-stream")) {
    let text = "";
    let usage = {};
    const toolMap = new Map();
    try {
      await readSse(res.body, ({ data }) => {
        let j;
        try { j = JSON.parse(data); } catch { return; }
        if (j.usage) {
          usage = { inputTokens: j.usage.prompt_tokens ?? null, outputTokens: j.usage.completion_tokens ?? null };
        }
        const delta = j.choices?.[0]?.delta;
        if (!delta) return;
        if (typeof delta.content === "string" && delta.content) {
          text += delta.content;
          onDelta(delta.content);
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            const cur = toolMap.get(idx) || { id: tc.id || `call_${idx}`, type: "function", function: { name: "", arguments: "" } };
            if (tc.id) cur.id = tc.id;
            if (tc.function?.name) cur.function.name += tc.function.name;
            if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
            toolMap.set(idx, cur);
          }
        }
      });
    } catch (e) {
      throw classifyNetworkError(e, provider.id, secrets);
    }
    const rawToolCalls = toolMap.size ? [...toolMap.values()] : undefined;
    const calls = (rawToolCalls || []).map((tc) => {
      let args = {};
      try { args = JSON.parse(tc.function.arguments || "{}"); } catch {}
      return { id: tc.id, name: tc.function.name, args };
    });
    return { text, calls, rawToolCalls, usage, model };
  }

  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Ответ API не является корректным JSON (проверьте API Format).", { providerId: provider.id });
  });
  const msg = json?.choices?.[0]?.message;
  if (!msg && !Array.isArray(json?.choices)) {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Неожиданная структура ответа (ожидался формат OpenAI chat/completions).", { providerId: provider.id });
  }
  const text = typeof msg?.content === "string" ? msg.content
    : Array.isArray(msg?.content) ? msg.content.map((p) => p?.text || "").join("") : "";
  if (text && typeof onDelta === "function") onDelta(text);
  const rawToolCalls = Array.isArray(msg?.tool_calls) && msg.tool_calls.length ? msg.tool_calls : undefined;
  const calls = (rawToolCalls || []).map((tc) => {
    let args = {};
    try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}
    return { id: tc.id || `call_${Date.now()}`, name: tc.function?.name, args };
  });
  return {
    text,
    calls,
    rawToolCalls,
    usage: {
      inputTokens: json?.usage?.prompt_tokens ?? null,
      outputTokens: json?.usage?.completion_tokens ?? null,
    },
    model: json?.model || model,
  };
}

module.exports = { id: "openai", listModels, chat };
