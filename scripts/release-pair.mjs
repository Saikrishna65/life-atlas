/** Local release preparation. Never publishes, creates a signing key, or performs live data tests. */
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,mkdirSync,copyFileSync,writeFileSync,statSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const MAIN_IDS=['com.lifeatlas.app','com.lifeatlas.app.next'];
const FINANCE_ID='com.lifeatlas.finance';
const CERT=/^[a-f0-9]{64}$/;
export function parseIdentity(certs,badging){
 const signers=[...certs.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})\s*$/gmi)].map(m=>m[1].toLowerCase());
 const identity=badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
 if(signers.length!==1||!identity)throw Error('APK identity or single signer could not be verified.');
 const versionCode=Number(identity[2]);
 if(!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2147483647)throw Error('Invalid APK version.');
 return {packageId:identity[1],versionCode,versionName:identity[3],signerSha256:signers[0]};
}
export function planPair(atlas,finance,signer){
 if(!MAIN_IDS.includes(atlas.packageId)||finance.packageId!==FINANCE_ID)throw Error('Supply previous Atlas and standalone Finance APKs, not two Atlas variants.');
 if(!CERT.test(signer)||atlas.signerSha256!==signer||finance.signerSha256!==signer)throw Error('Previous APKs and preserved signing key must match; do not rotate keys or uninstall an existing app.');
 return [
  {name:'atlas.apk',packageId:atlas.packageId,variant:atlas.packageId.endsWith('.next')?'Preview':'Debug',financeOnly:false,previous:atlas},
  {name:'atlas-finance.apk',packageId:FINANCE_ID,variant:'Debug',financeOnly:true,previous:finance}
 ];
}
export function verifyCandidate(previous,next){
 if(next.packageId!==previous.packageId)throw Error('APK package changed.');
 if(next.signerSha256!==previous.signerSha256||!CERT.test(next.signerSha256))throw Error('APK signer changed.');
 if(next.versionCode<=previous.versionCode)throw Error('APK version must increase.');
 return next;
}
function toolOutput(command,args){return execFileSync(command,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});}
function run(command,args,env){const result=spawnSync(command,args,{stdio:'inherit',env});if(result.error||result.status!==0)throw Error(`Release step failed: ${command} ${args.join(' ')}`);}
function apkIdentity(file,aapt,apksigner){return parseIdentity(toolOutput(apksigner,['verify','--print-certs',file]),toolOutput(aapt,['dump','badging',file]));}
function requireFile(file,label){if(!file||!existsSync(file)||!statSync(file).isFile())throw Error(`${label} is missing. Stop rather than create a replacement.`);return path.resolve(file);}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const [mode,oldAtlasArg,oldFinanceArg,outArg='work/release-pair']=process.argv.slice(2);
 if(!['--preflight','--build'].includes(mode))throw Error('Usage: node scripts/release-pair.mjs --preflight|--build PREVIOUS_ATLAS.apk PREVIOUS_FINANCE.apk [output-directory]');
 const oldAtlas=requireFile(oldAtlasArg,'Previous Atlas APK'),oldFinance=requireFile(oldFinanceArg,'Previous Finance APK');
 const store=requireFile(process.env.ATLAS_SIGNING_STORE,'Preserved signing keystore');
 const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT;
 if(!sdk)throw Error('Android SDK unavailable. No build started.');
 const aapt=requireFile(path.join(sdk,'build-tools/34.0.0/aapt'),'aapt'),apksigner=requireFile(path.join(sdk,'build-tools/34.0.0/apksigner'),'apksigner');
 const cert=toolOutput('keytool',['-J-Duser.language=en','-list','-v','-keystore',store,'-storepass','android','-alias','androiddebugkey']);
 if(!/Entry type: PrivateKeyEntry/.test(cert))throw Error('Preserved signing entry is not a private key.');
 const signer=cert.match(/SHA256:\s*([A-Fa-f0-9:]+)/)?.[1]?.replaceAll(':','').toLowerCase();
 const plan=planPair(apkIdentity(oldAtlas,aapt,apksigner),apkIdentity(oldFinance,aapt,apksigner),signer??'');
 const versions=readFileSync('android/app/build.gradle','utf8').match(/versionCode\s*\(financeOnly\s*\?\s*(\d+)\s*:\s*(\d+)\)/);
 if(!versions||Number(versions[2])<=plan[0].previous.versionCode||Number(versions[1])<=plan[1].previous.versionCode)throw Error('Increase versionCode before building.');
 console.log(JSON.stringify({plan:plan.map(({name,packageId,variant,previous})=>({name,packageId,variant,previousVersion:previous.versionCode})),signerSha256:signer,neuralVoice:false},null,2));
 if(mode==='--preflight')process.exit(0);
 const out=path.resolve(outArg);
 if(existsSync(out))throw Error('Release output already exists. Choose a new directory; previous artifacts will not be overwritten.');
 mkdirSync(out,{recursive:true});
 const reports=[];
 for(const item of plan){
  const env={...process.env,ATLAS_SIGNING_STORE:store};
  for(const key of Object.keys(env))if(key.startsWith('ATLAS_NEURAL_TTS_')||key==='ATLAS_FINANCE_ONLY')delete env[key];
  if(item.financeOnly)env.ATLAS_FINANCE_ONLY='1';
  run('npm',['run',item.financeOnly?'build:finance':'build:mobile'],env);
  run('npx',['--no-install','cap','sync','android'],env);
  run('bash',['android/gradlew','-p','android','--no-daemon',':app:clean'],env);
  const gradle=['android/gradlew','-p','android','--no-daemon'];
  // Finance has a different manifest. Run its bank/SMS tests rather than the
  // main-app manifest/gallery tests a second time.
  run('bash',[...gradle,`:app:test${item.variant}UnitTest`,...(item.financeOnly?['--tests','com.lifeatlas.app.Finance*Test','--tests','com.lifeatlas.app.BankAlertFilterTest']:[])],env);
  run('bash',[...gradle,`:app:assemble${item.variant}`],env);
  const variant=item.variant.toLowerCase(),apk=path.join('android/app/build/outputs/apk',variant,`app-${variant}.apk`);
  const verified=verifyCandidate(item.previous,apkIdentity(apk,aapt,apksigner));
  const destination=path.join(out,item.name);copyFileSync(apk,destination);
  reports.push({file:item.name,...verified,sha256:createHash('sha256').update(readFileSync(destination)).digest('hex')});
 }
 writeFileSync(path.join(out,'verification.json'),JSON.stringify({reports,installMode:'verified update against supplied references',deviceTesting:'pending'},null,2)+'\n');
 console.log('Two verified local APKs prepared. Nothing published. Phone testing is still required.');
}
