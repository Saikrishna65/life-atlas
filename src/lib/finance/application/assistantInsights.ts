import type {Transaction, FinanceCategory} from "../domain/models";
import {realizedCashMovement} from "../domain/ledger";
import {addPaise,formatPaise} from "../domain/money";
import {spendingReaction,positiveReaction,type AssistantTone,type SpendingKind} from "./assistantReactions";
export type InsightKind=SpendingKind|"salary"|"refund";
export interface FinanceInsight {kind:InsightKind; title:string; body:string;}
const discretionary=new Set(["cat_food_dining","cat_shopping","cat_entertainment"]);
const money=(n:number)=>formatPaise(n,{currency:"INR"});
const eligible=(t:Transaction)=>t.currency==="INR"&&t.status==="posted"&&!t.reviewRequired&&!t.transferGroupId&&t.paymentKind!=="transfer";
export function financeInsight(row:Transaction,transactions:Transaction[],categories:FinanceCategory[],tone:AssistantTone,now=new Date()):FinanceInsight|null {
 const age=now.getTime()-Date.parse(row.occurredAt);
 if(!eligible(row)||!Number.isFinite(age)||age< -60000||age>86400000||new Date(row.occurredAt).toDateString()!==now.toDateString()||!["manual","notification"].includes(row.source))return null;
 if(row.direction==="inflow"&&row.paymentKind==="salary")return {kind:"salary",title:positiveReaction(row.id,"salary",tone)??"Salary recorded",body:money(row.amountPaise)+" received. Keep your savings goals in mind."};
 if(row.direction==="inflow"&&row.paymentKind==="refund")return {kind:"refund",title:positiveReaction(row.id,"refund",tone)??"Refund recorded",body:money(row.amountPaise)+" refunded."};
 const category=categories.find(c=>c.id===row.categoryId);
 if(row.direction!=="outflow"||row.paymentKind==="automatic_bill"||row.recurringRuleId||category?.type!=="expense")return null;
 const playful=discretionary.has(category.id);
 const title=(kind:SpendingKind,neutral:string)=>playful?spendingReaction(row.id,kind,tone)??neutral:neutral;
 const transfers=new Set(categories.filter(c=>c.type==="transfer").map(c=>c.id));
 const start=new Date(now.getFullYear(),now.getMonth(),1).getTime();
 const before=transactions.filter(t=>t.id!==row.id&&t.categoryId===row.categoryId&&t.currency==="INR"&&Date.parse(t.occurredAt)>=start&&Date.parse(t.occurredAt)<=now.getTime()).reduce((n,t)=>addPaise(n,realizedCashMovement(t,transfers).expense),0);
 const after=addPaise(before,realizedCashMovement(row,transfers).expense),limit=category.budgetAmountPaise||0;
 if(limit>0&&before<=limit&&after>limit)return {kind:"budget-over",title:title("budget-over","Category budget exceeded"),body:category.name+" is "+money(after-limit)+" over its monthly budget."};
 if(limit>0&&before<limit*.8&&after>=limit*.8)return {kind:"budget-near",title:title("budget-near","Getting close to your budget"),body:category.name+" has used "+Math.round(after/limit*100)+"% of its monthly limit."};
 if(!playful)return null;
 const previous=transactions.filter(t=>t.id!==row.id&&t.categoryId===row.categoryId&&eligible(t)&&t.direction==="outflow"&&!t.recurringRuleId&&t.paymentKind!=="automatic_bill"&&Date.parse(t.occurredAt)<Date.parse(row.occurredAt));
 const samples=previous.filter(t=>Date.parse(t.occurredAt)>=new Date(now.getFullYear(),now.getMonth(),now.getDate()-30).getTime()).map(t=>t.amountPaise).sort((a,b)=>a-b);
 const i=Math.floor(samples.length/2), median=samples.length%2?samples[i]:(samples[i-1]+samples[i])/2;
 const unusual=samples.length>=5&&row.amountPaise>=50000&&row.amountPaise>=3*median;
 if(row.amountPaise>=200000||unusual)return {kind:"large-purchase",title:title("large-purchase","Notable discretionary purchase"),body:money(row.amountPaise)+" recorded in "+category.name+"."+(unusual?" At least triple your typical recent purchase in this category.":" Review whether it fits your plan.")};
 const week=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6).getTime();
 if(previous.filter(t=>Date.parse(t.occurredAt)>=week).length===3)return {kind:"frequent-purchase",title:title("frequent-purchase","Frequent discretionary spending"),body:"Four "+category.name+" purchases in seven calendar days. Small payments add up."};
 return null;
}
