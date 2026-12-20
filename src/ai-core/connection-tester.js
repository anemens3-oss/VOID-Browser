/* Connection Tester — verifies real generation, NEVER treating /models success alone as proof! */
const { getAdapter } = require("./adapters");
const { STATUS, redactSecrets, classifyNetworkError } = require("./error-handler");
const { validateProviderUrl } = require("./catalog");

async function testProviderConnection({ provider, model, key, secretHeaders, fetchFn, secrets = [] }) {
  const t0 = Date.now();
  if (!provider) {
    return { ok: false, status: STATUS.INVALID_ENDPOINT, error: "Провайдер не найден.", latencyMs: 0 };
  }
  if (!validateProviderUrl(provider.baseUrl, true)) {
    return { ok: false, status: STATUS.INVALID_ENDPOINT, error: "Некорректный Base URL (используйте HTTPS или локальный HTTP).", latencyMs: 0 };
  }
  const adapter = getAdapter(provider.apiFormat || "openai");
  if (!adapter) {
    return { ok: false, status: STATUS.UNSUPPORTED_FORMAT, error: `Формат API «${provider.apiFormat}» не поддерживается.`, latencyMs: 0 };
  }
  const targetModel = String(model || provider.defaultModel || "").trim();
  if (provider.needsKey && !key && provider.authType !== "none") {
    return { ok: false, status: STATUS.AUTH_FAILED, error: "Не указан API-ключ для этого провайдера.", latencyMs: 0 };
  }

  // Optional best-effort model list probe (does NOT count as Connected by itself!)
  let modelCount = null;
  let listError = "";
  try {
    const lr = await adapter.listModels({
      provider: { ...provider, timeoutMs: Math.min(provider.timeoutMs || 8000, 8000) },
      key,
      secretHeaders,
      fetchFn,
      secrets,
    });
    if (lr?.supported) modelCount = (lr.models || []).length;
  } catch (e) {
    listError = redactSecrets(e.message || "", secrets);
    if (e.status === STATUS.AUTH_FAILED || e.status === STATUS.SERVER_OFFLINE || e.status === STATUS.INVALID_ENDPOINT) {
      return { ok: false, status: e.status, error: listError, modelCount, latencyMs: Date.now() - t0 };
    }
  }

  if (!targetModel) {
    return {
      ok: false,
      status: STATUS.MODEL_UNAVAILABLE,
      error: modelCount !== null ? `Сервер доступен (моделей: ${modelCount}), но не выбрана модель для проверки генерации.` : "Укажите название модели для проверки генерации.",
      modelCount,
      latencyMs: Date.now() - t0,
    };
  }

  // Real minimal generation check!
  try {
    const res = await adapter.chat({
      provider: { ...provider, timeoutMs: Math.min(provider.timeoutMs || 15000, 15000) },
      key,
      secretHeaders,
      model: targetModel,
      messages: [{ role: "user", content: "Reply with: OK" }],
      params: { maxTokens: 16, temperature: 0 },
      stream: false,
      fetchFn,
      secrets,
    });
    const reply = redactSecrets((res.text || "").slice(0, 60), secrets);
    if (!reply && !res.calls?.length) {
      return {
        ok: false,
        status: STATUS.UNSUPPORTED_FORMAT,
        error: "Модель вернула пустой ответ (проверьте совместимость формата API).",
        modelCount,
        latencyMs: Date.now() - t0,
      };
    }
    return {
      ok: true,
      status: STATUS.CONNECTED,
      model: targetModel,
      reply: reply || "OK",
      modelCount,
      latencyMs: Date.now() - t0,
    };
  } catch (err) {
    const norm = classifyNetworkError(err, provider.id, secrets);
    return {
      ok: false,
      status: norm.status || STATUS.SERVER_OFFLINE,
      error: redactSecrets(norm.message, secrets),
      modelCount,
      latencyMs: Date.now() - t0,
    };
  }
}

module.exports = { testProviderConnection };
