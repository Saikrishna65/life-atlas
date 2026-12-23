"use client";
import {useEffect,useState} from "react";
import {hasFinanceInsights,financeInsightsNative,type InsightSettings} from "@/lib/finance/application/assistantNotifications";
export default function FinanceInsightSettings(){
 const [settings,setSettings]=useState<InsightSettings|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{if(hasFinanceInsights())void financeInsightsNative.settings().then(setSettings).catch(()=>setError("Notification settings unavailable."));},[]);
 if(!settings)return null;
 const change=async(patch:Partial<InsightSettings>)=>{
  setBusy(true);setError("");
  try{const next={...settings,...patch};setSettings(await financeInsightsNative.configure({enabled:next.enabled,tone:next.tone,details:next.details}));}
  catch{setError("Could not save notification settings.");}finally{setBusy(false);}
 };
 return <section className="finance-chat-intro" style={{textAlign:"left",alignItems:"stretch"}}>
  <h3>Atlas spending reactions</h3><p>108 offline reactions. Up to three a day. Quiet from 10 PM to 8 AM.</p>
  <label><input type="checkbox" checked={settings.enabled} disabled={busy} onChange={e=>void change({enabled:e.target.checked})}/> Enable spending insights</label>
  <label>Personality <select value={settings.tone} disabled={busy} onChange={e=>void change({tone:e.target.value as InsightSettings["tone"]})}>
   <option value="professional">Professional</option><option value="friendly">Friendly</option><option value="sarcastic">Sarcastic</option><option value="unfiltered">Unfiltered</option>
  </select></label>
  <label><input type="checkbox" checked={settings.details} disabled={busy} onChange={e=>void change({details:e.target.checked})}/> Show reaction and amount in private notifications</label>
  {!settings.granted&&<button type="button" disabled={busy} onClick={()=>void financeInsightsNative.requestNotifications().then(setSettings).catch(()=>setError("Enable notifications in Android settings."))}>Allow notifications</button>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
