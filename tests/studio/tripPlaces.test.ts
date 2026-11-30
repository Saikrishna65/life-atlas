import {test} from 'node:test';import assert from 'node:assert/strict';import 'fake-indexeddb/auto';
import {savePastTrip} from '../../src/lib/studio/store';
import {addTripPlace,addPlaceFiles,rememberPlaceTransfer,rememberPlacePublication} from '../../src/lib/studio/trip-places';
import {getTrip,patchTripFields} from '../../src/lib/vault/storage';
import {websitePayload} from '../../src/lib/vault/website-payload';
import {mergeTripPublication} from '../../src/lib/studio/publication';
import type {PublishedMedia,SelectedMedia} from '../../src/lib/r2/types';
const file=(id:string):SelectedMedia=>({id,name:`${id}.jpg`,mimeType:'image/jpeg',size:100,persistent:true});
const media:PublishedMedia={id:'public-a',key:'galleries/originals/a.bin',url:'https://media.example.com/a.bin',title:'My trip',description:'',tags:['place:Waterfall'],category:'expedition',collection:'trip',mimeType:'image/jpeg',size:100,publishedAt:'2026-11-18',metadataPolicy:'retained'};
test('trip-specific places and media survive reopen without sharing similarly named groups',async()=>{
 const a=await savePastTrip({title:'Trip A',destination:'Kyoto',startDate:'',endDate:'',mapLocation:{latitude:35.01,longitude:135.76}}),b=await savePastTrip({title:'Trip B',destination:'',startDate:'',endDate:''});
 const pa=(await addTripPlace(a.id,'Waterfall')).websitePlaces![0],pb=(await addTripPlace(b.id,'Waterfall')).websitePlaces![0];assert.notEqual(pa.id,pb.id);
 await addPlaceFiles(a.id,pa.id,[file('a')]);assert.equal((await getTrip(a.id))?.websitePlaces?.[0].files[0].id,'a');assert.equal((await getTrip(b.id))?.websitePlaces?.[0].files.length,0);
 await assert.rejects(addPlaceFiles(a.id,pa.id,Array.from({length:21},(_,i)=>file(String(i)))),/20/);assert.equal((await getTrip(a.id))?.websitePlaces?.[0].files.length,1);
 await assert.rejects(addTripPlace(a.id,' waterfall '),/already/);
 await rememberPlaceTransfer(a.id,pa.id,'a','transfer');assert.equal((await getTrip(a.id))?.websitePlaces?.[0].transferIds.a,'transfer');
 await patchTripFields(a.id,{publishedSlug:'my-existing-trip'});await rememberPlacePublication(a.id,pa.id,'a',media);const saved=(await getTrip(a.id))!;assert.equal(saved.publishedSlug,'my-existing-trip');assert.equal(saved.websitePlaces?.[0].files.length,0);assert.equal(saved.websitePlaces?.[0].publishedMedia[0].id,media.id);
 const body=websitePayload(saved,[],[],{memoryIds:[],publicMedia:[media],appendExistingMedia:true});assert.ok(body.places.some(p=>p.name==='Waterfall'));const pin=body.places.find(p=>p.id==='trip-location');assert.equal(pin?.latitude,35.01);assert.equal(body.routeData,undefined);assert.equal(body.publicMedia[0].place,'Waterfall');assert.equal(body.appendExistingMedia,true);
 await assert.rejects(savePastTrip({title:'Invalid map',destination:'',startDate:'',endDate:'',mapLocation:{latitude:200,longitude:0}}),/valid map/);
});
test('concurrent place additions preserve both groups instead of replacing each other',async()=>{
 const t=await savePastTrip({title:'Together',destination:'',startDate:'',endDate:''});await Promise.all([addTripPlace(t.id,'Lake'),addTripPlace(t.id,'Forest')]);assert.deepEqual((await getTrip(t.id))?.websitePlaces?.map(p=>p.name),['Lake','Forest']);
});
test('adding place media preserves the previous public gallery and updates existing metadata by ID',()=>{
 const old={id:'old',url:'https://media.example.com/old.jpg'},updated={...media,place:'Lake'};const merged=mergeTripPublication([old,media],[updated],true);assert.deepEqual(merged,[old,updated]);assert.deepEqual(mergeTripPublication([old],[media],false),[media]);assert.throws(()=>mergeTripPublication([],Array.from({length:251},(_,i)=>({id:String(i)})),true),/PUBLIC_MEDIA_LIMIT/);
});

