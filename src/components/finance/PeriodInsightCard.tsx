"use client";
import {useMemo,useState} from "react";
import {Sparkles,ArrowUpRight} from "lucide-react";
import {periodInsights,type InsightPeriod} from "@/lib/finance/application/periodInsights";
import {formatPaise} from "@/lib/finance/domain/money";
import type {Transaction,FinanceCategory} from "@/lib/finance/domain/models";
export default function PeriodInsightCard({transactions,categories,hidden,onAsk}:{transactions:Transaction[];categories:FinanceCategory[];hidden:boolean;onAsk:()=>void}){
 const [period,setPeriod]=useState<InsightPeriod>("week");
 const summary=useMemo(()=>periodInsights(transactions,categories,period),[transactions,categories,period]);
 const money=(n:number)=>hidden?"••••":formatPaise(n,{currency:"INR"});
 const delta=summary.current.totalExpensesPaise-summary.previous.totalExpensesPaise;
 return <section className="glass-insight atlas-period-insight">
  <span><Sparkles size={18}/> Atlas insights</span>
  <div className="atlas-insight-tabs"><button aria-pressed={period==="week"} onClick={()=>setPeriod("week")}>This week</button><button aria-pressed={period==="month"} onClick={()=>setPeriod("month")}>This month</button></div>
  {!summary.recorded?<><strong>Nothing to analyse yet.</strong><small>Once payments are reviewed, Atlas will give you a local spending recap.</small></>:<>
  <strong>{money(summary.current.totalExpensesPaise)} net spending</strong>
  <small>{hidden?"Amounts are hidden.":summary.previousRecorded?delta===0?"Spending is unchanged versus the comparable prior period.":`${money(Math.abs(delta))} ${delta>0?"more":"less"} than the comparable prior period. Changes aren't automatically overspending.`:"No prior-period records to compare."}</small>
  {summary.top&&<small>Largest category: {summary.top.name} · {money(summary.top.amount)}</small>}
  {summary.recurring>0&&<small>Recorded recurring payments: {money(summary.recurring)}</small>}
  <small>Income minus net expenses: {money(summary.current.netCashFlowPaise)}</small></>}
  <button className="atlas-insight-link" onClick={onAsk}>Ask My Money <ArrowUpRight size={15}/></button>
  <small>Calculated on device from reviewed records. No AI API used.</small>
 </section>;
}
