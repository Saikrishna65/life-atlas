"use client";
import {useState} from "react";
import Link from "next/link";
import {ArrowUpRight,Mountain,Sparkles,Settings} from "lucide-react";
import "@/components/companion-apps/atlas-apps.css";
import FinanceCompanion from "@/components/companion-apps/FinanceCompanion";
import MusicDashboardWidget from "@/components/music/MusicDashboardWidget";
export default function SecretDashboard(){
 const [financeOpen,setFinanceOpen]=useState(false);
 return <div className="max-w-xl mx-auto space-y-5 pt-4">
  <header className="flex items-center justify-between"><h1 className="font-sans text-3xl font-bold tracking-tight">Atlas</h1><Link href="/secret/control-room" aria-label="Settings" className="p-3 rounded-full border border-muted"><Settings size={22}/></Link></header>
  <Link href="/secret/vault" className="relative isolate block overflow-hidden rounded-[28px] min-h-[260px] p-6 text-white flex flex-col justify-end" style={{background:"linear-gradient(180deg,#0b284d28,#081f34e6),url(/images/world/mountains.webp) center/cover"}}><Mountain size={26}/><h2 className="text-3xl font-sans font-bold tracking-tight mt-3">Your world awaits.</h2><p className="text-sm mt-2 text-white/90">Save destinations, plan trips and publish your memories.</p><span className="mt-5 inline-flex items-center gap-2 font-semibold">Explore trips <ArrowUpRight size={18}/></span></Link>
  <Link href="/secret/atlas" className="flex gap-3 items-center rounded-2xl p-5 bg-surface border border-muted"><Sparkles size={25}/><div className="flex-1"><h2 className="font-semibold text-lg">Atlas AI</h2><p className="text-sm text-muted-foreground">Your Atlas companion</p></div><ArrowUpRight size={18}/></Link>
  <MusicDashboardWidget/>
  <details onToggle={e=>setFinanceOpen(e.currentTarget.open)} className="rounded-2xl border border-muted bg-surface p-5"><summary className="font-semibold cursor-pointer">Atlas Finance · separate app</summary>{financeOpen&&<div className="mt-4"><FinanceCompanion/></div>}</details>
  <Link href="/secret/control-room" className="flex items-center gap-3 rounded-2xl border border-muted bg-surface p-5"><Settings size={22}/><span className="flex-1">Settings & storage</span><ArrowUpRight size={18}/></Link>
 </div>;
}
