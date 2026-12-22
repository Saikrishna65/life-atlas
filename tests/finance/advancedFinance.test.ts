import assert from "node:assert/strict";
import test from "node:test";
import {classifyMerchant} from "@/lib/finance/infrastructure/merchantClassifier";
import {buildLoanSchedule} from "@/lib/finance/application/loanSchedule";
test("offline classifier handles noisy merchant aliases and abstains on weak evidence",()=>{
 assert.equal(classifyMerchant("dominoes")?.categoryId,"cat_food_dining");
 assert.equal(classifyMerchant("apollo pharma")?.categoryId,"cat_health_medical");
 assert.equal(classifyMerchant("ramu enterprises"),null);
 assert.equal(classifyMerchant("1122334455"),null);
});
test("zero-interest loan preserves every paise and handles end-of-month dates",()=>{
 const s=buildLoanSchedule({principalPaise:10001,annualRatePercent:0,months:3,firstDueDate:"2027-01-31"});
 assert.equal(s.totalInterestPaise,0);assert.equal(s.totalPaymentPaise,10001);
 assert.deepEqual(s.installments.map(x=>x.dueDate),["2027-01-31","2027-02-28","2027-03-31"]);
 assert.equal(s.installments.at(-1)?.remainingPaise,0);
});
test("fixed reducing balance EMI has correct interest and principal",()=>{
 const s=buildLoanSchedule({principalPaise:10000000,annualRatePercent:12,months:12,firstDueDate:"2027-01-01"});
 assert.ok(Math.abs(s.emiPaise-888488)<2);
 assert.equal(s.installments[0].interestPaise,100000);
 assert.equal(s.installments.reduce((sum,x)=>sum+x.principalPaise,0),10000000);
 assert.equal(s.totalPaymentPaise,10000000+s.totalInterestPaise);
 assert.equal(s.installments.at(-1)?.remainingPaise,0);
});
test("invalid loan rate, amount, tenure and date are rejected",()=>{
 const base={principalPaise:100000,annualRatePercent:10,months:12,firstDueDate:"2027-01-31"};
 for(const patch of [{principalPaise:-1},{months:0},{annualRatePercent:Infinity},{firstDueDate:"2027-02-31"}])assert.throws(()=>buildLoanSchedule({...base,...patch}));
});
