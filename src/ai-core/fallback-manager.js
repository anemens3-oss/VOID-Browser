/* Fallback Manager — ordered failover with strict privacy & safety guards:
 *  - Local Only mode strictly forbids routing to ANY cloud provider.
 *  - Switching from one cloud provider to a DIFFERENT cloud provider requires user consent
 *    (when confirmCrossProvider is enabled) — never silently exfiltrate data!
 *  - Never retries blindly on non-retryable auth/format errors or after side-effect tools ran. */
const { STATUS, AiCoreError } = require("./error-handler");

class FallbackManager {
  async execute(candidates, { localOnly = false, allowAutoFallback = true, confirmFallback = null, hasSideEffects = false, runOne }) {
    if (!candidates.length) {
      throw new AiCoreError(
        localOnly ? STATUS.BLOCKED_LOCAL_ONLY : STATUS.SERVER_OFFLINE,
        localOnly
          ? "Режим Local Only включён, но локальный AI-провайдер не подключён или недоступен. Облачные API заблокированы."
          : "Нет доступных подключённых AI-провайдеров. Добавьте провайдер в настройках P · A · E · S AI."
      );
    }

    let lastErr = null;
    const attempts = [];
    const first = candidates[0];

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (localOnly && c.provider.type !== "local") {
        attempts.push({ providerId: c.provider.id, model: c.model, status: STATUS.BLOCKED_LOCAL_ONLY });
        continue;
      }
      if (i > 0) {
        if (!allowAutoFallback) break;
        if (hasSideEffects) break; // Never duplicate side-effectful requests across providers
        // Warn / confirm when switching to a different cloud provider
        if (c.provider.id !== first.provider.id && typeof confirmFallback === "function") {
          const ok = await confirmFallback({
            fromProvider: first.provider,
            toProvider: c.provider,
            toModel: c.model,
            reason: lastErr?.status || "Unavailable",
          });
          if (!ok) {
            attempts.push({ providerId: c.provider.id, model: c.model, status: "Declined by user" });
            continue;
          }
        }
      }
      try {
        const res = await runOne(c);
        return {
          ...res,
          usedProviderId: c.provider.id,
          usedProviderName: c.provider.name,
          usedModel: c.model,
          usedType: c.provider.type,
          fallbackUsed: i > 0,
          attempts,
        };
      } catch (err) {
        lastErr = err;
        attempts.push({ providerId: c.provider.id, model: c.model, status: err.status || "Error" });
        if (err.status === STATUS.ABORTED) throw err;
        // Stop falling back only if we already ran a single candidate or error isn't provider-availability related
        if (i === 0 && !allowAutoFallback) break;
        if (!err.retryable && err.status !== STATUS.MODEL_UNAVAILABLE && err.status !== STATUS.SERVER_OFFLINE && err.status !== STATUS.TIMEOUT && err.status !== STATUS.RATE_LIMITED) {
          break;
        }
      }
    }

    const summary = attempts.map((a) => `${a.providerId}: ${a.status}`).join(", ");
    const err = lastErr || new AiCoreError(STATUS.SERVER_OFFLINE, "Все доступные модели недоступны.");
    err.message = `${err.message}${attempts.length > 1 ? ` (${summary})` : ""}`;
    err.attempts = attempts;
    throw err;
  }
}

module.exports = { FallbackManager };
