import assert from "node:assert/strict";
import test from "node:test";
import {KotakNotificationParser} from "@/lib/finance/infrastructure/kotakNotificationParser";
import type {RawNotificationEvent} from "@/lib/finance/domain/notificationModels";
const sms=(text:string):RawNotificationEvent=>({id:"fixture",sender:"JD-KOTAKB-S",title:"JD-KOTAKB-S",packageName:"atlas.finance.sms",text,postTime:1760400000000,postTimeIso:"2025-10-14T00:00:00Z"});
test("Kotak UPI receipt with VPA retains the payee and separates balance",()=>{const result=KotakNotificationParser.parse(sms("Received Rs.250.00 in your Kotak Bank AC X3333 from example@oksbi on 14-10-25.UPI Ref 2222222222. Avl Bal Rs.1,234.50."));assert.equal(result.success,true);assert.equal(result.transaction?.direction,"inflow");assert.equal(result.transaction?.merchantOrBeneficiary.toLowerCase(),"example@oksbi");assert.equal(result.transaction?.amountPaise,25000);assert.equal(result.transaction?.balanceAfterPaise,123450);assert.equal(result.transaction?.referenceNumber,"2222222222");});
test("direct SMS does not treat OTP or decline as expense",()=>{for(const message of ["OTP 123456 for transaction of INR 100. Do not share", "Rs.500 spent on card X3333 at TEST SHOP. Transaction declined."]){assert.equal(KotakNotificationParser.parse(sms(message)).success,false);}});
test("cashback sent to your account is an inflow",()=>{const result=KotakNotificationParser.parse(sms("Cashback Rs.50 sent to your Kotak Bank AC X3333. Ref 222222222222."));assert.equal(result.transaction?.direction,"inflow");assert.equal(result.transaction?.amountPaise,5000);});

import {parseBankAlert,bankFromSmsSender} from "@/lib/finance/infrastructure/bankSmsParser";
test("bank identity comes from supported SMS sender, non-Kotak is always reviewed",()=>{
 assert.equal(bankFromSmsSender("AD-HDFCBK-S"),"hdfc");
 assert.equal(bankFromSmsSender("+919999999999"),undefined);
 const alert={...sms("INR 250.00 debited from HDFC Bank A/c XX1234 to Example Shop on 14-10-25. UPI Ref 222222222222."),sender:"AD-HDFCBK-S",title:"AD-HDFCBK-S"};
 const parsed=parseBankAlert(alert);
 assert.equal(parsed.success,true);assert.equal(parsed.transaction?.bank,"hdfc");assert.equal(parsed.transaction?.normalizedFingerprint,"ref:hdfc:1234:222222222222");assert.equal(parsed.transaction?.isAmbiguous,true);
 assert.equal(parseBankAlert({...alert,sender:"+919999999999"}).success,false);
});
