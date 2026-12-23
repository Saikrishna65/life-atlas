"use client";
import {atlasAccountHeaders} from "@/lib/account/native-client";
import {useState} from "react";
import {PUBLIC_PLACES,type PlaceId} from "@/lib/account/atlas-ai-policy";
type Usage={month:string;providers:{provider:string;attempts:number;reservedMicros:number}[];limits:{rpm:number;tpm:number;rpd:number;dailyMicros:number;monthlyMicros:number}};
export default function AtlasAIUsage(){
 const [usage,setUsage]=useState<Usage|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[place,setPlace]=useState<PlaceId>("rishikesh"),[deep,setDeep]=useState(false),[paidFallback,setPaidFallback]=useState(false),[guide,setGuide]=useState<{answer:string;provider:string;cached:boolean}|null>(null);
 async function request(data:object){
  const response=await fetch("/api/account/ai",{method:"POST",headers:{"Content-Type":"application/json","X-Atlas-Account":"1",...atlasAccountHeaders()},body:JSON.stringify(data),signal:AbortSignal.timeout(55000)});
  if(!response.ok)throw Error("AI unavailable. Local features still work.");return response.json();
 }
 async function load(){
  setBusy(true);setError("");try{setUsage(await request({task:"usage"}));}catch(e){setError(e instanceof Error?e.message:"Unavailable.");}finally{setBusy(false);}
 }
 async function getGuide(){
  setBusy(true);setError("");setGuide(null);
  try{setGuide(await request({task:"public-guide",place,detail:deep?"deep":"standard",allowPaidFallback:paidFallback}));}
  catch(e){setError(e instanceof Error?e.message:"Unavailable.");}finally{setBusy(false);}
 }
 const reserved=(usage?.providers.reduce((n,r)=>n+r.reservedMicros,0)??0)/1e6;
 return <section className="oc-panel"><h2>Atlas AI</h2><p>Local first. Gemini is for public destinations only. Private questions use explicitly consented CompactifAI.</p>
 <div className="oc-actions"><button className="oc-secondary" disabled={busy} onClick={()=>void load()}>Check AI usage</button></div>
 {usage&&<><p><strong>${reserved.toFixed(4)}</strong> reserved this UTC month (estimated, not billed)</p><p>Monthly cap: ${(usage.limits.monthlyMicros/1e6).toFixed(2)} · Daily cap: ${(usage.limits.dailyMicros/1e6).toFixed(2)}</p>
 <ul>{usage.providers.map(p=><li key={p.provider}>{p.provider}: {p.attempts} reserved attempts</li>)}</ul>
 <p>Gemini configured caps: {usage.limits.rpm||"not set"} RPM · {usage.limits.tpm||"not set"} TPM · {usage.limits.rpd||"not set"} RPD.</p></>}
 <h3>Public destination guide</h3><p>Only the selected public destination is sent. No trip dates, itinerary, notes, location or account details are sent to Gemini.</p>
 <label>Destination <select value={place} onChange={e=>setPlace(e.target.value as PlaceId)}>{Object.entries(PUBLIC_PLACES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 <label className="oc-rule"><span>Detailed guide · paid GLM</span><input type="checkbox" checked={deep} onChange={e=>setDeep(e.target.checked)}/></label>
 {!deep&&<label className="oc-rule"><span>Allow paid Carina fallback if Gemini is unavailable</span><input type="checkbox" checked={paidFallback} onChange={e=>setPaidFallback(e.target.checked)}/></label>}
 <button className="oc-primary" disabled={busy} onClick={()=>void getGuide()}>{busy?"Working…":"Generate guide"}</button>
 {guide&&<><p>{guide.provider} · {guide.cached?"Cached public result":"New result"}</p><p style={{whiteSpace:"pre-wrap"}}>{guide.answer}</p><small>General suggestions, not verified live information.</small></>}
 {error&&<p role="alert">{error}</p>}
 </section>;
}
