const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { verifyCrx, idFromKey } = require("../src/crx-verify");
const { extractExtId } = require("../src/crx");
function vi(n) { const a=[]; while(n>127){a.push((n&127)|128);n >>>= 7;} return Buffer.from([...a,n]); }
function field(n,b) { return Buffer.concat([vi(n*8+2),vi(b.length),b]); }
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {modulusLength:2048});
const key=publicKey.export({type:"spki",format:"der"}), id=idFromKey(key);
const signed=field(1,crypto.createHash("sha256").update(key).digest().subarray(0,16));
const zip=Buffer.from("PK\x03\x04test payload"), len=Buffer.alloc(4); len.writeUInt32LE(signed.length);
const sig=crypto.sign("sha256",Buffer.concat([Buffer.from("CRX3 SignedData\0"),len,signed,zip]),privateKey);
const proof=Buffer.concat([field(1,key),field(2,sig)]);
const header=Buffer.concat([field(2,proof),field(10000,signed)]);
const prefix=Buffer.alloc(12); prefix.write("Cr24");prefix.writeUInt32LE(3,4);prefix.writeUInt32LE(header.length,8);
const crx=Buffer.concat([prefix,header,zip]);
assert.deepEqual(verifyCrx(crx,id).zip,zip);
const tampered=Buffer.from(crx); tampered[tampered.length-1]^=1;
assert.throws(()=>verifyCrx(tampered,id),/Подпись/);
assert.throws(()=>verifyCrx(crx,"a".repeat(32)),/ID/);
assert.throws(()=>verifyCrx(Buffer.from("not a package"),id));
assert.equal(extractExtId(id),id);
console.log("CRX3 signature, ID mismatch and tampering tests passed");
