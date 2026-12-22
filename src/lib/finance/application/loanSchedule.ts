import {addPaise,assertSafePaise} from "../domain/money";

export interface LoanTerms {principalPaise:number; annualRatePercent:number; months:number; firstDueDate:string;}
export interface LoanInstallment {number:number;dueDate:string;paymentPaise:number;interestPaise:number;principalPaise:number;remainingPaise:number;}

function dueDate(first:Date,index:number) {
  const year=first.getUTCFullYear(), month=first.getUTCMonth()+index, day=first.getUTCDate();
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month,Math.min(day,last))).toISOString().slice(0,10);
}
/** Fixed reducing-balance monthly estimate, no lender fees or payment posting. */
export function buildLoanSchedule(terms:LoanTerms) {
  const {principalPaise,annualRatePercent,months,firstDueDate}=terms;
  assertSafePaise(principalPaise);
  if(principalPaise<=0||principalPaise>1e12||!Number.isFinite(annualRatePercent)||annualRatePercent<0||annualRatePercent>100||
     !Number.isInteger(months)||months<1||months>600) throw new Error("Enter a valid principal, annual rate and 1–600 months.");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate))throw new Error("Enter a valid first due date.");
  const first=new Date(firstDueDate+"T00:00:00Z");
  if(!Number.isFinite(first.getTime())||first.toISOString().slice(0,10)!==firstDueDate)throw new Error("Enter a valid first due date.");
  const rate=annualRatePercent/1200;
  const emiPaise=Math.max(1,Math.round(rate===0?principalPaise/months:principalPaise*rate/(-Math.expm1(-months*Math.log1p(rate)))));
  assertSafePaise(emiPaise);
  let remaining=principalPaise,totalInterestPaise=0,totalPaymentPaise=0;
  const installments:LoanInstallment[]=[];
  for(let i=0;i<months&&remaining>0;i++){
    const interestPaise=Math.round(remaining*rate);
    const principal=Math.min(remaining,i===months-1?remaining:Math.max(0,emiPaise-interestPaise));
    const payment=addPaise(principal,interestPaise);
    remaining-=principal; totalInterestPaise=addPaise(totalInterestPaise,interestPaise);totalPaymentPaise=addPaise(totalPaymentPaise,payment);
    installments.push({number:i+1,dueDate:dueDate(first,i),paymentPaise:payment,interestPaise,principalPaise:principal,remainingPaise:remaining});
  }
  return {emiPaise,totalInterestPaise,totalPaymentPaise,installments};
}
