import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseIdentity,planPair,verifyCandidate} from '../../scripts/release-pair.mjs';
const signer='a'.repeat(64);
const identity=(packageId,versionCode=1,signerSha256=signer)=>({packageId,versionCode,versionName:'1.0',signerSha256});
const finance=identity('com.lifeatlas.finance',2);
test('release plan preserves installed Atlas package and separates Finance build',()=>{
 for(const [id,variant] of [['com.lifeatlas.app','Debug'],['com.lifeatlas.app.next','Preview']]){
  const plan=planPair(identity(id,49),finance,signer);
  assert.deepEqual(plan.map(({name,packageId,variant,financeOnly})=>({name,packageId,variant,financeOnly})),[{name:'atlas.apk',packageId:id,variant,financeOnly:false},{name:'atlas-finance.apk',packageId:'com.lifeatlas.finance',variant:'Debug',financeOnly:true}]);
 }
});
test('wrong package, signer, or two Atlas variants refuse preflight',()=>{
 assert.throws(()=>planPair(identity('com.lifeatlas.app'),identity('com.lifeatlas.app.next'),signer),/standalone Finance/);
 assert.throws(()=>planPair(identity('com.lifeatlas.app'),finance,'b'.repeat(64)),/signing key/);
 assert.throws(()=>planPair(identity('com.lifeatlas.app'),{...finance,signerSha256:'b'.repeat(64)},signer),/signing key/);
});
test('candidate cannot swap package, rotate certificate or reuse version',()=>{
 assert.equal(verifyCandidate(finance,{...finance,versionCode:3}).versionCode,3);
 for(const candidate of [finance,{...finance,versionCode:1},{...finance,versionCode:3,signerSha256:'b'.repeat(64)},{...finance,versionCode:3,packageId:'com.lifeatlas.app'}])assert.throws(()=>verifyCandidate(finance,candidate));
});
test('APK parser requires one verified signer and valid version',()=>{
 const cert=`Signer #1 certificate SHA-256 digest: ${signer}`;
 const badging="package: name='com.lifeatlas.finance' versionCode='2' versionName='1.0.1'";
 assert.equal(parseIdentity(cert,badging).packageId,'com.lifeatlas.finance');
 assert.throws(()=>parseIdentity(cert+'\n'+cert.replace('#1','#2'),badging));
 assert.throws(()=>parseIdentity(cert,badging.replace("'2'","'0'")));
});

import {readFileSync} from 'node:fs';
test('standalone Finance owns SMS access and main Atlas has no enabled extra launcher aliases',()=>{
 const main=readFileSync('android/app/src/main/AndroidManifest.xml','utf8'),fin=readFileSync('android/app/src/finance/AndroidManifest.xml','utf8');
 assert.doesNotMatch(main,/android.permission.(?:READ_SMS|RECEIVE_SMS)/);
 assert.match(fin,/android.permission.READ_SMS/);assert.match(fin,/android.permission.RECEIVE_SMS/);
 assert.doesNotMatch(fin,/android.permission.RECORD_AUDIO|activity-alias|atlas" android:host="assistant/);
 const aliases=[...main.matchAll(/<activity-alias\b[^>]*>/g)];
 assert.equal(aliases.length,3);for(const alias of aliases)assert.match(alias[0],/android:enabled="false"/);
});
