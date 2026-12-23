import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {chooseDelivery,validateVoicePreference,speechText} from "../../src/lib/atlas-ai/free-voice";
test("voice preference validates only offline delivery presets, with safe defaults",()=>{
 assert.deepEqual(validateVoicePreference({voiceId:"local-voice",delivery:"cloud"}),{voiceId:"local-voice",delivery:"adaptive"});
 assert.deepEqual(validateVoicePreference({voiceId:"x".repeat(200),delivery:"playful"}),{voiceId:"",delivery:"playful"});
 assert.equal(chooseDelivery("Don't worry bro."),"calm");
 assert.equal(chooseDelivery("Congratulations!"),"excited");
 assert.equal(chooseDelivery("Bro, seriously?"),"playful");
 assert.equal(chooseDelivery("Hello."),"warm");
});
test("speech adapter does not call any network provider and Android ranks only installed offline voices",()=>{
 const adapter=readFileSync("src/lib/atlas-ai/free-voice.ts","utf8");
 assert.match(adapter,/AtlasNative.speak\(/);assert.doesNotMatch(adapter,/fetch\(|apiKey/);
 const native=readFileSync("android/app/src/main/java/com/lifeatlas/app/AtlasLocalAIPlugin.java","utf8");
 assert.match(native,/!voice.isNetworkConnectionRequired\(\)/);assert.match(native,/KEY_FEATURE_NOT_INSTALLED/);
 assert.match(native,/comparingInt\(Voice::getQuality\).reversed\(\)/);
 assert.match(native,/tts.setPitch\(pitch\)/);assert.match(native,/tts.setSpeechRate\(rate\)/);
});

test("spoken replies remove markup, preserve financial values and avoid reading code or URLs",()=>{const value=speechText("**Nice!** ₹1,250.50\n\n[Details](https://example.com)");assert.match(value,/1,250.50 rupees/);assert.doesNotMatch(value,/[\*]|https:/);assert.match(value,/Details/);});

test("automatic speech prefers low latency and never implicitly requests neural inference",()=>{
 const native=readFileSync("android/app/src/main/java/com/lifeatlas/app/AtlasLocalAIPlugin.java","utf8");
 assert.match(native,/thenComparingInt\(Voice::getLatency\)\s*\.thenComparing\(Comparator.comparingInt\(Voice::getQuality\).reversed\(\)\)/);
 assert.doesNotMatch(native,/if\s*\(preferred.isEmpty\(\).*preferred\s*=\s*"neural:/);
 assert.match(native,/boolean neuralRequested=preferred.matches/);
 const settings=readFileSync("src/components/control-room/OfflineVoiceSettings.tsx","utf8");
 assert.match(settings,/Automatic · low-latency offline voice/);
});
