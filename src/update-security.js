const crypto=require("node:crypto");
const fs=require("node:fs");
const fsp=fs.promises;
const path=require("node:path");
const compare=require("./version-order");
const REPO="https://github.com/anemens3-oss/VOID-Browser/releases/download/";
const INSTALLER="PAES-Browser-Setup.exe";
const LEGACY_INSTALLER="VOID-Browser-Setup.exe";
const MAX=1500*1024*1024;
function validTag(tag){return typeof tag==="string" && /^v\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/.test(tag);}
function assetUrl(tag,name){return REPO+encodeURIComponent(tag)+"/"+encodeURIComponent(name);}
function verifyManifest(bytes,signature,key,tag){
 if(!validTag(tag) || bytes.length>1024*1024 || signature.length>1024)throw Error("Некорректный манифест");
 const pub=key?.type==="public"?key:crypto.createPublicKey(key);
 if(pub.asymmetricKeyType!=="ed25519")throw Error("Неверный тип ключа");
 const sig=Buffer.from(signature.toString().trim(),"base64");
 if(sig.length!==64 || !crypto.verify(null,bytes,pub,sig))throw Error("Неверная подпись");
 const m=JSON.parse(bytes.toString("utf8"));
 if(m.schema!==1 || m.test || m.tag!==tag || "v"+m.version!==tag || !Array.isArray(m.assets))throw Error("Неверная версия манифеста");
 compare(m.version,m.version);
 const assets=m.assets.filter(a=>a.name===INSTALLER||a.name===LEGACY_INSTALLER);
 if(assets.length!==1)throw Error("Установщик Windows отсутствует");
 const a=assets[0];
 if(!Number.isSafeInteger(a.size)||a.size<2||a.size>MAX|| !/^[a-f0-9]{64}$/.test(a.sha256)||a.url!==assetUrl(tag,a.name))
  throw Error("Некорректные данные установщика");
 return {manifest:m,asset:a};
}
async function hashFile(file){
 const h=crypto.createHash("sha256");let size=0;
 for await(const chunk of fs.createReadStream(file)){size+=chunk.length;h.update(chunk);}
 return {size,sha256:h.digest("hex")};
}
async function verifyFile(file,asset){
 const stat=await fsp.stat(file);
 if(!stat.isFile()||stat.size!==asset.size)throw Error("Размер установщика не совпадает");
 const h=await hashFile(file);
 if(h.sha256!==asset.sha256)throw Error("SHA-256 установщика не совпадает");
 const fd=await fsp.open(file,"r");const magic=Buffer.alloc(2);
 try{await fd.read(magic,0,2,0);}finally{await fd.close();}
 if(magic.toString("ascii")!=="MZ")throw Error("Некорректный EXE");
}
async function readLimited(response,max){
 if(!response.ok)throw Error("HTTP "+response.status);
 if(Number(response.headers.get("content-length"))>max)throw Error("Превышен размер файла");
 const chunks=[];let n=0;
 for await(const c of response.body){n+=c.length;if(n>max)throw Error("Превышен размер файла");chunks.push(Buffer.from(c));}
 return Buffer.concat(chunks);
}
function trustedFinalUrl(url){
 try{const u=new URL(url);return u.protocol==="https:" && !u.username && !u.password &&
  ["github.com","release-assets.githubusercontent.com","objects.githubusercontent.com","github-releases.githubusercontent.com"].includes(u.hostname);}
 catch{return false;}
}
async function downloadVerified(fetchFn,asset,file){
 const response=await fetchFn(asset.url,{signal:AbortSignal.timeout(600000)});
 if(!response.ok || !trustedFinalUrl(response.url))throw Error("Недопустимый ответ сервера");
 if(Number(response.headers.get("content-length"))>asset.size)throw Error("Превышен размер установщика");
 const temp=file+"."+crypto.randomUUID()+".partial";
 const fd=await fsp.open(temp,"wx",0o600);let n=0;
 try{
  for await(const chunk of response.body){n+=chunk.length;if(n>asset.size)throw Error("Превышен размер установщика");await fd.writeFile(chunk);}
  await fd.close();
  await verifyFile(temp,asset);
  await fsp.rename(temp,file);
 }catch(e){try{await fd.close();}catch{};await fsp.rm(temp,{force:true});throw e;}
}
module.exports={INSTALLER,validTag,assetUrl,verifyManifest,verifyFile,readLimited,trustedFinalUrl,downloadVerified};
