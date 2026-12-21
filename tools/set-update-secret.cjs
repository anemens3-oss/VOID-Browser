// Input token is inherited from the credential manager, never printed.
const fs=require('node:fs');
(async()=>{
 const sodium=require('../.tools/release-api/node_modules/libsodium-wrappers');await sodium.ready;
 const base='https://api.github.com/repos/anemens3-oss/VOID-Browser/actions/secrets';
 const headers={Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'};
 const response=await fetch(base+'/public-key',{headers});if(!response.ok)throw Error('Secret permission '+response.status);
 const key=await response.json();
 const secret=fs.readFileSync('.tools/release-secrets/update-signing.pem','utf8');
 const encrypted=sodium.crypto_box_seal(sodium.from_string(secret),sodium.from_base64(key.key,sodium.base64_variants.ORIGINAL));
 const result=await fetch(base+'/UPDATE_SIGNING_KEY',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({key_id:key.key_id,encrypted_value:sodium.to_base64(encrypted,sodium.base64_variants.ORIGINAL)})});
 if(!result.ok)throw Error('Secret write '+result.status);
 console.log('UPDATE_SIGNING_KEY configured using GitHub sealed encryption.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
