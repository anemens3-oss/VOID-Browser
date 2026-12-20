/* Google Gemini API Adapter.
 * SECURITY: Always passes API key via `x-goog-api-key` HTTP header — NEVER in URL query string! */
const { STATUS, AiCoreError, classifyNetworkError } = require("../error-handler");
const { joinUrl, buildHeaders, combineSignal, readSse, fetchOrThrow } = require("./common");

async function listModels({ provider, key, secretHeaders, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.modelsEndpoint || "/models");
  const headers = buildHeaders(provider, key, secretHeaders);
  delete headers["Content-Type"];
  const res = await fetchOrThrow(fetchFn, url, {
    method: "GET",
    headers,
    signal: combineSignal(signal, provider.timeoutMs || 10000),
  }, provider.id, secrets);
  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Gemini /models.", { providerId: provider.id });
  });
  const list = Array.isArray(json?.models) ? json.models : [];
  return {
    supported: true,
    models: list
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => ({
        id: String(m.name || "").replace(/^models\//, ""),
        name: String(m.displayName || m.name || "").replace(/^models\//, ""),
        providerId: provider.id,
        providerName: provider.name,
        type: provider.type,
        contextWindow: Number(m.inputTokenLimit || 0) || null,
        supportsVision: null,
        supportsTools: null,
        available: true,
        source: "api",
      }))
      .filter((x) => x.id),
  };
}

async function chat({ provider, key, secretHeaders, model, messages, tools, params = {}, stream = false, onDelta, fetchFn, signal, secrets }) {
  const useStream = Boolean(stream && typeof onDelta === "function");
  const safeModel = encodeURIComponent(String(model || "").replace(/^models\//, ""));
  const ep = `/models/${safeModel}:${useStream ? "streamGenerateContent?alt=sse" : "generateContent"}`;
  const url = joinUrl(provider.baseUrl, ep);
  const headers = buildHeaders({ ...provider, authType: provider.authType === "none" ? "none" : "x-goog-api-key" }, key, secretHeaders);

  const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.role === "tool" ? `Tool ${m.name} result: ${m.content}` : String(m.content || "") }],
  }));
  const genCfg = {};
  if (Number.isFinite(params.temperature)) genCfg.temperature = params.temperature;
  if (Number.isFinite(params.maxTokens) && params.maxTokens > 0) genCfg.maxOutputTokens = Math.round(params.maxTokens);
  if (Number.isFinite(params.topP)) genCfg.topP = params.topP;
  const body = { contents };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  if (Object.keys(genCfg).length) body.generationConfig = genCfg;
  if (Array.isArray(tools) && tools.length) body.tools = [{ functionDeclarations: tools }];

  const res = await fetchOrThrow(fetchFn, url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: combineSignal(signal, provider.timeoutMs || 45000),
  }, provider.id, secrets);

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (useStream && ct.includes("event-stream")) {
    let text = "";
    const calls = [];
    let inputTokens = null, outputTokens = null;
    try {
      await readSse(res.body, ({ data }) => {
        let j;
        try { j = JSON.parse(data); } catch { return; }
        if (j.usageMetadata) {
          inputTokens = j.usageMetadata.promptTokenCount ?? inputTokens;
          outputTokens = j.usageMetadata.candidatesTokenCount ?? outputTokens;
        }
        const parts = j.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
          if (p.text) { text += p.text; onDelta(p.text); }
          if (p.functionCall) calls.push({ id: `gem_${calls.length}`, name: p.functionCall.name, args: p.functionCall.args || {} });
        }
      });
    } catch (e) {
      throw classifyNetworkError(e, provider.id, secrets);
    }
    return { text, calls, usage: { inputTokens, outputTokens }, model };
  }

  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Gemini API.", { providerId: provider.id });
  });
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) && !Array.isArray(json?.candidates)) {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Ответ не соответствует формату Google Gemini API.", { providerId: provider.id });
  }
  const safeParts = parts || [];
  const text = safeParts.filter((x) => x.text).map((x) => x.text).join("\n");
  if (text && typeof onDelta === "function") onDelta(text);
  const calls = safeParts.filter((x) => x.functionCall).map((x, idx) => ({
    id: `gem_${idx}`,
    name: x.functionCall.name,
    args: x.functionCall.args || {},
  }));
  return {
    text,
    calls,
    usage: {
      inputTokens: json?.usageMetadata?.promptTokenCount ?? null,
      outputTokens: json?.usageMetadata?.candidatesTokenCount ?? null,
    },
    model,
  };
}

module.exports = { id: "gemini", listModels, chat };
