/* Error Handler & Secret Redactor for P · A · E · S AI Core.
 * Returns normalized user-facing statuses with ZERO raw stack traces or API key leaks. */

const STATUS = Object.freeze({
  CONNECTED: "Connected",
  AUTH_FAILED: "Authentication Failed",
  MODEL_UNAVAILABLE: "Model Unavailable",
  RATE_LIMITED: "Rate Limited",
  SERVER_OFFLINE: "Server Offline",
  INVALID_ENDPOINT: "Invalid Endpoint",
  UNSUPPORTED_FORMAT: "Unsupported API Format",
  TIMEOUT: "Timeout",
  ABORTED: "Aborted",
  UNTESTED: "Untested",
  BLOCKED_LOCAL_ONLY: "Blocked by Local Only",
});

function redactSecrets(text, extraSecrets = []) {
  let out = String(text ?? "");
  for (const s of extraSecrets) {
    if (typeof s === "string" && s.length >= 6) {
      out = out.split(s).join("[REDACTED]");
    }
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-+/=]{8,}/gi, "Bearer [REDACTED]");
  out = out.replace(/\b(sk-[A-Za-z0-9_\-]{8,}|AIza[A-Za-z0-9_\-]{12,}|hf_[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,}|gsk_[A-Za-z0-9]{10,}|xai-[A-Za-z0-9]{10,})\b/g, "[REDACTED]");
  out = out.replace(/([?&](?:api_?key|key|token)=)[^&\s"'<>]+/gi, "$1[REDACTED]");
  return out;
}

class AiCoreError extends Error {
  constructor(status, message, { httpStatus = 0, retryable = false, providerId = "" } = {}) {
    super(message);
    this.name = "AiCoreError";
    this.status = status;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
    this.providerId = providerId;
  }
}

function classifyHttpError(httpStatus, bodyText, providerId, secrets = []) {
  const safeBody = redactSecrets(String(bodyText || "").slice(0, 260), secrets);
  if (httpStatus === 401 || httpStatus === 403) {
    return new AiCoreError(STATUS.AUTH_FAILED, "Ошибка авторизации API (проверьте API-ключ и права доступа).", { httpStatus, retryable: false, providerId });
  }
  if (httpStatus === 429) {
    return new AiCoreError(STATUS.RATE_LIMITED, "Превышен лимит запросов (Rate Limited). Повторите позже или выберите резервную модель.", { httpStatus, retryable: true, providerId });
  }
  if (httpStatus === 404) {
    if (/model/i.test(safeBody)) {
      return new AiCoreError(STATUS.MODEL_UNAVAILABLE, "Указанная модель недоступна у этого провайдера.", { httpStatus, retryable: false, providerId });
    }
    return new AiCoreError(STATUS.INVALID_ENDPOINT, "Эндпоинт API не найден (HTTP 404). Проверьте Base URL и Endpoint.", { httpStatus, retryable: false, providerId });
  }
  if (httpStatus === 400 || httpStatus === 422) {
    if (/model.*(not found|does not exist|invalid|unsupported)/i.test(safeBody)) {
      return new AiCoreError(STATUS.MODEL_UNAVAILABLE, "Модель не поддерживается или указано неверное имя модели.", { httpStatus, retryable: false, providerId });
    }
    if (/format|schema|invalid json|unknown field|unsupported/i.test(safeBody)) {
      return new AiCoreError(STATUS.UNSUPPORTED_FORMAT, `Несовместимый формат запроса (HTTP ${httpStatus}). Проверьте выбранный API Format.`, { httpStatus, retryable: false, providerId });
    }
    return new AiCoreError(STATUS.UNSUPPORTED_FORMAT, `Провайдер отклонил запрос (HTTP ${httpStatus}). Проверьте модель и параметры.`, { httpStatus, retryable: false, providerId });
  }
  if (httpStatus === 405 || httpStatus === 415) {
    return new AiCoreError(STATUS.UNSUPPORTED_FORMAT, `API не поддерживает этот метод или формат (HTTP ${httpStatus}).`, { httpStatus, retryable: false, providerId });
  }
  if (httpStatus >= 500) {
    return new AiCoreError(STATUS.SERVER_OFFLINE, `Сервер провайдера временно недоступен (HTTP ${httpStatus}).`, { httpStatus, retryable: true, providerId });
  }
  return new AiCoreError(STATUS.SERVER_OFFLINE, `Ошибка API (HTTP ${httpStatus}).`, { httpStatus, retryable: httpStatus >= 500, providerId });
}

function classifyNetworkError(err, providerId, secrets = []) {
  if (err instanceof AiCoreError) return err;
  const msg = redactSecrets(err?.message || String(err || ""), secrets);
  if (err?.name === "TimeoutError" || /timeout|timed out|ETIMEDOUT/i.test(msg)) {
    return new AiCoreError(STATUS.TIMEOUT, "Превышено время ожидания ответа от сервера.", { retryable: true, providerId });
  }
  if (err?.name === "AbortError" || /aborted|остановлено пользователем/i.test(msg)) {
    return new AiCoreError(STATUS.ABORTED, "Запрос отменён.", { retryable: false, providerId });
  }
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|ERR_CONNECTION_REFUSED|ERR_NAME_NOT_RESOLVED|fetch failed|Failed to fetch/i.test(msg)) {
    return new AiCoreError(STATUS.SERVER_OFFLINE, "Сервер недоступен (проверьте адрес и запущен ли локальный сервер).", { retryable: true, providerId });
  }
  if (/Invalid URL/i.test(msg)) {
    return new AiCoreError(STATUS.INVALID_ENDPOINT, "Некорректный Base URL или Endpoint.", { retryable: false, providerId });
  }
  if (/JSON/i.test(msg)) {
    return new AiCoreError(STATUS.UNSUPPORTED_FORMAT, "Ответ сервера не соответствует выбранному формату API.", { retryable: false, providerId });
  }
  return new AiCoreError(STATUS.SERVER_OFFLINE, msg.slice(0, 180) || "Сетевая ошибка.", { retryable: false, providerId });
}

module.exports = { STATUS, AiCoreError, redactSecrets, classifyHttpError, classifyNetworkError };
