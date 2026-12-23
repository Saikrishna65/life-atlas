import {readSession,mutationAllowed} from "@/lib/account/security";
import {readNativeSession,nativeTaskAllowed} from "@/lib/account/native-google";
import {parseAIQuery} from "@/lib/account/atlas-ai-policy";
import {runAtlasAI} from "@/lib/account/atlas-ai";
import {aiUsage} from "@/lib/account/atlas-ai-quota";
export const runtime="nodejs";
export const maxDuration=60;
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store, private","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
export async function POST(request:Request){
 try{
  const native=request.headers.has("authorization");
  if(native?request.headers.get("x-atlas-account")!=="1":!mutationAllowed(request))return json({error:"Open Atlas."},403);
  const session=native?await readNativeSession(request):readSession(request);
  if(!session)return json({error:"Sign in first."},401);
  if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Invalid request."},400);
  const reader=request.body?.getReader();if(!reader)return json({error:"Invalid request."},400);
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>10000){await reader.cancel();return json({error:"Request too large."},413);}chunks.push(value);}
  let input:unknown;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return json({error:"Invalid request."},400);}
  if(input&&typeof input==="object"&&Object.keys(input).length===1&&"task" in input&&input.task==="usage")return json(await aiUsage(session.sub));
  let query;try{query=parseAIQuery(input);}catch{return json({error:"Invalid AI request or missing consent."},400);}
  if(native&&"scope" in session&&!nativeTaskAllowed(session.scope as "atlas"|"finance",query.task))return json({error:"This app cannot access that AI task."},403);
  return json(await runAtlasAI(session.sub,query,{signal:request.signal}));
 }catch{return json({error:"AI unavailable. Local features still work."},503);}
}
