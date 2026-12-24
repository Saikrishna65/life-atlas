import assert from "node:assert/strict";
import {test} from "node:test";
import {atlasQuickReply} from "../../src/lib/atlas-ai/quick-replies";
test("offline guidance never invents a balance or a cloud answer",()=>{assert.match(atlasQuickReply("what did I spend"),/Atlas Finance/);assert.match(atlasQuickReply("unrelated question"),/don't have a language model/);});
test("past travel, backup, and music guidance is local",()=>{assert.match(atlasQuickReply("past trip photos"),/Add a past trip/);assert.match(atlasQuickReply("restore backup"),/Atlas account/);assert.match(atlasQuickReply("music"),/Open Music/);});
