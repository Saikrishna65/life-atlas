"use client";
import {useMemo,useState} from "react";
import {PieChart,ChevronRight} from "lucide-react";
import {type CategoryComparison} from "@/lib/finance/categoryComparison";
import {categoryDonut} from "@/lib/finance/categoryDonut";
import {formatPaise} from "@/lib/finance";
const colors=["#087b88","#79a99b","#b48ad0","#da9a59","#688abf","#8e99a0"];
export default function CategoryDonut({rows,period,onCategory}:{rows:CategoryComparison[];period:string;onCategory:(id:string)=>void}){
 const chart=useMemo(()=>categoryDonut(rows),[rows]);
 const [selected,setSelected]=useState<string|null>(null);
 const active=chart.slices.find(s=>s.id===selected&&s.id!==null);
 let angle=0;
 const segments=chart.slices.map((s,index)=>{const start=angle;angle+=s.share;return `${colors[index]} ${start}% ${angle}%`;});
 return <section className="finance-donut-card" aria-label="Spending distribution">
  <header><div><h3>Spending breakdown</h3><p>{period==="month"?"This month":period==="week"?"This week":"This year"}</p></div><PieChart size={22}/></header>
  {chart.total>0?<><div className="finance-donut-ring" style={{background:`conic-gradient(${segments.join(",")})`}} role="img" aria-label={`Positive category spending ${formatPaise(chart.total)}`}><div><span>{active?.name||"Category spending"}</span><strong>{formatPaise(active?.currentPaise??chart.total)}</strong><small>{active?`${active.share.toFixed(1)}% of categories`:"Before negative category offsets"}</small></div></div>
  <div className="finance-donut-legend">{chart.slices.map((s,i)=><div className="finance-donut-row" key={s.id??"combined"}>
    <button type="button" disabled={s.id===null} aria-pressed={s.id!==null&&selected===s.id} onClick={()=>setSelected(selected===s.id?null:s.id)}><i style={{background:colors[i]}}/><span>{s.name}</span><strong>{formatPaise(s.currentPaise)}</strong></button>
    {s.id!==null?<button type="button" className="finance-donut-drill" aria-label={`Open ${s.name} spending details`} onClick={()=>onCategory(s.id!)}><ChevronRight size={17}/></button>:<span className="finance-donut-drill"/>}
  </div>)}</div></>:<div className="finance-donut-empty"><PieChart size={36}/><p>No positive category spending in this period.</p></div>}
  {chart.offsets<0&&<div className="finance-donut-offset"><span>Net refund / repayment offsets</span><b>{formatPaise(chart.offsets)}</b><span>Net category spending</span><b>{formatPaise(chart.net)}</b></div>}
 </section>;
}
