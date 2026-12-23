"use client";
import Link from "next/link";
import {ArrowUpRight, ArrowRight, Bookmark, CalendarDays, Image, Search, Plus, MapPin} from "lucide-react";
import {useSessionView} from "@/lib/performance/use-session-view";
import {useTripVault} from "@/lib/vault/useTripVault";
import {tripShelf} from "@/lib/vault/trip-lifecycle";
import {tripScheduleLabel} from "@/lib/vault/tripSchedule";
const shelves = [{label:"Saved",Icon:Bookmark},{label:"Upcoming",Icon:CalendarDays},{label:"Memories",Icon:Image}] as const;
export default function TripVaultDashboard(){
 const {trips,isLoading,error}=useTripVault();
 const [query,setQuery]=useSessionView("atlas-trip-search-v2",""),[shelf,setShelf]=useSessionView("atlas-trip-shelf-v2","Saved");
 const shown=trips.filter(t=>tripShelf(t)===shelf&&(`${t.title} ${t.destination}`).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>shelf==="Upcoming"?a.startDate.localeCompare(b.startDate):b.updatedAt.localeCompare(a.updatedAt));
 return <div className="at-trips">
  <section className="at-hero-head"><h1>Where to <mark>next?</mark></h1>
   <div className="at-search"><Search size={20}/><input aria-label="Search saved destinations" placeholder="Find a saved destination" value={query} onChange={e=>setQuery(e.target.value)}/><Link href="/secret/vault/new" aria-label="Add destination" className="at-circle at-lime"><Plus size={23}/></Link></div>
   <div className="at-tabs" aria-label="Trip collections">{shelves.map(({label,Icon})=><button key={label} aria-pressed={shelf===label} onClick={()=>setShelf(label)}><Icon size={17}/>{label}</button>)}</div>
  <Link href="/secret/vault/new?past=1" className="at-past-link"><Image size={19}/> Add a past trip <ArrowRight size={18}/></Link></section>
  {error&&<p className="at-message" role="alert">{error}</p>}
  {isLoading?<p className="at-message" role="status">Opening your trips…</p>:shown.length?<div className="at-trip-grid">{shown.map((trip,index)=><Link className={"at-trip-card "+(index===0?"at-featured":"")} key={trip.id} href={`/secret/vault/${trip.id}`}>
    {trip.coverImage?<img src={trip.coverImage} alt="" loading={index===0?"eager":"lazy"}/>:<div className="at-no-cover" aria-hidden="true"><MapPin size={45}/></div>}
    <div className="at-card-overlay"/><span className="at-card-state">{trip.status==="ACTIVE"?"On the road":shelf==="Saved"?"Someday":shelf==="Memories"?(trip.publishedSlug?"Published":"Completed"):tripScheduleLabel(trip)}</span>
    <div className="at-card-caption"><div><h2>{trip.title}</h2>{trip.destination!==trip.title&&<p>{trip.destination}</p>}</div><span className="at-circle"><ArrowUpRight size={19}/></span></div>
  </Link>)}</div>:<section className="at-empty at-glass"><span className="at-circle"><Bookmark size={25}/></span><h2>{query?"No matching destinations":shelf==="Saved"?"Your next adventure starts here":shelf==="Upcoming"?"No dates on the calendar":"No memories yet"}</h2><p>{query?"Try another search.":shelf==="Saved"?"Save a place you dream of visiting. Dates can wait.":shelf==="Upcoming"?"Choose a saved destination and set your dates.":"Add an old journey or complete an upcoming trip."}</p>{!query&&(shelf==="Saved"?<Link className="at-primary" href="/secret/vault/new">Save a destination <ArrowRight size={20}/></Link>:shelf==="Memories"?<Link className="at-primary" href="/secret/vault/new?past=1">Add past trip <ArrowRight size={20}/></Link>:<button className="at-primary" onClick={()=>setShelf("Saved")}>Open saved places <ArrowRight size={20}/></button>)}</section>}
 </div>;
}
