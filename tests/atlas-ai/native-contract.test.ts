import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
test("native voice contract has no generic recognizer, online voice fallback or automatic model download", () => {
  const source = readFileSync(
    "android/app/src/main/java/com/lifeatlas/app/AtlasLocalAIPlugin.java",
    "utf8",
  );
  assert.ok(source.includes("createOnDeviceSpeechRecognizer"));
  assert.ok(!source.includes("SpeechRecognizer.createSpeechRecognizer("));
  assert.ok(source.includes("!voice.isNetworkConnectionRequired()"));
  assert.ok(source.includes("pendingPermissionEpoch"));
  assert.ok(source.includes("AUDIO_BECOMING_NOISY"));
  assert.ok(source.includes("handleOnPause()"));
  assert.ok(source.includes("AtlasInferenceRuntime"));
  assert.match(source, /inference\(\)\s*\.generate\(/);
  assert.ok(!source.includes("HttpURLConnection"));
  const bridge = readFileSync("src/lib/atlas-ai/native.ts", "utf8");
  assert.match(bridge, /authorize\(["']aiActions["']\)/);
  assert.ok(!bridge.includes("BiometricAuth.authenticate"));
  assert.ok(!bridge.includes("authenticateWithDevice"));
});
test("recognition cleans up silently before delivering a single final transcript or error",()=>{
 const source=readFileSync("android/app/src/main/java/com/lifeatlas/app/AtlasLocalAIPlugin.java","utf8");
 assert.match(source,/void onResults\(Bundle b\)[\s\S]*?if \(epoch != voiceEpoch\) return;[\s\S]*?stopInternal\(false\);\s*emit\("idle", text, null\)/);
 assert.match(source,/void onError\(int code\)[\s\S]*?stopInternal\(false\);\s*emit\(/);
 assert.match(source,/if \(notify\) emit\("idle", null, null\)/);
 assert.match(source,/stopInternal\(\);\s*voiceRequestId = call.getString\("requestId", ""\);/);
 const ui=readFileSync("src/components/trip-vault/TripStory.tsx","utf8");
 assert.match(ui,/e.requestId!==request.current/);
 assert.match(ui,/e.state==="idle"&&e.text&&document.visibilityState==="visible"/);
});
test("trip picker uses an image-only intent, persistent URI access and stable selection IDs",()=>{
 const source=readFileSync("android/app/src/main/java/com/lifeatlas/app/r2/R2StoragePlugin.java","utf8");
 assert.match(source,/intent.setType\(imagesOnly \? "image\/\*" : "\*\/\*"\)/);
 assert.match(source,/imagesOnly && \(mime == null \|\| !mime.startsWith\("image\/"\)\)/);
 assert.match(source,/UUID.nameUUIDFromBytes\(\("atlas-trip-image:" \+ uri\)/);
 assert.match(source,/takePersistableUriPermission\(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION\)/);
 assert.match(source,/getSelectionPreview\(PluginCall call\)/);
});
