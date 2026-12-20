/* Smart Model Router — Manual, Auto, and Task-based routing.
 * Uses ONLY confirmed provider config & API-reported/user-entered capabilities. */

class RequestRouter {
  resolve({ task = "chat", routerConfig = {}, providers = [], models = [], hasKey, localOnly = false }) {
    const active = providers.filter((p) => {
      if (p.enabled === false) return false;
      if (localOnly && p.type !== "local") return false;
      if (p.needsKey && p.authType !== "none" && !hasKey(p.id)) return false;
      return true;
    });
    if (!active.length) return [];

    const byId = new Map(active.map((p) => [p.id, p]));
    const candidates = [];
    const pushUnique = (providerId, model) => {
      const p = byId.get(providerId);
      if (!p) return;
      const m = String(model || p.defaultModel || "").trim();
      if (!m) return;
      if (candidates.some((c) => c.provider.id === p.id && c.model === m)) return;
      candidates.push({ provider: p, model: m });
    };

    const mode = routerConfig.mode || "manual";
    const taskRoute = routerConfig.taskRoutes?.[task];

    // 1. Explicit per-task route (if user configured one)
    if (taskRoute?.providerId && byId.has(taskRoute.providerId)) {
      pushUnique(taskRoute.providerId, taskRoute.model);
    }

    // 2. Primary configured model
    if (routerConfig.primaryProviderId) {
      pushUnique(routerConfig.primaryProviderId, routerConfig.primaryModel);
    }

    // 3. Auto mode: prefer models with VERIFIED capability match for task
    if (mode === "auto") {
      if (task === "vision") {
        for (const m of models) if (m.supportsVision === true && byId.has(m.providerId)) pushUnique(m.providerId, m.id);
      } else if (task === "assistant") {
        for (const m of models) if (m.supportsTools === true && byId.has(m.providerId)) pushUnique(m.providerId, m.id);
      } else if (task === "longContext") {
        const big = models.filter((m) => Number(m.contextWindow) >= 32000 && byId.has(m.providerId))
          .sort((a, b) => (b.contextWindow || 0) - (a.contextWindow || 0));
        for (const m of big) pushUnique(m.providerId, m.id);
      }
    }

    // 4. Explicit fallback chain
    if (Array.isArray(routerConfig.fallbackChain)) {
      for (const item of routerConfig.fallbackChain) {
        if (item?.providerId) pushUnique(item.providerId, item.model);
      }
    }

    // 5. Fallback to primary defaults of remaining active providers only if candidates empty
    if (!candidates.length) {
      for (const p of active) pushUnique(p.id, p.defaultModel);
    }

    return candidates;
  }
}

module.exports = { RequestRouter };
