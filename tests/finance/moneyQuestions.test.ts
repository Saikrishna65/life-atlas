import assert from "node:assert/strict";
import test from "node:test";
import {answerMoneyQuestion} from "@/lib/finance/application/moneyQuestions";
import type {Transaction,FinanceCategory} from "@/lib/finance/domain/models";
const now=new Date(2026,11,22,12);const time=new Date(2026,11,12,12).toISOString();
const categories=[{id:"food",name:"Food",type:"expense"},{id:"transfer",name:"Transfers",type:"transfer"}] as FinanceCategory[];
const tx=(id:string,amountPaise:number,extra:Partial<Transaction>={}):Transaction=>({id,accountId:"acc",description:"Example Shop",merchant:"Example Shop",categoryId:"food",amountPaise,currency:"INR",direction:"outflow",status:"posted",source:"manual",occurredAt:time,createdAt:time,updatedAt:time,reviewRequired:false,version:1,...extra});
test("local question engine excludes transfers, pending and foreign currency, nets refunds",()=>{const rows=[tx("purchase",10000),tx("refund",2000,{direction:"inflow",paymentKind:"refund"}),tx("transfer",80000,{categoryId:"transfer"}),tx("pending",50000,{status:"pending"}),tx("usd",99999,{currency:"USD"})];const result=answerMoneyQuestion("How much did I spend this month?",rows,categories,now);assert.match(result.answer,/80\.00/);assert.match(answerMoneyQuestion("How much did I spend on Example Shop?",rows,categories,now).answer,/80\.00/);});
test("unsupported question does not fabricate financial advice or predictions",()=>{assert.match(answerMoneyQuestion("What will the stock market do tomorrow?",[],categories,now).answer,/not supported/);});
test("overspending comparisons show relative category increases without inventing budget breaches",()=>{
 const result=answerMoneyQuestion("Where did I overspend this week?",[tx("recent",10000,{occurredAt:new Date(2026,11,22,9).toISOString()})],categories,now);
 assert.match(result.answer,/Food: \+/);assert.match(result.answer,/not necessarily over budget/);
});
