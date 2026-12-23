import assert from "node:assert/strict";
import {test} from "node:test";
import {suggestPhotoGroups,type TaggedPhoto} from "../../src/lib/vault/photo-groups";
const photo=(id:string,metadata?:TaggedPhoto["metadata"]):TaggedPhoto=>({id,name:id,size:23,mimeType:"image/jpeg",persistent:true,metadata});
test("group nearby photos by actual EXIF day, keep missing selections separate and discard coordinates",()=>{
 const a=photo("a",{date:"2026-12-23",latitude:28,longitude:77}),b=photo("b",{date:"2026-12-23",latitude:28.001,longitude:77}),c=photo("c",{date:"2026-12-23",latitude:29,longitude:77});
 const result=suggestPhotoGroups([a,b,c,photo("d"),photo("e",{date:"2026-12-24",latitude:28,longitude:77}),a]);
 assert.deepEqual(result.map(g=>g.files.map(f=>f.id)),[["a","b"],["c"],["d"],["e"]]);
 assert.ok(result.every(g=>g.files.every(f=>!("metadata" in f))));
});
