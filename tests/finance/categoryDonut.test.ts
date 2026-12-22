import {test} from "node:test";
import assert from "node:assert/strict";
import {categoryDonut} from "../../src/lib/finance/categoryDonut";

test("donut preserves positive spending, keeps refund offsets separate and groups the tail",()=>{
 const rows=[{id:"a",name:"A",currentPaise:5000},{id:"b",name:"B",currentPaise:3000},{id:"c",name:"C",currentPaise:2000},{id:"d",name:"D",currentPaise:1000},{id:"refund",name:"Refund",currentPaise:-500}];
 const result=categoryDonut(rows,3);
 assert.equal(result.total,11000);assert.equal(result.offsets,-500);assert.equal(result.net,10500);
 assert.equal(result.slices.length,3);assert.equal(result.slices[2].id,null);assert.equal(result.slices[2].currentPaise,3000);
 assert.ok(Math.abs(result.slices.reduce((sum,s)=>sum+s.share,0)-100)<0.00001);
 assert.equal(categoryDonut([{id:"a",name:"A",currentPaise:-10}]).slices.length,0);
});
