import assert from "node:assert/strict";
import test from "node:test";
import {KotakNotificationParser} from "@/lib/finance/infrastructure/kotakNotificationParser";
import type {RawNotificationEvent} from "@/lib/finance/domain/notificationModels";
const sms=(text:string):RawNotificationEvent=>({id:"fixture",sender:"JD-KOTAKB-S",title:"JD-KOTAKB-S",packageName:"atlas.finance.sms",text,postTime:1760400000000,postTimeIso:"2025-10-14T00:00:00Z"});
test("Kotak UPI receipt with VPA retains the payee and separates balance",()=>{const result=KotakNotificationParser.parse(sms("Received Rs.250.00 in your Kotak Bank AC X3333 from example@oksbi on 14-10-25.UPI Ref 2222222222. Avl Bal Rs.1,234.50."));assert.equal(result.success,true);assert.equal(result.transaction?.direction,"inflow");assert.equal(result.transaction?.merchantOrBeneficiary.toLowerCase(),"example@oksbi");assert.equal(result.transaction?.amountPaise,25000);assert.equal(result.transaction?.balanceAfterPaise,123450);assert.equal(result.transaction?.referenceNumber,"2222222222");});
test("direct SMS does not treat OTP or decline as expense",()=>{for(const message of ["OTP 123456 for transaction of INR 100. Do not share", "Rs.500 spent on card X3333 at TEST SHOP. Transaction declined."]){assert.equal(KotakNotificationParser.parse(sms(message)).success,false);}});
test("cashback sent to your account is an inflow",()=>{const result=KotakNotificationParser.parse(sms("Cashback Rs.50 sent to your Kotak Bank AC X3333. Ref 222222222222."));assert.equal(result.transaction?.direction,"inflow");assert.equal(result.transaction?.amountPaise,5000);});

import {parseBankAlert,bankFromSmsSender} from "@/lib/finance/infrastructure/bankSmsParser";
test("only Kotak sender IDs are accepted for direct SMS and notification previews",()=>{
 for (const sender of ["JD-KOTAKB-S","VK-KOTAKB","KOTAKB"]) {
   assert.equal(bankFromSmsSender(sender),"kotak");
   assert.equal(parseBankAlert({...sms("Rs.250 debited from Ac X3333 to Example Shop. UPI Ref 222222222222."),sender}).success,true);
 }
 for (const sender of ["AD-HDFCBK-S","VM-SBIINB","ICICIB","AXISBK","+919999999999","Friend","KOTAKBANK-FAKE"]) {
   assert.equal(bankFromSmsSender(sender),undefined);
   const alert={...sms("INR 250 debited from Kotak Bank Ac X3333 to Example Shop. UPI Ref 222222222222."),sender,title:sender};
   assert.equal(parseBankAlert(alert).success,false);
   assert.equal(parseBankAlert({...alert,packageName:"com.google.android.apps.messaging"}).success,false);
 }
});

import {smsOccurrence,beforeSmsCaptureStart} from "@/lib/finance/infrastructure/smsOccurrence";
test("a delayed Kotak message uses its explicit Indian transaction date, not arrival date",()=>{
 const raw={...sms("Rs.350 debited from Ac X3333 to Example Shop on 17-12-26. UPI Ref 222222222222."),postTimeIso:"2026-12-20T04:05:06Z"};
 const parsed=KotakNotificationParser.parse(raw);
 assert.equal(parsed.transaction?.occurredAt,"2026-12-17T06:30:00.000Z");
 assert.equal(parsed.transaction?.dateOnly,true);
 assert.deepEqual(smsOccurrence("Paid on 17-Dec-2026 at 10:15 PM",raw.postTimeIso),{occurredAt:"2026-12-17T16:45:00.000Z",dateOnly:false});
 assert.equal(smsOccurrence("Ref 17-12-26",raw.postTimeIso).occurredAt,raw.postTimeIso);
 assert.equal(smsOccurrence("Paid on 31-02-26",raw.postTimeIso).occurredAt,raw.postTimeIso);
});
test("fresh-start cutoff excludes older delayed transactions but not date-only same-day messages",()=>{
 const start=Date.parse("2026-12-18T10:00:00Z");
 const raw={...sms("Rs.350 debited from Ac X3333 to Example Shop on 17-12-26. UPI Ref 222222222222."),postTimeIso:"2026-12-20T04:05:06Z",captureStart:start};
 assert.equal(KotakNotificationParser.parse(raw).success,false);
 assert.equal(KotakNotificationParser.parse({...raw,captureStart:undefined}).success,true);
 assert.equal(beforeSmsCaptureStart("2026-12-18T06:30:00Z",true,start),false);
 assert.equal(beforeSmsCaptureStart("2026-12-18T06:30:00Z",false,start),true);
});
test("direct no-reference payments use message identity rather than day and amount",()=>{
 const raw=sms("Rs.100 debited from Ac X3333 to Example Shop.");
 const a=KotakNotificationParser.parse({...raw,id:"sms_a"}).transaction!;
 const b=KotakNotificationParser.parse({...raw,id:"sms_b"}).transaction!;
 assert.notEqual(a.normalizedFingerprint,b.normalizedFingerprint);
 assert.equal(a.normalizedFingerprint,KotakNotificationParser.parse({...raw,id:"sms_a"}).transaction!.normalizedFingerprint);
});
