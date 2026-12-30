const {app,BrowserWindow,ipcMain}=require("electron");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const dir=fs.mkdtempSync(path.resolve(".tools/startup-failure-"));
app.setPath("userData",path.join(dir,"profile"));
app.enableSandbox();
fs.writeFileSync(path.join(dir,"index.html"),'<!doctype html><link rel="stylesheet" href="missing.css"><p>Fixture</p>');
app.whenReady().then(()=>{
 const w=new BrowserWindow({show:false,webPreferences:{preload:path.resolve("src/preload.js"),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 const timer=setTimeout(()=>{console.error("Missing stylesheet was not reported");app.exit(1)},5000);
 ipcMain.on("startup-failed",event=>{
  assert.equal(event.sender,w.webContents);clearTimeout(timer);
  console.log("Missing stylesheet reported before window display");app.exit(0);
 });
 w.loadFile(path.join(dir,"index.html"));
});
