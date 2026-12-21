import fs from 'node:fs';
import crypto from 'node:crypto';
fs.mkdirSync('.tools/release-secrets',{recursive:true});
const privatePath='.tools/release-secrets/update-signing.pem',publicPath='src/update-public-key.pem';
if(fs.existsSync(privatePath)||fs.existsSync(publicPath))throw Error('Existing key will not be overwritten');
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(privatePath,privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'});
fs.writeFileSync(publicPath,publicKey.export({format:'pem',type:'spki'}),{flag:'wx'});
console.log('Public key saved. Private key stays in ignored .tools/release-secrets/update-signing.pem. Add it as UPDATE_SIGNING_KEY in GitHub Actions secrets.');
