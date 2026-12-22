import {hkdfSync} from 'node:crypto';
import {accountConfig,accountId,seal,unseal} from './security';
import {isCredentialProvider,validatedCredential,type CredentialProvider} from './credential-fields';
const keyFor=(master:Buffer)=>Buffer.from(hkdfSync('sha256',master,'atlas-credentials-v1','credential-vault',32));
const purpose=(subject:string,provider:CredentialProvider)=>'credential:'+accountId(subject)+':'+provider;
export function encryptCredential(subject:string,provider:CredentialProvider,fields:unknown,master:Buffer){
 if(!isCredentialProvider(provider))throw Error('Unsupported credential.');
 return seal(validatedCredential(provider,fields),purpose(subject,provider),keyFor(master));
}
export function decryptCredential(subject:string,provider:CredentialProvider,ciphertext:string,master:Buffer){
 if(!isCredentialProvider(provider))throw Error('Unsupported credential.');
 return validatedCredential(provider,unseal(ciphertext,purpose(subject,provider),keyFor(master)));
}
export async function listCredentials(subject:string){
 const {default:prisma}=await import('../prisma');
 return prisma.accountCredential.findMany({where:{ownerId:accountId(subject)},select:{provider:true,updatedAt:true},orderBy:{provider:'asc'}});
}
export async function saveCredential(subject:string,provider:CredentialProvider,fields:unknown){
 const {default:prisma}=await import('../prisma');
 const ownerId=accountId(subject),ciphertext=encryptCredential(subject,provider,fields,accountConfig().key),updatedAt=new Date();
 await prisma.accountCredential.upsert({where:{ownerId_provider:{ownerId,provider}},create:{ownerId,provider,ciphertext,updatedAt},update:{ciphertext,updatedAt}});
}
export async function loadCredential(subject:string,provider:CredentialProvider){
 const {default:prisma}=await import('../prisma');
 const row=await prisma.accountCredential.findUnique({where:{ownerId_provider:{ownerId:accountId(subject),provider}}});
 return row?decryptCredential(subject,provider,row.ciphertext,accountConfig().key):null;
}
export async function removeCredential(subject:string,provider:CredentialProvider){
 const {default:prisma}=await import('../prisma');
 await prisma.accountCredential.deleteMany({where:{ownerId:accountId(subject),provider}});
}
