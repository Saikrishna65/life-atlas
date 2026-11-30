import {build} from 'esbuild';import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFile,mkdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');const photo=await readFile('public/images/world/mountains.webp'),film=await readFile('public/films/hero/highlands.mp4');
const media=Array.from({length:95},(_,i)=>({id:`${i%5===4?'video':'image'}:external:${i+1}`,name:`Frame ${String(i+1).padStart(3,'0')}.${i%5===4?'mp4':'jpg'}`,kind:i%5===4?'video':'photo',mimeType:i%5===4?'video/mp4':'image/jpeg',size:10000+i,addedAt:Date.parse('2026-11-19')-Math.floor(i/16)*86400000,modifiedAt:1000+i,width:i%3===0?3000:4000,height:i%3===0?4000:3000,duration:i%5===4?4000:0,album:i%2?'Camera':'Travel',uri:i%5===4?'/film.mp4':`/full/${i}.webp`}));
const mocks={
 'next/image':`import React from 'react';export default function Image({fill,priority,unoptimized,quality,...props}){return <img {...props} style={fill?{position:'absolute',inset:0,width:'100%',height:'100%'}:props.style}/>}`,
 'next/link':`import React from 'react';export default function Link({prefetch,...props}){return <a {...props}/>}`,
 'next/dynamic':`import React from 'react';export default function dynamic(load){const Component=React.lazy(load);return props=><React.Suspense fallback={null}><Component {...props}/></React.Suspense>}`,
 '@capacitor/core':`export const Capacitor={convertFileSrc:s=>s,isNativePlatform:()=>false,getPlatform:()=>"android"};export const registerPlugin=()=>({});`,
 'native':`export const R2=window.galleryNative;export const nativeR2Available=()=>true;export const systemAction=async f=>f();export const bytes=n=>((n||0)/1024).toFixed(1)+' KB';export const storageError=e=>e?.message||e?.code||'Operation failed';`,
 'widget':`export const syncActiveTripToWidget=async()=>{};`,
 '@/components/studio/TripMapPicker':`import React from 'react';export default function Picker({onChange}){return <button onClick={()=>onChange({latitude:30.1,longitude:79.1})}>Set mock map pin</button>}`,
};
const fixture=`window.media=${JSON.stringify(media)};window.media[94].album='Archive';window.calls={thumbs:[],register:[],public:[],private:[],releases:[],checks:[]};window.jobs=[];window.picks={};window.permission='limited';window.intelligence={enabled:false,ocr:true,visual:false,chargingOnly:true,wifiOnly:true,albums:[],state:'off',indexed:0,scanned:0,failed:0,error:'',updatedAt:0,modelReady:false,modelBytes:153621508};window.galleryNative={
 addListener:async(event,callback)=>{(window.nativeEvents||={})[event]=callback;return {remove:async()=>{delete window.nativeEvents[event]}}},cancelGallerySearch:async()=>{},prepareGallerySearch:async()=>{window.calls.preparedSearch=true;},getGalleryMediaPreferences:async()=>({favorites:window.favorites||[]}),saveGalleryMediaPreferences:async input=>{window.favorites=input.favorites},listGalleryFavorites:async()=>({items:window.media.filter(m=>(window.favorites||[]).includes(m.id)),cursor:'',complete:true}),extractGalleryText:async()=>({text:'Mountain morning',blocks:[{text:'Mountain morning',left:.1,top:.1,width:.6,height:.2}]}),createGallerySticker:async input=>{window.calls.extractedAt=input;if(window.failSubject)throw Error('Subject model could not finish. Try again.');return {token:'fixture-sticker',path:'/thumb/mock.webp',width:300,height:300}},saveGallerySticker:async()=>{window.calls.savedSticker=true},copyGallerySticker:async()=>{window.calls.copiedSticker=true},shareGallerySticker:async input=>{window.calls.sharedSticker=input},saveGalleryCorrection:async input=>{window.calls.correction=input},
 getGalleryRecovery:async()=>window.recovery||{enabled:false,state:'off'},configureGalleryRecovery:async({enabled})=>(window.recovery={enabled,state:enabled?'waiting':'off'}),controlGalleryRecovery:async(input)=>{window.calls.recovery=input;if(input.action==='verify')window.recovery={...window.recovery,state:'verified',lastVerified:Date.now(),verifiedRecords:95};},

 shareDeviceMedia:async({ids,target})=>{window.calls.shared=ids;window.calls.sharedTarget=target;},setDeviceMediaAs:async({id})=>{window.calls.used=id;},editDeviceMedia:async({id})=>{window.calls.edited=id;return {saved:true};},shareGalleryPreview:async({token})=>{window.calls.sharedPreview=token;},
 getGalleryViewerState:async({id})=>({position:window.videoPositions?.[id]||0,cover:window.videoCovers?.[id]||0,...(window.editedOriginal&&id===window.editedOriginal.id?{original:window.media[0]}:{})}),
 saveGalleryVideoState:async input=>{window.calls.videoState=input;if(input.cover){window.videoCovers||={};window.videoCovers[input.id]=input.seconds;}else{window.videoPositions||={};window.videoPositions[input.id]=input.seconds;}},
 getGalleryVideoFrames:async({id})=>({frames:Array.from({length:8},(_,i)=>({seconds:i/2,path:'/thumb/frame-'+i+'.webp'}))}),
 getGalleryMotionPhoto:async({id,extract})=>id===window.media[0].id?{embedded:true,...(extract?{path:'/film.mp4'}:{companion:window.media[4]})}:{},
 editGalleryPhoto:async input=>{window.calls.photoEdit=input;window.editedOriginal={...window.media[0],id:'image:external:9000',name:'Atlas edited copy.jpg'};return {saved:true,media:window.editedOriginal};},
 shareSanitizedMedia:async input=>{window.calls.sanitized=input;},getGalleryNamedPeople:async()=>({people:window.personName?[{id:'person-group',name:window.personName}]:[]}),
 getGalleryAnalysisHealth:async()=>window.analysisHealth||{failed:0,queued:0,checked:0,indexed:4,passTotal:4,remaining:4,metrics:{}},resetGalleryAnalysisMetrics:async()=>{window.calls.clearedMetrics=true;},prioritizeGalleryAnalysis:async({id})=>{(window.calls.priority||=[]).push(id);return {queued:1};},
 getGalleryCache:async()=>window.galleryCache||{bytes:42000,files:12,limitMiB:96,previewQuality:92,previewMaxEdge:1280},configureGalleryCache:async input=>(window.galleryCache={previewQuality:92,previewMaxEdge:1280,...window.galleryCache,...input,bytes:input.clear?0:42000,files:input.clear?0:12}),
 restoreRecoveryKit:async input=>{window.calls.kit=input;return {verified:true};},
 editGalleryAlbum:async input=>{window.customAlbums||=[];window.calls.albumEdit=input;if(input.action==='restore-hidden'){window.customAlbums.forEach(a=>a.hidden=false);return {};}if(input.action==='hide'){window.customAlbums.find(a=>a.id===input.id).hidden=true;return {id:input.id};}if(input.action==='create'){const a={id:'custom-'+(window.customAlbums.length+1),title:input.name,kind:'album',subtitle:'My album',ids:input.ids||[],coverId:input.ids?.[0]||'',count:input.ids?.length||0};window.customAlbums.push(a);return {id:a.id};}const a=window.customAlbums.find(a=>a.id===input.id);if(input.action==='add'){a.ids=[...new Set([...a.ids,...input.ids])];a.count=a.ids.length;a.coverId||=a.ids[0];}if(input.action==='cover')a.coverId=input.cover;return {id:input.id};},
 getGalleryCollections:async({kind})=>{
  if(kind==='albums')return {collections:(window.customAlbums||[]).filter(a=>!a.hidden),cursor:'',complete:true,partial:false,needsAnalysis:false,analysisState:'off'};
  const ready=kind==='memories'||!!window.intelligence[kind];const groups=kind==='similar'?(window.dismissedSimilar?[]:[{id:'similar-set',kind:'similar',title:'2 similar photos',subtitle:'Review the suggested pick',count:2,coverId:window.savedPick||window.media[1].id,bestId:window.media[1].id,pickedId:window.savedPick||''}]):kind==='people'?[{id:'person-group',kind:'people',title:window.personName||'Name this person',subtitle:window.personName?'Name confirmed by you':'Suggested group · please review',confirmed:!!window.personName,count:window.faceExcluded?1:2,coverId:window.media[0].id,faceId:'face-1'}]:[{id:'this-month',kind:'album',title:'This month',subtitle:'Automatically collected',count:3,coverId:window.media[0].id},...(!window.hiddenMemory?[{id:'memory:2025-11-20',kind:'memory',title:'This day in 2025',subtitle:'From your camera dates',count:2,coverId:window.media[1].id}]:[])];
  return {matches:kind==='people'&&ready?(window.reviewMatches||[]):[],collections:ready?(kind==='people'&&window.personHidden?[]:groups):[],cursor:'',complete:true,partial:false,needsAnalysis:!ready,analysisState:window.intelligence.state,hiddenMemories:window.hiddenMemory?1:0,canUndoPeople:!!window.peopleUndo,hiddenPeople:window.personHidden?1:0};},
 getGalleryCollectionMedia:async({kind,key,cursor})=>{window.calls.curated={kind,key,cursor};if(kind==='albums')return {items:window.media.filter(m=>(window.customAlbums||[]).find(a=>a.id===key)?.ids.includes(m.id)),cursor:'',complete:true};return {items:window.media.filter(m=>m.kind==='photo').slice(0,kind==='memories'?3:2),cursor:'',complete:true,bestId:window.media[1].id,pickedId:window.savedPick||''}},
 getGalleryPeopleFaces:async()=>({faces:[{id:'face-1',mediaId:window.media[0].id,reference:!!window.referenceFace},...(!window.faceExcluded?[{id:'face-2',mediaId:window.media[1].id}]:[])],media:window.media.slice(0,window.faceExcluded?1:2),people:window.personName?[{id:'person-group',name:window.personName},{id:'other-person',name:'The same friend'}]:[],cursor:'',complete:true}),
 getGalleryFaceThumbnail:async()=>({thumbnail:'/thumb/face.webp'}),
 editGalleryCollection:async input=>{(window.calls.collectionEdits||=[]).push(input);if(['reject-people-match','confirm-people-pair'].includes(input.action)){window.reviewMatchesUndo=structuredClone(window.reviewMatches);window.reviewMatches=(window.reviewMatches||[]).filter(p=>input.action==='reject-people-match'?p.id!==input.key:!input.keys.includes(p.left));window.peopleUndo=true;}if(input.action==='undo-people'&&window.reviewMatchesUndo)window.reviewMatches=window.reviewMatchesUndo;if(input.action==='reference-face')window.referenceFace=!window.referenceFace;if(input.action==='merge-people'||input.action==='person-cover')window.peopleUndo=true;if(input.action==='hide-person'){window.personHidden=true;window.peopleUndo=true;}if(input.action==='restore-people')window.personHidden=false;if(input.action==='undo-people'){window.peopleUndo=false;window.personHidden=false;}if(input.action==='pick')window.savedPick=input.mediaId;if(input.action==='name-person')window.personName=input.name;if(input.action==='exclude-face'||input.action==='separate-face')window.faceExcluded=true;if(input.action==='hide-memory')window.hiddenMemory=true;if(input.action==='restore-memories')window.hiddenMemory=false;if(input.action==='dismiss-similar')window.dismissedSimilar=true;if(input.action==='reset-similar'){window.savedPick='';window.dismissedSimilar=false;}if(input.action==='forget-people'){window.personName='';window.faceExcluded=false;Object.assign(window.intelligence,{people:false,peopleModelReady:false});}},
 getGalleryIntelligence:async()=>structuredClone(window.intelligence),
 configureGalleryIntelligence:async input=>{window.calls.intelligence=input;Object.assign(window.intelligence,input,{enabled:true,state:'waiting'});return structuredClone(window.intelligence)},
 controlGalleryIntelligence:async({action})=>{window.calls.intelligenceAction=action;if(action==='clear')Object.assign(window.intelligence,{enabled:false,state:'off',indexed:0});else Object.assign(window.intelligence,{enabled:action!=='pause',state:action==='pause'?'paused':'waiting'});return structuredClone(window.intelligence)},
 searchGalleryIntelligence:async input=>{window.calls.smartSearch=input;(window.calls.searches||=[]).push(input);window.nativeEvents?.gallerySearchResults?.({requestId:input.requestId,items:window.media.filter(m=>m.kind==='photo').slice(0,1),stage:'text'});await new Promise(r=>setTimeout(r,window.slowVisual&&!input.textOnly?900:30));if(window.slowVisual&&!input.textOnly)window.calls.completedSemantic=true;return {items:window.media.filter(m=>m.kind==='photo').slice(0,window.slowVisual&&input.textOnly?1:3),cursor:'',complete:true}},
 getGalleryAccess:async()=>({status:window.permission,images:true,videos:window.permission==='full',limited:window.permission==='limited'}),requestGalleryAccess:async()=>{window.permission='full';return {status:'full',images:true,videos:true,limited:false}},openGallerySettings:async()=>{},setSensitiveScreen:async()=>{},
 trashDeviceMedia:async input=>{window.calls.trash=input;window.media=window.media.filter(m=>!input.ids.includes(m.id));return {approved:true}},getSelectionPreview:async()=>({thumbnail:'/thumb/mock.webp'}),getPublicCatalog:async()=>({catalog:{items:[]}}),publishTripMedia:async input=>{const job=window.jobs.find(j=>j.id===input.transferId);return {item:{id:job.id,key:job.key,url:location.origin+'/'+job.key,title:input.title,description:'',tags:input.tags,category:input.category,collection:input.collection,mimeType:job.mimeType,size:job.totalBytes,publishedAt:'2026-11-19',metadataPolicy:'retained',thumbnailUrl:location.origin+'/thumb/mock.webp'}}},
 getConfigurationSummary:async()=>({public:{configured:true,publicBaseUrl:location.origin,revision:'fixture'},private:{configured:true,revision:'fixture'},recoveryVerified:true}),
 listDeviceMedia:async({cursor,query,kind,album,order})=>{window.calls.listOrder=order;let rows=window.media.filter(m=>(!query||m.name.toLowerCase().includes(query.toLowerCase()))&&(kind==='all'||m.kind===kind)&&(!album||m.album===album));if(order==='oldest')rows.reverse();if(order==='largest')rows.sort((a,b)=>b.size-a.size);const offset=Number(cursor||0),items=rows.slice(offset,offset+40);return {items,cursor:offset+40<rows.length?String(offset+40):'',complete:offset+40>=rows.length}},
 getGalleryAlbums:async()=>{window.calls.albums=(window.calls.albums||0)+1;return {albums:[{name:'Camera',count:47},{name:'Travel',count:47},{name:'Archive',count:1}]};},getDeviceThumbnail:async({id})=>{window.calls.thumbs.push(id);return {path:'/thumb/'+id.split(':').pop()+'.webp'}},
 registerDeviceMedia:async(input)=>{window.calls.register.push(input);return {files:input.ids.map(id=>{const m=window.media.find(m=>m.id===id);if(input.versions[id]!==m.size+':'+m.modifiedAt)throw Error('SOURCE_CHANGED');const file={id:'selection-'+id,name:m.name,size:m.size,mimeType:m.mimeType,persistent:true};window.picks[file.id]=m;return file})}},
 checkDeviceCloud:async({ids})=>{window.calls.checks.push(ids);return {items:ids.map(id=>({id,copies:{public:{state:'verified',key:'galleries/originals/a.bin',checkedAt:Date.now()},private:{state:'not-found',checkedAt:Date.now()}}}))}},
 getTransferProgress:async()=>({transfers:window.jobs}),
 beginTripPublication:async(input)=>{window.calls.public.push(input);const transferIds={};for(const selection of input.selectionIds){const m=window.picks[selection],id='job-'+selection;transferIds[selection]=id;if(!window.jobs.some(j=>j.id===id))window.jobs.push({id,slot:'public',revision:'fixture',direction:'upload',key:'galleries/originals/'+id+'.bin',name:m.name,mimeType:m.mimeType,galleryId:m.id,sourceStamp:m.size+':'+m.modifiedAt,status:'queued',totalBytes:m.size,uploadedBytes:0,createdAt:Date.now()});}return {publicationSession:'approved-once',transferIds}},endTripPublication:async()=>{},
 queueGalleryUploads:async input=>{window.calls.private.push(input);return {transferIds:{}}},
 listObjects:async({slot})=>({objects:[{key:slot==='public'?'galleries/originals/a.bin':'encrypted/photos/a.atlasenc',size:12345,modifiedAt:'2026-11-19',etag:'x'}],cursor:'',complete:true}),getObjectMetadata:async()=>({mimeType:'image/jpeg'}),
 openGalleryCloudPreview:async()=>({token:'11111111-1111-4111-8111-111111111111',path:'/full/private.webp',mimeType:'image/jpeg',name:'Private original.jpg'}),releaseGalleryPreview:async({token})=>{window.calls.releases.push(token)},downloadObject:async()=>({}),pauseTransfer:async({id})=>{window.jobs=window.jobs.map(j=>j.id===id?{...j,status:'paused'}:j)},resumeTransfer:async({id})=>{window.jobs=window.jobs.map(j=>j.id===id?{...j,status:'queued'}:j)},cancelTransfer:async({id})=>{window.jobs=window.jobs.map(j=>j.id===id?{...j,status:'cancelled'}:j)}
};`;
const entry=`import {localPerformance} from './src/lib/performance/metrics';window.performanceProbe=localPerformance;import {thumbnail,cachedThumbnail} from './src/components/gallery/GalleryThumbnail';window.previewProbe={thumbnail,cachedThumbnail};import React from 'react';import {createRoot} from 'react-dom/client';import Gallery from './src/components/gallery/PhotoGallery';import {savePastTrip} from './src/lib/studio/store';import {addTripPlace} from './src/lib/studio/trip-places';import {getAllTrips} from './src/lib/vault/storage';async function start(){if(!(await getAllTrips()).length){const a=await savePastTrip({title:'The Himalayan journal',destination:'Uttarakhand',startDate:'',endDate:'',mapLocation:{latitude:30,longitude:79}});await addTripPlace(a.id,'The lake');}window.trips=getAllTrips;createRoot(document.getElementById('root')).render(<Gallery/>);}start();`;
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},write:false,bundle:true,format:'iife',jsx:'automatic',loader:{'.css':'empty'},define:{'process.env':'{"NODE_ENV":"production"}'},plugins:[{name:'gallery-fixture',setup(b){b.onResolve({filter:/.*/},args=>{const name=args.path==='@/lib/r2/native'||(args.path==='../r2/native'&&args.importer.includes('/lib/gallery/'))?'native':args.path.includes('tripWidgetSync')?'widget':args.path;return mocks[name]?{path:name,namespace:'fixture'}:undefined;});b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:process.cwd()}));}}]});
const css=(await Promise.all(['src/components/layout/scroll-controls.css','src/components/trip-vault/trip-vault.css','src/components/studio/creator-studio.css','src/components/gallery/gallery.css','src/components/gallery/photos.css','src/components/gallery/gallery-workspace.css','src/components/gallery/gallery-intelligence.css','src/components/gallery/smart-collections.css','src/components/gallery/gallery-wizard.css','src/components/gallery/photo-viewer.css','src/components/gallery/gallery-extraction.css','src/components/media/journal-viewer.css'].map(p=>readFile(p,'utf8')))).join('\n');
let releaseOriginals;const originalGate=new Promise(resolve=>{releaseOriginals=resolve});let publicMedia=[];const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://local').pathname;if(path==='/release-originals'){releaseOriginals();res.end('ok');return;}if(path==='/film.mp4'){res.setHeader('content-type','video/mp4');res.setHeader('accept-ranges','bytes');if(req.headers.range){const [,a,b]=req.headers.range.match(/bytes=(\d+)-(\d*)/)||[];const start=Number(a||0),end=Math.min(Number(b||film.length-1),film.length-1);res.writeHead(206,{'content-range':`bytes ${start}-${end}/${film.length}`,'content-length':end-start+1});res.end(film.subarray(start,end+1));}else res.end(film);return;}if(path.startsWith('/full/')||path.startsWith('/thumb/')||path.startsWith('/galleries/')){if(process.env.GALLERY_SLOW_ORIGINAL==='1'&&path.startsWith('/full/'))await originalGate;res.setHeader('content-type','image/webp');res.end(photo);return;}if(path.startsWith('/api/vault/export')){res.setHeader('content-type','application/json');if(req.method==='POST'){let body='';for await(const part of req)body+=part;publicMedia=JSON.parse(body).publicMedia||publicMedia;res.end(JSON.stringify({success:true,slug:'himalayan-journal',publicUrl:'/trips/himalayan-journal'}));}else res.end(JSON.stringify({media:publicMedia}));return;}res.setHeader('content-type','text/html');res.end(`<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--font-sans:Arial}body{margin:0;font-family:Arial;background:#e8ede4}*{box-sizing:border-box}.sr-only{position:absolute;clip:rect(0,0,0,0)}${css}</style><div id="root"></div><script>${fixture}</script><script>${bundle.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;let browser;
try{
 browser=await chromium.launch({executablePath:process.env.GALLERY_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});await mkdir('work/qa-gallery-v3',{recursive:true});
 const context=await browser.newContext({viewport:process.env.GALLERY_GRID_MOBILE==='1'?{width:390,height:844}:{width:1440,height:1000},hasTouch:true,reducedMotion:process.env.GALLERY_MOTION==='normal'?'no-preference':'reduce'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 if(process.env.GALLERY_NO_THUMB==='1')await page.route('**/thumb/**',route=>route.abort());await page.goto(origin);await page.locator('.pg-tile').nth(39).waitFor();
 async function showGalleryControls() {
   if (await page.evaluate(() => document.body.hasAttribute('data-scroll-controls-hidden'))) {
     await page.evaluate(() => scrollBy(0, -8));
     await page.waitForFunction(() => !document.body.hasAttribute('data-scroll-controls-hidden'));
   }
 }
 assert.equal(await page.getByRole('navigation',{name:'Gallery views'}).getByRole('button').count(),3);assert.equal(await page.locator('.pg-top,.pg-toolbar,.pg-page-heading,.pg-album-strip,.pg-quick-filters').count(),0,'Old dashboard is removed, not recolored');
 assert.ok((await page.locator('.pg-grid').boundingBox()).y<250,'Photos start near the top');
 await page.getByRole('button',{name:'Choose more photos',exact:true}).click();await page.waitForFunction(()=>window.permission==='full');await page.locator('.pg-tile').nth(39).waitFor();


 const selectionBar = page.getByRole('complementary', {name:'Selected media actions'});
 const moreSelection = page.getByRole('dialog', {name:'More selection actions'});
 async function openSelectionAction(name) {
   await selectionBar.getByRole('button', {name:'More',exact:true}).click();
   await moreSelection.getByRole('button', {name,exact:true}).click();
 }

 if(process.env.GALLERY_BACKUP_ONLY==='1'){
   await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).tap();
   await page.getByRole('button',{name:'Photo details',exact:true}).tap();
   const panel = page.getByRole('region',{name:'Private cloud backup'});
   await panel.getByText('Not checked yet').waitFor();
   assert.equal(await page.evaluate(()=>window.calls.private.length),0);
   await panel.getByRole('button',{name:'Check cloud'}).tap();
   await panel.getByText('No matching private backup found').waitFor();
   await panel.getByText('Public cloud copy verified.').waitFor();
   assert.equal(await page.evaluate(()=>window.calls.private.length),0);
   await page.evaluate(()=>{
     const native=window.galleryNative;
     native.getTransferProgress=async()=>({transfers:structuredClone(window.jobs)});
     native.checkDeviceCloud=async({ids})=>({items:ids.map(id=>({id,copies:{private:{state:window.testCopy,checkedAt:Date.now()}}}))});
     window.testCopy='unavailable';
     native.queueGalleryUploads=async input=>{
       window.calls.private.push(input);
       const job={id:'private-job',galleryId:window.media[0].id,sourceStamp:window.media[0].size+':'+window.media[0].modifiedAt,
         revision:'fixture',status:'queued',direction:'upload',slot:'private',createdAt:Date.now()};
       window.jobs.push(job);
       return {transferIds:{[input.selectionIds[0]]:job.id}};
     };
   });
   await panel.getByRole('button',{name:'Back up privately'}).tap();
   await panel.getByText('Couldn’t verify the private copy').waitFor();
   assert.equal(await page.evaluate(()=>window.calls.private.length),0);
   await page.evaluate(()=>window.testCopy='verified');
   await panel.getByRole('button',{name:'Back up privately'}).tap();
   await panel.getByText('Backed up to your private cloud').waitFor();
   assert.equal(await page.evaluate(()=>window.calls.private.length),0);
   assert.equal(await panel.getByRole('button',{name:'Back up privately'}).count(),0);
   await page.evaluate(()=>window.testCopy='missing');
   await panel.getByRole('button',{name:'Check cloud'}).tap();
   await panel.getByText('The previous private copy is missing').waitFor();
   await panel.getByRole('button',{name:'Back up privately'}).tap();
   await panel.getByText('Backup queued').waitFor();
   assert.deepEqual(await page.evaluate(()=>window.calls.private.map(x=>x.slot)),['private']);
   assert.equal(await page.evaluate(()=>window.calls.public.length),0);
   await page.evaluate(()=>Object.assign(window.jobs[0],{status:'complete',verified:true,updatedAt:Date.now()}));
   await panel.getByText('Backed up to your private cloud').waitFor();
   await panel.getByRole('button',{name:'Check cloud'}).tap();
   await panel.getByText('The previous private copy is missing').waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS: per-photo cloud checks, public-only copy, unavailable or verified copy skips upload, missing copy queues one private original, completion and missing recheck.');
 }else if(process.env.GALLERY_SELECTION_ONLY==='1'){
   await page.getByRole('button', {name:'Select',exact:true}).tap();
   await page.getByRole('button', {name:'Select Frame 001.jpg',exact:true}).tap();
   await page.getByRole('button', {name:'Select Frame 002.jpg',exact:true}).tap();
   assert.deepEqual(await selectionBar.getByRole('button').allTextContents().then(labels=>labels.map(label=>label.trim())),
     ['Share','Add to album','Trash','More']);
   await page.getByRole('heading',{name:'2 selected'}).waitFor();
   for(const width of [320,390,844]){
     await page.setViewportSize({width,height:600});
     const bounds=await selectionBar.getByRole('button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().toJSON()));
     assert.ok(bounds.every(b=>b.height>=48 && b.width>=48 && b.x>=0 && b.right<=width && b.y===bounds[0].y));
   }
   await selectionBar.getByRole('button',{name:'Share',exact:true}).tap();
   await page.waitForFunction(()=>window.calls.shared?.length===2);
   await selectionBar.getByRole('button',{name:'More',exact:true}).tap();
   assert.equal(await moreSelection.getByRole('button',{name:'Details',exact:true}).count(),0);
   await page.evaluate(()=>window.dispatchEvent(new Event('atlas:back',{cancelable:true})));
   await moreSelection.waitFor({state:'detached'});
   await page.getByRole('heading',{name:'2 selected'}).waitFor();
   await openSelectionAction('Check cloud');
   await page.waitForFunction(()=>window.calls.checks.at(-1)?.length===2);
   page.once('dialog', dialog=>dialog.dismiss());
   await selectionBar.getByRole('button',{name:'Trash',exact:true}).tap();
   assert.equal(await page.evaluate(()=>window.calls.trash),undefined);
   await page.getByRole('button',{name:'Done',exact:true}).tap();
   await selectionBar.waitFor({state:'detached'});
   await page.getByRole('navigation',{name:'Gallery views'}).waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS: four primary actions, touch target sizes, Share, cloud check, cancelled Trash and Android Back.');
 }else if(process.env.GALLERY_TAP_ONLY==='1'){
 const first = page.locator('.pg-tile').first();
 for (const corner of ['top-left', 'bottom-right', 'center']) {
   const box = await first.boundingBox();
   const x = corner === 'top-left' ? 12 : corner === 'bottom-right' ? box.width - 12 : box.width / 2;
   const y = corner === 'top-left' ? 12 : corner === 'bottom-right' ? box.height - 12 : box.height / 2;
   await page.touchscreen.tap(box.x + x, box.y + y);
   await page.getByRole('dialog', {name:'Photo viewer'}).waitFor({timeout:3500});
   await page.keyboard.press('Escape');
   await page.getByRole('dialog', {name:'Photo viewer'}).waitFor({state:'detached'});
 }
 assert.equal(await first.locator('button').count(), 1);
 assert.equal(await first.innerText(), '');
 await page.evaluate(() => scrollTo(0, 260));
 await page.waitForFunction(() => document.querySelector('.gw-header').getBoundingClientRect().bottom <= 1);
 assert.ok(await page.locator('.gw-navigation').evaluate(el => el.getBoundingClientRect().top >= innerHeight));
 await page.evaluate(() => scrollBy(0, -7));
 await page.waitForFunction(() => document.querySelector('.gw-header').getBoundingClientRect().top === 0);
 assert.ok(await page.locator('.gw-navigation').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
 await page.evaluate(() => scrollTo(0, 0));
 const box = await first.boundingBox();
 const session = await context.newCDPSession(page);
 await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:box.x+20,y:box.y+20}]});
 await page.waitForFunction(() => document.querySelector('.pg-open')?.getAttribute('aria-pressed') === 'true');
 await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
 await session.detach();
 assert.equal(await page.getByRole('dialog').count(), 0);
 await page.getByRole('button',{name:'Done',exact:true}).tap();
 await page.screenshot({path:'work/qa-gallery-v3/daily-gallery.png'});
 console.log('PASS: a single touch opens the photo at both corners and the center.');
 }else if(process.env.GALLERY_RESPONSIVENESS_ONLY==='1'){
 await page.evaluate(()=>{window.media=Array.from({length:2000},(_,i)=>({...window.media[i%95],id:'image:external:'+(i+1),name:'Library '+i+'.jpg',kind:'photo',mimeType:'image/jpeg',modifiedAt:2000+i,uri:'/full/'+i+'.webp'}));});
 await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();await page.getByRole('button',{name:'View options',exact:true}).click();await page.getByRole('button',{name:'Refresh gallery',exact:true}).click();await page.getByRole('button',{name:'Show photos',exact:true}).click();
 for(let i=0;i<8;i++){const before=Number(await page.locator('.pg-grid').getAttribute('data-loaded'));if(before>=240)break;await page.locator('.pg-more').scrollIntoViewIfNeeded();await page.waitForFunction(previous=>Number(document.querySelector('.pg-grid')?.dataset.loaded||0)>previous,before);}
 await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(250);
 const counts=await page.evaluate(()=>window.performanceProbe.snapshot().gauges);
 assert.ok(counts['gallery-loaded']>=240);assert.ok(counts['gallery-mounted']<100);
 for(const fraction of [.4,.8,.2,0]){await page.evaluate(value=>scrollTo(0,document.body.scrollHeight*value),fraction);await page.waitForTimeout(250);assert.ok(await page.locator('.pg-tile').count()<100);await page.waitForFunction(()=>document.querySelectorAll('.pg-thumbnail img').length>0,{},{timeout:5000}).catch(async error=>{console.log('WINDOW',fraction,await page.evaluate(()=>({top:scrollY,height:innerHeight,body:document.body.scrollHeight,grid:document.querySelector('.pg-grid')?.getBoundingClientRect().toJSON(),tiles:document.querySelectorAll('.pg-tile').length,count:document.querySelector('.pg-grid')?.dataset.loaded,metrics:window.performanceProbe.snapshot()})));throw error;});}
 await showGalleryControls();await page.getByRole('button',{name:'Gallery settings',exact:true}).click();const settings=page.getByRole('dialog',{name:'Gallery settings'});await settings.locator('summary').filter({hasText:'App responsiveness'}).click();await settings.getByText(/photo tiles mounted/).waitFor();await settings.getByText('Finding visible photos',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
 await settings.getByRole('button',{name:'Clear timings',exact:true}).click();await settings.getByText('Timings appear as you open photos, navigate and search.').waitFor();
 await settings.getByRole('button',{name:'Measure responsiveness',exact:true}).click();await settings.getByRole('button',{name:'Measuring for 10 seconds…',exact:true}).waitFor();await settings.getByRole('button',{name:'Close dialog',exact:true}).click();await page.waitForTimeout(150);
 assert.deepEqual(errors,[]);console.log('PASS: bounded gallery windows while scrolling, visible thumbnails, numeric diagnostics, clear timings, mobile layout and sampler cleanup. Native media calls are fixtures.');
 }else if(process.env.GALLERY_CACHE_ONLY==='1'){
 assert.equal(await page.evaluate(()=>window.calls.albums||0),0,'Opening Photos does not enumerate every album');
 await page.evaluate(async()=>{
  const {thumbnail,cachedThumbnail}=window.previewProbe;
  const count=()=>window.calls.thumbs.filter(id=>id==='image:external:900001').length;
  await Promise.all([thumbnail('image:external:900001',()=>true,300,'v1'),thumbnail('image:external:900001',()=>true,330,'v1')]);
  if(count()!==1)throw Error('Identical pixel buckets must share native work');
  window.dispatchEvent(new Event('atlas:gallery-analysis'));
  await thumbnail('image:external:900001',()=>true,300,'v1');
  if(count()!==1)throw Error('AI labels must not invalidate unchanged display files');
  await thumbnail('image:external:900001',()=>true,300,'v2');
  if(count()!==2)throw Error('Changed source metadata must invalidate its cached thumbnail');
  const original=window.galleryNative.getDeviceThumbnail;
  let release;
  const gate=new Promise(resolve=>release=resolve);
  window.galleryNative.getDeviceThumbnail=async input=>{await gate;return original(input);};
  try{
   const pending=thumbnail('image:external:900002',()=>true,768,'v1').then(()=>false,()=>true);
   await new Promise(resolve=>setTimeout(resolve,0));
   window.dispatchEvent(new Event('atlas:gallery-preview-settings'));
   release();
   if(!await pending)throw Error('Old quality request must be rejected');
   if(cachedThumbnail('image:external:900002'))throw Error('Old quality result must never refill the cache');
  }finally{window.galleryNative.getDeviceThumbnail=original;release();}
 });
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();
 await page.waitForFunction(()=>window.calls.albums>0);
 assert.deepEqual(errors,[]);
 console.log('PASS: album enumeration deferred; native thumbnail coalescing; AI labels preserve previews; changed media and quality epochs invalidate safely. Native fixtures only.');
 }else if(process.env.GALLERY_HEALTH_ONLY==='1'){
 await page.evaluate(()=>{window.analysisHealth={failed:2,queued:1,checked:5,indexed:20,passTotal:25,remaining:20,indexBytes:2048,decodedSearchBytes:1024,passWorkMs:5000,metrics:{'search-cached':{count:2,totalMs:100,lastMs:40,maxMs:60}}};});
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.locator('.gsmart-shortcuts').getByRole('button',{name:/Similar photos/}).click();await page.getByRole('button',{name:'Find similar photos',exact:true}).click();
 let analysis=page.getByRole('dialog',{name:'Find more in your photos'});await analysis.getByRole('button',{name:'Find similar photos',exact:true}).click();
 await analysis.getByText('About 20 left in this pass',{exact:true}).waitFor();await analysis.getByRole('button',{name:'Retry failed photos',exact:true}).click();assert.equal(await page.evaluate(()=>window.calls.intelligenceAction),'retry');
 await analysis.locator('summary').filter({hasText:'Performance & storage'}).click();await analysis.getByText(/2 samples/).waitFor();await analysis.getByRole('button',{name:'Clear performance history'}).click();assert.equal(await page.evaluate(()=>window.calls.clearedMetrics),true);
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'work/qa-gallery-v3/analysis-health-230.png'});
 await analysis.getByRole('button',{name:'Close dialog',exact:true}).click();await showGalleryControls();await page.getByRole('button',{name:'Back to collections',exact:true}).click();await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();await page.getByRole('dialog',{name:'Photo viewer'}).waitFor();await page.waitForFunction(()=>window.calls.priority?.includes('image:external:1'));await page.keyboard.press('Escape');
 await showGalleryControls();await page.getByRole('button',{name:'Gallery settings',exact:true}).click();const settings=page.getByRole('dialog',{name:'Gallery settings'});await settings.getByRole('button',{name:'Verify recovery & organisation'}).click();const recovery=page.getByRole('dialog',{name:'Keep your organisation safe'});await recovery.getByRole('button',{name:'Verify saved metadata without restoring',exact:true}).click();assert.equal(await page.evaluate(()=>window.calls.recovery.action),'verify');await recovery.getByText(/95 photo records checked/).waitFor();await recovery.getByRole('button',{name:'Close dialog',exact:true}).click();if(await settings.count())await settings.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.evaluate(()=>{Object.assign(window.intelligence,{people:true,state:'ready'});window.reviewMatches=[{id:'pair1',left:'person-group',right:'other1',leftName:'My friend',rightName:'Unnamed person',leftFace:'face-1',rightFace:'face-2'},{id:'pair2',left:'other2',right:'other3',leftName:'Another friend',rightName:'Unnamed person',leftFace:'face-1',rightFace:'face-2'}];});
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.locator('.gsmart-shortcuts').getByRole('button',{name:/People/}).click();await page.getByRole('button',{name:'Review possible matches · 2'}).click();assert.equal(await page.locator('.gsmart-matches article').count(),1);await page.getByRole('button',{name:'Skip for now',exact:true}).click();await page.getByText('Suggestion 2 of 2',{exact:true}).waitFor();await page.getByRole('button',{name:'Different people',exact:true}).click();await page.getByRole('button',{name:'Review possible matches · 1'}).waitFor();await page.getByRole('button',{name:'Same person · merge',exact:true}).click();await page.waitForFunction(()=>!(window.reviewMatches||[]).length);await page.getByRole('button',{name:'Undo last people change',exact:true}).click();await page.getByRole('button',{name:'Review possible matches · 1'}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS: actual analysis health, targeted retry, local timing clear, mobile layout, opened-photo priority and read-only verification UI; native/cloud calls are fixtures.');
 }else if(process.env.GALLERY_PAGING_ONLY==='1'){
 await page.locator('.pg-thumbnail img').first().waitFor();await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();await page.locator('.pv-picture').waitFor({state:'visible'});await page.waitForTimeout(120);
 const before=await page.evaluate(()=>({thumbs:window.calls.thumbs.length,count:document.querySelector('.pg-grid')?.dataset.loaded}));
 await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(200);
 assert.equal(await page.evaluate(()=>window.calls.thumbs.length),before.thumbs,'Hidden grid does not start thumbnail work');assert.equal(await page.locator('.pg-grid').getAttribute('data-loaded'),before.count,'Grid sentinel is suspended during viewing');
 await page.evaluate(()=>{for(let i=0;i<33;i++)document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));});
 await page.waitForFunction(()=>/^\s*34\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));
 await page.waitForFunction(()=>Number(document.querySelector('.pg-grid')?.dataset.loaded)>=80);
 assert.equal(await page.evaluate(()=>window.calls.thumbs.length),before.thumbs,'Viewer lookahead does not decode hidden grid thumbnails');
 await page.evaluate(()=>scrollTo(0,0));await page.getByRole('button',{name:'Back to photos',exact:true}).click();await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});assert.deepEqual(errors,[]);console.log('PASS: paused grid work during viewing; deliberate near-end pagination; rapid logical navigation.');
 }else if(process.env.GALLERY_SEARCH_ONLY==='1'){
 await page.evaluate(()=>{window.slowVisual=true;Object.assign(window.intelligence,{enabled:true,state:'ready',visual:true,modelReady:true,indexed:95});window.nativeEvents.galleryChanged?.({});});await page.waitForTimeout(100);
 await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();await page.getByRole('button',{name:'Smart search',exact:true}).click();
 await page.getByRole('searchbox',{name:'Search gallery'}).fill('mount');await page.waitForFunction(()=>window.calls.searches?.some(q=>q.query==='mount'&&q.textOnly));await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===1);
 await page.getByRole('searchbox',{name:'Search gallery'}).fill('mountain temple');await page.waitForFunction(()=>window.calls.searches?.some(q=>q.query==='mountain temple'&&q.textOnly));await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===1);
 assert.equal(await page.evaluate(()=>!!window.calls.completedSemantic),false,'Saved results show before slower visual refinement finishes');
 await page.waitForFunction(()=>window.calls.completedSemantic);await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===3);
 assert.equal(await page.evaluate(()=>window.calls.searches.some(q=>q.query==='mount'&&!q.textOnly)),false,'Obsolete prefixes never invoke visual inference');assert.equal(await page.evaluate(()=>window.calls.preparedSearch),true);assert.deepEqual(errors,[]);
 console.log('PASS: automatic text-first search, approved model preparation, cancelled prefix refinement, progressive final matches. Native inference is a fixture; no device latency claim.');
 }else if(process.env.GALLERY_PREVIEW_ONLY==='1'){
  await page.evaluate(()=>scrollTo(0,450));
  const candidate=await page.waitForFunction(()=>Array.from(document.querySelectorAll('.pg-open')).find(node=>{
   const rect=node.getBoundingClientRect(),image=node.querySelector('img');
   return rect.top>120&&rect.bottom<innerHeight-110&&image?.complete&&image.naturalWidth&&node.getAttribute('aria-label')?.endsWith('.jpg');
  })?.getAttribute('aria-label'));
  const label=await candidate.jsonValue();
  assert.ok(label,'A visible tile with a decoded preview is available');
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/full/**',async route=>{await gate;await route.abort().catch(()=>{});});
  try{
   const button=page.getByRole('button',{name:label,exact:true});
   const gridY=await page.evaluate(()=>scrollY);
   assert.ok(gridY>200);
   await button.click();
   const viewer=page.getByRole('dialog',{name:'Photo viewer'});
   await viewer.locator('.pv-slide:not([inert]) > .pv-live-poster').waitFor();
   await viewer.getByText('Opening photo…',{exact:true}).waitFor();
   assert.equal(await viewer.locator('.pv-slide:not([inert]) > img').evaluate(image=>image.naturalWidth),0);
   await viewer.getByRole('button',{name:'Back to photos',exact:true}).click();
   await viewer.waitFor({state:'detached'});
   await page.waitForFunction(y=>Math.abs(scrollY-y)<3,gridY);
   await button.click();
   await viewer.locator('.pv-slide:not([inert]) > .pv-live-poster').waitFor();
   release();
   await viewer.getByText('Full photo unavailable.',{exact:true}).waitFor();
   assert.equal(await viewer.locator('.pv-slide:not([inert]) > .pv-live-poster').count(),1);
   await page.keyboard.press('Escape');
   await viewer.waitFor({state:'detached'});
   await page.waitForFunction(y=>Math.abs(scrollY-y)<3,gridY);
   assert.deepEqual(errors,[]);
   console.log('PASS: a slow or failed original keeps its preview, Back works before decode, and the grid keeps its scroll position.');
  }finally{release();}
 }else if(process.env.GALLERY_VIEWER_ONLY==='1'){
 if(process.env.GALLERY_NO_THUMB!=='1'){await page.locator('.pg-thumbnail img').first().waitFor();await page.waitForFunction(()=>document.querySelector('.pg-thumbnail img')?.naturalWidth>0);}else await page.waitForTimeout(150);
 await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();
 if(process.env.GALLERY_REVERSE_OPEN==='1'){
  await page.waitForFunction(()=>document.querySelector('.pv-shared-image')?.getAnimations()[0]?.currentTime>40);
  await page.evaluate(()=>window.reverseLayer=document.querySelector('.pv-shared-image'));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.querySelector('.pv-shared-image')===window.reverseLayer),true,'Early dismissal reverses the same layer');
  assert.equal(await page.evaluate(()=>window.reverseLayer.getAnimations()[0].playbackRate),-1);
  await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});
  await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();
 }
 if(process.env.GALLERY_NO_THUMB==='1'){assert.equal(await page.locator('.pv-shared-image').count(),0);assert.ok(await page.locator('.pv-picture').evaluate(node=>node.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.opacity==='0'))),'Missing thumbnails use a one-time fade');}
 if(process.env.GALLERY_SLOW_ORIGINAL==='1'){
   await page.locator('.pv-decoding-state').waitFor();
   assert.equal(await page.locator('.pv-shared-image').count(),0,'Do not animate a different bitmap while the original is pending');
   await page.request.get(origin+'/release-originals');
 }
 if(process.env.GALLERY_MOTION==='normal'&&process.env.GALLERY_NO_THUMB!=='1'){
  await page.waitForFunction(()=>document.querySelector('dialog')?.dataset.pvShared==='opening');
  await page.locator('.pv-shared-image').waitFor({state:'visible'});
  assert.equal(await page.locator('.pv-shared-image').count(),1);
  await page.screenshot({path:'work/qa-gallery-v3/shared-opening-224.png'});
 }
 await page.locator('.pv-picture').waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('.pv-shared-image'));
 assert.equal(await page.locator('dialog.pv-viewer').evaluate(d=>d.getAnimations().some(a=>a.animationName==='pv-open')),false,'No second entrance fade runs after handoff');
 const box=await page.locator('.pv-picture').boundingBox(),sx=box.x+box.width*.7,sy=box.y+box.height*.55;
 const started=Date.now();for(let i=0;i<3;i++){await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx-Math.min(350,box.width*.6),sy,{steps:1});await page.mouse.up();}
 await page.waitForFunction(()=>/^\s*4\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));console.log('Three rapid swipes accepted in',Date.now()-started,'ms');
 for(let i=0;i<3;i++)await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>/^\s*7\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));
 for(let i=0;i<4;i++)await page.keyboard.press('ArrowLeft');await page.waitForFunction(()=>/^\s*3\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));
 await page.getByRole('button',{name:'Back to photos',exact:true}).click();
 if(process.env.GALLERY_MOTION==='normal'&&process.env.GALLERY_NO_THUMB!=='1'){await page.waitForFunction(()=>document.querySelector('dialog')?.dataset.pvShared==='closing');assert.equal(await page.locator('.pv-shared-image').count(),1);await page.screenshot({path:'work/qa-gallery-v3/shared-closing-224.png'});}
 await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});assert.deepEqual(errors,[]);
 if(process.env.GALLERY_NO_THUMB==='1'){await page.waitForTimeout(150);const repeats=await page.evaluate(()=>Object.values(window.calls.thumbs.reduce((m,id)=>(m[id]=(m[id]||0)+1,m),{})));assert.ok(repeats.every(n=>n<=2),'Failed thumbnails retry at most once');}
 await page.screenshot({path:process.env.GALLERY_GRID_MOBILE==='1'?'work/qa-gallery-v3/mosaic-mobile-225.png':'work/qa-gallery-v3/mosaic-225.png'});console.log('PASS: anchored shared opening/closing; every rapid pointer swipe and keyboard step is accepted; bounded mosaic cells; no console errors.');
 }else if(process.env.GALLERY_SCROLL_ONLY==='1'){
 // A deep Favourites page also restores its Collections parent and its own saved position.
 await page.evaluate(()=>{window.favorites=window.media.slice(0,80).map(m=>m.id);window.dispatchEvent(new Event('atlas:gallery-restored'));});
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.waitForTimeout(120);const collectionsY=await page.evaluate(()=>scrollY);
 await page.getByRole('button',{name:'Favourites',exact:true}).click();await page.locator('.pg-grid').waitFor();await page.waitForTimeout(150);await page.evaluate(()=>scrollTo(0,800));await page.waitForTimeout(80);const favouritesY=await page.evaluate(()=>scrollY);assert.ok(favouritesY>400);
 await page.evaluate(()=>window.dispatchEvent(new Event('atlas:back',{cancelable:true})));await page.getByRole('heading',{name:'Collections',exact:true}).waitFor();await page.waitForFunction(y=>Math.abs(scrollY-y)<3,collectionsY);
 await page.getByRole('button',{name:'Favourites',exact:true}).click();await page.waitForFunction(y=>Math.abs(scrollY-y)<3,favouritesY);await showGalleryControls();await page.getByRole('button',{name:'Back to collections'}).click();await page.waitForFunction(y=>Math.abs(scrollY-y)<3,collectionsY);
console.log('PASS: independent Favourites and Collections scroll positions, native Back, cached revisit.');
 }else{
 // Grid pinching never changes the fixed photo layout.
 const gridTouch=await context.newCDPSession(page),initialDensity=Number(await page.locator('.pg-grid').getAttribute('data-density'));
 async function pinchGrid(start,end){const box=await page.locator('.pg-grid').boundingBox(),x=box.x+box.width/2,y=Math.max(280,box.y+120);await gridTouch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-start,y},{x:x+start,y}]});await gridTouch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-end,y},{x:x+end,y}]});await gridTouch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 await pinchGrid(50,80);await page.waitForTimeout(100);assert.equal(Number(await page.locator('.pg-grid').getAttribute('data-density')),initialDensity);
 await pinchGrid(100,65);await page.waitForTimeout(100);assert.equal(Number(await page.locator('.pg-grid').getAttribute('data-density')),initialDensity);await gridTouch.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await gridTouch.detach();
 // A scrolled subpage must not move the parent. Returning restores the loaded list too.
 await page.evaluate(()=>scrollTo(0,400));await page.waitForTimeout(80);await showGalleryControls();const photosY=await page.evaluate(()=>scrollY);
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.waitForFunction(()=>scrollY===0);
 await page.evaluate(()=>scrollTo(0,500));await page.waitForTimeout(80);
 await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();await page.waitForFunction(y=>Math.abs(scrollY-y)<3,photosY);
 await page.evaluate(()=>scrollTo(0,0));
 // Collections use real UI flows with native fixtures; none of these choices may upload or delete a phone file.
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();
 await page.getByRole('button',{name:'Favourites',exact:true}).click();await page.getByRole('heading',{name:'Favourites',exact:true}).waitFor();assert.equal(await page.locator('.pg-tile').count(),0);await showGalleryControls();assert.equal(await page.getByRole('button',{name:'Organize collections'}).getAttribute('aria-current'),'page');await showGalleryControls();await page.getByRole('button',{name:'Back to collections'}).click();
 await page.locator('.gsmart-shortcuts').getByRole('button',{name:/Similar photos/}).click();
 await page.getByRole('button',{name:'Find similar photos',exact:true}).click();
 let analysis=page.getByRole('dialog',{name:'Find more in your photos'});
 await analysis.getByRole('button',{name:'Find similar photos',exact:true}).click();
 await analysis.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('button',{name:'Open 2 similar photos',exact:true}).click();
 let comparison=page.getByRole('dialog',{name:'Compare similar photos'});
 await comparison.getByRole('button',{name:'Use as best photo',exact:true}).first().click();
 await comparison.getByRole('button',{name:'Best photo',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.savedPick),media[0].id);
 await comparison.getByRole('button',{name:'Inspect Frame 001.jpg',exact:true}).click();
 await page.getByRole('dialog',{name:'Photo viewer'}).getByRole('button',{name:'Back to photos',exact:true}).click();
 await comparison.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'work/qa-gallery-v3/similar-photos-mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await showGalleryControls();await page.getByRole('button',{name:'Back to collections',exact:true}).click();
 await page.locator('.gsmart-shortcuts').getByRole('button',{name:/People/}).click();
 await page.getByRole('button',{name:'Set up people grouping',exact:true}).click();
 analysis=page.getByRole('dialog',{name:'Find more in your photos'});
 const enablePeople=analysis.getByRole('button',{name:'Save preferences',exact:true});
 assert.ok(await enablePeople.isDisabled());
 await analysis.getByRole('checkbox',{name:/I agree to analyze faces/}).check();
 await enablePeople.click();assert.equal((await page.evaluate(()=>window.calls.intelligence)).peopleApproved,true);
 await analysis.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('button',{name:'Open Name this person',exact:true}).click();
 let person=page.getByRole('dialog',{name:'Review this person'});
 await person.getByRole('textbox',{name:'Person name',exact:true}).fill('My friend');
 await person.getByRole('button',{name:'Confirm name & group',exact:true}).click();
 await page.getByRole('button',{name:'Open My friend',exact:true}).click();person=page.getByRole('dialog',{name:'Review this person'});
 await person.getByRole('checkbox',{name:'Use face 1 as reference'}).check();await page.waitForFunction(()=>window.referenceFace===true);await person.getByRole('checkbox',{name:'Use face 1 as reference'}).waitFor();assert.equal(await person.getByRole('checkbox',{name:'Use face 1 as reference'}).isChecked(),true);

 await person.getByRole('button',{name:'Use as cover',exact:true}).first().click();
 assert.equal((await page.evaluate(()=>window.calls.collectionEdits)).at(-1).action,'person-cover');
 await page.getByRole('button',{name:'Open My friend',exact:true}).click();person=page.getByRole('dialog',{name:'Review this person'});
 await person.getByRole('combobox',{name:'Merge with person',exact:true}).selectOption('other-person');
 await person.getByRole('button',{name:'Merge into this person',exact:true}).click();
 assert.equal((await page.evaluate(()=>window.calls.collectionEdits)).at(-1).personId,'other-person');
 await page.getByRole('button',{name:'Undo last people change',exact:true}).click();
 await page.getByRole('button',{name:'Open My friend',exact:true}).click();person=page.getByRole('dialog',{name:'Review this person'});
 await person.getByRole('button',{name:'Hide from People',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Open My friend',exact:true}).count(),0);
 await page.getByRole('button',{name:'Show hidden people',exact:true}).click();
 await page.getByRole('button',{name:'Open My friend',exact:true}).click();person=page.getByRole('dialog',{name:'Review this person'});
 await person.getByRole('combobox',{name:'Change group for face 2',exact:true}).selectOption('exclude');
 await page.getByRole('button',{name:'Open My friend',exact:true}).waitFor();
 await page.getByRole('button',{name:'Open My friend',exact:true}).click();
 person=page.getByRole('dialog',{name:'Review this person'});await person.getByRole('button',{name:'Open photo',exact:true}).click();
 const single=page.getByRole('dialog',{name:'Photo viewer'});await single.locator('.pv-top span').filter({hasText:'1 / 1'}).waitFor();
 const singleStage=await single.locator('.pv-picture').boundingBox();await page.mouse.move(singleStage.width*.7,singleStage.height*.5);await page.mouse.down();await page.mouse.move(singleStage.width*.2,singleStage.height*.5,{steps:6});await page.mouse.up();
 await page.waitForFunction(()=>Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert])')).transform).m41)<1);
 await single.getByRole('button',{name:'Photo details',exact:true}).click();
 await page.evaluate(()=>window.dispatchEvent(new Event('atlas:back',{cancelable:true})));
 await page.getByRole('region',{name:'Photo information'}).waitFor({state:'detached'});assert.ok(await single.isVisible());
 await page.goBack();await single.waitFor({state:'detached'});assert.ok(await person.isVisible());
 await person.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.screenshot({path:'work/qa-gallery-v3/people-mobile.png'});
 await page.getByRole('button',{name:'Forget people data',exact:true}).click();
 await page.getByRole('dialog',{name:'Forget people data?'}).getByRole('button',{name:'Forget people data',exact:true}).click();
 await page.getByRole('button',{name:'Set up people grouping',exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.intelligence.people),false);
 await showGalleryControls();await page.getByRole('button',{name:'Back to collections',exact:true}).click();
 await page.locator('.gsmart-shortcuts').getByRole('button',{name:/Albums & memories/}).click();
 await page.getByRole('button',{name:'Open This month',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===3);
 assert.equal((await page.evaluate(()=>window.calls.curated)).key,'this-month');
 await showGalleryControls();assert.equal(await page.getByRole('button',{name:'Search photos',exact:true}).count(),0);
 await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();await page.getByRole('button',{name:'Back to photos',exact:true}).click();await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});
 await showGalleryControls();await page.getByRole('button',{name:'Back to collections',exact:true}).click();
 await page.getByRole('button',{name:'Hide this memory',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Open This day in 2025',exact:true}).count(),0);
 await page.getByRole('button',{name:'Show hidden memories',exact:true}).click();
 await page.getByRole('button',{name:'Open This day in 2025',exact:true}).waitFor();
 await page.screenshot({path:'work/qa-gallery-v3/memories-mobile.png'});
 assert.equal((await page.evaluate(()=>window.calls.public)).length,0);assert.equal((await page.evaluate(()=>window.calls.private)).length,0);assert.equal(await page.evaluate(()=>window.calls.trash),undefined);
 await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();
 await page.evaluate(()=>Object.assign(window.intelligence,{state:'off',enabled:false,people:false,similar:false,indexed:0}));
 await page.setViewportSize({width:1440,height:1000});
 // Smart search is opt in, with explicit model size, album scope, pause/resume and a reversible clear.
 await showGalleryControls();await page.getByRole('button',{name:'Backup and cloud',exact:true}).click();
 await page.getByRole('button',{name:/Save names & organisation/}).click();
 let recovery=page.getByRole('dialog',{name:'Keep your organisation safe'});
 await recovery.getByRole('checkbox',{name:/Save changes automatically/}).check();
 await recovery.getByText('Waiting for Wi-Fi, charging and enough battery',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await recovery.getByRole('button',{name:'Restore saved organisation',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.calls.recovery),{action:'restore',peopleApproved:false});
 await page.evaluate(()=>window.dispatchEvent(new Event('atlas:back',{cancelable:true})));
 await recovery.waitFor({state:'detached'});assert.ok(await page.getByText('A second home for your photos.',{exact:true}).isVisible());
 await page.getByRole('button',{name:/Smart photo search/}).click();
 let smartDialog=page.getByRole('dialog',{name:'Find more in your photos'});
 await smartDialog.getByRole('button',{name:'Enable smart search',exact:true}).waitFor();
 assert.match(await smartDialog.innerText(),/154 MB/);
 await smartDialog.getByRole('checkbox',{name:/Search by description/}).check();
 await smartDialog.locator('summary').click();
 await smartDialog.getByRole('checkbox',{name:'All accessible albums',exact:true}).uncheck();
 assert.ok(await smartDialog.getByRole('button',{name:'Enable smart search',exact:true}).isDisabled());
 await smartDialog.getByRole('checkbox',{name:/Camera/}).check();
 await page.setViewportSize({width:390,height:844});
 const sr=await smartDialog.boundingBox();assert.ok(sr.x>=0&&sr.width<=390);
 await page.screenshot({path:'work/qa-gallery-v3/smart-search-settings-mobile.png'});
 await smartDialog.getByRole('button',{name:'Enable smart search',exact:true}).click();
 await smartDialog.getByRole('button',{name:'Pause analysis',exact:true}).click();
 await smartDialog.getByRole('button',{name:'Resume analysis',exact:true}).waitFor();
 const approved=await page.evaluate(()=>window.calls.intelligence);assert.equal(approved.approved,true);assert.deepEqual(approved.albums,['Camera']);assert.equal(approved.visual,true);
 await smartDialog.getByRole('button',{name:'Resume analysis',exact:true}).click();
 await smartDialog.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.evaluate(()=>Object.assign(window.intelligence,{indexed:24,enabled:true,state:'ready',modelReady:true}));
 await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();
 await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();
 await page.getByRole('button',{name:'Search settings',exact:true}).click();
 smartDialog=page.getByRole('dialog',{name:'Find more in your photos'});await smartDialog.getByRole('button',{name:'Scan for new photos',exact:true}).waitFor();
 await smartDialog.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('button',{name:'Smart search',exact:true}).click();
 await page.getByRole('searchbox',{name:'Search gallery'}).fill('snowy mountains');
 await page.waitForTimeout(100);assert.notEqual((await page.evaluate(()=>window.calls.smartSearch))?.query,'snowy mountains','Typing is debounced');
 await page.waitForFunction(()=>window.calls.smartSearch?.query==='snowy mountains');
 await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===3);
 assert.equal(await page.getByText('Finding visual matches…',{exact:true}).count(),0);
 assert.equal((await page.evaluate(()=>window.calls.smartSearch)).album,'');
 await page.getByRole('button',{name:'Search settings',exact:true}).click();smartDialog=page.getByRole('dialog',{name:'Find more in your photos'});
 await smartDialog.getByRole('button',{name:'Remove analysis data',exact:true}).click();
 assert.notEqual((await page.evaluate(()=>window.calls.intelligenceAction)),'clear');
 await smartDialog.getByRole('button',{name:'Remove analysis data',exact:true}).click();
 await smartDialog.getByRole('button',{name:'Enable smart search',exact:true}).waitFor();assert.equal((await page.evaluate(()=>window.media)).length,95);
 await smartDialog.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('button',{name:'Close search',exact:true}).click();
 await page.setViewportSize({width:1440,height:1000});await page.locator('.pg-tile').nth(39).waitFor();

 await page.screenshot({path:'work/qa-gallery-v3/photos-desktop.png'});
 await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();const viewer=page.getByRole('dialog');await viewer.locator('.pv-slide:not([inert])>img').waitFor();
 await page.evaluate(()=>window.firstOriginal=document.querySelector('.pv-slide:not([inert])>img'));
 assert.ok((await viewer.locator('.pv-slide img').evaluateAll(images=>images.map(i=>i.getAttribute('src')))).every(s=>s.startsWith('/full/')),'Viewer neighbours use originals from first render');
 await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>/^\s*2\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));await page.keyboard.press('ArrowLeft');await page.waitForFunction(()=>/^\s*1\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));assert.equal(await page.evaluate(()=>document.querySelector('.pv-slide:not([inert])>img')===window.firstOriginal),true,'Returning reuses the decoded original element');
 await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>/^\s*2\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));await page.getByRole('button',{name:'Photo details',exact:true}).click();await page.getByRole('region',{name:'Photo information'}).waitFor();assert.equal(await page.locator('.pv-slide:not([inert])>img').count(),1);const panel=await page.locator('.pv-info-panel').boundingBox();assert.ok(Math.abs(panel.x+panel.width/2-720)<5);await page.getByRole('button',{name:'Close information'}).click();await page.locator('.pv-top button').first().evaluate(el=>el.blur());await page.waitForFunction(()=>document.querySelector('.pv-top')?.classList.contains('is-hidden'));await page.locator('.pv-picture').click({position:{x:20,y:20}});await page.waitForFunction(()=>!document.querySelector('.pv-top')?.classList.contains('is-hidden'));assert.equal(await page.getByRole('button',{name:'Zoom in',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Next photo',exact:true}).count(),0);const stage=await page.locator('.pv-picture').boundingBox(),touch=await context.newCDPSession(page),cx=stage.x+stage.width/2,cy=stage.y+stage.height/2;
 await page.evaluate(()=>{window.pvEvents=[];const el=document.querySelector('.pv-picture');for(const name of ['pointerdown','pointermove','pointercancel','pointerup'])el.addEventListener(name,e=>window.pvEvents.push([name,e.pointerId,e.clientX,e.clientY,e.target.className]));});
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-30,y:cy},{x:cx+30,y:cy}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-100,y:cy},{x:cx+100,y:cy}]});try {await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert])>img')).transform).a>1.5,{},{timeout:5000});}catch(e){await page.screenshot({path:'work/qa-gallery-v3/gesture-failure.png'});console.log('GESTURE DEBUG',await page.evaluate(()=>({events:window.pvEvents,stage:document.querySelector('.pv-picture')?.className,transform:getComputedStyle(document.querySelector('.pv-slide:not([inert])>img')).transform,touch:getComputedStyle(document.querySelector('.pv-picture')).touchAction,down:document.querySelector('.pv-picture').dataset.down,move:document.querySelector('.pv-picture').dataset.move,all:[...document.querySelectorAll('.pv-slide img')].map(el=>({inert:el.parentElement.inert,transform:el.style.transform,src:el.getAttribute('src')}))})));throw e;}await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-100,y:cy},{x:cx+100,y:cy}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-25,y:cy},{x:cx+25,y:cy}]});await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert])>img')).transform).a===1);await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();await page.keyboard.press('Escape');
 // Text extraction and subject cutouts never upload or edit the camera source.
 await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.pv-slide:not([inert]) > img')?.naturalWidth>0);
 await page.locator('.pv-picture').dblclick();await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert]) > img')).transform).a>2.4);
 await page.evaluate(()=>{window.zoomEvents=[];const stage=document.querySelector('.pv-picture');for(const name of ['pointerdown','pointermove','pointerup','dblclick'])stage.addEventListener(name,event=>window.zoomEvents.push({name,x:event.clientX,y:event.clientY,transform:document.querySelector('.pv-slide:not([inert]) > img').style.transform}));});
 const zoomBox=await page.locator('.pv-picture').boundingBox(),zx=zoomBox.x+zoomBox.width/2,zy=zoomBox.y+zoomBox.height/2;
 await page.mouse.move(zx,zy);await page.mouse.down();await page.mouse.move(zx,zy+120,{steps:6});await page.mouse.up();await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert]) > img')).transform).m42>60);
 const quick=await context.newCDPSession(page);await quick.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:zx,y:zy}]});await quick.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await quick.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:zx,y:zy}]});for(let i=1;i<=6;i++)await quick.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:zx,y:zy+i*50}]});await quick.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await quick.detach();
 await page.waitForFunction(()=>{const m=new DOMMatrix(getComputedStyle(document.querySelector('.pv-slide:not([inert]) > img')).transform);return m.a===1&&m.m41===0&&m.m42===0});if(await page.locator('.pv-bottom').evaluate(el=>el.classList.contains('is-hidden')))await page.locator('.pv-picture').click();

 await page.getByRole('button',{name:'More photo actions',exact:true}).click();
 await page.getByRole('button',{name:'Extract text or create sticker',exact:true}).click();
 let extraction=page.getByRole('dialog',{name:'Text and stickers'});await extraction.getByRole('textbox',{name:'Recognised text'}).waitFor();await page.waitForFunction(()=>document.querySelector('.gextract textarea')?.value==='Mountain morning');
 await extraction.getByRole('button',{name:'Sticker',exact:true}).click();await extraction.getByRole('button',{name:'Lift subject',exact:true}).click();const extractBox=await extraction.boundingBox();assert.ok(Math.abs(extractBox.x+extractBox.width/2-720)<5,'Extraction is centred');await extraction.getByRole('button',{name:'Save PNG',exact:true}).click();assert.equal(await page.evaluate(()=>window.calls.savedSticker),true);await page.screenshot({path:'work/qa-gallery-v3/extraction-220.png'});
 await extraction.getByRole('button',{name:'Close extraction'}).click();
 // Holding empty text space lifts the pointed subject; a failed worker stays in the dialog.
 async function holdPhoto(x,y){const p=await page.locator('.pv-slide:not([inert]) > img').evaluate((img,{x,y})=>{const r=img.getBoundingClientRect(),fit=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight),w=img.naturalWidth*fit,h=img.naturalHeight*fit;return {x:r.left+(r.width-w)/2+w*x,y:r.top+(r.height-h)/2+h*y};},{x,y});await page.mouse.move(p.x,p.y);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.up();}
 await holdPhoto(.5,.65);extraction=page.getByRole('dialog',{name:'Text and stickers'});await extraction.getByRole('button',{name:'Save PNG',exact:true}).waitFor();assert.ok(Math.abs((await page.evaluate(()=>window.calls.extractedAt)).y-.65)<.03);await extraction.getByRole('button',{name:'Close extraction'}).click();
 await page.evaluate(()=>{window.calls.extractedAt=null;});await holdPhoto(.2,.2);extraction=page.getByRole('dialog',{name:'Text and stickers'});await extraction.getByRole('textbox',{name:'Recognised text'}).waitFor();await page.waitForFunction(()=>document.querySelector('.gextract textarea')?.value==='Mountain morning');assert.equal(await page.evaluate(()=>window.calls.extractedAt),null);await extraction.getByRole('button',{name:'Close extraction'}).click();
 await page.evaluate(()=>{window.failSubject=true;});await holdPhoto(.5,.65);extraction=page.getByRole('dialog',{name:'Text and stickers'});await extraction.getByRole('alert').waitFor();assert.equal(await page.getByRole('dialog',{name:'Photo viewer'}).count(),1);await page.setViewportSize({width:390,height:844});const mobileExtract=await extraction.boundingBox();assert.ok(Math.abs(mobileExtract.x+mobileExtract.width/2-195)<3);assert.ok(mobileExtract.y>=0&&mobileExtract.y+mobileExtract.height<=844);await page.screenshot({path:'work/qa-gallery-v3/extraction-mobile-223.png'});await extraction.getByRole('button',{name:'Close extraction'}).click();await page.evaluate(()=>{window.failSubject=false;});await page.setViewportSize({width:1440,height:1000});

 await page.getByRole('button',{name:'More photo actions',exact:true}).click();await page.getByRole('button',{name:'Teach Atlas about this photo'}).click();const teaching=page.getByRole('dialog',{name:'Teach Atlas'});await teaching.getByRole('textbox',{name:'Photo search labels'}).fill('Tungnath temple');await teaching.getByRole('button',{name:'Save description'}).click();await teaching.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.calls.correction.label),'Tungnath temple');
 await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});
 // Real pointer swipes work from a playing video, and controls are anchored to the bottom.
 await page.getByRole('button',{name:'Open Frame 005.mp4',exact:true}).click();
 await page.locator('.pv-video video').waitFor();
 const controlBox=await page.locator('.pv-video-controls').boundingBox(),videoStage=await page.locator('.pv-picture').boundingBox();
 assert.ok(controlBox.y>videoStage.y+videoStage.height*.7,'Video controls belong at the bottom');
 await page.mouse.move(videoStage.width*.7,videoStage.height*.5);await page.mouse.down();await page.mouse.move(videoStage.width*.3,videoStage.height*.5,{steps:8});
 assert.ok(await page.locator('.pv-slide').first().evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41 < -50));
 await page.mouse.up();await page.waitForFunction(()=>/^\s*6\s*\//.test(document.querySelector('.pv-top span')?.textContent||''));
 // Downward dismissal follows the pointer, hides chrome and reveals the grid.
 await page.waitForFunction(()=>!document.querySelector('.pv-picture')?.classList.contains('is-settling'));
 const dismissStage=await page.locator('.pv-picture').boundingBox();
 await page.mouse.move(dismissStage.x+dismissStage.width*.5,dismissStage.y+dismissStage.height*.5);await page.mouse.down();await page.mouse.move(dismissStage.x+dismissStage.width*.5,dismissStage.y+dismissStage.height*.5+180,{steps:10});
 await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.pv-picture')).transform).a<.95);
 assert.ok(await viewer.locator('.pv-top').evaluate(el=>el.inert),'Controls hide during dismissal');
 assert.ok(await viewer.evaluate(el=>Number(el.style.getPropertyValue('--pv-shade'))<.5),'Backdrop becomes transparent');
 await page.screenshot({path:'work/qa-gallery-v3/dismiss-drag.png'});await page.mouse.up();
 await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});
 assert.ok(await page.locator('.pg-grid').isVisible());
 async function startSelecting(){const select=page.getByRole('button',{name:'Select',exact:true});if(await select.count())await select.click();}
 async function selectTwo(){await startSelecting();await page.getByRole('button',{name:'Select Frame 001.jpg',exact:true}).click();await page.getByRole('button',{name:'Select Frame 002.jpg',exact:true}).click();}
 async function tripSteps(){const dialog=page.getByRole('dialog',{name:'Add to my atlas'});await dialog.getByRole('button',{name:'Add to a trip',exact:false}).click();await dialog.getByRole('button',{name:'The Himalayan journal',exact:true}).click();await dialog.getByRole('button',{name:'Choose a place',exact:true}).click();await dialog.getByRole('button',{name:'The lake',exact:true}).click();await dialog.getByRole('button',{name:'Review selection',exact:true}).click();return dialog;}
 await page.getByRole('button',{name:'Select',exact:true}).click();await page.getByRole('button',{name:'Select Frame 001.jpg',exact:true}).click();assert.equal(await page.getByRole('dialog').count(),0);await page.getByRole('button',{name:'Done',exact:true}).click();
 await selectTwo();await openSelectionAction('Add or back up');let assign=await tripSteps();await page.screenshot({path:'work/qa-gallery-v3/assign-review-desktop.png'});await assign.getByRole('button',{name:'Add to trip',exact:true}).click();await page.getByText(/Selections saved under this trip/).waitFor();assert.equal(await page.evaluate(()=>window.calls.public.length),0);assert.equal((await page.evaluate(()=>window.trips()))[0].websitePlaces[0].files.length,2);
 await page.getByRole('button',{name:'Dismiss notification'}).click();await selectTwo();await openSelectionAction('Add or back up');assign=await tripSteps();await assign.getByRole('button',{name:'Upload a public copy',exact:false}).click();assert.equal(await assign.getByRole('button',{name:'Upload & add to trip',exact:true}).isDisabled(),true);await assign.getByRole('checkbox').check();await assign.getByRole('button',{name:'Upload & add to trip',exact:true}).click();await page.getByText(/Originals queued on Android/).waitFor();assert.equal(await page.evaluate(()=>window.calls.public.length),1);
 await page.getByRole('button',{name:'Dismiss notification'}).click();await startSelecting();await page.getByRole('button',{name:'Select Frame 003.jpg',exact:true}).click();await openSelectionAction('Add or back up');await page.getByRole('dialog').getByRole('button',{name:'Back up privately',exact:false}).click();await page.getByRole('dialog').getByRole('button',{name:'Back up originals',exact:true}).click();await page.getByText(/Encrypted private uploads queued/).waitFor();assert.equal(await page.evaluate(()=>window.calls.private[0].slot),'private');await page.getByRole('button',{name:'Dismiss notification'}).click();
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.getByRole('button',{name:'Open album Camera',exact:true}).click();await page.locator('.pg-tile').first().waitFor();assert.equal(await page.locator('.gw-heading h1').innerText(),'Camera');await showGalleryControls();await page.getByRole('button',{name:'Back to collections',exact:true}).click();await page.getByRole('button',{name:'Open album Archive',exact:true}).locator('img').waitFor();await page.screenshot({path:'work/qa-gallery-v3/organize-desktop.png'});
 await page.locator('.gc-trips').getByRole('button',{name:/The Himalayan journal/}).click();await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===2);
 await page.evaluate(()=>{for(const j of window.jobs){j.status='complete';j.verified=true;j.uploadedBytes=j.totalBytes;j.publicUrl=location.origin+'/'+j.key;}});
 await page.getByRole('button',{name:'Open this trip’s website & cover controls'}).click();await page.getByRole('button',{name:'Publish / update website',exact:true}).click();const publish=page.getByRole('dialog',{name:'Publish this journey'});await publish.getByRole('checkbox').check();await publish.getByRole('button',{name:'Publish to website',exact:true}).click();await publish.getByRole('link',{name:'View my trip'}).waitFor();await publish.getByRole('button',{name:'Close Publish this journey'}).click();assert.equal((await page.evaluate(()=>window.trips()))[0].websitePublishedMediaIds.length,2);
 await showGalleryControls();await page.getByRole('button',{name:'Backup and cloud',exact:true}).click();await page.getByText('A second home for your photos.',{exact:true}).waitFor();assert.equal(await page.getByRole('link',{name:/Private cloud library/}).getAttribute('href'),'/secret/gallery/library#library');await page.screenshot({path:'work/qa-gallery-v3/backup-desktop.png'});
 await page.getByRole('button',{name:'Public cloud files',exact:false}).click();await page.locator('.pg-tile').waitFor();assert.equal(await page.getByRole('button',{name:'Gallery filters',exact:true}).count(),0);await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();await page.getByRole('button',{name:'View options',exact:true}).click();await page.getByRole('combobox',{name:'Cloud bucket'}).selectOption('private');await page.getByRole('button',{name:'Show photos',exact:true}).click();await page.locator('.pg-open').first().click();await viewer.locator('.pv-slide:not([inert])>img').waitFor();assert.equal(await viewer.locator('.pv-slide:not([inert])>img').getAttribute('src'),'/full/private.webp');await page.keyboard.press('Escape');await page.waitForFunction(()=>window.calls.releases.length===1);assert.equal(await page.evaluate(()=>window.calls.releases.length),1);
 await page.setViewportSize({width:390,height:844});await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();await page.locator('.pg-tile').nth(39).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok((await page.locator('.pg-grid').boundingBox()).y<250);await page.waitForFunction(()=>[...document.querySelectorAll('.pg-tile')].filter(n=>{const r=n.getBoundingClientRect();return r.top<innerHeight-80&&r.bottom>100}).every(n=>{const img=n.querySelector('img');return img&&img.complete&&img.naturalWidth>0}));await page.screenshot({path:'work/qa-gallery-v3/photos-mobile.png'});
 await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();await page.getByRole('searchbox',{name:'Search gallery'}).fill('Frame 005');await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===1);await page.locator('.pg-open').click();await page.waitForFunction(()=>document.querySelector('.pv-video video')?.readyState>=2);assert.equal(await viewer.locator('video').evaluate(v=>v.controls),false);await page.getByRole('button',{name:'Pause video',exact:true}).click();assert.equal(await viewer.locator('video').evaluate(v=>v.paused),true);await page.getByRole('button',{name:'Play video',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.pv-video video').paused);await page.keyboard.press('Escape');await page.getByRole('button',{name:'Close search'}).click();await page.locator('.pg-tile').nth(39).waitFor();
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.screenshot({path:'work/qa-gallery-v3/organize-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await showGalleryControls();await page.getByRole('button',{name:'Backup and cloud',exact:true}).click();await page.screenshot({path:'work/qa-gallery-v3/backup-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(()=>{window.jobs.forEach(j=>{j.status='queued';j.verified=false});});await page.getByRole('button',{name:'Transfers',exact:false}).click();page.once('dialog',d=>d.accept());await page.getByRole('dialog').getByRole('button',{name:'Cancel transfer'}).first().click();await page.waitForFunction(()=>window.jobs.some(j=>j.status==='cancelled'));await page.keyboard.press('Escape');
 async function openMore(){if(await page.locator('.pv-bottom').evaluate(el=>el.classList.contains('is-hidden')))await page.locator('.pv-picture').click({position:{x:20,y:20}});await page.getByRole('button',{name:'More photo actions'}).click();}
 // Original-only viewer gestures and native actions on a mobile viewport.
 await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();await page.locator('.pg-open').first().click();
 let picture=page.locator('.pv-picture');await picture.waitFor({state:'visible'});let r=await picture.boundingBox();const x=r.x+r.width/2,y=r.y+r.height*.55;
 const touchNew=await context.newCDPSession(page);
 const gesture=async(dx,dy)=>{await page.locator('.pv-picture').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.pv-picture')?.classList.contains('is-settling'));await touchNew.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let step=1;step<=6;step++)await touchNew.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*step/6,y:y+dy*step/6}]});await touchNew.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
 await gesture(0,-140);await page.waitForFunction(()=>window.calls.sharedTarget==='whatsapp');assert.equal(await page.getByRole('region',{name:'Photo actions'}).count(),0);
 await openMore();await page.getByRole('region',{name:'Photo actions'}).waitFor();await page.getByRole('button',{name:'Share original file',exact:true}).click();await page.waitForFunction(()=>window.calls.shared?.length===1);assert.equal(await page.locator('.pv-bottom').getByRole('button',{name:'Photo details',exact:true}).count(),1);
 await page.screenshot({path:'work/qa-gallery-v3/original-viewer-mobile.png'});await gesture(0,170);await page.getByRole('dialog',{name:'Photo viewer'}).waitFor({state:'detached'});
 // New settings and privacy tools use actual dialogs and controls, with explicit native fixture seams.
 await showGalleryControls();await page.getByRole('button',{name:'Gallery settings',exact:true}).click();let settings=page.getByRole('dialog',{name:'Gallery settings'});await settings.getByLabel('Preview quality preset').selectOption('high');await page.waitForFunction(()=>window.galleryCache?.previewQuality===98&&window.galleryCache?.previewMaxEdge===2560);await settings.getByLabel('Photo cache limit').selectOption('32');await page.waitForFunction(()=>window.galleryCache?.limitMiB===32);await settings.getByRole('button',{name:'Clear thumbnails & video frames'}).click();await page.waitForFunction(()=>window.galleryCache?.files===0);await settings.getByRole('button',{name:'Close dialog',exact:true}).click();
 await page.getByRole('button',{name:'Open Frame 001.jpg',exact:true}).click();await openMore();let morePanel=page.getByRole('region',{name:'Photo actions'});assert.equal(await morePanel.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');await morePanel.getByRole('button',{name:'Edit photo',exact:true}).click();let editor=page.getByRole('dialog',{name:'Edit a copy'});await editor.getByRole('img',{name:'Editing preview'}).waitFor();await editor.getByRole('button',{name:'Rotate right'}).click();await editor.getByRole('combobox',{name:'Crop proportions',exact:true}).selectOption('1');await editor.getByRole('button',{name:'Save edited copy'}).click();await editor.waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.calls.photoEdit)).recipe.aspect,1);assert.equal((await page.evaluate(()=>window.calls.photoEdit)).recipe.angle,90);
 await openMore();morePanel=page.getByRole('region',{name:'Photo actions'});await morePanel.getByRole('checkbox',{name:/Remove location tags/}).check();await morePanel.getByRole('button',{name:'Share location-free copy'}).click();await page.waitForFunction(()=>window.calls.sanitized?.id===window.media[0].id);await openMore();await page.getByRole('button',{name:'Play motion photo',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.pv-video video')?.readyState>=2);await openMore();await page.getByRole('button',{name:'Back to still photo'}).click();await page.getByRole('button',{name:'Back to photos',exact:true}).click();
 await page.getByRole('button',{name:'Open Frame 005.mp4',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.pv-video video')?.readyState>=2);await openMore();await page.getByRole('button',{name:'Browse video frames',exact:true}).click();await page.getByRole('region',{name:'Video frames'}).getByRole('button',{name:'Seek to frame 5'}).click();await page.waitForFunction(()=>document.querySelector('.pv-video video')?.currentTime>=2);await page.keyboard.press('Escape');await openMore();await page.getByRole('button',{name:'Use current frame as video cover',exact:true}).click();await page.waitForFunction(()=>window.calls.videoState?.cover===true);await page.getByRole('button',{name:'Back to photos',exact:true}).click();
 // Create an album from selection, then open it through Collections; no upload or move occurs.
 await startSelecting();await page.getByRole('button',{name:'Select Frame 001.jpg',exact:true}).click();await page.getByRole('button',{name:'Select Frame 002.jpg',exact:true}).click();await page.getByRole('complementary',{name:'Selected media actions'}).getByRole('button',{name:'Add to album',exact:true}).click();let albumDialog=page.getByRole('dialog',{name:'Add to album'});await albumDialog.getByRole('textbox',{name:'Album name'}).fill('Friends on the road');await albumDialog.getByRole('button',{name:'Create album & add selection',exact:true}).click();await albumDialog.waitFor({state:'detached'});await page.getByRole('button',{name:'Dismiss notification'}).click();await page.getByRole('button',{name:'Done',exact:true}).click();
 await showGalleryControls();await page.getByRole('button',{name:'Organize collections',exact:true}).click();await page.locator('.gsmart-shortcuts').getByRole('button',{name:/My albums/}).click();await page.getByRole('button',{name:'Open Friends on the road',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.pg-tile').length===2);assert.equal(await page.evaluate(()=>window.calls.curated.kind),'albums');
 await startSelecting();
 await page.getByRole('button',{name:'Select Frame 002.jpg',exact:true}).click();
 await openSelectionAction('Use as cover');
 await page.waitForFunction(()=>window.calls.albumEdit.action==='cover' && window.calls.albumEdit.cover===window.media[1].id);
 await page.getByRole('button',{name:'Done',exact:true}).click();

 await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();const previousFiles=(await page.evaluate(()=>window.trips()))[0].websitePlaces[0].files.length;await page.locator('.pg-open').first().click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();await page.waitForFunction(()=>window.calls.trash?.trashed===true);assert.equal((await page.evaluate(()=>window.trips()))[0].websitePlaces[0].files.length,previousFiles);await showGalleryControls();await page.getByRole('button',{name:'On my phone',exact:true}).click();await page.evaluate(()=>{window.media=Array.from({length:2000},(_,i)=>({...window.media[i%95],id:'image:external:'+(i+1),name:'Large library '+i+'.jpg',kind:'photo',mimeType:'image/jpeg',modifiedAt:2000+i,uri:'/full/'+i+'.webp'}));});assert.equal(await page.getByRole('button',{name:'Gallery filters',exact:true}).count(),0);await showGalleryControls();await page.getByRole('button',{name:'Search photos',exact:true}).click();await page.getByRole('button',{name:'View options',exact:true}).click();await page.getByRole('button',{name:'Refresh gallery',exact:true}).click();await page.getByRole('button',{name:'Show photos',exact:true}).click();for(let i=0;i<7;i++){const before=Number(await page.locator('.pg-grid').getAttribute('data-loaded'));if(before>=200)break;await page.locator('.pg-more').scrollIntoViewIfNeeded();await page.waitForFunction(previous=>Number(document.querySelector('.pg-grid')?.dataset.loaded||0)>previous,before);}const loaded=Number(await page.locator('.pg-grid').getAttribute('data-loaded'));assert.ok(loaded>=200);assert.ok(await page.locator('.pg-tile').count()<100);
 assert.deepEqual(errors,[]);
 console.log('PASS: three task workspaces; no old dashboard chrome; photo-first viewport; album/trip navigation; select mode; guided local/public/private workflows; explicit upload consent; website publication; private preview cleanup; search/video controls; mobile layouts; cancellation; bounded 2,000-item library. Similar-photo picks, original inspection, explicit face-analysis consent, confirmed names, face correction/forgetting, metadata albums and memory hide/restore. Smart search settings, explicit model consent, album scope, pause/resume, ranked search integration and safe removal. Native fixtures only; no cloud or device claims.');
}
}catch(error){const p=browser?.contexts()[0]?.pages()[0];if(p){await p.screenshot({path:'work/qa-gallery-v3/failure-220.png',fullPage:true});console.log('ZOOM',await p.evaluate(()=>({events:window.zoomEvents,counter:document.querySelector('.pv-top span')?.textContent,computed:getComputedStyle(document.querySelector('.pv-slide:not([inert]) > img')||document.body).transform,style:document.querySelector('.pv-slide:not([inert]) > img')?.style.transform,box:document.querySelector('.pv-picture')?.getBoundingClientRect().toJSON()})));}throw error;}finally{releaseOriginals();if(browser)await browser.close();await new Promise(r=>server.close(r));}
