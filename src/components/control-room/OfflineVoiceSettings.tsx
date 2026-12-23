"use client";
import {useState,useEffect,useRef} from "react";
import {Capacitor} from "@capacitor/core";
import {Volume2,Square} from "lucide-react";
import {AtlasNative,requireNativeTrust,deviceIsLocked,type OfflineVoice} from "@/lib/atlas-ai/native";
import {loadFreeVoice,saveFreeVoice,speakFree,type VoicePreference} from "@/lib/atlas-ai/free-voice";
import {useMusicPlayer} from "@/lib/music/MusicPlayerContext";

export default function OfflineVoiceSettings(){
 const [preference,setPreference]=useState<VoicePreference>(loadFreeVoice),[voices,setVoices]=useState<OfflineVoice[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(false),[ready,setReady]=useState(false),[speaking,setSpeaking]=useState(false),[listenerReady,setListenerReady]=useState(false);
 const request=useRef(""),alive=useRef(true),starting=useRef(false),player=useMusicPlayer();
 async function refresh(){setLoading(true);setError("");try{const result=await AtlasNative.offlineVoices();if(alive.current){setVoices(result.voices);setReady(true);}}catch{if(alive.current)setError("This build does not provide voice selection. Refresh after updating Atlas.");}finally{if(alive.current)setLoading(false);}}
 useEffect(()=>{
  alive.current=true;let active=true;
  if(!Capacitor.isPluginAvailable("AtlasLocalAI"))return;
  let remove:(()=>Promise<void>)|undefined;
  void AtlasNative.addListener("voice",event=>{if(active&&request.current&&event.requestId===request.current&&(event.state==="idle"||event.state==="error")){request.current="";setSpeaking(false);if(event.error)setError("Offline voice playback was interrupted.");}}).then(h=>{if(active){remove=()=>h.remove();setListenerReady(true);}else void h.remove();}).catch(()=>{if(active)setError("Voice preview is unavailable in this build.");});
  void refresh();
  const stop=()=>{if(request.current){request.current="";void AtlasNative.stopVoice().catch(()=>{});if(active)setSpeaking(false);}};
  const hidden=()=>{if(document.hidden)stop();};
  window.addEventListener("pagehide",stop);document.addEventListener("visibilitychange",hidden);
  return()=>{active=false;alive.current=false;stop();void remove?.();window.removeEventListener("pagehide",stop);document.removeEventListener("visibilitychange",hidden);};
 },[]);
 function change(next:VoicePreference){setPreference(next);saveFreeVoice(next);}
 async function preview(){
  if(request.current){request.current="";await AtlasNative.stopVoice().catch(()=>{});setSpeaking(false);return;}
  if(starting.current)return;starting.current=true;setError("");
  try{await requireNativeTrust();if(await deviceIsLocked()||document.hidden||!alive.current)return;
   player.pause();request.current=crypto.randomUUID();setSpeaking(true);
   await speakFree("Hey! Ready for another adventure? Let's make some memories.",request.current,preference);
  }catch{request.current="";if(alive.current){setSpeaking(false);setError("Could not play this offline voice.");}}
  finally{starting.current=false;}
 }
 if(!Capacitor.isPluginAvailable("AtlasLocalAI"))return <section className="oc-panel"><h2>Atlas voice</h2><p>Choose and preview free offline voices in the Android app.</p></section>;
 return <section className="oc-panel oc-voice-settings">
  <h2>Atlas voice</h2><p>Choose an installed voice. Speech is generated on this device, with no paid voice API.</p>
  <label>Voice<select value={preference.voiceId} onChange={e=>change({...preference,voiceId:e.target.value})} disabled={loading||speaking}><option value="">Automatic · low-latency offline voice</option>{preference.voiceId&&!voices.some(v=>v.id===preference.voiceId)&&<option value={preference.voiceId}>Previously selected (currently unavailable)</option>}{voices.map((v,i)=><option value={v.id} key={v.id}>{v.name??`Voice ${i+1}`} · {v.locale}{v.quality>=400?" · high quality":""}</option>)}</select></label>
  <label>Delivery<select value={preference.delivery} onChange={e=>change({...preference,delivery:e.target.value as VoicePreference["delivery"]})} disabled={speaking}><option value="adaptive">Adaptive</option><option value="warm">Sweet & warm</option><option value="calm">Calm</option><option value="playful">Playful</option><option value="excited">Excited</option><option value="neutral">Neutral</option></select></label>
  <div className="oc-actions"><button className="oc-primary" disabled={!listenerReady||loading||(!voices.length&&!speaking)} onClick={()=>void preview()}>{speaking?<Square size={16}/>:<Volume2 size={17}/>} {speaking?"Stop preview":"Preview voice"}</button><button className="oc-secondary" disabled={loading||speaking} onClick={()=>void refresh()}>{loading?"Checking…":"Refresh voices"}</button></div>
  {ready&&!voices.length&&<p>Install an offline voice in Android text-to-speech settings, then refresh.</p>}
  {error&&<p role="alert">{error}</p>}<small>Voice quality and pitch/rate support depend on the installed Android speech engine. Automatic prioritizes the installed voice’s reported latency. Optional neural voices require manual selection and may take longer to respond. Preview to compare.</small>
 </section>;
}
