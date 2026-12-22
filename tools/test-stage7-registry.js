const assert=require("node:assert/strict");
const Module=require("node:module");
const {EventEmitter}=require("node:events");
const ipcMain=new EventEmitter();
const original=Module._load;
Module._load=function(name,...args){
 if(name==="electron")return {ipcMain,nativeImage:{}};
 return original.call(this,name,...args);
};
let Registry;
try {Registry=require("../src/media");} finally {Module._load=original;}
function tab(id,priv=false){
 const wc={mainFrame:{},muted:false,commands:[],isAudioMuted(){return this.muted;},
  setAudioMuted(v){this.muted=v;},send(...v){this.commands.push(v);},isDestroyed(){return false;}};
 return {id,private:priv,url:"https://example.com/"+id,title:"Tab "+id,view:{webContents:wc}};
}
const tabs=[tab(1),tab(2),tab(3,true)];
let changes=0;const registry=new Registry(()=>tabs,()=>changes++);
function update(t,extra={}){const wc=t.view.webContents;ipcMain.emit("media-update",{sender:wc,senderFrame:wc.mainFrame},{playing:true,title:"Track",time:5,duration:20,volume:0.5,...extra});}
tabs.forEach(t=>update(t));
assert.equal(registry.list(false,2).length,2);
assert.equal(registry.list(false,2).find(x=>x.active).tabId,2);
assert.equal(registry.list(true,3).length,1);
registry.act({id:3,op:"toggle"},false);
assert.equal(tabs[2].view.webContents.commands.length,0);
registry.act({id:1,op:"pauseOthers"},false);
assert.deepEqual(tabs[1].view.webContents.commands,[["media-command","pause"]]);
assert.equal(tabs[2].view.webContents.commands.length,0);
registry.act({id:1,op:"mute"},false);
assert.equal(tabs[0].view.webContents.muted,true);
registry.act({id:1,op:"mute"},false);
assert.equal(tabs[0].view.webContents.muted,false);
registry.remove(tabs[0]);
assert.equal(registry.list(false,2).length,1);
ipcMain.emit("media-update",{sender:tabs[1].view.webContents,senderFrame:{}},{playing:true});
assert.ok(changes>0);
console.log("Stage 7 media registry tests passed");
