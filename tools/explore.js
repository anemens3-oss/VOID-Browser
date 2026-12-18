const {_electron}=require('playwright-core'),path=require('path'),assert=require('node:assert/strict')
let app
const delay=n=>new Promise(r=>setTimeout(r,n))
async function run(){
app=await _electron.launch({executablePath:path.resolve(process.argv[2]||'.tools/electron/electron.exe'),args:[...(process.argv[2]?[]:['.']),'--user-data-dir='+path.resolve('.tools/explore-'+Date.now())]})
const p=await app.firstWindow();p.setDefaultTimeout(5000)
const click=async selector=>{await p.locator(selector).first().click();await delay(600)}
await click('[data-act=welcome]')
await click('.customize')
await p.selectOption('#category','Space')
assert.equal(await p.locator('.tile:visible').count(),3)
await click('.tile:visible .fav')
await p.selectOption('#category','Избранное')
assert.equal(await p.locator('.tile:visible').count(),1)
await click('.tile:visible .tileBtn')
await click('[data-act=collapse]');await click('[data-act=collapse]')
await click('[data-act=new]')
await p.fill('#address','https://www.wikipedia.org/')
await p.press('#address','Enter')
await delay(4300)
let site=app.windows().find(w=>w.url().includes('wikipedia.org'))
assert(site)
const panel=async name=>{await click('nav [data-val=menu]');await click('.wrap [data-val='+name+']')}
const close=()=>click('.wrap [data-act=panel][data-val=""]')
for(let mode of [0,1]){
 await panel('settings')
 await click('[data-act=mode][data-val="'+mode+'"]')
 await close()
 assert(!site.isClosed()&&site.url().includes('wikipedia.org'))
 console.log('live page retained',mode,await site.title())
}
await click('nav [data-act=bookmark]')
for(let v of ['bookmarks','history','privacy','spaces','downloads','keys','studio']){
 await panel(v);console.log(v,await p.locator('h2').innerText())
 if(v==='bookmarks'||v==='history')assert((await p.locator('.wrap').innerText()).includes('Wikipedia'))
 if(v==='studio')await p.selectOption('[data-pref=theme]','dark')
 await close()
}
await click('[data-act=new]')
assert.equal(await p.locator('.shortcuts button[data-val*="wikipedia.org"]').count(),1)
await p.screenshot({path:'release/Build-Logs/dark03.png'})
await p.keyboard.press('Control+Shift+n');await delay(400)
assert(await p.getByText('История этой вкладки не сохраняется').isVisible())
console.log('PASS exploratory')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app?.close())
