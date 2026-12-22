import assert from "node:assert/strict";
import {test} from "node:test";
import {requiresFinanceWelcome} from "../../src/lib/account/finance-onboarding";

test("fresh standalone installs require the welcome screen; existing signed-in devices can work offline",()=>{
 assert.equal(requiresFinanceWelcome(true,null,false),true);
 assert.equal(requiresFinanceWelcome(true,"owner@example.test",false),false);
 assert.equal(requiresFinanceWelcome(true,"owner@example.test",true),true);
 assert.equal(requiresFinanceWelcome(true,null,true),true);
 assert.equal(requiresFinanceWelcome(false,null,false),false);
});
