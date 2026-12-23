import {Capacitor,registerPlugin} from '@capacitor/core';
type Session={token:string;email:string};
type Storage={read(input:{key:string}):Promise<{value?:string}>;write(input:{key:string;value:string}):Promise<void>};
const google=registerPlugin<{signIn(input:{clientId:string;nonce:string}):Promise<{idToken:string}>}>('AtlasGoogleSignIn');
const storage=registerPlugin<Storage>('AtlasAccount');
export const isAtlasNative=()=>Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('AtlasAccount');
let session:Session|null=null, vaultKey='', init:Promise<void>|null=null;
export const atlasAccount=()=>session?.email||null;
export const atlasAccountHeaders=():Record<string,string>=>session?{Authorization:'Bearer '+session.token}:{};
export const atlasVaultKey=()=>vaultKey;
export function initializeAtlasAccount(){
 if(!isAtlasNative())return Promise.resolve();
 if(!init)init=Promise.all([storage.read({key:'session'}),storage.read({key:'vaultKey'})]).then(([s,k])=>{session=s.value?JSON.parse(s.value):null;vaultKey=k.value?JSON.parse(k.value):'';}).catch(e=>{init=null;throw e;});
 return init;
}
export async function protectAtlasVaultKey(key:string){await storage.write({key:'vaultKey',value:JSON.stringify(key)});vaultKey=key;}
export async function nativeGoogleSignIn(scope:'atlas'|'finance'):Promise<Session>{
 if(!Capacitor.isPluginAvailable('AtlasGoogleSignIn'))throw Error('Native sign-in needs an updated Atlas app.');
 const request=async(action:string,body:object)=>{
  const r=await fetch('/api/account/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Account':'1'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('Google sign-in could not finish. Check your connection and account setup.');
  return r.json();
 };
 const {clientId,nonce,challenge}=await request('native-challenge',{scope});
 const {idToken}=await google.signIn({clientId,nonce});
 const result=await request('native-exchange',{challenge,idToken});
 if(typeof result.email!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(result.token))throw Error('Invalid account session.');
 return result;
}
export async function signInAtlas(){
 await initializeAtlasAccount();
 const next=await nativeGoogleSignIn('atlas');
 await storage.write({key:'session',value:JSON.stringify(next)});session=next;
}
export async function signOutAtlas(){
 const response=await fetch('/api/account/sign-out',{method:'POST',headers:{'X-Atlas-Account':'1','Content-Type':'application/json',...atlasAccountHeaders()},body:'{}'});
 if(!response.ok)throw Error('Sign-out needs internet access.');
 await storage.write({key:'session',value:''});session=null;
 await storage.write({key:'vaultKey',value:''});vaultKey='';
}
