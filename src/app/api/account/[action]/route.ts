import {NextResponse} from 'next/server';
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {accountConfig, cookieValue, FLOW_COOKIE, SESSION_COOKIE, seal, unseal, readSession, mutationAllowed, verifiedOwner} from '@/lib/account/security';
import {accountRecoveryCode} from '@/lib/account/recovery';
import {vaultIdentity} from '@/lib/cloud-vault/codec';
import {cloudVaultAction, VaultRequestError} from '@/lib/cloud-vault/server';
import {validFinanceProof,grantFinanceLogin,exchangeFinanceLogin} from '@/lib/account/finance-session';
import {createNativeChallenge,exchangeNativeGoogle,nativeScope,readNativeSession,revokeNativeSession,nativeGoogleEnabled} from '@/lib/account/native-google';
export const runtime = 'nodejs';
export const maxDuration = 60;
const options = {httpOnly:true, secure:true, sameSite:'lax' as const, path:'/'};
const json = (value: unknown, status=200) => NextResponse.json(value, {status, headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
type Context = {params: Promise<{action:string}>};
export async function GET(request: Request, context: Context) {
  const {action} = await context.params;
  if (action === 'status') {
    try {accountConfig();} catch {return json({configured:false, account:null});}
    try {const session = request.headers.has("authorization") ? await readNativeSession(request) : readSession(request);
    return json({configured:true, nativeGoogle:nativeGoogleEnabled(), account:session ? {email:session.email} : null});}catch{return json({error:"Could not check account."},503);}
  }
  try {
    const config = accountConfig();
    const redirectUri = `${config.origin}/api/account/callback`;
    if (action === 'sign-in') {
      const challenge = new URL(request.url).searchParams.get('finance');
      if (challenge !== null && !validFinanceProof(challenge)) return json({error:'Invalid Finance sign-in.'},400);
      const state = randomBytes(32).toString('base64url'), verifier = randomBytes(32).toString('base64url');
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({client_id:config.clientId, redirect_uri:redirectUri, response_type:'code', scope:'openid email', state,
        code_challenge:createHash('sha256').update(verifier).digest('base64url'), code_challenge_method:'S256', prompt:'select_account'}).toString();
      const response = NextResponse.redirect(url);
      response.headers.set('Cache-Control','no-store');
      response.cookies.set(FLOW_COOKIE, seal({state, verifier, challenge, expires:Date.now()+600000}, 'flow', config.key), {...options,maxAge:600});
      return response;
    }
    if (action === 'finance-return') {
      const failed=new URL(request.url).searchParams.has('failed');
      return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Atlas Finance</title><body style="font:18px system-ui;padding:32px;background:#111;color:#fff"><h1>Atlas Finance</h1><p>'+(failed?'Google sign-in could not complete. Return to Finance and try again.':'Google sign-in completed. Return to Finance to connect your backup.')+'</p><a style="color:#9ddcff" href="com.lifeatlas.finance://account">Open Atlas Finance</a></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
    }
    if (action === 'callback') {
      const response = NextResponse.redirect(`${config.origin}/secret/account`);
      let financeFlow=false;
      response.headers.set('Cache-Control','no-store');
      response.headers.set('Referrer-Policy','no-referrer');
      response.cookies.set(FLOW_COOKIE, '', {...options,maxAge:0});
      try {
        const flow = unseal<{state:string; verifier:string; challenge?:string; expires:number}>(cookieValue(request,FLOW_COOKIE),'flow',config.key);
        financeFlow=!!flow.challenge;
        const params = new URL(request.url).searchParams, state = params.get('state') || '', code = params.get('code');
        if (flow.expires <= Date.now() || !code || state.length !== flow.state.length || !timingSafeEqual(Buffer.from(state),Buffer.from(flow.state))) throw new Error('Invalid sign-in.');
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,code,code_verifier:flow.verifier,redirect_uri:redirectUri,grant_type:'authorization_code'}),cache:'no-store'});
        if (!tokenResponse.ok) throw new Error('Sign-in failed.');
        const token = await tokenResponse.json();
        if (typeof token.access_token !== 'string') throw new Error('Sign-in failed.');
        const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${token.access_token}`},signal:AbortSignal.timeout(15000),cache:'no-store'});
        if (!profileResponse.ok) throw new Error('Sign-in failed.');
        const profile = await profileResponse.json();
        if (!verifiedOwner(profile,config.email)) throw new Error('Account not allowed.');
        if (flow.challenge) {
          await grantFinanceLogin(flow.challenge,profile.sub,config.email);
          response.headers.set('Location',`${config.origin}/api/account/finance-return`);
          return response;
        }
        response.cookies.set(SESSION_COOKIE,seal({sub:profile.sub,email:config.email,expires:Date.now()+30*86400000},'session',config.key),{...options,maxAge:30*86400});
      } catch {response.headers.set('Location',financeFlow?`${config.origin}/api/account/finance-return?failed=1`:`${config.origin}/secret/account?signin=failed`);}
      return response;
    }
    return json({error:'Not found.'},404);
  } catch {return json({error:'Account sign-in needs server configuration.'},503);}
}
export async function POST(request: Request, context: Context) {
  try {
    const {action} = await context.params;
    if(action==='native-challenge'||action==='native-exchange'){
      if(request.headers.get('x-atlas-account')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Open Atlas.'},403);
      const reader=request.body?.getReader();if(!reader)return json({error:'Invalid sign-in.'},400);
      const chunks:Uint8Array[]=[];let size=0;
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>12000){await reader.cancel();return json({error:'Invalid sign-in.'},413);}chunks.push(value);}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(action==='native-challenge')return nativeScope(body.scope)?json(createNativeChallenge(body.scope)):json({error:'Invalid app.'},400);
      if(typeof body.challenge!=='string'||body.challenge.length>2000||typeof body.idToken!=='string'||body.idToken.length>8192)return json({error:'Invalid sign-in.'},400);
      return json(await exchangeNativeGoogle(body.challenge,body.idToken));
    }
    // Native exchange is proof-of-possession, not cookie-authenticated.
    if(action==='finance-exchange'){
      if(request.headers.get('x-atlas-account')!=='1')return json({error:'Open Atlas Finance.'},403);
      const text=await request.text();
      if(text.length>512)return json({error:'Invalid request.'},400);
      const {verifier}=JSON.parse(text);
      if(!validFinanceProof(verifier))return json({error:'Invalid sign-in.'},400);
      const result=await exchangeFinanceLogin(verifier);
      return result?json(result):json({pending:true},202);
    }
    const native=request.headers.has('authorization');
    if (native ? request.headers.get('x-atlas-account')!=='1' : !mutationAllowed(request)) return json({error:'Open Backup & Restore in Atlas.'},403);
    if(native&&action==='sign-out'){await revokeNativeSession(request);return json({ok:true});}
    if (action === 'sign-out') {const response=json({ok:true});response.cookies.set(SESSION_COOKIE,'',{...options,maxAge:0});return response;}
    const session = native ? await readNativeSession(request) : readSession(request);
    if (!session) return json({error:'Sign in to your Atlas account.'},401);
    if (!['connect','vault'].includes(action)) return json({error:'Not found.'},404);
    const text = await request.text();
    if (text.length > 2*1024*1024) return json({error:'Request too large.'},413);
    const body = text ? JSON.parse(text) : {};
    const finance = native && 'scope' in session && session.scope==='finance';
    const code = await accountRecoveryCode(session.sub,finance?'finance':'atlas'), identity = await vaultIdentity(code);
    if (action === 'connect') {
      const result = await cloudVaultAction({action:'create',vaultId:identity.id},identity.token);
      return json({code,account:result.account});
    }
    // An authenticated session can operate ONLY on its own vault, never a supplied vault ID.
    if (body.vaultId !== identity.id) return json({error:'This backup belongs to another account.'},403);
    if (finance && body.action !== 'status' && body.section !== 'finance') return json({error:'Finance can access only Finance backups.'},403);
    if (!['status','prepare','download','commit'].includes(body.action)) return json({error:'Unsupported backup operation.'},400);
    return json(await cloudVaultAction({...body,vaultId:identity.id},identity.token));
  } catch (error) {return json({error:error instanceof VaultRequestError ? error.message : 'Backup could not finish. Your saved data is unchanged.'},error instanceof VaultRequestError ? error.status : 503);}
}
