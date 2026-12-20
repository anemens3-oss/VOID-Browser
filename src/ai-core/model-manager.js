/* Model Manager — unified catalog of API-discovered and manually registered models.
 * Preserves strictly verified metadata; unknown attributes remain null (never invented). */
const { getAdapter } = require("./adapters");

class ModelManager {
  constructor() {
    this.discovered = new Map(); // providerId -> Model[]
  }

  setDiscovered(providerId, models) {
    this.discovered.set(providerId, Array.isArray(models) ? models : []);
  }

  removeProvider(providerId) {
    this.discovered.delete(providerId);
  }

  async refreshProvider(provider, key, secretHeaders, fetchFn, signal, secrets = []) {
    const adapter = getAdapter(provider.apiFormat || "openai");
    if (!adapter) {
      return { ok: false, supported: false, status: "Unsupported API Format", models: [] };
    }
    const res = await adapter.listModels({ provider, key, secretHeaders, fetchFn, signal, secrets });
    const list = res.models || [];
    this.discovered.set(provider.id, list);
    return { ok: true, supported: res.supported !== false, models: list };
  }

  listAll(providers, manualModels = []) {
    const out = [];
    const seen = new Set();
    const provMap = new Map(providers.map((p) => [p.id, p]));

    for (const m of manualModels) {
      const p = provMap.get(m.providerId);
      if (!p) continue;
      const k = `${m.providerId}::${m.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        id: m.id,
        name: m.name || m.id,
        providerId: p.id,
        providerName: p.name,
        type: p.type,
        contextWindow: Number(m.contextWindow) > 0 ? Number(m.contextWindow) : null,
        supportsVision: typeof m.supportsVision === "boolean" ? m.supportsVision : null,
        supportsTools: typeof m.supportsTools === "boolean" ? m.supportsTools : null,
        available: p.enabled !== false,
        source: "manual",
      });
    }

    for (const p of providers) {
      const list = this.discovered.get(p.id) || [];
      for (const m of list) {
        const k = `${p.id}::${m.id}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({
          ...m,
          providerName: p.name,
          type: p.type,
          available: p.enabled !== false,
        });
      }
      // Ensure provider's configured default model is visible even if /models wasn't refreshed yet
      if (p.defaultModel) {
        const k = `${p.id}::${p.defaultModel}`;
        if (!seen.has(k)) {
          seen.add(k);
          out.push({
            id: p.defaultModel,
            name: p.defaultModel,
            providerId: p.id,
            providerName: p.name,
            type: p.type,
            contextWindow: null,
            supportsVision: null,
            supportsTools: null,
            available: p.enabled !== false,
            source: "configured",
          });
        }
      }
    }
    return out;
  }

  countForProvider(providerId, provider, manualModels = []) {
    return this.listAll(provider ? [provider] : [], manualModels).filter((m) => m.providerId === providerId).length;
  }
}

module.exports = { ModelManager };
