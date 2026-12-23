import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyGoogleIdToken,nativeTaskAllowed,atlasTokenHash} from '../../src/lib/account/native-google';
import {financeTokenHash} from '../../src/lib/account/finance-session';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const keys=[{...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'}];
const now=Date.now(), expected={clientId:'atlas-test.apps.googleusercontent.com',nonce:'fixture-nonce',email:'owner@example.test'};
const claims={iss:'https://accounts.google.com',aud:expected.clientId,nonce:expected.nonce,email:expected.email,email_verified:true,sub:'test-subject',iat:Math.floor(now/1000),exp:Math.floor(now/1000)+300};
function token(changes:object={},header:object={}){
 const payload=[{alg:'RS256',kid:'test',...header},{...claims,...changes}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
 return payload+'.'+sign('RSA-SHA256',Buffer.from(payload),privateKey).toString('base64url');
}
test('native Google verifies a signed owner token with the original challenge',()=>assert.deepEqual(verifyGoogleIdToken(token(),keys,expected,now),{sub:'test-subject',email:expected.email}));
test('native Google rejects wrong audiences, issuers, owners, nonce, expired or stale tokens',()=>{
 for(const change of [{aud:'other'},{iss:'https://evil.example'},{email:'other@example.test'},{email_verified:false},{nonce:'replayed'},{exp:1},{iat:1},{iat:Math.floor(now/1000)+1000}])
  assert.throws(()=>verifyGoogleIdToken(token(change),keys,expected,now));
});
test('native Google rejects unsigned, wrong-key and modified tokens',()=>{
 for(const input of [token({}, {alg:'none'}),token({}, {kid:'unknown'}),token().replace(/\.[^.]+$/,'.AA')])assert.throws(()=>verifyGoogleIdToken(input,keys,expected,now));
});
test('app sessions have independent hash namespaces and task permissions',()=>{
 assert.notEqual(atlasTokenHash('same'),financeTokenHash('same'));
 assert.equal(nativeTaskAllowed('finance','finance'),true);
 assert.equal(nativeTaskAllowed('finance','travel-story'),false);
 assert.equal(nativeTaskAllowed('atlas','finance'),false);
 assert.equal(nativeTaskAllowed('atlas','chat'),true);
});
