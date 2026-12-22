import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {encryptCredential,decryptCredential} from '../../src/lib/account/credential-vault';
import {isCredentialProvider,validatedCredential} from '../../src/lib/account/credential-fields';
test('encrypted credentials are bound to account and provider, with randomized authenticated ciphertext',()=>{
 const key=randomBytes(32),data={apiKey:'fixture-not-a-real-key'};
 const cipher=encryptCredential('subject-a','gemini',data,key);
 assert.notEqual(cipher,encryptCredential('subject-a','gemini',data,key));
 assert(!cipher.includes(data.apiKey));
 assert.deepEqual(decryptCredential('subject-a','gemini',cipher,key),data);
 assert.throws(()=>decryptCredential('subject-b','gemini',cipher,key));
 assert.throws(()=>decryptCredential('subject-a','grok',cipher,key));
 assert.throws(()=>decryptCredential('subject-a','gemini',cipher,randomBytes(32)));
 const bytes=Buffer.from(cipher,'base64url');bytes[bytes.length-1]^=1;
 assert.throws(()=>decryptCredential('subject-a','gemini',bytes.toString('base64url'),key));
});
test('credentials reject unrecognized providers, fields, and malformed input',()=>{
 assert(!isCredentialProvider('__proto__'));assert(!isCredentialProvider('databaseUrl'));
 assert.throws(()=>validatedCredential('gemini',{apiKey:'x',ownerId:'other'}));
 assert.throws(()=>validatedCredential('gemini',{apiKey:''}));
 assert.throws(()=>validatedCredential('gemini',{apiKey:'x\ny'}));
 assert.throws(()=>validatedCredential('r2Private',{accessKeyId:'x'}));
 assert.deepEqual(validatedCredential('grok',{apiKey:' fixture '}),{apiKey:'fixture'});
});
test('Finance bearer and cross-origin requests cannot restore account credentials',async()=>{
 const {POST}=await import('../../src/app/api/account/credentials/route');
 const origin='https://atlas.example', original={...process.env};
 Object.assign(process.env,{ATLAS_ACCOUNT_ORIGIN:origin,ATLAS_ACCOUNT_MASTER_KEY:randomBytes(32).toString('hex'),ATLAS_GOOGLE_CLIENT_ID:'fixture',ATLAS_GOOGLE_CLIENT_SECRET:'fixture',ATLAS_ACCOUNT_EMAIL:'owner@example.com'});
 try{
  const call=(headers:Record<string,string>)=>POST(new Request(origin+'/api/account/credentials',{method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Account':'1',Origin:origin,...headers},body:JSON.stringify({action:'restore',provider:'gemini'})}));
  assert.equal((await call({Authorization:'Bearer fixture'})).status,403);
  assert.equal((await call({Origin:'https://wrong.example'})).status,403);
  const noSession=await call({});assert.equal(noSession.status,401);
  assert.match(noSession.headers.get('Cache-Control')||'',/no-store/);
 }finally{for(const key of Object.keys(process.env)){if(!(key in original))delete process.env[key];}Object.assign(process.env,original);}
});
