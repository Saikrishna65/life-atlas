"use client";
import Link from "next/link";
import {ArrowLeft,Music,ArrowUpRight} from "lucide-react";
import FinanceCompanion from "@/components/companion-apps/FinanceCompanion";
import "@/components/companion-apps/atlas-apps.css";
/** Music stays inside Atlas; Finance has its own app. Old data and recovery routes remain intact. */
export default function AppsPage(){
 return <section className="atlas-apps max-w-xl mx-auto space-y-5"><Link href="/secret" className="inline-flex items-center gap-2"><ArrowLeft size={18}/> Atlas</Link><h1 className="text-3xl font-bold">Your apps</h1><FinanceCompanion/><Link href="/secret/music" className="apps-built-in flex items-center gap-3"><Music size={20}/><span className="flex-1">Atlas Music</span><ArrowUpRight size={18}/></Link></section>;
}
