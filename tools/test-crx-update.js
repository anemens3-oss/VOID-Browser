const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { downloadAndUnpackCrx } = require("../src/crx");

function packageBuffer(version) {
  const name = Buffer.from("manifest.json");
  const body = Buffer.from(JSON.stringify({ manifest_version: 3, name: "Fixture", version }));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(body.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(body.length, 24);
  central.writeUInt16LE(name.length, 28);
  const offset = local.length + name.length + body.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([local, name, body, central, name, end]);
  const crx = Buffer.alloc(16);
  crx.write("Cr24", 0);
  crx.writeUInt32LE(2, 4);
  return Buffer.concat([crx, zip]);
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "void-crx-update-"));
  try {
    let response = packageBuffer("1.0.0");
    const fetchFn = async () => ({ ok: true, arrayBuffer: async () => response });
    const id = "a".repeat(32);
    const old = await downloadAndUnpackCrx(id, dir, fetchFn);
    response = packageBuffer("2.0.0");
    const next = await downloadAndUnpackCrx(id, dir, fetchFn, { keepPrevious: true });
    assert.notEqual(old.dir, next.dir);
    assert.equal(JSON.parse(fs.readFileSync(path.join(old.dir, "manifest.json"))).version, "1.0.0");
    assert.equal(JSON.parse(fs.readFileSync(path.join(next.dir, "manifest.json"))).version, "2.0.0");
    console.log("PASS: staged CRX update preserves previous package until activation");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
