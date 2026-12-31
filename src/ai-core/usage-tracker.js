/* Usage & latency tracker for P · A · E · S AI Core (persisted in userData/ai-usage.json). */
const fs = require("node:fs");
const path = require("node:path");

class UsageTracker {
  constructor(userDataDir) {
    this.file = path.join(userDataDir, "ai-usage.json");
    this.stats = { totalRequests: 0, totalErrors: 0, byProvider: {} };
    this._saveTimer = null;
    this._load();
  }

  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      if (raw && typeof raw === "object") {
        this.stats.totalRequests = Number(raw.totalRequests) || 0;
        this.stats.totalErrors = Number(raw.totalErrors) || 0;
        this.stats.byProvider = raw.byProvider && typeof raw.byProvider === "object" ? raw.byProvider : {};
      }
    } catch {}
  }

  _scheduleSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      try { fs.writeFileSync(this.file, JSON.stringify(this.stats)); } catch {}
    }, 800);
  }

  record(providerId, model, { ok = true, latencyMs = 0, inputTokens = null, outputTokens = null, status = "" } = {}) {
    this.stats.totalRequests++;
    if (!ok) this.stats.totalErrors++;
    const key = providerId || "unknown";
    const row = (this.stats.byProvider[key] ||= {
      requests: 0,
      errors: 0,
      inputTokens: 0,
      outputTokens: 0,
      hasTokenCounts: false,
      avgLatencyMs: 0,
      lastLatencyMs: 0,
      lastModel: "",
      lastStatus: "",
      lastUsedAt: "",
    });
    row.requests++;
    if (!ok) row.errors++;
    if (Number.isFinite(inputTokens)) { row.inputTokens += inputTokens; row.hasTokenCounts = true; }
    if (Number.isFinite(outputTokens)) { row.outputTokens += outputTokens; row.hasTokenCounts = true; }
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      row.lastLatencyMs = Math.round(latencyMs);
      row.avgLatencyMs = row.requests === 1 ? row.lastLatencyMs : Math.round((row.avgLatencyMs * (row.requests - 1) + row.lastLatencyMs) / row.requests);
    }
    row.lastModel = String(model || "");
    row.lastStatus = String(status || (ok ? "Connected" : "Error"));
    row.lastUsedAt = new Date().toISOString();
    this._scheduleSave();
  }

  summary() {
    return this.stats;
  }

  reset() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
    this.stats = { totalRequests: 0, totalErrors: 0, byProvider: {} };
    try { fs.writeFileSync(this.file, JSON.stringify(this.stats)); } catch {}
  }
}

module.exports = { UsageTracker };
