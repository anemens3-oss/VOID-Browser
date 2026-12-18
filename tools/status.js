const {_electron}=require('playwright-core')
const path=require('node:path')
let app
async function run(){
  app=await _electron.launch({executablePath:process.argv[2],args:['--user-data-dir='+path.resolve('.tools/status-'+Date.now())]})
  let p=await app.firstWindow()
  await p.waitForSelector('[data-act=welcome]')
  await p.evaluate(()=>window.void.command('welcome'))
  await app.evaluate(({session})=>{
    global.responses=[]
    session.fromPartition('persist:void').webRequest.onCompleted(d=>{
      if(d.resourceType==='mainFrame')global.responses.push([new URL(d.url).hostname,d.statusCode])
    })
  })
  for(let host of ['www.reddit.com','www.google.com','github.com','mail.google.com','www.wikipedia.org']){
    await p.evaluate(host=>window.void.command('go','https://'+host+'/'),host)
    for(let i=0;i<80;i++){
      await new Promise(r=>setTimeout(r,200))
      if(await app.evaluate(()=>global.responses.length>0))break
    }
    console.log(host,await app.evaluate(()=>global.responses.splice(0)))
  }
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app?.close())
