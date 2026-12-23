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
