const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {safeStorage}=require("electron");
function parseCsv(text){
 text=text.replace(/^\uFEFF/,"");const rows=[];let row=[],field="",quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
  if(c==='"'&&!field&&!closed){quoted=true;continue;}
  if(c===","||c==="\n"||c==="\r"){
   row.push(field);field="";closed=false;
   if(c!==","){if(c==="\r"&&text[i+1]==="\n")i++;rows.push(row);row=[];}
   if(rows.length>20001||row.length>100)throw Error("Слишком большой CSV");
  }else{if(closed||c==='"')throw Error("Некорректный CSV");field+=c;}
 }
 if(quoted)throw Error("Незакрытая кавычка CSV");
 if(field||row.length||closed){row.push(field);rows.push(row);}
 return rows;
}
function parsePasswords(text){
 const rows=parseCsv(text),head=(rows.shift()||[]).map(x=>x.trim().toLowerCase());
 const url=head.indexOf("url"),user=head.indexOf("username"),pass=head.indexOf("password");
 if(url<0||user<0||pass<0)throw Error("Нужны столбцы url, username, password");
 const result=[];
 for(const r of rows){
  try{
   const u=new URL(r[url]);
   if(!["https:","http:"].includes(u.protocol)||u.username||u.password||!r[pass]||r[pass].length>4096)continue;
   result.push({url:u.origin+u.pathname,username:String(r[user]||"").slice(0,1024),password:r[pass]});
  }catch{}
 }
 return result;
}
class Vault{
 constructor(dir){this.file=path.join(dir,"password-vault.bin");}
 ready(){try{return safeStorage.isEncryptionAvailable()&&safeStorage.getSelectedStorageBackend?.()!=="basic_text";}catch{return false;}}
 load(){
  if(!this.ready())throw Error("Защищённое хранилище недоступно");
  if(!fs.existsSync(this.file))return [];
  const data=JSON.parse(safeStorage.decryptString(fs.readFileSync(this.file)));
  if(!Array.isArray(data))throw Error("Повреждено хранилище");
  return data;
 }
 save(rows){
  if(!this.ready())throw Error("Защищённое хранилище недоступно");
  fs.mkdirSync(path.dirname(this.file),{recursive:true});
  const tmp=this.file+"."+crypto.randomUUID()+".tmp";
  try{fs.writeFileSync(tmp,safeStorage.encryptString(JSON.stringify(rows)),{mode:0o600,flag:"wx"});fs.renameSync(tmp,this.file);}
  finally{try{fs.rmSync(tmp,{force:true});}catch{}}
 }
 importFile(file){
  if(fs.statSync(file).size>5*1024*1024)throw Error("CSV больше 5 МБ");
  const incoming=parsePasswords(fs.readFileSync(file,"utf8")),rows=this.load();
  const key=r=>JSON.stringify([r.url,r.username]);
  const seen=new Set(rows.map(key));let added=0;
  for(const r of incoming){if(seen.has(key(r)))continue;if(rows.length>=20000)throw Error("Хранилище заполнено");
   seen.add(key(r));rows.push({...r,id:crypto.randomUUID()});added++;}
  this.save(rows);return {added,skipped:incoming.length-added};
 }
 list(query=""){const q=String(query).toLowerCase().slice(0,200);return this.load().filter(r=>(r.url+" "+r.username).toLowerCase().includes(q)).slice(0,200).map(({id,url,username})=>({id,url,username}));}
 password(id){return this.load().find(r=>r.id===id)?.password;}
}
module.exports={Vault,parseCsv,parsePasswords};
