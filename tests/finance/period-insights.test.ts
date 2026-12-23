import assert from "node:assert/strict";
import {test} from "node:test";
import {periodInsights} from "../../src/lib/finance/application/periodInsights";
import type {Transaction,FinanceCategory} from "../../src/lib/finance/domain/models";
const now=new Date(2026,11,23,12);
const row=(id:string,amount:number,day:number,rest:Partial<Transaction>={}):Transaction=>({id,amountPaise:amount,occurredAt:new Date(2026,11,day,9).toISOString(),currency:"INR",status:"posted",direction:"outflow",categoryId:"food",...rest} as Transaction);
test("weekly and monthly digest excludes pending, unreviewed, transfers and nets refund amounts",()=>{
 const rows=[row("expense",20000,22),row("refund",2000,23,{direction:"inflow",paymentKind:"refund"}),row("salary",100000,22,{direction:"inflow",paymentKind:"salary"}),row("pending",100000,22,{status:"pending"}),row("transfer",100000,22,{transferGroupId:"x"}),row("wrong",100000,22,{reviewRequired:true}),row("prior",8000,15)];
 const categories=[{id:"food",name:"Food",type:"expense"} as FinanceCategory];
 const v=periodInsights(rows,categories,"week",now);
 assert.equal(v.current.totalExpensesPaise,18000);assert.equal(v.current.totalIncomePaise,100000);assert.equal(v.previous.totalExpensesPaise,8000);assert.equal(v.top?.name,"Food");
 assert.equal(periodInsights(rows,categories,"month",now).current.totalExpensesPaise,26000);
});
