/* Local AI Manager — probes local inference servers and enforces Local Only privacy guard. */
const { PROVIDER_CATALOG, isLocalUrl } = require("./catalog");
const { getAdapter } = require("./adapters");

class LocalAIManager {
  constructor(fetchFn) {
    this.fetchFn = fetchFn;
  }

  isLocalProvider(provider) {
    if (!provider) return false;
    return provider.type === "local" && isLocalUrl(provider.baseUrl);
  }

  assertAllowed(provider, localOnly) {
    if (localOnly && !this.isLocalProvider(provider)) {
      return false;
    }
    return true;
  }

  async probeServer(provider, key = "", secretHeaders = {}) {
    const adapter = getAdapter(provider.apiFormat || "openai");
    const t0 = Date.now();
    try {
      if (!adapter) return { online: false, status: "Unsupported API Format", models: [], latencyMs: 0 };
      const res = await adapter.listModels({
        provider: { ...provider, timeoutMs: Math.min(provider.timeoutMs || 3000, 4000) },
        key,
        secretHeaders,
        fetchFn: this.fetchFn,
        secrets: key ? [key] : [],
      });
      return { online: true, status: "Online", models: res.models || [], latencyMs: Date.now() - t0 };
    } catch (e) {
      return { online: false, status: e.status || "Server Offline", error: e.message, models: [], latencyMs: Date.now() - t0 };
    }
  }

  async scanDefaults() {
    const locals = PROVIDER_CATALOG.filter((p) => p.type === "local" && p.id !== "local-custom" && p.id !== "localai");
    const results = await Promise.all(
      locals.map(async (tpl) => {
        const res = await this.probeServer(tpl);
        return {
          id: tpl.id,
          name: tpl.name,
          localKind: tpl.localKind || "",
          host: tpl.host,
          port: tpl.port,
          baseUrl: tpl.baseUrl,
          online: res.online,
          status: res.status,
          modelCount: res.models.length,
          models: res.models.slice(0, 12),
          latencyMs: res.latencyMs,
        };
      })
    );
    return results;
  }
}

module.exports = { LocalAIManager };
