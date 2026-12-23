import test from "node:test";
import assert from "node:assert/strict";
import {parseAIQuery,promptFor,modelFor} from "../src/lib/account/atlas-ai-policy";
import {runAtlasAI} from "../src/lib/account/atlas-ai";
import {pacificDayStart,reserveMicros} from "../src/lib/account/atlas-ai-quota";
const guide={task:"public-guide",place:"kasol",detail:"standard",allowPaidFallback:false};
const options={geminiEnabled:true,enabled:true,key:async()=> "test-key",reserve:async()=>async()=>{},cacheGet:async()=>null,cachePut:async()=>{}};
test("public requests reject arbitrary data and unknown destinations",()=>{
 for(const value of [{...guide,text:"private"},{...guide,place:"private address"},{...guide,totals:{income:12,expense:1}},{...guide,place:"constructor"}])assert.throws(()=>parseAIQuery(value));
 assert.equal(modelFor(parseAIQuery(guide)),"gemini");
 assert.equal(promptFor(parseAIQuery(guide)).text,"Kasol, Himachal Pradesh, India");
});
test("private requests require explicit consent and only call Carina",async()=>{
 assert.throws(()=>parseAIQuery({task:"finance",text:"hello"}));
 let calls=0;
 const result=await runAtlasAI("owner",{task:"finance",consent:"compactifai-v1",text:"hello private@example.com 123456789012",totals:{income:100,expense:20}},{...options,fetcher:async(url,init)=>{
  calls++;assert.equal(String(url),"https://api.compactif.ai/v1/chat/completions");
  const body=JSON.parse(String(init?.body));assert.equal(body.model,"carina-60b");assert.doesNotMatch(String(init?.body),/private@example.com|123456789012/);
  return Response.json({choices:[{finish_reason:"stop",message:{content:"Test"}}]});
 },cacheGet:async()=>{throw Error("Private never reads cache");},cachePut:async()=>{throw Error("Private never writes cache");}});
 assert.equal(result.provider,"carina");assert.equal(calls,1);
});
test("429 does not trigger paid fallback without explicit opt-in",async()=>{
 const calls:string[]=[];
 const fetcher:typeof fetch=async url=>{calls.push(String(url));return new Response("",{status:429});};
 assert.equal((await runAtlasAI("owner",guide,{...options,fetcher})).provider,"offline");
 assert.equal(calls.length,1);assert.match(calls[0],/googleapis/);
});
test("public fallback is explicit, and only fixed destination sent",async()=>{
 const calls:string[]=[];
 const result=await runAtlasAI("owner",{...guide,allowPaidFallback:true},{...options,fetcher:async(url,init)=>{
 calls.push(String(url));assert.match(String(init?.body),/Kasol, Himachal Pradesh, India/);
 if(calls.length===1)return new Response("",{status:429});
 return Response.json({choices:[{finish_reason:"stop",message:{content:"Public guide"}}]});
 }});
 assert.equal(result.provider,"carina");assert.equal(calls.length,2);
});
test("one transient retry and public cached response",async()=>{
 let count=0;
 const result=await runAtlasAI("owner",guide,{...options,delay:async()=>{},fetcher:async()=>{
 count++;if(count===1)return new Response("",{status:503});
 return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:"Guide"}]}}]});
 }});
 assert.equal(result.provider,"gemini");assert.equal(count,2);
 const cached=await runAtlasAI("owner",guide,{...options,cacheGet:async()=>"cached",fetcher:async()=>{throw Error("No call");}});
 assert.equal(cached.cached,true);
});
test("Pacific day resets account for daylight saving and paid reservation is nonzero",()=>{
 assert.equal(pacificDayStart(new Date("2026-07-05T21:00:00Z")).toISOString(),"2026-07-05T07:00:00.000Z");
 assert.equal(pacificDayStart(new Date("2026-12-23T21:00:00Z")).toISOString(),"2026-12-23T08:00:00.000Z");
 assert.equal(reserveMicros("gemini",100,100),0);
 assert.ok(reserveMicros("carina",100,100)>0);
});
