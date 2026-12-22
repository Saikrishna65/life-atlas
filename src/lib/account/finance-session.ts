import {createHash,randomBytes} from 'node:crypto';
import {accountConfig,type AccountSession} from './security';

export const validFinanceProof = (value:unknown):value is string => typeof value==='string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export const financeChallenge = (verifier:string) => createHash('sha256').update(verifier).digest('base64url');
export const financeTokenHash = (token:string) => createHash('sha256').update('atlas-finance-session:'+token).digest('hex');
export function financeBearer(request:Request) {
 const header=request.headers.get('authorization')||'';
 const token=header.startsWith('Bearer ')?header.slice(7):'';
 return validFinanceProof(token)?token:null;
}
export async function grantFinanceLogin(challenge:string,subject:string,email:string){
 if(!validFinanceProof(challenge))throw Error('Invalid Finance request.');
 const {default:prisma}=await import('../prisma');
 await prisma.financeLoginGrant.deleteMany({where:{expiresAt:{lte:new Date()}}});
 await prisma.financeLoginGrant.create({data:{challenge,subject,email,expiresAt:new Date(Date.now()+5*60_000)}});
}
export async function exchangeFinanceLogin(verifier:string){
 if(!validFinanceProof(verifier))throw Error('Invalid Finance proof.');
 const {default:prisma}=await import('../prisma');
 const challenge=financeChallenge(verifier), now=new Date();
 return prisma.$transaction(async db=>{
  const grant=await db.financeLoginGrant.findUnique({where:{challenge}});
  if(!grant||grant.expiresAt<=now||grant.email!==accountConfig().email)return null;
  const consumed=await db.financeLoginGrant.deleteMany({where:{challenge,expiresAt:{gt:now}}});
  if(consumed.count!==1)return null;
  const token=randomBytes(32).toString('base64url');
  await db.financeDeviceSession.deleteMany({where:{expiresAt:{lte:now}}});
  await db.financeDeviceSession.create({data:{tokenHash:financeTokenHash(token),subject:grant.subject,email:grant.email,expiresAt:new Date(Date.now()+90*86400000)}});
  return {token,email:grant.email};
 });
}
export async function readFinanceSession(request:Request):Promise<AccountSession|null>{
 const token=financeBearer(request);if(!token)return null;
 const {default:prisma}=await import('../prisma');
 const row=await prisma.financeDeviceSession.findUnique({where:{tokenHash:financeTokenHash(token)}});
 if(!row||row.expiresAt<=new Date()||row.email!==accountConfig().email)return null;
 return {sub:row.subject,email:row.email,expires:row.expiresAt.getTime()};
}
export async function revokeFinanceSession(request:Request){
 const token=financeBearer(request);if(!token)return;
 const {default:prisma}=await import('../prisma');
 await prisma.financeDeviceSession.deleteMany({where:{tokenHash:financeTokenHash(token)}});
}
