// Read-only update discovery. Never execute an unverified download.
const {app,net,dialog,shell}=require('electron'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
exports.check=async()=>{
 try{
  const keyPath=path.join(__dirname,'update-public-key.pem');
  if(!fs.existsSync(keyPath))return {ok:false,error:"Ключ проверки обновлений ещё не настроен."};
  const r=await net.fetch('https://api.github.com/repos/anemens3-oss/VOID-Browser/releases?per_page=20');
  if(!r.ok)throw Error('GitHub '+r.status);
  const releases=await r.json(),current=app.getVersion();
  const rel=releases.find(x=>!x.draft&&!x.tag_name.startsWith('automation-test-')&&(!x.prerelease||current.includes('-')));
  if(!rel)return {ok:true,available:false};
  const manifestAsset=rel.assets.find(a=>a.name==='update-manifest.json'),signatureAsset=rel.assets.find(a=>a.name==='update-manifest.sig');
  if(!manifestAsset||!signatureAsset)throw Error('Нет подписанного манифеста');
  const get=async a=>{
   const u=new URL(a.browser_download_url);
   if(u.hostname!=='github.com'||!u.pathname.startsWith('/anemens3-oss/VOID-Browser/releases/download/'))throw Error('Недопустимый адрес');
   const res=await net.fetch(u.href);if(!res.ok)throw Error('Загрузка манифеста');
   return Buffer.from(await res.arrayBuffer());
  };
  const bytes=await get(manifestAsset),sig=(await get(signatureAsset)).toString();
  if(!crypto.verify(null,bytes,fs.readFileSync(keyPath),Buffer.from(sig,'base64')))throw Error('Неверная подпись');
  const manifest=JSON.parse(bytes);
  if(manifest.test||manifest.tag!==rel.tag_name)throw Error('Неподходящий манифест');
  const newer=require("./version-order")(manifest.version,current)>0;
  if(!newer)return {ok:true,available:false};
  const choice=await dialog.showMessageBox({type:'info',message:'Доступен VOID '+manifest.version,detail:'Открыть страницу проверенного релиза?',buttons:['Позже','Открыть'],cancelId:0});
  if(choice.response===1)await shell.openExternal(rel.html_url);
  return {ok:true,available:true,version:manifest.version};
 }catch(e){return {ok:false,error:e.message}}
};
