"use client";
import {useState} from "react";
import {Modal} from "./FinanceDialog";
import {buildLoanSchedule,type LoanTerms} from "@/lib/finance/application/loanSchedule";
import {formatPaise,rupeesToPaise} from "@/lib/finance/domain/money";
import type {FinanceAccount} from "@/lib/finance/domain/models";
import type {AccountService} from "@/lib/finance/application/accountService";
import {localFinanceDateKey} from "@/lib/finance/calendar";

export default function LoanPlannerModal({onClose,accounts,accountService,onChange}:{onClose:()=>void;accounts:FinanceAccount[];accountService:AccountService;onChange:()=>void}){
 const eligible=accounts.filter(a=>a.accountType==="credit"&&a.currency==="INR"&&a.status==="active");
 const [accountId,setAccountId]=useState("");
 const [principal,setPrincipal]=useState(""),[rate,setRate]=useState(""),[months,setMonths]=useState("12"),[date,setDate]=useState(localFinanceDateKey(new Date()));
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 let terms:LoanTerms|undefined, schedule:ReturnType<typeof buildLoanSchedule>|undefined;
 try {if(principal.trim()&&rate.trim()&&months.trim()){terms={principalPaise:rupeesToPaise(principal),annualRatePercent:Number(rate),months:Number(months),firstDueDate:date};schedule=buildLoanSchedule(terms);}}catch{terms=undefined;}
 const select=(id:string)=>{setAccountId(id);setMessage("");const a=eligible.find(a=>a.id===id);const t=a?.metadata?.loanPlan;setPrincipal(t?String(t.principalPaise/100):a&&a.currentBalancePaise<0?String(-a.currentBalancePaise/100):"");setRate(t?String(t.annualRatePercent):"");setMonths(t?String(t.months):"12");setDate(t?.firstDueDate||localFinanceDateKey(new Date()));};
 return <Modal isOpen onClose={onClose} title="Loans & EMI planner"><div className="space-y-4">
 <p>Estimate a fixed reducing-balance loan. Save terms against an existing credit account without changing its balance. This is a projection, not a lender statement or payment record.</p>
 <label className="block">Credit account (optional)<select value={accountId} onChange={e=>select(e.target.value)}><option value="">Calculator only</option>{eligible.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label className="block">Principal remaining (₹)<input inputMode="decimal" value={principal} onChange={e=>setPrincipal(e.target.value)}/></label>
 <label className="block">Annual interest (%)<input inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)}/></label>
 <label className="block">Remaining months<input inputMode="numeric" value={months} onChange={e=>setMonths(e.target.value)}/></label>
 <label className="block">First due date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
 {schedule&&<section className="af-section"><h3>Estimated monthly EMI: {formatPaise(schedule.emiPaise)}</h3><p>Interest: {formatPaise(schedule.totalInterestPaise)} · Total: {formatPaise(schedule.totalPaymentPaise)}</p><details><summary>Repayment schedule ({schedule.installments.length} payments)</summary><div className="space-y-2">{schedule.installments.map(r=><div key={r.number} className="af-section-heading"><span>{r.dueDate}<small> · Interest {formatPaise(r.interestPaise)}</small></span><strong>{formatPaise(r.paymentPaise)}</strong></div>)}</div></details></section>}
 {accountId&&<button className="af-primary" disabled={!schedule||!terms||busy} onClick={async()=>{if(!terms)return;setBusy(true);try{await accountService.updateAccount(accountId,{metadata:{loanPlan:terms}});onChange();setMessage("Loan terms saved. Ledger balance unchanged.");}catch{setMessage("Could not save loan terms.");}finally{setBusy(false);}}}>Save loan terms</button>}
 {message&&<p role="status">{message}</p>}
 </div></Modal>;
}
