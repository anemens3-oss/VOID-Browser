const {app,net,dialog}=require("electron");
const fs=require("node:fs"),path=require("node:path"),{spawn}=require("node:child_process");
const compare=require("./version-order");
const sec=require("./update-security");
const keyPath=path.join(__dirname,"update-public-key.pem");
const api="https://api.github.com/repos/anemens3-oss/VOID-Browser/releases?per_page=20";
function cacheRoot(){return path.join(app.getPath("userData"),"verified-updates");}
function installed(){return process.platform==="win32" && app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;}
async function ask(message,detail,buttons){
 return (await dialog.showMessageBox({type:"info",message,detail,buttons,cancelId:0,defaultId:0})).response;
}
async function launch(file){
 if(!installed())throw Error("Установка доступна только в установленной Windows-версии");
 await new Promise((resolve,reject)=>{
  const child=spawn(file,[],{detached:true,stdio:"ignore",windowsHide:false});
  child.once("error",reject);child.once("spawn",()=>{child.unref();resolve();});
 });
 app.quit();
}
async function cached(dir){
 const bytes=await fs.promises.readFile(path.join(dir,"manifest.json"));
 const sig=await fs.promises.readFile(path.join(dir,"manifest.sig"));
 const tag="v"+path.basename(dir);
 const info=sec.verifyManifest(bytes,sig,fs.readFileSync(keyPath),tag);
 const file=path.join(dir,sec.INSTALLER);
 await sec.verifyFile(file,info.asset);
 return {...info,file};
}
exports.check=async()=>{
 try{
  if(!fs.existsSync(keyPath))throw Error("Ключ проверки обновлений не настроен");
  const response=await net.fetch(api,{signal:AbortSignal.timeout(30000)});
  const releases=JSON.parse((await sec.readLimited(response,2*1024*1024)).toString("utf8"));
  if(!Array.isArray(releases))throw Error("Некорректный ответ GitHub");
  const current=app.getVersion();
  const rel=releases.find(r=>!r.draft && sec.validTag(r.tag_name) && (!r.prerelease||current.includes("-")));
  if(!rel){await ask("Обновления не найдены","","ОК".split());return {ok:true,available:false};}
  const get=async name=>{
   const a=rel.assets?.find(x=>x.name===name);
   if(!a || a.browser_download_url!==sec.assetUrl(rel.tag_name,name))throw Error("Нет подписанного файла "+name);
   const res=await net.fetch(a.browser_download_url,{signal:AbortSignal.timeout(30000)});
   if(!sec.trustedFinalUrl(res.url))throw Error("Недопустимый адрес");
   return sec.readLimited(res,1024*1024);
  };
  const bytes=await get("update-manifest.json"),sig=await get("update-manifest.sig");
  const {manifest,asset}=sec.verifyManifest(bytes,sig,fs.readFileSync(keyPath),rel.tag_name);
  if(compare(manifest.version,current)<=0){await ask("Установлена актуальная версия","","ОК".split());return {ok:true,available:false};}
  if(!installed()){
   await ask("Доступна версия "+manifest.version,"Автоустановка доступна в установленной Windows-версии.",["ОК"]);
   return {ok:true,available:true,version:manifest.version};
  }
  if(await ask("Доступна версия "+manifest.version,"Скачать и проверить подписанный установщик?",["Позже","Обновить сейчас"])!==1)
   return {ok:true,available:true,version:manifest.version};
  const dir=path.join(cacheRoot(),manifest.version),file=path.join(dir,sec.INSTALLER);
  await fs.promises.mkdir(dir,{recursive:true});
  try{await sec.verifyFile(file,asset);}catch{await sec.downloadVerified(net.fetch.bind(net),asset,file);}
  await fs.promises.writeFile(path.join(dir,"manifest.json"),bytes);
  await fs.promises.writeFile(path.join(dir,"manifest.sig"),sig);
  await sec.verifyFile(file,asset);
  if(await ask("Установщик проверен","Браузер будет закрыт. Пользовательские данные сохранятся.",["Позже","Закрыть и установить"])===1){
   await sec.verifyFile(file,asset);await launch(file);
  }
  return {ok:true,available:true,version:manifest.version};
 }catch(e){return {ok:false,error:String(e.message||"Ошибка проверки обновлений")};}
};
exports.rollback=async()=>{
 try{
  if(!installed())throw Error("Возврат доступен для установленной Windows-версии");
  let dirs=[];try{dirs=await fs.promises.readdir(cacheRoot(),{withFileTypes:true});}catch{}
  const versions=dirs.filter(d=>d.isDirectory()&&sec.validTag("v"+d.name)).map(d=>d.name)
   .filter(v=>compare(v,app.getVersion())<0).sort((a,b)=>compare(b,a)).slice(0,20);
  let candidate;
  for(const v of versions){try{candidate=await cached(path.join(cacheRoot(),v));break;}catch{}}
  if(!candidate)throw Error("Проверенный предыдущий установщик отсутствует");
  if(await ask("Вернуть версию "+candidate.manifest.version+"?","Браузер будет закрыт и запущен сохранённый подписанный установщик.",["Отмена","Вернуть"])===1){
   await sec.verifyFile(candidate.file,candidate.asset);await launch(candidate.file);
  }
  return {ok:true};
 }catch(e){return {ok:false,error:String(e.message)};}
};
