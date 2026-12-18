const {_electron}=require("playwright-core"),path=require('path')
let app
async function test(){
app=await _electron.launch({executablePath:path.resolve(process.argv[2]||'.tools/electron/electron.exe'),args:[...(process.argv[2]?[]:['.']),'--user-data-dir='+path.resolve('.tools/full-'+Date.now())]})
let shell=await app.firstWindow()
await shell.click('[data-act=welcome]')
await app.context().route('https://void.test/**',r=>r.fulfill({contentType:'text/html',body:'<button onclick="document.documentElement.requestFullscreen()">Full</button>'}))
await shell.fill('#address','https://void.test/');await shell.press('#address','Enter')
await new Promise(r=>setTimeout(r,1500))
let w=app.windows().find(w=>w.url().startsWith('https://void.test/'))
if(!w)throw Error('Missing fixture')
await w.click('button',{timeout:5000})
for(let state of [true,false]){
 await new Promise(r=>setTimeout(r,1000))
 console.log('expected',state,'document',await w.evaluate(()=>!!document.fullscreenElement),'window',await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()))
 if(state)await w.keyboard.press('Escape')
}
}
test().catch(console.error).finally(()=>app?.close())
