/* Cohere v2 Chat API Adapter (separate adapter — not forced into OpenAI format). */
const { STATUS, AiCoreError, classifyNetworkError } = require("../error-handler");
const { joinUrl, buildHeaders, combineSignal, readSse, fetchOrThrow } = require("./common");

async function listModels({ provider, key, secretHeaders, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.modelsEndpoint || "/v1/models");
  const headers = buildHeaders(provider, key, secretHeaders);
  delete headers["Content-Type"];
  const res = await fetchOrThrow(fetchFn, url, {
    method: "GET",
    headers,
    signal: combineSignal(signal, provider.timeoutMs || 10000),
  }, provider.id, secrets);
  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Cohere /v1/models.", { providerId: provider.id });
  });
  const list = Array.isArray(json?.models) ? json.models : [];
  return {
    supported: true,
    models: list
      .filter((m) => !Array.isArray(m.endpoints) || m.endpoints.includes("chat"))
      .map((m) => ({
        id: String(m.name || ""),
        name: String(m.name || ""),
        providerId: provider.id,
        providerName: provider.name,
        type: provider.type,
        contextWindow: Number(m.context_length || 0) || null,
        supportsVision: null,
        supportsTools: Array.isArray(m.features) ? m.features.includes("tools") : null,
        available: true,
        source: "api",
      }))
      .filter((x) => x.id),
  };
}

async function chat({ provider, key, secretHeaders, model, messages, params = {}, stream = false, onDelta, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.endpoint || "/v2/chat");
  const headers = buildHeaders(provider, key, secretHeaders);
  const body = {
    model,
    messages: messages.map((m) => ({
      role: m.role === "tool" ? "user" : m.role,
      content: m.role === "tool" ? `Tool ${m.name} result: ${m.content}` : String(m.content || ""),
    })),
    stream: Boolean(stream && typeof onDelta === "function"),
  };
  if (Number.isFinite(params.temperature)) body.temperature = params.temperature;
  if (Number.isFinite(params.maxTokens) && params.maxTokens > 0) body.max_tokens = Math.round(params.maxTokens);

  const res = await fetchOrThrow(fetchFn, url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: combineSignal(signal, provider.timeoutMs || 45000),
  }, provider.id, secrets);

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (body.stream && ct.includes("event-stream")) {
    let text = "";
    let inputTokens = null, outputTokens = null;
    try {
      await readSse(res.body, ({ data }) => {
        let j;
        try { j = JSON.parse(data); } catch { return; }
        if (j.type === "content-delta" && j.delta?.message?.content?.text) {
          const piece = j.delta.message.content.text;
          text += piece;
          onDelta(piece);
        }
        if (j.type === "message-end" && j.delta?.usage?.tokens) {
          inputTokens = j.delta.usage.tokens.input_tokens ?? null;
          outputTokens = j.delta.usage.tokens.output_tokens ?? null;
        }
      });
    } catch (e) {
      throw classifyNetworkError(e, provider.id, secrets);
    }
    return { text, calls: [], usage: { inputTokens, outputTokens }, model };
  }

  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Cohere v2 Chat API.", { providerId: provider.id });
  });
  const content = json?.message?.content;
  if (!Array.isArray(content)) {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Ответ не соответствует формату Cohere v2 Chat.", { providerId: provider.id });
  }
  const text = content.map((x) => x?.text || "").join("");
  if (text && typeof onDelta === "function") onDelta(text);
  return {
    text,
    calls: [],
    usage: {
      inputTokens: json?.usage?.tokens?.input_tokens ?? null,
      outputTokens: json?.usage?.tokens?.output_tokens ?? null,
    },
    model,
  };
}

module.exports = { id: "cohere", listModels, chat };
