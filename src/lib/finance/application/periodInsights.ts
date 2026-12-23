import type {Transaction,FinanceCategory} from "../domain/models";
import {computeCashFlow,realizedCashMovement} from "../domain/ledger";
import {addPaise} from "../domain/money";
export type InsightPeriod="week"|"month";
/** Local, comparable elapsed periods, using the same ledger accounting as the dashboard. */
export function periodInsights(transactions:Transaction[],categories:FinanceCategory[],period:InsightPeriod,now=new Date()){
 const start=new Date(now.getFullYear(),now.getMonth(),period==="month"?1:now.getDate()-(now.getDay()+6)%7);
 const end=+now+1,previousStart=new Date(start);
 if(period==="week")previousStart.setDate(previousStart.getDate()-7);else previousStart.setMonth(previousStart.getMonth()-1);
 const previousEnd=Math.min(+start,+previousStart+(end-+start));
 const transfers=new Set(categories.filter(c=>c.type==="transfer").map(c=>c.id));
 const eligible=transactions.filter(t=>t.currency==="INR"&&t.status==="posted"&&!t.reviewRequired&&!t.transferGroupId&&t.paymentKind!=="transfer"&&!transfers.has(t.categoryId||""));
 const between=(a:number,b:number)=>eligible.filter(t=>Date.parse(t.occurredAt)>=a&&Date.parse(t.occurredAt)<b);
 const rows=between(+start,end),prior=between(+previousStart,previousEnd);
 const current=computeCashFlow(rows,transfers),previous=computeCashFlow(prior,transfers);
 const amounts=new Map<string,number>();
 for(const t of rows){const key=t.categoryId||"";amounts.set(key,addPaise(amounts.get(key)||0,realizedCashMovement(t,transfers).expense));}
 const top=[...amounts].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1])[0];
 const recurring=rows.filter(t=>t.direction==="outflow"&&(t.recurringRuleId||t.paymentKind==="automatic_bill")).reduce((n,t)=>addPaise(n,t.amountPaise),0);
 return {period,recorded:rows.length,previousRecorded:prior.length,current,previous,top:top?{name:categories.find(c=>c.id===top[0])?.name||"Uncategorized",amount:top[1]}:null,recurring};
}
