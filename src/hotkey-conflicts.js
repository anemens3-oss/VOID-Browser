const reserved=new Set(["Alt+Tab","Alt+F4","Ctrl+Alt+Delete","Win+KeyL","Win+KeyD","Win+KeyE","Win+KeyR","Win+KeyX","Win+Tab","Escape"]);
function entries(p){
 const out=[];
 for(const [id,key] of Object.entries(p.keys||{}))if(key)out.push([key,id]);
 for(const [id,key] of Object.entries(p.altKeys||{}))if(key)out.push([key,id+":alt"]);
 for(const c of p.customHotkeys||[]){
  if(c.shortcut)out.push([c.shortcut,"custom:"+c.id]);
  if(c.altShortcut)out.push([c.altShortcut,"custom:"+c.id+":alt"]);
 }
 return out;
}
function issues(p){
 const groups=new Map(),out=new Map();
 for(const [key,id] of entries(p)){
  if(reserved.has(key)||(key==="F5"&&id!=="reload"))out.set("reserved:"+key+":"+id,{key,ids:[id]});
  const prev=groups.get(key)||[];
  for(const other of prev){const ids=[other,id].sort();out.set(JSON.stringify([key,...ids]),{key,ids});}
  groups.set(key,[...prev,id]);
 }
 return out;
}
exports.newConflicts=(before,after)=>{
 const old=issues(before);
 return [...issues(after)].filter(([k])=>!old.has(k)).map(([,v])=>v);
};
