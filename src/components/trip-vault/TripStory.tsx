"use client";
import {useEffect,useRef,useState} from "react";
import {atlasAccountHeaders} from "@/lib/account/native-client";
import {Capacitor,type PluginListenerHandle} from "@capacitor/core";
import {ArrowRight,Camera,Check,ImagePlus,Mic,Plus,Sparkles,Volume2,X,ArrowLeft} from "lucide-react";
import type {TripRecord} from "@/lib/vault/types";
import {localStory,newStory,storyPrompt,storyQuestion,prepareStory,adaptiveStoryQuestion,followUpPrompt,usableFollowUp,MAX_STORY_QUESTIONS,type TripStoryDraft} from "@/lib/vault/trip-lifecycle";
import {getTrip,patchTripFields} from "@/lib/vault/storage";
import {notifyVaultChange} from "@/lib/vault/useTripVault";
import {addTripPlace,addPlaceFiles,editTripPlaces,selectStoryPhotos} from "@/lib/studio/trip-places";
import {R2,nativeR2Available,systemAction} from "@/lib/r2/native";
import {speakFree} from "@/lib/atlas-ai/free-voice";
import {AtlasNative,deviceIsLocked,generateLocal,requireNativeTrust,runtimeStatus} from "@/lib/atlas-ai/native";
import {useMusicPlayer} from "@/lib/music/MusicPlayerContext";
import TripWebsitePublisher from "./TripWebsitePublisher";
import {suggestPhotoGroups,type SuggestedPhotoGroup} from "@/lib/vault/photo-groups";

