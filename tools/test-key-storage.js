const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");

const originalLoad = Module._load;
let available = false;
let backend = "dpapi";
Module._load = function (id, parent, isMain) {
  if (id === "electron") return { safeStorage: {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString: (value) => Buffer.from(`encrypted:${Buffer.from(value).toString("base64")}`),
    decryptString: (value) => Buffer.from(value.toString().slice("encrypted:".length), "base64").toString(),
  } };
  return originalLoad.call(this, id, parent, isMain);
};
const { KeyStorage } = require("../src/ai-core/key-storage");
Module._load = originalLoad;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "void-key-storage-"));
try {
  const file = path.join(dir, "ai-secrets.bin");
  const storage = new KeyStorage(dir);
  assert.throws(() => storage.setKey("test", "secret-123"), /хранилище недоступно/);
  assert.equal(fs.existsSync(file), false);
  assert.equal(storage.hasKey("test"), false);

  fs.writeFileSync(file, JSON.stringify({ apiKeys: { legacy: "old-secret" } }));
  const legacy = new KeyStorage(dir);
  assert.equal(legacy.getKey("legacy"), "old-secret");
  assert.equal(fs.readFileSync(file, "utf8").startsWith("{"), true);

  available = true;
  const migrated = new KeyStorage(dir);
  assert.equal(migrated.getKey("legacy"), "old-secret");
  assert.equal(fs.readFileSync(file, "utf8").includes("old-secret"), false);
  migrated.setHeaderSecrets("legacy", { Authorization: "Bearer another-secret" });
  assert.equal(fs.readFileSync(file, "utf8").includes("another-secret"), false);
  backend = "basic_text";
  assert.throws(() => migrated.setYtKey("test-youtube-secret"), /хранилище недоступно/);
  assert.equal(fs.readFileSync(file, "utf8").includes("test-youtube-secret"), false);
  console.log("PASS: unavailable encryption rejects writes; legacy data migrates without plaintext persistence");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
