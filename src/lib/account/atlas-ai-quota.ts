import {randomUUID} from "node:crypto";
import {accountId} from "./security";
import type {ModelProvider} from "./atlas-ai-policy";
const numberEnv=(key:string,defaultValue:number,max:number)=>{
 const raw=process.env[key];if(!raw)return defaultValue;
 const n=Number(raw);if(!Number.isSafeInteger(n)||n<1||n>max)throw Error("Invalid AI limit configuration.");return n;
};
export function quotaConfig(){
 return {rpm:numberEnv("ATLAS_GEMINI_RPM",0,10000),tpm:numberEnv("ATLAS_GEMINI_TPM",0,10000000),rpd:numberEnv("ATLAS_GEMINI_RPD",0,1000000),dailyMicros:numberEnv("ATLAS_AI_DAILY_MICROS",100000,1000000000),monthlyMicros:numberEnv("ATLAS_AI_MONTHLY_MICROS",2500000,1000000000)};
}
const pacificDay=(date:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
// Find midnight in the provider's timezone, including DST, with no hardcoded UTC offset.
export function pacificDayStart(now:Date){
 let low=now.getTime()-26*3600000,high=now.getTime();const day=pacificDay(now);
 while(high-low>1){const mid=Math.floor((low+high)/2);if(pacificDay(new Date(mid))===day)high=mid;else low=mid;}
 return new Date(high);
}
export const inputUpper=(system:string,text:string)=>Buffer.byteLength(system+text,"utf8")+256;
// Conservative reservation: input bytes upper bound, requested output ceiling, and
// margin above the reviewed uncached USD/million-token rates (micro-USD/token).
// Reviewed: Carina 0.05/0.20, GLM-5.3 1.10/3.50. Recheck before enabling.
export function reserveMicros(provider:ModelProvider,input:number,output:number){
 return provider==="gemini"?0:Math.ceil(provider==="carina"?input*.06+output*.24:input*1.25+output*4)+10;
}
export class QuotaUnavailable extends Error{}
export async function reserveInference(subject:string,provider:ModelProvider,input:number,output:number,now=new Date()){
 const {default:prisma}=await import("../prisma");const config=quotaConfig(),id=randomUUID(),ownerId=accountId(subject),paid=provider!=="gemini",group=paid?"compactifai":"gemini",micros=reserveMicros(provider,input,output);
 await prisma.$transaction(async db=>{
  // One cross-instance lock per billing project/wallet. Never hold the DB transaction during inference.
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"atlas-inference:"+group}))::text`;
  const gate=await db.atlasInferenceGate.findUnique({where:{provider:group}});
  if(gate?.cooldownUntil&&gate.cooldownUntil>now||gate?.leaseUntil&&gate.leaseUntil>now)throw new QuotaUnavailable("Provider temporarily busy.");
  if(paid){
   const day=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())),month=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
   const where={provider:{in:["carina","glm"]}};
   const [d,m]=await Promise.all([db.atlasInferenceReservation.aggregate({where:{...where,createdAt:{gte:day}},_sum:{reservedMicros:true}}),db.atlasInferenceReservation.aggregate({where:{...where,createdAt:{gte:month}},_sum:{reservedMicros:true}})]);
   if((d._sum.reservedMicros||0)+micros>config.dailyMicros||(m._sum.reservedMicros||0)+micros>config.monthlyMicros)throw new QuotaUnavailable("Paid budget reached.");
  }else{
   if(!config.rpm||!config.tpm||!config.rpd)throw new QuotaUnavailable("Configure verified Gemini limits.");
   const recent={provider:"gemini",createdAt:{gte:new Date(now.getTime()-60000)}};const [minute,day]=await Promise.all([db.atlasInferenceReservation.aggregate({where:recent,_count:true,_sum:{inputUpper:true}}),db.atlasInferenceReservation.count({where:{provider:"gemini",createdAt:{gte:pacificDayStart(now)}}})]);
   if(minute._count>=config.rpm||(minute._sum.inputUpper||0)+input>config.tpm||day>=config.rpd)throw new QuotaUnavailable("Free quota reached.");
  }
  await db.atlasInferenceReservation.create({data:{id,ownerId,provider,createdAt:now,inputUpper:input,reservedMicros:micros}});
  await db.atlasInferenceGate.upsert({where:{provider:group},create:{provider:group,leaseId:id,leaseUntil:new Date(now.getTime()+45000)},update:{leaseId:id,leaseUntil:new Date(now.getTime()+45000)}});
 });
 return async(cooldownMs=0)=>{
  await prisma.atlasInferenceGate.updateMany({where:{provider:group,leaseId:id},data:{leaseId:null,leaseUntil:null,...(cooldownMs?{cooldownUntil:new Date(Date.now()+Math.min(cooldownMs,86400000))}:{})}});
 };
}
export async function aiUsage(subject:string,now=new Date()){
 const {default:prisma}=await import("../prisma"),ownerId=accountId(subject),month=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
 const rows=await prisma.atlasInferenceReservation.groupBy({by:["provider"],where:{ownerId,createdAt:{gte:month}},_count:true,_sum:{reservedMicros:true}});
 return {providers:rows.map(r=>({provider:r.provider,attempts:r._count,reservedMicros:r._sum.reservedMicros||0})),limits:quotaConfig(),month:month.toISOString().slice(0,7)};
}
