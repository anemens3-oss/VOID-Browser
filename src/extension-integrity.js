const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function managedDirectory(root, dir) {
  if (typeof dir !== "string") return false;
  const resolved = path.resolve(dir), parent = path.resolve(root);
  if (path.dirname(resolved) !== parent || !/^[a-p]{32}(?:-[a-f0-9]{24})?$/.test(path.basename(resolved))) return false;
  try { return fs.realpathSync(resolved) === resolved && fs.realpathSync(parent) === parent; } catch { return false; }
}
function treeHash(dir) {
  const hash = crypto.createHash("sha256");
  let count = 0, bytes = 0;
  function walk(folder, prefix) {
    for (const name of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, name), rel = prefix + name, stat = fs.lstatSync(file);
      if (stat.isSymbolicLink() || ++count > 30000) throw Error("Небезопасная папка расширения");
      // Chromium generates this cache when loading declarativeNetRequest rules.
      // The signed source rules remain covered by the hash.
      if (rel === "_metadata/generated_indexed_rulesets" && stat.isDirectory()) continue;
      if (stat.isDirectory()) walk(file, rel + "/");
      else if (stat.isFile()) {
        bytes += stat.size;
        if (bytes > 256 * 1024 * 1024) throw Error("Расширение слишком велико");
        hash.update(rel + "\0" + stat.size + "\0"); hash.update(fs.readFileSync(file));
      } else throw Error("Неизвестный тип файла расширения");
    }
  }
  walk(dir, "");
  return hash.digest("hex");
}
module.exports = { managedDirectory, treeHash };
