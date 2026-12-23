// Offline-only preflight. Obtain model/runtime and digests from reviewed upstream release independently.
// node scripts/verify-neural-voice-pack.mjs <manifest.json>
import {readFileSync,createReadStream,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const manifest=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(manifest.model!=="kokoro-en-v0_19")throw Error("Unexpected model identity");
const aar=resolve(manifest.aar),assets=resolve(manifest.assets);
const expected=['aar','model.onnx','voices.bin','tokens.txt','lexicon.txt','LICENSE'];
for(const name of expected){
 const path=name==='aar'?aar:join(assets,'atlas-neural-voice',name);
 const digest=manifest.sha256?.[name];
 if(typeof digest!=='string'||!/^[a-f0-9]{64}$/i.test(digest)||!statSync(path).isFile())throw Error('Missing approved file or SHA256: '+name);
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
 if(hash.digest('hex')!==digest.toLowerCase())throw Error('Digest mismatch: '+name);
}
console.log('All expected model, license and runtime files match the supplied digest manifest. Review ABI compatibility and source/license before build.');