export default function TripStory({trip}:{trip:TripRecord}){
 const [draft,setDraft]=useState<TripStoryDraft>(()=>prepareStory(trip.storyDraft||newStory(trip.title)));
 const [suggestions,setSuggestions]=useState<SuggestedPhotoGroup[]>([]);
 const [name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[previews,setPreviews]=useState<Record<string,string>>({}),[voice,setVoice]=useState({recognition:false,speech:false}),[listening,setListening]=useState(false),[speaking,setSpeaking]=useState(false),[dirty,setDirty]=useState(false);
 const player=useMusicPlayer(),alive=useRef(true),request=useRef(""),ownedVoice=useRef(false),abort=useRef<AbortController|null>(null),busyRef=useRef(false),voiceStarting=useRef(false);
 const native=Capacitor.isNativePlatform(),files=(trip.websitePlaces||[]).flatMap(p=>p.files);
 const fileIds=files.map(f=>f.id).join("|");
 const question=storyQuestion(draft),lastQuestion=Math.max(3,(draft.questions?.length||0)-1);
 useEffect(()=>{
  alive.current=true;
  let active=true;
  let listener:PluginListenerHandle|undefined;
  if(Capacitor.isPluginAvailable("AtlasLocalAI")){
   void AtlasNative.addListener("voice",e=>{
    if(!active||!alive.current||!ownedVoice.current||e.requestId!==request.current||!request.current)return;
    if(e.state==="idle"||e.state==="error"){request.current="";ownedVoice.current=false;setListening(false);setSpeaking(false);}
    if(e.state==="idle"&&e.text&&document.visibilityState==="visible"){
     const text=e.text.slice(0,450);
     setDraft(d=>({...d,answers:d.answers.map((a,i)=>i===d.question?text:a)}));setDirty(true);
    }
    if(e.error)setError("On-device speech unavailable. Type your answer instead.");
   }).then(h=>{if(active){listener=h;void AtlasNative.voiceStatus().then(v=>{if(active)setVoice(v);}).catch(()=>{});}else void h.remove();}).catch(()=>{});
  }
  const stop=()=>{request.current="";if(ownedVoice.current){ownedVoice.current=false;void AtlasNative.stopVoice().catch(()=>{});}abort.current?.abort();if(alive.current){setListening(false);setSpeaking(false);}};
  const hidden=()=>{if(document.hidden)stop();else if(listener)void AtlasNative.voiceStatus().then(v=>{if(active)setVoice(v);}).catch(()=>{});};
  window.addEventListener("pagehide",stop);document.addEventListener("visibilitychange",hidden);
  return()=>{active=false;alive.current=false;stop();window.removeEventListener("pagehide",stop);document.removeEventListener("visibilitychange",hidden);void listener?.remove();};
 },[]);
 useEffect(()=>{
  let active=true;
  if(nativeR2Available())void (async()=>{
   const ids=fileIds.split("|").filter(Boolean).slice(0,250);
   // Four bounded thumbnail requests at a time, never original file bytes.
   for(let i=0;i<ids.length&&active;i+=4)await Promise.all(ids.slice(i,i+4).map(async id=>{try{const p=await R2.getSelectionPreview({id});if(active)setPreviews(prev=>prev[id]?prev:{...prev,[id]:p.thumbnail});}catch{ /* missing preview is not a lost selection */ }}));
  })();
  return()=>{active=false;};
 },[fileIds]);
 async function run(task:()=>Promise<void>){
  if(busyRef.current)return;busyRef.current=true;setBusy(true);setError("");setNotice("");
  try{await task();}catch(e){if(alive.current)setError(e instanceof Error?e.message:"Could not finish this step. Your saved data is unchanged.");}finally{busyRef.current=false;if(alive.current)setBusy(false);}
 }
 async function stopVoice(){
  request.current="";if(ownedVoice.current){ownedVoice.current=false;await AtlasNative.stopVoice().catch(()=>{});}setListening(false);setSpeaking(false);
 }
 async function persist(next:TripStoryDraft){
  await patchTripFields(trip.id,{storyDraft:next});notifyVaultChange();if(alive.current){setDraft(next);setDirty(false);}
 }
 async function go(next:TripStoryDraft){await stopVoice();await persist(next);}
 async function advance(skip=false,extend=false){
  await stopVoice();
  const next:TripStoryDraft={...draft,answers:draft.answers.map((a,i)=>skip&&i===draft.question?"":a)};
  if((!extend&&draft.question>=lastQuestion)||draft.question>=MAX_STORY_QUESTIONS-1){
   await go({...next,stage:"review",description:localStory(next.answers)});return;
  }
  const index=draft.question+1,questions=[...(next.questions||[])],places=(trip.websitePlaces||[]).map(p=>p.name);
  if(!questions[index]){
   let chosen=adaptiveStoryQuestion(next,places);
   if(next.adaptiveAI&&native&&!skip){
    const controller=new AbortController();abort.current=controller;
    const deadline=setTimeout(()=>controller.abort(),8000);
    try{
     const status=await runtimeStatus();
     if(status.available&&!status.busy&&!controller.signal.aborted){
      await requireNativeTrust();if(!await deviceIsLocked()&&!document.hidden&&!controller.signal.aborted){
       let output="";
       await generateLocal(followUpPrompt(next,trip.destination,places),controller.signal,token=>{if(output.length<400)output+=token;});
       if(!controller.signal.aborted)chosen=usableFollowUp(output,next)||chosen;
      }
     }
    }catch{/* An unavailable or slow local model must not block the interview. */}
    finally{clearTimeout(deadline);if(abort.current===controller)abort.current=null;}
   }
   questions[index]=chosen;
  }
  if(!alive.current||document.hidden)return;
  while(next.answers.length<=index)next.answers.push("");
  await go({...next,questions,question:index,stage:"interview"});
 }
 async function select(placeId:string,documents=false){
  await run(async()=>{
   const result=await systemAction(()=>R2.pickMedia({picker:documents?"image-documents":"images"}));
   const current=await getTrip(trip.id);if(!current)throw Error("Trip not found.");
   const unique=selectStoryPhotos(current.websitePlaces||[],placeId,result.files);
   if(unique.length)await addPlaceFiles(trip.id,placeId,unique);
  });
 }
 async function smartSelect(){
  await run(async()=>{
   const picked=await systemAction(()=>R2.pickMedia({picker:"images",suggestGroups:true}));
   if(picked.files.some(f=>!f.persistent))throw Error("Android could not keep access to a selected photo. Select device photos instead.");
   const current=await getTrip(trip.id);if(!current)throw Error("Trip not found.");
   const assigned=new Set((current.websitePlaces||[]).flatMap(p=>p.files.map(f=>f.id)));
   setSuggestions(suggestPhotoGroups(picked.files.filter(f=>!assigned.has(f.id))));
  });
 }
 async function applySuggestions(){
  await editTripPlaces(trip.id,places=>{
   const assigned=new Set(places.flatMap(p=>p.files.map(f=>f.id)));
   const next=[...places];
   for(const group of suggestions){
    const name=group.name.trim().normalize("NFC");
    if(!name||name.length>54)throw Error("Name each group (1–54 characters).");
    const files=group.files.filter(f=>!assigned.has(f.id));
    if(!files.length)continue;files.forEach(f=>assigned.add(f.id));
    const existing=next.findIndex(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase());
    if(existing>=0)next[existing]={...next[existing],files:[...next[existing].files,...files]};
    else next.push({id:crypto.randomUUID(),name,files,transferIds:{},publishedMedia:[]});
   }
   if(next.reduce((sum,p)=>sum+p.files.length+p.publishedMedia.length,0)>250)throw Error("A trip supports up to 250 public photos and videos.");
   return next;
  });setSuggestions([]);
 }
 async function dictate(){
  if(speaking||voiceStarting.current)return;
  if(listening){await stopVoice();return;}
  voiceStarting.current=true;
  try{
   if(!voice.recognition)throw Error("Offline microphone isn't available. Type your answer instead.");
   await requireNativeTrust();if(await deviceIsLocked())throw Error("Unlock Atlas to use the microphone.");
   if(!alive.current||document.hidden)return;
   player.pause();await stopVoice();if(!alive.current||document.hidden)return;
   request.current=crypto.randomUUID();ownedVoice.current=true;setListening(true);
   await AtlasNative.listen({requestId:request.current});
  }catch(e){await stopVoice();setError(e instanceof Error?e.message:"Could not start offline microphone.");}finally{voiceStarting.current=false;}
 }
 async function readQuestion(){
  if(voiceStarting.current||listening||speaking)return;voiceStarting.current=true;
  try{await requireNativeTrust();if(await deviceIsLocked())throw Error("Unlock Atlas first.");if(!alive.current||document.hidden)return;await stopVoice();if(!alive.current||document.hidden)return;player.pause();request.current=crypto.randomUUID();ownedVoice.current=true;setSpeaking(true);await speakFree(question,request.current,undefined,"warm");}catch{await stopVoice();setError("Offline speech unavailable. Read the question on screen.");}finally{voiceStarting.current=false;}
 }
 async function polish(cloud=false){
  if(!draft.answers.some(a=>a.trim()))throw Error("Answer at least one question first.");
  await stopVoice();const controller=new AbortController();abort.current=controller;
  try{
   let result="";
   if(native&&!cloud){
    const runtime=await runtimeStatus();if(!runtime.available)throw Error("No on-device model is ready. Your offline draft is available; finish it manually or install a local model in Intelligence Lab.");
    await requireNativeTrust();if(await deviceIsLocked())throw Error("Unlock Atlas first.");
    await generateLocal(storyPrompt(draft),controller.signal,token=>{if(result.length<8000)result+=token;});
   }else{
    if(native){await requireNativeTrust();if(await deviceIsLocked())throw Error("Unlock Atlas first.");}
    if(!confirm("Send only these interview answers to your account’s configured CompactifAI provider for a paid private draft? No photos, other trip records or account details are included."))return;
    const response=await fetch("/api/account/ai",{method:"POST",headers:{"Content-Type":"application/json","X-Atlas-Account":"1",...atlasAccountHeaders()},body:JSON.stringify({task:"travel-story",consent:"compactifai-v1",text:storyPrompt(draft)}),signal:controller.signal});
    if(!response.ok)throw Error("Account AI is unavailable. Keep the offline draft or sign in to your account.");
    const data=await response.json();if(data.provider!=="carina"||typeof data.answer!=="string")throw Error("No private draft returned.");result=data.answer;
   }
   if(controller.signal.aborted||!alive.current||document.hidden)return;
   if(!result.trim())throw Error("No draft returned.");
   await persist({...draft,description:result.trim().slice(0,2000),stage:"review"});setNotice("AI draft ready. Check all facts before publishing.");
  }finally{if(abort.current===controller)abort.current=null;}
 }
 function change(next:Partial<TripStoryDraft>){setDraft(d=>({...d,...next}));setDirty(true);}
 const count=(trip.websitePlaces||[]).reduce((n,p)=>n+p.files.length+p.publishedMedia.length,0);
 const photoList=(trip.websitePlaces||[]).flatMap(p=>[...p.files.map(f=>({id:f.id,url:previews[f.id]})),...p.publishedMedia.filter(f=>f.mimeType.startsWith("image/")).map(f=>({id:f.id,url:f.thumbnailUrl||f.url}))]).slice(0,4);
 return <section className="at-story at-glass">
  <span className="at-step">{draft.stage==="photos"?"Photos & places":draft.stage==="interview"?`Question ${draft.question+1}`:"Review your draft"}</span>
  <h1>{draft.stage==="photos"?"Tell your story.":draft.stage==="interview"?<>Let’s <mark>talk.</mark></>:<>Ready to <mark>publish?</mark></>}</h1>
  {draft.stage==="photos"?<>
   <p>Select photos from your phone and group them by the places you visited. Nothing uploads yet.</p>
   {nativeR2Available()&&<button className="at-secondary" disabled={busy||!!suggestions.length} onClick={()=>void smartSelect()}><Sparkles size={18}/> Suggest photo groups</button>}
   {!!suggestions.length&&<div className="at-form"><h2>Review suggested groups</h2><p>Rename the groups to real places. Photo dates and available GPS are used only for this suggestion; your selection stays private.</p>
   {suggestions.map((g,i)=><div key={i}><label>Group name<input maxLength={54} value={g.name} disabled={busy} onChange={e=>setSuggestions(old=>old.map((item,j)=>i===j?{...item,name:e.target.value}:item))}/></label><small>{g.files.length} photos · {g.reason}</small><button className="at-link" disabled={busy} onClick={()=>setSuggestions(old=>old.filter((_,j)=>i!==j))}>Remove group</button></div>)}
   <button className="at-primary" disabled={busy} onClick={()=>void run(applySuggestions)}>Confirm groups</button><button className="at-link" disabled={busy} onClick={()=>setSuggestions([])}>Discard suggestions</button></div>}
   <form className="at-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await addTripPlace(trip.id,name);setName("");});}}><label>Place name<input value={name} required maxLength={54} onChange={e=>setName(e.target.value)} placeholder="e.g. A village or viewpoint" disabled={busy}/></label><button className="at-secondary" disabled={busy||!name.trim()}><Plus size={18}/> Add place</button></form>
   {(trip.websitePlaces||[]).map(p=><section key={p.id}><div className="at-place-name"><strong>{p.name}</strong><span>{p.files.length+p.publishedMedia.length} selected</span></div><div className="at-photos">{p.files.map(f=><div className="at-photo-tile" key={f.id}>{previews[f.id]?<img src={previews[f.id]} alt={f.name}/>:<Camera size={25}/>}<button aria-label={`Remove ${f.name}`} disabled={busy||!!p.transferIds[f.id]} onClick={()=>void run(async()=>{await editTripPlaces(trip.id,groups=>groups.map(g=>g.id===p.id?{...g,files:g.files.filter(item=>item.id!==f.id)}:g));})}><X size={16}/></button></div>)}{p.publishedMedia.map(f=><div className="at-photo-tile" key={f.id}>{f.mimeType.startsWith("image/")?<img src={f.thumbnailUrl||f.url} alt="Already public"/>:<Camera size={24}/>}</div>)}</div>
    {nativeR2Available()&&<><button className="at-secondary" disabled={busy} onClick={()=>void select(p.id)}><ImagePlus size={18}/> Select photos</button>{error.includes("keep access")&&<button className="at-link" disabled={busy} onClick={()=>void select(p.id,true)}>Choose photos from Files instead</button>}</>}
    {!p.files.length&&!p.publishedMedia.length&&!Object.keys(p.transferIds).length&&<button className="at-link" disabled={busy} onClick={()=>void run(async()=>{await editTripPlaces(trip.id,groups=>groups.filter(g=>g.id!==p.id));})}>Remove empty place</button>}
   </section>)}
   {!nativeR2Available()&&<p>Original photo selection is available in the Android app. You can still write your draft here.</p>}
   <button className="at-primary" disabled={busy||!!suggestions.length} onClick={()=>void run(()=>go({...draft,stage:"interview"}))}>{count?"Continue to interview":"Continue without photos"}<ArrowRight size={19}/></button><button className="at-secondary" disabled={busy} onClick={()=>void run(()=>go({...draft,stage:"review",description:draft.description||localStory(draft.answers)}))}>Skip interview · review directly <ArrowRight size={18}/></button>
  </>:draft.stage==="interview"?<>
   {!!photoList.length&&<div className="at-photos">{photoList.map(p=><div className="at-photo-tile" key={p.id}>{p.url?<img src={p.url} alt="Selected trip photo"/>:<Camera size={24}/>}</div>)}</div>}
   <div className="at-voice-card"><h2>{question}</h2><div className="at-wave" data-active={listening} aria-hidden="true">{[10,17,25,14,31,20,34,22,12,28,17,11].map((height,i)=><i key={i} style={{height,animationDelay:`${i*67}ms`}}/>)}</div><div className="at-voice-actions">{voice.speech&&<button aria-label="Read question aloud" disabled={busy||listening||speaking} onClick={()=>void readQuestion()}><Volume2 size={22}/></button>}{voice.recognition&&<button className="at-mic" aria-label={listening?"Stop microphone":"Dictate answer"} aria-pressed={listening} disabled={busy||speaking} onClick={()=>void dictate()}><Mic size={26}/></button>}<button disabled={busy} onClick={()=>void run(()=>advance(true))}>Skip</button></div><p>{listening?"Listening on device…":speaking?"Reading question…":!voice.recognition?"Offline microphone unavailable. Type an answer or skip.":"Answer in your own words. You can skip any question."}</p></div>
   <div className="at-form"><label>Your answer<textarea className="at-interview-text" disabled={busy||listening} maxLength={450} value={draft.answers[draft.question]||""} onChange={e=>change({answers:draft.answers.map((a,i)=>i===draft.question?e.target.value:a)})}/></label></div>
   <button className="at-primary" disabled={busy||listening} onClick={()=>void run(()=>advance())}>{draft.question>=lastQuestion?"Create draft":"Next question"}<ArrowRight size={18}/></button>
   {native&&<label className="at-inline-option"><input type="checkbox" checked={!!draft.adaptiveAI} disabled={busy||listening||speaking} onChange={e=>change({adaptiveAI:e.target.checked})}/> Let installed on-device AI generate follow-ups</label>}
   {draft.question>=lastQuestion&&draft.question<MAX_STORY_QUESTIONS-1&&<button className="at-secondary" disabled={busy||listening} onClick={()=>void run(()=>advance(false,true))}>Ask another question</button>}
   <button className="at-link" disabled={busy||listening} onClick={()=>void run(()=>go({...draft,stage:"review",description:localStory(draft.answers)}))}>Finish interview</button>
   <button className="at-link" disabled={busy} onClick={()=>void run(()=>go(draft.question===0?{...draft,stage:"photos"}:{...draft,question:draft.question-1}))}><ArrowLeft size={16}/> Back</button>
  </>:<>
   <div className="at-story-preview">{(photoList.find(p=>p.url)?.url||trip.coverImage)&&<img src={photoList.find(p=>p.url)?.url||trip.coverImage} alt="Draft cover preview"/>}<div className="at-card-overlay"/><h2>{draft.title||trip.title}</h2></div>
   <div className="at-form"><label>Public title<input maxLength={140} value={draft.title} onChange={e=>change({title:e.target.value})}/></label><label>Story<textarea rows={6} maxLength={2000} value={draft.description} onChange={e=>change({description:e.target.value})}/></label></div>
   <button className="at-secondary" disabled={busy||!draft.answers.some(a=>a.trim())} onClick={()=>void run(()=>polish())}><Sparkles size={18}/>{native?"Polish with on-device AI":"Polish with private AI"}</button>{native&&<button className="at-secondary" disabled={busy||!draft.answers.some(a=>a.trim())} onClick={()=>void run(()=>polish(true))}>Polish with private cloud AI</button>}
   <button className="at-primary" disabled={busy||!draft.title.trim()} onClick={()=>void run(async()=>{await persist(draft);setNotice("Draft saved. Review publishing below.");})}><Check size={19}/> Save draft</button>
   {!dirty&&draft.title.trim()&&trip.storyDraft?.stage==="review"&&<TripWebsitePublisher tripId={trip.id} organized/>}
   <button className="at-link" disabled={busy} onClick={()=>void run(()=>go({...draft,stage:"photos"}))}>Edit selected photos</button><button className="at-link" disabled={busy} onClick={()=>void run(()=>go({...draft,stage:"interview",question:0}))}>Revisit interview</button>
   <p>Private until you explicitly approve publishing. AI output is only a draft.</p>
  </>}
  {dirty&&draft.stage!=="photos"&&<button className="at-link" disabled={busy||listening} onClick={()=>void run(()=>persist(draft))}>Save progress</button>}
  {notice&&<p role="status">{notice}</p>}{error&&<p className="tv-error" role="alert">{error}</p>}
 </section>;
}
