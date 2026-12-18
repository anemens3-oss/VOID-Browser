const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const target = process.argv[2];
const root = path.resolve(os.tmpdir());
if (!target || path.dirname(path.resolve(target)) !== root || !path.basename(target).startsWith("void-stealth-")) process.exit(1);
setTimeout(() => {
  try { fs.rmSync(target, { recursive:true, force:true, maxRetries:12, retryDelay:250 }); }
  catch { process.exitCode = 1; }
}, 1200);
