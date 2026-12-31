import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=process.cwd();
const cmd=process.argv[2];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const config=read('release-config.json');
const token=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
const api='https://api.github.com/repos/anemens3-oss/VOID-Browser';
async function request(url,method='GET',body){
 const res=await fetch(url,{method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 if(!res.ok)throw Error(method+' '+url+' '+res.status+' '+(await res.text()).slice(0,200));
 return res.status===204?null:res.json();
}
export function verifyEnvelope(bytes,signature,key){
 return crypto.verify(null,bytes,key,Buffer.from(signature,'base64'));
}
export function compareVersions(a,b){
 const parse=v=>{const m=/^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/.exec(v);if(!m)throw Error('Invalid version');return [+m[1],+m[2],+m[3],m[4]?({alpha:0,beta:1,rc:2}[m[4]]):3,+(m[5]||0)]};
 const x=parse(a),y=parse(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0;
}
if(cmd==='version'){
 const v=process.argv[3]||config.version;
 compareVersions(v,v);
 config.version=v;
 const pkg=read('package.json');pkg.version=v;write('package.json',pkg);
 const lock=read('package-lock.json');lock.version=v;lock.packages[''].version=v;write('package-lock.json',lock);
 const gradle='android/app/build.gradle';let g=fs.readFileSync(gradle,'utf8');
 g=g.replace(/versionName '[^']+'/,"versionName '"+v+"'").replace(/versionCode \d+/,'versionCode '+config.androidVersionCode).replace(/\s+versionNameSuffix '-tv'/,'');
 fs.writeFileSync(gradle,g);
 const project='ios/VOID.xcodeproj/project.pbxproj';
 fs.writeFileSync(project,fs.readFileSync(project,'utf8').replace(/MARKETING_VERSION = [^;]+;/g,'MARKETING_VERSION = '+v.split('-')[0]+';').replace(/CURRENT_PROJECT_VERSION = \d+;/g,'CURRENT_PROJECT_VERSION = '+config.androidVersionCode+';'));
 write('release-config.json',config);
 const changelog=fs.existsSync('CHANGELOG.md')?fs.readFileSync('CHANGELOG.md','utf8'):'# Changelog\n';
 const title='## '+v;
 if(!changelog.includes(title))fs.writeFileSync('CHANGELOG.md',changelog+'\n'+title+'\n\n'+execFileSync('git',['log','-10','--pretty=format:- %s'],{encoding:'utf8'})+'\n');
}
if(cmd==='manifest'){
 const dir=process.argv[3]||'release-assets';
 const test=process.env.TEST_RELEASE==='true';
 let privateKey=process.env.UPDATE_SIGNING_KEY;
 const pinned=process.env.SIGNING_MODE==='pinned';
 if(test && !pinned)privateKey=crypto.generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'});
 if(!privateKey)throw Error('UPDATE_SIGNING_KEY is required');
 const tag=process.env.RELEASE_TAG||'v'+config.version;
 const assets=fs.readdirSync(dir).filter(n=>/\.(exe|apk|AppImage|deb|tar\.gz)$/.test(n)||(test && n==='automation-fixture.txt')).map(name=>{
  const data=fs.readFileSync(path.join(dir,name));
  return {name,size:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex'),url:'https://github.com/anemens3-oss/VOID-Browser/releases/download/'+tag+'/'+encodeURIComponent(name)};
 });
 if(!test && !assets.length)throw Error('No verified build assets');
 const manifest=Buffer.from(JSON.stringify({schema:1,version:config.version,tag,test,commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),createdAt:new Date().toISOString(),assets}));
 let signature;
 try {signature=crypto.sign(null,manifest,privateKey).toString('base64');}
 catch {throw Error('UPDATE_SIGNING_KEY cannot sign Ed25519 data');}
 if(pinned && !verifyEnvelope(manifest,signature,fs.readFileSync('src/update-public-key.pem')))
   throw Error('Signing key does not match pinned public key');
 fs.writeFileSync(path.join(dir,'update-manifest.json'),manifest);
 fs.writeFileSync(path.join(dir,'update-manifest.sig'),signature);
 fs.writeFileSync(path.join(dir,'SHA256SUMS.txt'),assets.map(a=>a.sha256+'  '+a.name).join('\n')+'\n');
 if(test && !pinned)fs.writeFileSync(path.join(dir,'test-public-key.pem'),crypto.createPublicKey(privateKey).export({format:'pem',type:'spki'}));
 console.log(pinned?'Manifest signature verified with pinned public key':'Test manifest signed');
}
if(cmd==='publish'){
 const dir=process.argv[3]||'release-assets',test=process.env.TEST_RELEASE==='true',tag=process.env.RELEASE_TAG||'v'+config.version;
 if(!token)throw Error('GITHUB_TOKEN required');
 const existing=await request(api+'/releases?per_page=100');
 if(existing.some(r=>r.tag_name===tag))throw Error('Version already published');
 const key=test && process.env.SIGNING_MODE!=='pinned'?fs.readFileSync(path.join(dir,'test-public-key.pem')):fs.readFileSync('src/update-public-key.pem');
 if(!verifyEnvelope(fs.readFileSync(path.join(dir,'update-manifest.json')),fs.readFileSync(path.join(dir,'update-manifest.sig'),'utf8'),key))throw Error('Invalid manifest signature');
 const manifest=read(path.join(dir,'update-manifest.json'));
 if(manifest.test!==test || manifest.tag!==tag)throw Error('Manifest release identity mismatch');
 if(test && !manifest.assets.length)throw Error('Test must include a checksum fixture');
 for(const asset of manifest.assets){
   const bytes=fs.readFileSync(path.join(dir,asset.name));
   if(bytes.length!==asset.size || crypto.createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw Error('Invalid hash or size');
 }
 console.log('Manifest signature, asset sizes and SHA-256 verified');
 const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const release=await request(api+'/releases','POST',{tag_name:tag,target_commitish:sha,name:test?'Automation test '+tag:'P · A · E · S '+config.version,draft:true,prerelease:test||config.version.includes('-'),body:(test?'Automation test. Not an installable product release.\n\n':'')+fs.readFileSync('CHANGELOG.md','utf8')});
 for(const name of fs.readdirSync(dir)){
   const data=fs.readFileSync(path.join(dir,name));
   const res=await fetch(release.upload_url.split('{')[0]+'?name='+encodeURIComponent(name),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:data});
   if(!res.ok)throw Error('Upload failed '+name);
   const asset=await res.json();
   const downloaded=await fetch(asset.url,{headers:{Authorization:'Bearer '+token,Accept:'application/octet-stream'}});
   if(!downloaded.ok || !Buffer.from(await downloaded.arrayBuffer()).equals(data))throw Error('Download verification failed '+name);
   console.log('Uploaded and downloaded identical asset: '+name);
 }
 if(!test)await request(api+'/releases/'+release.id,'PATCH',{draft:false});
 console.log(release.html_url);
}
