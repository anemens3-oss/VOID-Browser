/* Shared adapter utilities: URL joiner, header/auth builder, SSE reader, abort/timeout signal. */
const { validateProviderUrl } = require("../catalog");
const { STATUS, AiCoreError, classifyHttpError, classifyNetworkError } = require("../error-handler");

function joinUrl(baseUrl, endpoint) {
  const cleanBase = validateProviderUrl(baseUrl, true);
  if (!cleanBase) throw new AiCoreError(STATUS.INVALID_ENDPOINT, "Некорректный Base URL (разрешён HTTPS или локальный HTTP).");
  const ep = String(endpoint || "").trim();
  if (!ep) return cleanBase;
  if (/^https?:\/\//i.test(ep)) {
    const abs = validateProviderUrl(ep, true);
    if (!abs) throw new AiCoreError(STATUS.INVALID_ENDPOINT, "Некорректный API Endpoint.");
    return abs;
  }
  return cleanBase + (ep.startsWith("/") ? ep : "/" + ep);
}

function buildHeaders(provider, key, secretHeaders = {}, extra = {}) {
  const headers = { "Content-Type": "application/json", ...(provider.extraHeaders || {}), ...secretHeaders, ...extra };
  const authType = provider.authType || (provider.type === "local" ? "none" : "bearer");
  if (key && authType !== "none") {
    if (authType === "bearer") headers.Authorization = `Bearer ${key}`;
    else if (authType === "x-api-key") headers["x-api-key"] = key;
    else if (authType === "x-goog-api-key") headers["x-goog-api-key"] = key;
    else if (authType === "custom-header" && provider.customAuthHeader) {
      headers[provider.customAuthHeader] = provider.customAuthPrefix ? `${provider.customAuthPrefix}${key}` : key;
    }
  }
  return headers;
}

function combineSignal(signal, timeoutMs) {
  const ms = Math.max(2000, Math.min(180000, Number(timeoutMs) || 35000));
  const tSig = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, tSig]) : tSig;
}

async function readSse(body, onEvent) {
  if (!body) return;
  const decoder = new TextDecoder("utf-8");
  let buf = "";
  for await (const chunk of body) {
    buf += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    const parts = buf.split(/\r?\n\r?\n/);
    buf = parts.pop() || "";
    for (const block of parts) {
      let event = "";
      const dataLines = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      const data = dataLines.join("\n");
      if (data === "[DONE]") { onEvent({ event: "done", data: "[DONE]" }); return; }
      onEvent({ event, data });
    }
  }
  if (buf.trim()) {
    for (const line of buf.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        const data = line.slice(5).trim();
        if (data && data !== "[DONE]") onEvent({ event: "", data });
      }
    }
  }
}

async function fetchOrThrow(fetchFn, url, opts, providerId, secrets) {
  let res;
  try {
    res = await fetchFn(url, { credentials: "omit", ...opts });
  } catch (err) {
    throw classifyNetworkError(err, providerId, secrets);
  }
  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw classifyHttpError(res.status, bodyText, providerId, secrets);
  }
  return res;
}

module.exports = { joinUrl, buildHeaders, combineSignal, readSse, fetchOrThrow };
