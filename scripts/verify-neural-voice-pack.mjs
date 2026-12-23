// Offline-only preflight. Obtain model/runtime and digests from reviewed upstream release independently.
// node scripts/verify-neural-voice-pack.mjs <manifest.json>
import {readFileSync,createReadStream,statSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const manifest=JSON.parse(readFileSync(process.argv[2],'utf8'));
const locked=JSON.parse(readFileSync(new URL('./neural-voice-lock.json',import.meta.url),'utf8'));
if(manifest.model!=="kokoro-int8-en-v0_19"||manifest.runtime!=="1.13.8"||manifest.sha256?.aar!=="b22c3fc1b6a45666d28892bb2f7694beeb77a8362d7ebd77c1a5431ec9435471")throw Error("Unexpected model identity");
const aar=resolve(manifest.aar),assets=resolve(manifest.assets);
const expected=Object.keys(locked.sha256);
if(JSON.stringify(readdirSync(join(assets,'atlas-neural-voice')).sort())!==JSON.stringify(expected.filter(n=>n!=='aar').sort()))throw Error('Unexpected or missing voice assets');
for(const name of expected){
 const path=name==='aar'?aar:join(assets,'atlas-neural-voice',name);
 const digest=manifest.sha256?.[name];
 if(digest!==locked.sha256[name]||typeof digest!=='string'||!/^[a-f0-9]{64}$/i.test(digest)||!statSync(path).isFile())throw Error('Missing approved file or SHA256: '+name);
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
 if(hash.digest('hex')!==digest.toLowerCase())throw Error('Digest mismatch: '+name);
}
console.log('All expected model, license and runtime files match the supplied digest manifest. Publisher-derived locked digests verified; Android runtime/device testing is separate.');
