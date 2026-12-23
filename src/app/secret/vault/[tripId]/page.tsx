"use client";
import {useState} from "react";
import Link from "next/link";
import {useParams,useRouter,useSearchParams} from "next/navigation";
import {ArrowRight,Bookmark,CalendarDays,Check,MapPin,PenLine,Sparkles,Map,Ticket,Wallet,CheckSquare,Images,Route} from "lucide-react";
import {useTripVault,notifyVaultChange} from "@/lib/vault/useTripVault";
import {getTrip,patchTripFields} from "@/lib/vault/storage";
import {tripScheduleInput,tripScheduleLabel} from "@/lib/vault/tripSchedule";
import {tripShelf,tripDates} from "@/lib/vault/trip-lifecycle";
import {saveTripSchedule} from "@/lib/vault/saveTripSchedule";
import {TripSheet} from "@/components/trip-vault/shared";
import TripEditor from "@/components/trip-vault/TripEditor";
import LiveExpeditionTracker from "@/components/trip-vault/LiveExpeditionTracker";
import TripStory from "@/components/trip-vault/TripStory";
import {assignedTripId} from "@/lib/finance/trips/policy";
import {IndexedDBUnitOfWork} from "@/lib/finance/storage/indexeddb/unitOfWork";
export default function TripOverview(){
 const id=String(useParams().tripId||""),router=useRouter(),{trips,isLoading,deleteTrip}=useTripVault(),trip=trips.find(t=>t.id===id);
 const params=useSearchParams();
 const [editing,setEditing]=useState(false),[dates,setDates]=useState(false),[story,setStory]=useState(params.get("story")==="1"),[busy,setBusy]=useState(false),[problem,setProblem]=useState("");
 if(isLoading)return <p className="at-message" role="status">Opening your trip…</p>;
 if(!trip)return <p className="at-message">Trip not found. <Link href="/secret/vault">Return to trips</Link></p>;
 const shelf=tripShelf(trip),base=`/secret/vault/${id}`,schedule=tripScheduleInput(trip);
 async function run(fn:()=>Promise<unknown>){if(busy)return;setBusy(true);setProblem("");try{await fn();}catch(e){setProblem(e instanceof Error?e.message:"Could not update trip.");}finally{setBusy(false);}}
 async function setSchedule(start:string,end:string){
  const current=await getTrip(id);if(!current)throw Error("Trip not found.");
  if(current.updatedAt!==trip!.updatedAt)throw Error("Trip changed. Reopen the dates editor.");
  if(current.finance){const payments=await new IndexedDBUnitOfWork().transactions.query({});if(payments.some(t=>assignedTripId(t)===id&&t.tripAssignment?.mode==="auto"))throw Error("Review automatic payment grouping in Money before changing dates.");}
  await saveTripSchedule({...current,...tripDates(current,start,end)},current.updatedAt);notifyVaultChange();setDates(false);
 }
 async function complete(){
  const current=await getTrip(id);
  if(!current?.startDate)throw Error("Set travel dates first.");
  if(current.status!=="PLANNING"&&current.status!=="ACTIVE")throw Error("This trip is no longer ready to complete.");
  if(["ACTIVE","PAUSED"].includes(current.liveExpedition?.status||""))throw Error("Stop the live route recording before finishing the trip.");
  // Atomic field patch: never replace concurrent route or publication data.
  await patchTripFields(id,{status:"COMPLETED",completedAt:new Date().toISOString()},current.updatedAt);notifyVaultChange();setStory(true);
 }
 return <div className="at-overview">
 <section className="at-destination-photo">{trip.coverImage?<img src={trip.coverImage} alt=""/>:<div className="at-no-cover"><MapPin size={65}/></div>}<div className="at-card-overlay"/><div><h1>{trip.title}</h1>{trip.destination!==trip.title&&<p>{trip.destination}</p>}</div></section>
 <section className="at-glass at-detail-panel">
 <div className="at-detail-top"><span className="at-state">{shelf==="Saved"?<Bookmark size={17}/>:shelf==="Memories"?<Check size={17}/>:<CalendarDays size={17}/>} {shelf==="Saved"?"Saved for later":shelf==="Memories"?(trip.publishedSlug?"Published memory":"Trip completed"):trip.status==="ACTIVE"?"On the road":"Trip planned"}</span><button type="button" className="at-circle" style={{background:"#b4d2e0",color:"#122d40"}} aria-label="Edit destination" onClick={()=>setEditing(true)}><PenLine size={19}/></button></div>
 {shelf==="Saved"||dates?<form className="at-form" onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);void run(()=>setSchedule(String(data.get("start")),String(data.get("end"))));}}><h2>Plan your trip dates</h2><div className="at-date-row"><label>Start date<input type="date" name="start" required defaultValue={schedule.start}/></label><label>End date<input type="date" name="end" required defaultValue={schedule.end}/></label></div><button className="at-primary" disabled={busy}>Set dates <ArrowRight size={20}/></button>{dates&&<button type="button" className="at-link" onClick={()=>setDates(false)}>Cancel</button>}<p className="tv-fine">Travel times use your existing defaults. Edit details to change them.</p></form>:shelf==="Upcoming"?<><h2>{tripScheduleLabel(trip)}</h2><button className="at-link" onClick={()=>setDates(true)}>Change dates</button><Link href={base+"/plan"} className="at-primary">Open trip plan <ArrowRight size={19}/></Link><button className="at-secondary" disabled={busy} onClick={()=>{if(confirm("Mark this journey as completed? Your plans and memories will stay saved."))void run(complete);}}>Complete trip <Check size={19}/></button></>:<button className="at-primary" onClick={()=>setStory(v=>!v)}>{story?"Close story editor":trip.storyDraft?"Continue your story":"Tell your story"}<Sparkles size={20}/></button>}
 {shelf!=="Memories"&&<Link className="at-secondary" href={base+"/plan?view=assistant"}><Sparkles size={20}/> Ask Atlas for trip ideas</Link>}
 {problem&&<p role="alert" className="tv-error">{problem}</p>}
 </section>
 {shelf==="Memories"&&story&&<TripStory key={id} trip={trip}/>}
 <details className="at-glass" open={["ACTIVE","PAUSED"].includes(trip.liveExpedition?.status||"")||undefined}><summary>Trip tools & saved details</summary>{shelf==="Upcoming"&&<LiveExpeditionTracker tripId={id} tripDestination={trip.destination} travelStyle={trip.travelStyle}/>}<div className="at-details-links">{[{key:"plan",label:"Plan",Icon:Map},{key:"bookings",label:"Bookings",Icon:Ticket},{key:"money",label:"Trip spending",Icon:Wallet},{key:"checklist",label:"Checklist",Icon:CheckSquare},{key:"memories",label:"Private memories",Icon:Images},{key:"routes",label:"Route recording",Icon:Route}].map(({key,label,Icon})=><Link href={base+"/"+key} key={key}><Icon size={18}/>{label}</Link>)}</div><button className="at-danger" disabled={busy} onClick={()=>{if(confirm("Delete this local trip and its plans? Existing public website copies and original media are not removed."))void run(async()=>{await deleteTrip(id);router.push("/secret/vault");});}}>Delete local trip</button></details>
 {editing&&<TripSheet title="Edit destination" onClose={()=>setEditing(false)}><TripEditor trip={trip} onSaved={()=>setEditing(false)}/></TripSheet>}
 </div>;
}
