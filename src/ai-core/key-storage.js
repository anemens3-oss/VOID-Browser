/* Secure Key Storage for P · A · E · S AI Core.
 * - Uses Electron safeStorage (Windows DPAPI) in main process.
 * - Never exposes full plaintext keys to renderer, logs, URLs, or state.json.
 * - Seamlessly migrates legacy ai-secrets.bin ({ apiKeys, ytApiKey }). */
const fs = require("node:fs");
const path = require("node:path");
const { safeStorage } = require("electron");

function maskKey(key) {
  const s = String(key || "").trim();
  if (!s) return "";
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 3)}••••${s.slice(-4)}`;
}

class KeyStorage {
  constructor(userDataDir) {
    this.file = path.join(userDataDir, "ai-secrets.bin");
    this.data = { apiKeys: {}, customHeaders: {}, ytApiKey: "" };
    this._load();
  }

  canEncrypt() {
    try {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) return false;
      // Electron can report encryption available while using Linux's insecure fallback.
      return safeStorage.getSelectedStorageBackend?.() !== "basic_text";
    } catch { return false; }
  }

  _load() {
    try {
      if (!fs.existsSync(this.file)) return;
      const raw = fs.readFileSync(this.file);
      if (!raw.length) return;
      let json = "";
      if (this.canEncrypt() && raw[0] !== 0x7b) {
        json = safeStorage.decryptString(raw);
      } else {
        json = raw.toString("utf8");
      }
      const parsed = JSON.parse(json);
      if (parsed && typeof parsed === "object") {
        this.data.apiKeys = parsed.apiKeys && typeof parsed.apiKeys === "object" ? { ...parsed.apiKeys } : {};
        this.data.customHeaders = parsed.customHeaders && typeof parsed.customHeaders === "object" ? { ...parsed.customHeaders } : {};
        this.data.ytApiKey = typeof parsed.ytApiKey === "string" ? parsed.ytApiKey : "";
        // Upgrade legacy plaintext only when the platform can protect it.
        if (raw[0] === 0x7b && this.canEncrypt()) this._save();
      }
    } catch {
      this.data = { apiKeys: {}, customHeaders: {}, ytApiKey: "" };
    }
  }

  _save() {
    if (!this.canEncrypt()) {
      throw new Error("Защищённое хранилище недоступно. Ключи не сохранены.");
    }
    const payload = JSON.stringify(this.data);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const encrypted = safeStorage.encryptString(payload);
    const temporary = this.file + ".tmp";
    try {
      fs.writeFileSync(temporary, encrypted, { mode: 0o600 });
      fs.renameSync(temporary, this.file);
    } finally {
      if (fs.existsSync(temporary)) fs.rmSync(temporary);
    }
  }

  getKey(providerId) {
    return String(this.data.apiKeys[providerId] || "");
  }

  hasKey(providerId) {
    return Boolean(this.data.apiKeys[providerId]);
  }

  getMaskedKey(providerId) {
    return maskKey(this.data.apiKeys[providerId]);
  }

  setKey(providerId, value) {
    if (!this.canEncrypt()) throw new Error("Защищённое хранилище недоступно. Ключи не сохранены.");
    const id = String(providerId || "").trim();
    if (!id) return false;
    const clean = String(value || "").trim();
    if (!clean) delete this.data.apiKeys[id];
    else this.data.apiKeys[id] = clean;
    this._save();
    return true;
  }

  deleteProviderSecrets(providerId) {
    if (!this.canEncrypt()) throw new Error("Защищённое хранилище недоступно. Ключи не сохранены.");
    delete this.data.apiKeys[providerId];
    delete this.data.customHeaders[providerId];
    this._save();
  }

  getHeaderSecrets(providerId) {
    const h = this.data.customHeaders[providerId];
    return h && typeof h === "object" ? { ...h } : {};
  }

  setHeaderSecrets(providerId, headersObj) {
    if (!this.canEncrypt()) throw new Error("Защищённое хранилище недоступно. Ключи не сохранены.");
    if (!headersObj || typeof headersObj !== "object" || !Object.keys(headersObj).length) {
      delete this.data.customHeaders[providerId];
    } else {
      const clean = {};
      for (const [k, v] of Object.entries(headersObj)) {
        const hk = String(k || "").trim().replace(/[\r\n:]/g, "");
        if (hk && typeof v === "string" && v.trim()) clean[hk] = v.trim();
      }
      if (Object.keys(clean).length) this.data.customHeaders[providerId] = clean;
      else delete this.data.customHeaders[providerId];
    }
    this._save();
  }

  getYtKey() {
    return String(this.data.ytApiKey || "");
  }

  setYtKey(value) {
    if (!this.canEncrypt()) throw new Error("Защищённое хранилище недоступно. Ключи не сохранены.");
    this.data.ytApiKey = String(value || "").trim();
    this._save();
  }

  getMaskedYtKey() {
    return maskKey(this.data.ytApiKey);
  }

  allSecretValues() {
    const vals = [...Object.values(this.data.apiKeys), this.data.ytApiKey];
    for (const obj of Object.values(this.data.customHeaders)) {
      if (obj && typeof obj === "object") vals.push(...Object.values(obj));
    }
    return vals.filter((x) => typeof x === "string" && x.length >= 6);
  }
}

module.exports = { KeyStorage, maskKey };
