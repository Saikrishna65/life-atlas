import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {tripShelf,tripDates,newStory,localStory,storyPrompt} from "../../src/lib/vault/trip-lifecycle";
import {getTrip,saveTrip,patchTripFields} from "../../src/lib/vault/storage";
import {saveTripSchedule} from "../../src/lib/vault/saveTripSchedule";
import {websitePayload} from "../../src/lib/vault/website-payload";
import type {TripRecord} from "../../src/lib/vault/types";
const fixture=(id="journey"):TripRecord=>({id,title:"Example",destination:"Example",startDate:"",status:"DRAFT",travelStyle:"LEISURE",currency:"INR",budgetTotal:0,notes:"Private note",createdAt:"2026-01-01",updatedAt:"2026-01-01",timeZone:"Asia/Kolkata"});
test("trip shelves classify each journey once, including active and archived",()=>{
 assert.equal(tripShelf(fixture()),"Saved");
 assert.equal(tripShelf({...fixture(),startDate:"2027-01-01",status:"PLANNING"}),"Upcoming");
 assert.equal(tripShelf({...fixture(),status:"ACTIVE"}),"Upcoming");
 assert.equal(tripShelf({...fixture(),status:"COMPLETED"}),"Memories");
 assert.equal(tripShelf({...fixture(),status:"ARCHIVED"}),"Memories");
});
test("a saved place can become planned without changing private data",async()=>{
 const original=await saveTrip(fixture("saved"));
 const planned=await saveTripSchedule({...original,...tripDates(original,"2027-01-02","2027-01-05")},original.updatedAt);
 assert.equal(tripShelf(planned),"Upcoming");
 assert.equal(planned.notes,original.notes);
 assert.throws(()=>tripDates(original,"2027-01-03","2027-01-01"));
 assert.throws(()=>tripDates({...planned,finance:{...planned.finance!,confirmation:"going"}},"2027-02-01","2027-02-02"),/payment/);
});
test("private interview drafts survive reload and never enter publication by default",async()=>{
 const trip=await saveTrip(fixture("story"));
 const story={...newStory(trip.title),answers:["A small river","","A warm cup of tea",""],stage:"review" as const,description:"My edited public story"};
 await patchTripFields(trip.id,{storyDraft:story});
 const actual=(await getTrip(trip.id))!;
 assert.deepEqual(actual.storyDraft,story);
 assert.equal(actual.notes,"Private note");
 assert.equal(localStory(story.answers),"A small river\n\nA warm cup of tea");
 assert.doesNotMatch(storyPrompt(story),/Private note|My edited public story/);
 const payload=JSON.stringify(websitePayload(actual,[],[],{memoryIds:[],title:"Approved title",description:"Only approved text"}));
 assert.doesNotMatch(payload,/A small river|A warm cup|Private note|My edited public story/);
 assert.match(payload,/Only approved text/);
});
test("stale status changes cannot overwrite concurrent publication fields",async()=>{
 const original=await saveTrip(fixture("atomic"));
 await patchTripFields(original.id,{publishedSlug:"public-post"});
 await assert.rejects(()=>patchTripFields(original.id,{status:"COMPLETED"},"stale"));
 assert.equal((await getTrip(original.id))?.publishedSlug,"public-post");
 assert.equal((await getTrip(original.id))?.status,"DRAFT");
});

test("old journeys go directly into Memories and never invent missing dates",async()=>{
 const {pastTripFields}=await import("../../src/lib/vault/trip-lifecycle");
 const fields=pastTripFields("","","2026-12-23");
 assert.equal(fields.startDate,"");assert.equal(fields.endDate,undefined);
 const saved=await saveTrip({...fixture("old-unknown"),...fields});
 assert.equal(tripShelf(saved),"Memories");
 const payload=websitePayload(saved,[],[],{memoryIds:[]});
 assert.equal(payload.startDate,undefined);assert.equal(payload.endDate,undefined);
 assert.equal(saved.finance,undefined);
 assert.deepEqual(pastTripFields("2021-02-03","2021-02-04","2026-12-23"),{status:"COMPLETED",startDate:"2021-02-03T00:00:00.000Z",endDate:"2021-02-04T00:00:00.000Z"});
 for(const [a,b] of [["2027-01-01",""],["2021-02-30",""],["2021-02-04","2021-02-03"],["","2021-02-04"]])assert.throws(()=>pastTripFields(a,b,"2026-12-23"));
});

test("story photo selection rejects revoked grants, excludes nonphotos and duplicate place assignments",async()=>{
 const {selectStoryPhotos}=await import("../../src/lib/studio/trip-places");
 const photo={id:"image-a",name:"photo.jpg",size:123,persistent:true,mimeType:"image/jpeg"};
 const other={id:"other",name:"Another place",files:[photo],transferIds:{},publishedMedia:[]};
 const second={...photo,id:"image-b"};
 assert.deepEqual(selectStoryPhotos([other],"target",[photo,second,second,{...photo,id:"video",mimeType:"video/mp4"}]),[second]);
 assert.deepEqual(selectStoryPhotos([],"target",[]),[]);
 assert.throws(()=>selectStoryPhotos([other],"target",[photo]),/already assigned/);
 assert.throws(()=>selectStoryPhotos([],"target",[{...photo,persistent:false}]),/keep access/);
});

test("adaptive questions respond to answers rather than a fixed sequence and retain old question associations",async()=>{
 const {adaptiveStoryQuestion,prepareStory,storyQuestion,usableFollowUp,followUpPrompt}=await import("../../src/lib/vault/trip-lifecycle");
 const draft={...newStory("Example"),answers:["We hiked a mountain trail","","",""]};
 assert.match(adaptiveStoryQuestion(draft),/trail/);
 const food={...draft,answers:["We found a cafe and ate dinner","","",""]};
 assert.match(adaptiveStoryQuestion(food),/dish|food/);
 const next=adaptiveStoryQuestion(draft);
 const updated={...draft,question:1,questions:[storyQuestion(draft,0),next],answers:[draft.answers[0],"A sunrise at the top","",""]};
 assert.notEqual(adaptiveStoryQuestion(updated),next);
 const old=prepareStory({...updated,questions:undefined});
 assert.equal(storyQuestion(old,1),"Which places did you actually visit?");
 assert.match(storyPrompt(updated),new RegExp(next.replace(/[?]/g,"\\?")));
 assert.match(followUpPrompt(updated,"Example",["One"]),/A sunrise at the top/);
 assert.equal(usableFollowUp("What made the sunrise memorable?",updated),"What made the sunrise memorable?");
 for(const output of [next,"What is your account number?","What did you see? Where did you go?","<script>What did you see?</script>",""])assert.equal(usableFollowUp(output,updated),null);
});
test("six longer answers fit the private draft limit without dropping entire answers",()=>{
 const draft={...newStory("Trip"),questions:Array.from({length:6},(_,i)=>`Question ${i}?`),answers:Array.from({length:6},(_,i)=>`Unique answer ${i} `+"x".repeat(430)),question:5};
 const prompt=storyPrompt(draft);assert.ok(prompt.length<=2000);
 for(let i=0;i<6;i++)assert.match(prompt,new RegExp(`Unique answer ${i}`));
});
