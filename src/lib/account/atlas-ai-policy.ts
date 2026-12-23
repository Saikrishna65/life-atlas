// Never pass free-form user text to Gemini. Only this finite catalogue can reach it.
export const PUBLIC_PLACES={
 rishikesh:"Rishikesh, Uttarakhand, India", kasol:"Kasol, Himachal Pradesh, India",
 manali:"Manali, Himachal Pradesh, India", jaipur:"Jaipur, Rajasthan, India",
 delhi:"Delhi, India", agra:"Agra, Uttar Pradesh, India", goa:"Goa, India",
 hyderabad:"Hyderabad, Telangana, India", chennai:"Chennai, Tamil Nadu, India",
 mumbai:"Mumbai, Maharashtra, India", varanasi:"Varanasi, Uttar Pradesh, India",
 udaipur:"Udaipur, Rajasthan, India", mussoorie:"Mussoorie, Uttarakhand, India",
 shimla:"Shimla, Himachal Pradesh, India", hampi:"Hampi, Karnataka, India",
 kochi:"Kochi, Kerala, India", munnar:"Munnar, Kerala, India", ooty:"Ooty, Tamil Nadu, India",
 pondicherry:"Puducherry, India", tirupati:"Tirupati, Andhra Pradesh, India",
 vizag:"Visakhapatnam, Andhra Pradesh, India", ladakh:"Leh, Ladakh, India"
} as const;
export type PlaceId=keyof typeof PUBLIC_PLACES;
export type ModelProvider="gemini"|"carina"|"glm";
export type PublicQuery={task:"public-guide";place:PlaceId;detail:"standard"|"deep";allowPaidFallback:boolean};
export type PrivateQuery={task:"finance"|"chat"|"travel-story"|"itinerary";consent:"compactifai-v1";text:string;totals?:{income:number;expense:number}};
export type AIQuery=PublicQuery|PrivateQuery;
const keys=(value:Record<string,unknown>,expected:string[])=>Object.keys(value).every(k=>expected.includes(k));
export function parseAIQuery(input:unknown):AIQuery{
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid request.");
 const r=input as Record<string,unknown>;
 if(r.task==="public-guide"){
  if(!keys(r,["task","place","detail","allowPaidFallback"])||typeof r.place!=="string"||!Object.hasOwn(PUBLIC_PLACES,r.place)||!(r.detail==="standard"||r.detail==="deep")||typeof r.allowPaidFallback!=="boolean")throw Error("Choose a public destination.");
  return {task:r.task,place:r.place as PlaceId,detail:r.detail,allowPaidFallback:r.allowPaidFallback};
 }
 if(typeof r.task!=="string"||!["finance","chat","travel-story","itinerary"].includes(r.task)||!keys(r,["task","text","consent","totals"])||r.consent!=="compactifai-v1"||typeof r.text!=="string"||!r.text.trim()||r.text.length>2000)throw Error("Explicit private AI consent is required.");
 const privateTask=r.task as PrivateQuery["task"];
 const result:PrivateQuery={task:privateTask,consent:"compactifai-v1",text:r.text.trim()};
 if(r.totals!==undefined){
  if(privateTask!=="finance"||!r.totals||typeof r.totals!=="object"||Array.isArray(r.totals))throw Error("Invalid aggregate.");
  const t=r.totals as Record<string,unknown>;
  if(!keys(t,["income","expense"])||typeof t.income!=="number"||typeof t.expense!=="number"||![t.income,t.expense].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000000))throw Error("Invalid aggregate.");
  result.totals={income:t.income,expense:t.expense};
 }
 return result;
}
export function modelFor(query:AIQuery):ModelProvider{return query.task==="public-guide"?(query.detail==="deep"?"glm":"gemini"):"carina";}
export function promptFor(query:AIQuery){
 if(query.task==="public-guide")return {system:"Write a concise general destination guide with sightseeing ideas, packing suggestions and transport considerations. Do not claim real-time conditions, exact prices or opening hours. No tools. Do not infer an individual's plans.",text:PUBLIC_PLACES[query.place],maxOutput:query.detail==="deep"?1300:700};
 const system=query.task==="finance"?"Give concise practical money-management commentary based only on the supplied aggregate, in integer INR paise. Never invent balances, transactions or exact totals. The local ledger remains authoritative. Be casual and respectful; use playful sarcasm only about discretionary purchases, never necessities or hardship. Avoid the prohibited maternal insult. Not professional financial advice.":query.task==="travel-story"?"Polish the user's own travel story. Never invent visited places, events or dates. Return a draft only.":query.task==="itinerary"?"Suggest a draft itinerary only. Do not claim real-time availability, prices or safety conditions.":"You are Atlas, a friendly concise assistant focused on the Atlas app, finance and travel. No tools or actions. Keep the user's private context private.";
 const text=query.text.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"[email]").replace(/\b\d{10,}\b/g,"[number]");
 return {system,text:JSON.stringify({question:text,...(query.totals?{totalsPaise:query.totals}:{})}),maxOutput:query.task==="travel-story"||query.task==="itinerary"?1400:650};
}
