import assert from "node:assert/strict";
import {test} from "node:test";
import {ContinuousVoice} from "../../src/lib/atlas-ai/continuous-voice";
test("continuous voice only reopens mic on natural completion, not cancellation or stale events",()=>{
 const v=new ContinuousVoice(),token=v.start();
 assert.ok(v.listen(token,"one"));
 assert.equal(v.event("old","idle","fake"),"ignore");
 assert.equal(v.event("one","idle","hello"),"answer");
 assert.ok(v.speak(token,"two"));
 assert.equal(v.event("two","idle",undefined,false),"stop");
 assert.equal(v.valid(token),false);
 const next=v.start();v.listen(next,"three");assert.equal(v.event("three","idle","hey"),"answer");v.speak(next,"four");
 assert.equal(v.event("four","idle",undefined,true),"listen");
 assert.ok(v.listen(next,"five"));v.stop();assert.equal(v.event("five","idle","late"),"ignore");
});
