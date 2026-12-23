import {loadCredential} from "./credential-vault";
import {modelFor,promptFor,parseAIQuery,type AIQuery,type ModelProvider} from "./atlas-ai-policy";
import {inputUpper,reserveInference} from "./atlas-ai-quota";
export type AIAnswer={answer:string;provider:ModelProvider|"offline";privacy:"public"|"provider-zdr-policy"|"local";cached:boolean};
type Options={
 fetcher?:typeof fetch; key?:(subject:string,provider:ModelProvider)=>Promise<string|null>;
 reserve?:typeof reserveInference; enabled?:boolean; geminiEnabled?:boolean;
 cacheGet?:(key:string)=>Promise<string|null>;cachePut?:(key:string,answer:string)=>Promise<void>;
 signal?:AbortSignal;delay?:(ms:number)=>Promise<void>;
};
async function cacheGet(key:string){
 const {default:prisma}=await import("../prisma");
 const row=await prisma.atlasPublicGuideCache.findUnique({where:{key}});
 return row&&row.expiresAt>new Date()?row.answer:null;
}
async function cachePut(key:string,answer:string){
 const {default:prisma}=await import("../prisma");const expiresAt=new Date(Date.now()+7*86400000);
 await prisma.atlasPublicGuideCache.upsert({where:{key},create:{key,answer,expiresAt},update:{answer,expiresAt}});
}
const offlineAnswer:AIAnswer={provider:"offline",privacy:"local",cached:false,answer:"Online guide unavailable. Save the destination and use the offline trip planner. Verify transport, weather, safety and opening hours before travelling."};
class ProviderUnavailable extends Error {constructor(readonly status:number){super("Provider unavailable.");}}
function cooldown(response:Response){
 const raw=response.headers.get("retry-after");const seconds=Number(raw),date=raw?Date.parse(raw):NaN;
 return raw&&Number.isFinite(seconds)&&seconds>=0?Math.min(86400000,Math.max(1000,seconds*1000)):Number.isFinite(date)?Math.min(86400000,Math.max(1000,date-Date.now())):response.status===429?60000:response.status===503?2000:0;
}
async function call(subject:string,query:AIQuery,provider:ModelProvider,options:Options):Promise<AIAnswer>{
 options.signal?.throwIfAborted();
 const free=provider==="gemini";
 if(free&&query.task!=="public-guide")throw Error("Private data cannot use Gemini.");
 if(free&&!(options.geminiEnabled??(process.env.ATLAS_GEMINI_FREE_ENABLED==="true"&&process.env.ATLAS_GEMINI_UNBILLED_CONFIRMED==="true")))throw Error("Gemini not enabled.");
 if(!free&&!(options.enabled??(process.env.ATLAS_AI_ENABLED==="true"&&process.env.ATLAS_COMPACTIFAI_ZDR_CONFIRMED==="true")))throw Error("Private AI not enabled.");
 const key=options.key?await options.key(subject,provider):(await loadCredential(subject,free?"geminiFree":"compactifai"))?.apiKey;
 if(!key)throw Error("Provider not configured.");
 options.signal?.throwIfAborted();
 const {system,text,maxOutput}=promptFor(query);
 const release=await (options.reserve??reserveInference)(subject,provider,inputUpper(system,text),maxOutput);
 let wait=0;
 try{
  options.signal?.throwIfAborted();
  const signal=AbortSignal.any([AbortSignal.timeout(20000),...(options.signal?[options.signal]:[])]);
  const result=await (options.fetcher??fetch)(free?"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent":"https://api.compactif.ai/v1/chat/completions",{
   method:"POST",headers:{"Content-Type":"application/json",...(free?{"x-goog-api-key":key}:{Authorization:"Bearer "+key})},
   cache:"no-store",signal,redirect:"error",
   body:JSON.stringify(free?{systemInstruction:{parts:[{text:system}]},contents:[{role:"user",parts:[{text}]}],generationConfig:{maxOutputTokens:maxOutput,thinkingConfig:{thinkingLevel:"MINIMAL"}}}:{model:provider==="glm"?"glm-5-3":"carina-60b",messages:[{role:"system",content:system},{role:"user",content:text}],max_tokens:maxOutput,stream:false})
  });
  if(!result.ok){wait=cooldown(result);throw new ProviderUnavailable(result.status);}
  const json=await result.json();
  const answer=free?json.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean;text?:string})=>!p.thought&&typeof p.text==="string").map((p:{text:string})=>p.text).join(""):json.choices?.[0]?.message?.content;
  if(typeof answer!=="string"||!answer.trim()||answer.length>12000||(free?json.candidates?.[0]?.finishReason!=="STOP":json.choices?.[0]?.finish_reason!=="stop"))throw Error("Incomplete AI answer.");
  return {answer:answer.trim(),provider,privacy:query.task==="public-guide"?"public":"provider-zdr-policy",cached:false};
 }finally{await release(wait).catch(()=>{});}
}
export async function runAtlasAI(subject:string,input:unknown,options:Options={}):Promise<AIAnswer>{
 const query=parseAIQuery(input),provider=modelFor(query);options.signal?.throwIfAborted();
 if(query.task!=="public-guide")return call(subject,query,provider,options);
 // Key is finite public catalogue ID and model, never arbitrary input or account identity.
 const key="guide-v1:"+query.place+":"+provider;
 const cached=await (options.cacheGet??cacheGet)(key).catch(()=>null);
 options.signal?.throwIfAborted();
 if(cached)return {answer:cached,provider,privacy:"public",cached:true};
 try{
  let result:AIAnswer;
  try{result=await call(subject,query,provider,options);}
  catch(error){
   // A single bounded retry for transient 503, with a new atomic quota reservation.
   if(provider!=="gemini"||!(error instanceof ProviderUnavailable)||error.status!==503)throw error;
   await (options.delay??(ms=>new Promise(r=>setTimeout(r,ms))))(2200+Math.floor(Math.random()*300));
   options.signal?.throwIfAborted();result=await call(subject,query,provider,options);
  }
  await (options.cachePut??cachePut)(key,result.answer).catch(()=>{});
  return result;
 }catch{
  options.signal?.throwIfAborted();
  if(provider==="gemini"&&query.allowPaidFallback){
   try{return await call(subject,query,"carina",options);}catch{options.signal?.throwIfAborted();/* local fallback */}
  }
  return offlineAnswer;
 }
}
