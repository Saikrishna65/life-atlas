import test from "node:test";
import assert from "node:assert/strict";
import {bundledReactionLines,spendingReaction} from "../../src/lib/finance/application/assistantReactions";
import {financeInsight} from "../../src/lib/finance/application/assistantInsights";
import type {Transaction,FinanceCategory} from "../../src/lib/finance/domain/models";
const now=new Date(2026,11,22,12),time=new Date(2026,11,22,10).toISOString();
const food={id:"cat_food_dining",name:"Food",type:"expense",budgetAmountPaise:100000} as FinanceCategory;
const health={id:"cat_health",name:"Health",type:"expense",budgetAmountPaise:100000} as FinanceCategory;
const tx=(patch:Partial<Transaction>={}):Transaction=>({id:"fixture",accountId:"acct",description:"Synthetic",categoryId:food.id,amountPaise:120000,currency:"INR",direction:"outflow",status:"posted",source:"manual",occurredAt:time,createdAt:time,updatedAt:time,reviewRequired:false,version:1,...patch});
test("108 unique, bounded local reactions with prohibited language excluded",()=>{
 assert.equal(bundledReactionLines.length,108);assert.equal(new Set(bundledReactionLines).size,108);
 for(const line of bundledReactionLines){assert.ok(line.length<=90);assert.doesNotMatch(line,/mother[\s-]*fucker/i);}
 for(const kind of ["budget-over","budget-near","large-purchase","frequent-purchase"] as const){
  for(const tone of ["sarcastic","unfiltered"] as const){assert.equal(new Set(Array.from({length:256},(_,i)=>spendingReaction("local-"+i,kind,tone))).size,12);}
  assert.equal(spendingReaction("id",kind,"professional"),null);
 }
});
test("actual monthly budget amount independent of personality, essentials neutral",()=>{
 const row=tx();const r=financeInsight(row,[row],[food,health],"unfiltered",now);
 assert.equal(r?.kind,"budget-over");assert.match(r?.body||"",/200\.00/);
 const essential=tx({categoryId:health.id});
 assert.equal(financeInsight(essential,[essential],[food,health],"unfiltered",now)?.title,"Category budget exceeded");
});
test("unreviewed, imported, historical, transfer and recurring rows cannot trigger alerts",()=>{
 for(const patch of [{reviewRequired:true},{source:"import"},{status:"pending"},{paymentKind:"transfer"},{transferGroupId:"x"},{recurringRuleId:"x"},{paymentKind:"automatic_bill"},{occurredAt:"2026-12-01T12:00:00Z"},{currency:"USD"}] as Partial<Transaction>[]){
  const r=tx(patch);assert.equal(financeInsight(r,[r],[food],"unfiltered",now),null);
 }
});
