import type {FinanceCategory,Transaction} from "../domain/models";
import {computeCashFlow,realizedCashMovement} from "../domain/ledger";
import {addPaise,formatPaise} from "../domain/money";
export interface MoneyAnswer {answer:string;period:string;matchedTransactions:number;}
const normalized=(value:string)=>value.toLowerCase().replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();
/** Deterministic, read-only queries. No network, model, invented projections or raw message data. */
export function answerMoneyQuestion(question:string,transactions:Transaction[],categories:FinanceCategory[],now=new Date()):MoneyAnswer {
 const q=normalized(question); const previous=/\blast month\b/.test(q)&&!/\bcompare\b/.test(q); const year=/\bthis year\b/.test(q); const week=/\bthis week\b/.test(q); const days=/\blast 30 days\b/.test(q);
 const start=new Date(now.getFullYear(),now.getMonth()-(previous?1:0),1);const end=previous?new Date(now.getFullYear(),now.getMonth(),1):new Date(now.getTime()+1);let period=previous?"Last month":"This month to date";
 if(year){start.setMonth(0,1);period="This year to date";}else if(week){start.setTime(now.getTime());start.setDate(start.getDate()-(start.getDay()+6)%7);start.setHours(0,0,0,0);period="This week to date";}else if(days){start.setTime(now.getTime());start.setDate(start.getDate()-29);start.setHours(0,0,0,0);period="Last 30 calendar days";}
 const transfers=new Set(categories.filter(c=>c.type==="transfer").map(c=>c.id));
 const posted=transactions.filter(t=>t.currency==="INR"&&t.status==="posted"&&t.paymentKind!=="transfer");
 const rows=posted.filter(t=>{const date=Date.parse(t.occurredAt);return date>=start.getTime()&&date<end.getTime();});
 const flow=computeCashFlow(rows,transfers);const money=(amount:number)=>formatPaise(amount,{currency:"INR"});
 let answer:string;
 if(/\b(overspend|overspent|spending change|spending changes)\b/.test(q)){
  const duration=end.getTime()-start.getTime();
  const priorEnd=start.getTime(),priorStart=priorEnd-duration;
  const prior=posted.filter(t=>Date.parse(t.occurredAt)>=priorStart&&Date.parse(t.occurredAt)<priorEnd);
  const byCategory=(input:Transaction[])=>{const totals=new Map<string,number>();for(const t of input){const expense=realizedCashMovement(t,transfers).expense;if(expense){const id=t.categoryId||"";totals.set(id,addPaise(totals.get(id)||0,expense));}}return totals;};
  const current=byCategory(rows),earlier=byCategory(prior);
  const increase=[...current].map(([id,amount])=>({name:categories.find(c=>c.id===id)?.name||"Uncategorized",delta:amount-(earlier.get(id)||0)})).filter(x=>x.delta>0).sort((a,b)=>b.delta-a.delta).slice(0,5);
  answer=increase.length?"Largest increases versus the preceding equal-length period:\n"+increase.map(x=>x.name+": +"+money(x.delta)).join("\n")+"\nIncreased spending is not necessarily over budget.":"No category spending increases were recorded against the preceding equal-length period.";
 }else if(/\b(compare|comparison)\b/.test(q)&&/\bmonth\b/.test(q)){
  const lastStart=new Date(now.getFullYear(),now.getMonth()-1,1);const currentStart=new Date(now.getFullYear(),now.getMonth(),1);
  const last=posted.filter(t=>Date.parse(t.occurredAt)>=lastStart.getTime()&&Date.parse(t.occurredAt)<currentStart.getTime());const current=posted.filter(t=>Date.parse(t.occurredAt)>=currentStart.getTime()&&Date.parse(t.occurredAt)<=now.getTime());
  answer=`This month to date: ${money(computeCashFlow(current,transfers).totalExpensesPaise)} spent. Previous full month: ${money(computeCashFlow(last,transfers).totalExpensesPaise)} spent.`;period="Current month to date vs previous full month";
 }else if(/\b(top|highest|largest|most)\b/.test(q)&&/\b(category|categories|merchant|merchants|spending|expense|expenses)\b/.test(q)){
  const merchant=/\bmerchant/.test(q);const totals=new Map<string,number>();
  for(const t of rows){const value=realizedCashMovement(t,transfers).expense;if(!value)continue;const key=merchant?(t.merchant||t.description):(categories.find(c=>c.id===t.categoryId)?.name||"Uncategorized");totals.set(key,addPaise(totals.get(key)||0,value));}
  const ranked=[...totals].filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,5);answer=ranked.length?ranked.map(([n,v],i)=>`${i+1}. ${n}: ${money(v)}`).join("\n"):"No recorded expenses in this period.";
 } else if(/\b(spend|spent|spending|expense|expenses)\b/.test(q)){
  const subject=q.match(/\b(?:on|at|for) (.+?)(?:\bthis month\b|\blast month\b|\bthis week\b|\bthis year\b|\blast 30 days\b|$)/)?.[1]?.trim();
  if(subject){const matched=rows.filter(t=>[t.merchant,t.description,categories.find(c=>c.id===t.categoryId)?.name].some(v=>v&&normalized(v).includes(subject)));answer=matched.length?`Net recorded spending on ${subject}: ${money(computeCashFlow(matched,transfers).totalExpensesPaise)}.`:`No matching transactions for ${subject} in this period.`;return {answer,period,matchedTransactions:matched.length};}
  answer=`Net recorded spending: ${money(flow.totalExpensesPaise)}.`;
 }else if(/\bsalary\b/.test(q)){answer=`Recorded salary: ${money(computeCashFlow(rows.filter(t=>t.paymentKind==="salary"),transfers).totalIncomePaise)}.`;}
 else if(/\b(income|earned|earnings)\b/.test(q)){answer=`Recorded income: ${money(flow.totalIncomePaise)}.`;}
 else if(/\b(savings|saved|save|net cash flow)\b/.test(q)){answer=`Income minus net expenses: ${money(flow.netCashFlowPaise)}. This is cash-flow savings, not your bank balance.`;}
 else answer="I can calculate recorded spending, income, cash-flow savings, top merchants or categories, and monthly spending comparisons. Other questions are not supported offline yet.";
 return {answer,period,matchedTransactions:rows.length};
}