test('an Adventure tag survives upload, retry and reopening the trip, and can be removed without reupload', async () => {
 const {setPlaceAdventure} = await import('../../src/lib/studio/trip-places');
 const {adventureTrip} = await import('../../src/lib/public-trips/adventures');
 const trip = await savePastTrip({title:'Kayaking',destination:'Lake',startDate:'',endDate:''});
 const place = (await addTripPlace(trip.id,'Lake')).websitePlaces![0];
 await addPlaceFiles(trip.id, place.id, [file('picked')]);
 await setPlaceAdventure(trip.id, place.id, 'picked','files',true);
 await addPlaceFiles(trip.id, place.id, [file('picked')]);
 await rememberPlacePublication(trip.id, place.id,'picked',media);
 await rememberPlacePublication(trip.id, place.id,'picked',media);
 const saved = (await getTrip(trip.id))!;
 const payload = websitePayload(saved,[],[],{memoryIds:[],publicMedia:saved.websitePlaces![0].publishedMedia});
 assert.equal(adventureTrip('lake','Kayaking',{media:payload.publicMedia})?.moments[0].id,media.id);
 const cleared = await setPlaceAdventure(trip.id,place.id,media.id,'publishedMedia',false);
 const edit = websitePayload(cleared,[],[],{memoryIds:[],publicMedia:cleared.websitePlaces![0].publishedMedia});
 assert.equal(adventureTrip('lake','Kayaking',{media:mergeTripPublication(payload.publicMedia,edit.publicMedia,true)}),null);
 const older = {...payload.publicMedia[0]};delete older.adventure;
 assert.equal(adventureTrip('lake','Kayaking',{media:mergeTripPublication(payload.publicMedia,[older],false)})?.moments.length,1);
});

test('Adventures resolves only tagged or explicitly selected public media belonging to the same trip', async () => {
 const {adventureTrip} = await import('../../src/lib/public-trips/adventures');
 const film = {id:'film',url:'https://cdn.example/river.mp4',kind:'video',place:'River',adventure:true};
 const photo = {id:'photo',url:'https://cdn.example/bank.jpg'};
 const choice = {id:'photo-photo',tripSlug:'river',title:'River',kind:'photo' as const,src:photo.url};
 const publication = {media:[film,{...film,id:'unmarked',url:'https://cdn.example/untagged.mp4',adventure:false},
  {...film,id:'bad',url:'https://cdn.example/encrypted/secret.mp4'}]};
 const trip = adventureTrip('river','River',publication,[choice,{...choice,id:'stale',src:'https://cdn.example/deleted.jpg'}],[photo]);
 assert.deepEqual(trip?.moments.map(item=>item.id), ['photo-photo','film']);
 assert.equal(adventureTrip('other','Other',{},[choice],[photo]),null);
});

test('an explicitly shared public catalog groups tagged photos and videos under their own trips', async () => {
 const {withAdventureCatalog} = await import('../../src/lib/public-trips/adventures');
 const catalog = {format:'life-atlas-public-media' as const,version:1 as const,updatedAt:media.publishedAt,revision:'1',items:[
  {...media,collection:'Canyon',tags:['Adventure']},
  {...media,id:'film',url:'https://media.example.com/film.mp4',mimeType:'video/mp4',collection:'Coast',tags:['adventure']},
  {...media,id:'unset',collection:'Canyon',tags:[]},
 ]};
 const groups = withAdventureCatalog([],catalog);
 assert.deepEqual(groups.map(group=>[group.title,group.moments.length,group.moments[0].kind]),[['Canyon',1,'photo'],['Coast',1,'video']]);
 assert.equal(groups[0].href,undefined);
});
