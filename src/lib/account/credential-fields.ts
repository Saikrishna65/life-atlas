// Field names are public metadata; values are never persisted in browser storage.
export const CREDENTIAL_PROVIDERS = {
 compactifai:{label:'CompactifAI — private AI',fields:{apiKey:'API key'}},
 geminiFree:{label:'Gemini — unbilled public-only project',fields:{apiKey:'API key'}},
 grok:{label:'Grok / xAI',fields:{apiKey:'API key'}},
 gemini:{label:'Google AI / Gemini',fields:{apiKey:'API key'}},
 openai:{label:'OpenAI',fields:{apiKey:'API key'}},
 neonGateway:{label:'Neon AI Gateway',fields:{apiKey:'Gateway token'}},
 r2Private:{label:'Cloudflare R2 — private',fields:{accountId:'Account ID',bucket:'Bucket name',accessKeyId:'Access key ID',secretAccessKey:'Secret access key'}},
 r2Public:{label:'Cloudflare R2 — public',fields:{accountId:'Account ID',bucket:'Bucket name',accessKeyId:'Access key ID',secretAccessKey:'Secret access key',publicBaseUrl:'Public base URL'}},
 cloudflare:{label:'Cloudflare API',fields:{apiToken:'API token'}},
 aws:{label:'AWS',fields:{accessKeyId:'Access key ID',secretAccessKey:'Secret access key'}},
} as const;
export type CredentialProvider=keyof typeof CREDENTIAL_PROVIDERS;
export function isCredentialProvider(value:unknown):value is CredentialProvider {
 return typeof value==='string'&&Object.prototype.hasOwnProperty.call(CREDENTIAL_PROVIDERS,value);
}
export function validatedCredential(provider:CredentialProvider,input:unknown):Record<string,string>{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid credential.');
 const data=input as Record<string,unknown>, keys=Object.keys(CREDENTIAL_PROVIDERS[provider].fields);
 if(Object.keys(data).length!==keys.length)throw Error('Fill all credential fields.');
 const out:Record<string,string>={};
 for(const key of keys){
  const value=data[key];
  if(typeof value!=='string'||!value.trim()||value.length>2000||/[\x00-\x1f\x7f]/.test(value))throw Error('Invalid credential field.');
  out[key]=value.trim();
 }
 if(JSON.stringify(out).length>6000)throw Error('Credential too large.');
 return out;
}
