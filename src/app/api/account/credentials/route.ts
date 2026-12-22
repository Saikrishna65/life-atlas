import {NextResponse} from 'next/server';
import {readSession,mutationAllowed} from '@/lib/account/security';
import {isCredentialProvider,validatedCredential} from '@/lib/account/credential-fields';
import {listCredentials,saveCredential,loadCredential,removeCredential} from '@/lib/account/credential-vault';
export const runtime='nodejs';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
// Never admit Finance bearer sessions or accept an owner ID from a client.
export async function POST(request:Request){
 try{
  if(request.headers.has('authorization')||!mutationAllowed(request))return json({error:'Open the account vault in your browser.'},403);
  const session=readSession(request);
  if(!session)return json({error:'Sign in to your Atlas account first.'},401);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Invalid request.'},400);
  const reader=request.body?.getReader(); if(!reader)return json({error:'Invalid request.'},400);
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>9000){await reader.cancel();return json({error:'Request too large.'},413);}chunks.push(value);}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json({error:'Invalid request.'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid request.'},400);
  if(body.action==='list')return json({credentials:await listCredentials(session.sub)});
  if(!isCredentialProvider(body.provider))return json({error:'Unsupported credential.'},400);
  if(body.action==='save'){
   let fields;try{fields=validatedCredential(body.provider,body.fields);}catch{return json({error:'Check all credential fields.'},400);}
   await saveCredential(session.sub,body.provider,fields);return json({ok:true});
  }
  if(body.action==='restore'){
   const fields=await loadCredential(session.sub,body.provider);
   return fields?json({fields}):json({error:'No saved credential.'},404);
  }
  if(body.action==='remove'){await removeCredential(session.sub,body.provider);return json({ok:true});}
  return json({error:'Invalid action.'},400);
 }catch{return json({error:'Credential vault unavailable. No secret details were logged.'},503);}
}
