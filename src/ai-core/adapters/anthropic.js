/* Anthropic Messages API Adapter (supports /v1/models, /v1/messages, SSE streaming & tool_use). */
const { STATUS, AiCoreError, classifyNetworkError } = require("../error-handler");
const { joinUrl, buildHeaders, combineSignal, readSse, fetchOrThrow } = require("./common");

async function listModels({ provider, key, secretHeaders, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.modelsEndpoint || "/models");
  const headers = buildHeaders(provider, key, secretHeaders, { "anthropic-version": "2023-06-01" });
  delete headers["Content-Type"];
  const res = await fetchOrThrow(fetchFn, url, {
    method: "GET",
    headers,
    signal: combineSignal(signal, provider.timeoutMs || 10000),
  }, provider.id, secrets);
  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Anthropic /models.", { providerId: provider.id });
  });
  const list = Array.isArray(json?.data) ? json.data : [];
  return {
    supported: true,
    models: list.map((m) => ({
      id: String(m.id || ""),
      name: String(m.display_name || m.id || ""),
      providerId: provider.id,
      providerName: provider.name,
      type: provider.type,
      contextWindow: null,
      supportsVision: null,
      supportsTools: null,
      available: true,
      source: "api",
    })).filter((x) => x.id),
  };
}

async function chat({ provider, key, secretHeaders, model, messages, tools, params = {}, stream = false, onDelta, fetchFn, signal, secrets }) {
  const url = joinUrl(provider.baseUrl, provider.endpoint || "/messages");
  const headers = buildHeaders(provider, key, secretHeaders, { "anthropic-version": "2023-06-01" });
  const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const mapped = messages.filter((m) => m.role !== "system").map((m) => {
    if (m.role === "tool") return { role: "user", content: `Tool ${m.name} result: ${m.content}` };
    return { role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "") };
  });
  const body = {
    model,
    max_tokens: Number.isFinite(params.maxTokens) && params.maxTokens > 0 ? Math.round(params.maxTokens) : 1024,
    messages: mapped,
    stream: Boolean(stream && typeof onDelta === "function"),
  };
  if (sys) body.system = sys;
  if (Number.isFinite(params.temperature)) body.temperature = params.temperature;
  if (Number.isFinite(params.topP)) body.top_p = params.topP;
  if (Array.isArray(tools) && tools.length) {
    body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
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
    let inputTokens = null, outputTokens = null;
    const calls = [];
    let curTool = null;
    try {
      await readSse(res.body, ({ event, data }) => {
        let j;
        try { j = JSON.parse(data); } catch { return; }
        if (event === "message_start" && j.message?.usage) inputTokens = j.message.usage.input_tokens ?? null;
        if (event === "message_delta" && j.usage) outputTokens = j.usage.output_tokens ?? null;
        if (event === "content_block_start" && j.content_block?.type === "tool_use") {
          curTool = { id: j.content_block.id, name: j.content_block.name, raw: "" };
        }
        if (event === "content_block_delta") {
          if (j.delta?.type === "text_delta" && j.delta.text) {
            text += j.delta.text;
            onDelta(j.delta.text);
          } else if (j.delta?.type === "input_json_delta" && curTool) {
            curTool.raw += j.delta.partial_json || "";
          }
        }
        if (event === "content_block_stop" && curTool) {
          let args = {};
          try { args = JSON.parse(curTool.raw || "{}"); } catch {}
          calls.push({ id: curTool.id, name: curTool.name, args });
          curTool = null;
        }
      });
    } catch (e) {
      throw classifyNetworkError(e, provider.id, secrets);
    }
    return { text, calls, usage: { inputTokens, outputTokens }, model };
  }

  const json = await res.json().catch(() => {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Некорректный JSON от Anthropic Messages API.", { providerId: provider.id });
  });
  const content = Array.isArray(json?.content) ? json.content : null;
  if (!content) {
    throw new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Ответ не соответствует формату Anthropic Messages API.", { providerId: provider.id });
  }
  const text = content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  if (text && typeof onDelta === "function") onDelta(text);
  const calls = content.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input || {} }));
  return {
    text,
    calls,
    usage: { inputTokens: json?.usage?.input_tokens ?? null, outputTokens: json?.usage?.output_tokens ?? null },
    model: json?.model || model,
  };
}

module.exports = { id: "anthropic", listModels, chat };
