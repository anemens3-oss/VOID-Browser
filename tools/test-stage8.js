const assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),Module=require("node:module");
const sec=require("../src/update-security"),hk=require("../src/hotkey-conflicts");
const {privateKey,publicKey}=crypto.generateKeyPairSync("ed25519");
const tag="v1.2.3",exe=Buffer.from("MZ test fixture");
const asset={name:sec.INSTALLER,size:exe.length,sha256:crypto.createHash("sha256").update(exe).digest("hex"),url:sec.assetUrl(tag,sec.INSTALLER)};
const manifest={schema:1,version:"1.2.3",tag,test:false,assets:[asset]};
const sign=b=>Buffer.from(crypto.sign(null,b,privateKey).toString("base64"));
const bytes=Buffer.from(JSON.stringify(manifest)),sig=sign(bytes);
assert.equal(sec.verifyManifest(bytes,sig,publicKey,tag).asset.name,sec.INSTALLER);
const legacy={...asset,name:'VOID-Browser-Setup.exe',url:sec.assetUrl(tag,'VOID-Browser-Setup.exe')};
const legacyBytes=Buffer.from(JSON.stringify({...manifest,assets:[legacy]}));
assert.equal(sec.verifyManifest(legacyBytes,sign(legacyBytes),publicKey,tag).asset.name,legacy.name);
const ambiguous=Buffer.from(JSON.stringify({...manifest,assets:[asset,legacy]}));
assert.throws(()=>sec.verifyManifest(ambiguous,sign(ambiguous),publicKey,tag));
assert.throws(()=>sec.verifyManifest(Buffer.from("{}"),sig,publicKey,tag));
assert.throws(()=>sec.verifyManifest(bytes,sig,publicKey,"v9.0.0"));
for(const change of [{url:"https://evil.test/file"},{name:"../evil.exe"},{sha256:"x"},{size:0}]){
 const b=Buffer.from(JSON.stringify({...manifest,assets:[{...asset,...change}]}));
 assert.throws(()=>sec.verifyManifest(b,sign(b),publicKey,tag));
}
assert.equal(sec.trustedFinalUrl("https://github.com.evil.test/"),false);
assert.equal(sec.trustedFinalUrl("http://github.com/"),false);
assert.equal(hk.newConflicts({keys:{a:"Ctrl+KeyA"}},{keys:{a:"Ctrl+KeyA",b:"Ctrl+KeyA"}}).length,1);
assert.equal(hk.newConflicts({keys:{a:"Ctrl+KeyA",b:"Ctrl+KeyA"}},{keys:{a:"Ctrl+KeyA",b:"Ctrl+KeyA"}}).length,0);
assert.equal(hk.newConflicts({keys:{}},{keys:{a:"Alt+F4"}}).length,1);
const key=crypto.randomBytes(32);
const safeStorage={isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>"test",
 encryptString:s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key,iv);return Buffer.concat([iv,c.getAuthTag?.()||Buffer.alloc(0)]);},
 decryptString:()=>""};
// Test storage adapter uses authenticated encryption with an ephemeral in-memory key.
safeStorage.encryptString=s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",key,iv),data=Buffer.concat([c.update(s,"utf8"),c.final()]);return Buffer.concat([iv,c.getAuthTag(),data]);};
safeStorage.decryptString=b=>{const c=crypto.createDecipheriv("aes-256-gcm",key,b.subarray(0,12));c.setAuthTag(b.subarray(12,28));return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString();};
const original=Module._load;Module._load=function(n,...a){return n==="electron"?{safeStorage}:original.call(this,n,...a);};
let vaultMod;try{vaultMod=require("../src/password-vault");}finally{Module._load=original;}
assert.deepEqual(vaultMod.parseCsv('a,b\r\n"c,d","e""f"'),[["a","b"],["c,d",'e"f']]);
assert.throws(()=>vaultMod.parseCsv('"unterminated'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"void-stage8-test-"));
(async()=>{
 try{
  const file=path.join(dir,"password.csv");fs.writeFileSync(file,'url,username,password\nhttps://example.com/,alice,example-secret\n');
  const vault=new vaultMod.Vault(dir);
  assert.equal(vault.importFile(file).added,1);
  assert.equal(vault.importFile(file).added,0);
  assert.equal(vault.list()[0].password,undefined);
  assert(!fs.readFileSync(vault.file).includes(Buffer.from("example-secret")));
  const dest=path.join(dir,sec.INSTALLER);
  const response=()=>{const r=new Response(exe);Object.defineProperty(r,"url",{value:asset.url});return r;};
  await sec.downloadVerified(async()=>response(),asset,dest);
  await sec.verifyFile(dest,asset);
  await assert.rejects(sec.verifyFile(dest,{...asset,sha256:"0".repeat(64)}));
  await assert.rejects(sec.downloadVerified(async()=>{const r=new Response(Buffer.from("MZbad"));Object.defineProperty(r,"url",{value:asset.url});return r;},asset,dest+"-bad"));
  assert(!fs.existsSync(dest+"-bad"));
  console.log("Stage 8 signature, download integrity, vault and shortcut tests passed");
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
