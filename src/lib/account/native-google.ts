import {createHash,createPublicKey,randomBytes,verify,type JsonWebKey} from 'node:crypto';
import {accountConfig,seal,unseal,verifiedOwner,type AccountSession} from './security';
import {financeBearer,financeTokenHash,readFinanceSession,revokeFinanceSession,validFinanceProof} from './finance-session';
export type NativeScope='atlas'|'finance';
type Challenge={nonce:string;scope:NativeScope;expires:number};
export const nativeScope=(s:unknown):s is NativeScope=>s==='atlas'||s==='finance';
const hash=(purpose:string,value:string)=>createHash('sha256').update(purpose+':'+value).digest('hex');
export const atlasTokenHash=(token:string)=>hash('atlas-native-session',token);
export const nativeGoogleEnabled=()=>process.env.ATLAS_NATIVE_GOOGLE_ENABLED==='true';
export function createNativeChallenge(scope:NativeScope){
 if(!nativeGoogleEnabled())throw Error('Native Google sign-in is not configured.');
 const config=accountConfig(),nonce=randomBytes(32).toString('base64url'),expires=Date.now()+300000;
 return {nonce,expires,clientId:config.clientId,challenge:seal({nonce,scope,expires},'native-google-challenge',config.key)};
}
export function verifyGoogleIdToken(token:string,keys:(JsonWebKey&{kid?:string;alg?:string;use?:string})[],expected:{clientId:string;nonce:string;email:string},now=Date.now()){
 if(typeof token!=='string'||token.length>8192)throw Error('Invalid Google token.');
 const parts=token.split('.');
 if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p)))throw Error('Invalid Google token.');
 const [head,body,sig]=parts;
 const header=JSON.parse(Buffer.from(head,'base64url').toString('utf8'));
 if(header.alg!=='RS256'||typeof header.kid!=='string')throw Error('Invalid Google signature.');
 const key=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 if(!key||!verify('RSA-SHA256',Buffer.from(head+'.'+body),createPublicKey({key,format:'jwk'}),Buffer.from(sig,'base64url')))throw Error('Invalid Google signature.');
 const claims=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
 if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==expected.clientId||claims.nonce!==expected.nonce||
    !Number.isSafeInteger(claims.exp)||claims.exp*1000<=now||!Number.isSafeInteger(claims.iat)||claims.iat*1000>now+60000||claims.iat*1000<now-600000||
    !verifiedOwner(claims,expected.email))throw Error('Google account or sign-in request is invalid.');
 return {sub:claims.sub as string,email:expected.email};
}
export async function exchangeNativeGoogle(challenge:string,idToken:string){
 if(!nativeGoogleEnabled())throw Error('Native Google sign-in is not configured.');
 const config=accountConfig(),flow=unseal<Challenge>(challenge,'native-google-challenge',config.key);
 if(!nativeScope(flow.scope)||!validFinanceProof(flow.nonce)||!Number.isSafeInteger(flow.expires)||flow.expires<=Date.now())throw Error('Sign-in expired.');
 const response=await fetch('https://www.googleapis.com/oauth2/v3/certs',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Google verification unavailable.');
 const {keys}=await response.json();
 if(!Array.isArray(keys))throw Error('Google verification unavailable.');
 const profile=verifyGoogleIdToken(idToken,keys,{clientId:config.clientId,nonce:flow.nonce,email:config.email});
 const {default:prisma}=await import('../prisma');
 const token=randomBytes(32).toString('base64url'),now=new Date();
 await prisma.$transaction(async db=>{
  if(flow.expires<=Date.now())throw Error('Sign-in expired.');
  await db.atlasNativeLoginUse.deleteMany({where:{expiresAt:{lte:now}}});
  // Unique primary key makes concurrent replay fail closed in this transaction.
  await db.atlasNativeLoginUse.create({data:{nonceHash:hash('atlas-google-nonce',flow.nonce),expiresAt:new Date(flow.expires)}});
  const data={subject:profile.sub,email:profile.email,expiresAt:new Date(Date.now()+90*86400000)};
  if(flow.scope==='finance')await db.financeDeviceSession.create({data:{...data,tokenHash:financeTokenHash(token)}});
  else await db.atlasNativeDeviceSession.create({data:{...data,tokenHash:atlasTokenHash(token)}});
 });
 return {token,email:profile.email};
}
export async function readNativeSession(request:Request):Promise<(AccountSession&{scope:NativeScope})|null>{
 const token=financeBearer(request);if(!token)return null;
 const finance=await readFinanceSession(request);if(finance)return {...finance,scope:'finance'};
 const {default:prisma}=await import('../prisma');
 const row=await prisma.atlasNativeDeviceSession.findUnique({where:{tokenHash:atlasTokenHash(token)}});
 if(!row||row.expiresAt<=new Date()||row.email!==accountConfig().email)return null;
 return {sub:row.subject,email:row.email,expires:row.expiresAt.getTime(),scope:'atlas'};
}
export async function revokeNativeSession(request:Request){
 const token=financeBearer(request);if(!token)return;
 const session=await readNativeSession(request);if(!session)return;
 if(session.scope==='finance')return revokeFinanceSession(request);
 const {default:prisma}=await import('../prisma');
 await prisma.atlasNativeDeviceSession.deleteMany({where:{tokenHash:atlasTokenHash(token)}});
}
export function nativeTaskAllowed(scope:NativeScope,task:string){return scope==='finance'?task==='finance':task!=='finance';}
