import {Capacitor,registerPlugin} from '@capacitor/core';
import {nativeGoogleSignIn} from './native-client';
import {MOBILE_API_ORIGIN} from '../appNetwork';
interface Storage {
 read(input:{key:string}):Promise<{value?:string}>;
 write(input:{key:string;value:string}):Promise<void>;
 openBrowser(input:{url:string}):Promise<void>;
}
const native=registerPlugin<Storage>('FinanceAccount');
type Session={token:string;email:string};
type Pending={verifier:string;expires:number};
let session:Session|null=null, pending:Pending|null=null, vaultKey='', initialized=false;
export const isFinanceNative=()=>Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('FinanceAccount');
const changed=()=>window.dispatchEvent(new Event('atlas-finance-account'));
export const financeAccount=()=>session?.email||null;
export const financeLoginPending=()=>!!pending&&pending.expires>Date.now();
export const financeVaultKey=()=>vaultKey;
export const financeAccountHeaders=():Record<string,string>=>session?{Authorization:'Bearer '+session.token}:{};
async function read<T>(key:string):Promise<T|null>{const v=(await native.read({key})).value;return v?JSON.parse(v) as T:null;}
export async function initializeFinanceAccount(){
 if(initialized||!isFinanceNative())return;
 [session,pending,vaultKey]=await Promise.all([read<Session>('session'),read<Pending>('pending'),read<string>('vaultKey').then(v=>v||'')]);
 initialized=true;
}
export async function protectFinanceVaultKey(key:string){
 await native.write({key:'vaultKey',value:JSON.stringify(key)});vaultKey=key;
}
const base64url=(array:Uint8Array)=>btoa(String.fromCharCode(...array)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function beginFinanceSignIn(){
 if(Capacitor.isPluginAvailable("AtlasGoogleSignIn")){
  if(exchanging)await exchanging.catch(()=>{});
  await native.write({key:"pending",value:""});pending=null;changed();
  const next=await nativeGoogleSignIn("finance");
  await native.write({key:"session",value:JSON.stringify(next)});session=next;
  await native.write({key:"pending",value:""});pending=null;changed();return;
 }
 if(!isFinanceNative())throw Error('Open the standalone Atlas Finance app.');
 const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 const next={verifier,expires:Date.now()+15*60_000};
 await native.write({key:'pending',value:JSON.stringify(next)});pending=next;changed();
 await native.openBrowser({url:new URL('/api/account/sign-in?finance='+challenge,MOBILE_API_ORIGIN).href});
}
let exchanging:Promise<boolean>|null=null;
export function completeFinanceSignIn():Promise<boolean>{
 if(exchanging)return exchanging;
 exchanging=(async()=>{
  if(!pending||!financeLoginPending()||navigator.onLine===false)return false;
  const response=await fetch('/api/account/finance-exchange',{method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Account':'1'},body:JSON.stringify({verifier:pending.verifier})});
  if(response.status===202)return false;
  if(!response.ok)throw Error('Could not finish Google sign-in. Retry or sign in again.');
  const next=await response.json() as Session;
  if(!next.token||!next.email)throw Error('Invalid account session.');
  await native.write({key:'session',value:JSON.stringify(next)});session=next;
  await native.write({key:'pending',value:''});pending=null;changed();return true;
 })().finally(()=>{exchanging=null;});
 return exchanging;
}
export async function signOutFinance(){
 if(exchanging)await exchanging.catch(()=>{});
 if(session){
  const response=await fetch('/api/account/sign-out',{method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Account':'1',...financeAccountHeaders()},body:'{}'});
  if(!response.ok)throw Error('Sign out needs internet access. Your data remains on this phone.');
 }
 await native.write({key:'pending',value:''});pending=null;
 await native.write({key:'session',value:''});session=null;
 await native.write({key:'vaultKey',value:''});vaultKey='';changed();
}
