// Source fixture only. The suggestion/search HTTP responses are synthetic, not live YouTube.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const result=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import Video from './src/components/video/AtlasVideoWeb';createRoot(document.getElementById('root')).render(<Video standalone/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,outdir:'/virtual',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'link-fixture',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`import React from 'react';export default function Link(props){return React.createElement('a',props);}`,loader:'js',resolveDir:process.cwd()}));}}]});
const js=result.outputFiles.find(f=>f.path.endsWith('.js')).text,css=result.outputFiles.find(f=>f.path.endsWith('.css')).text;
const completions=[],searches=[];
const server=createServer(async(req,res)=>{
 if(req.url==='/api/video/suggestions'||req.url==='/api/video/search'){
  assert.equal(req.method,'POST');let body='';for await(const chunk of req)body+=chunk;
  const {query}=JSON.parse(body);res.setHeader('content-type','application/json');
  if(req.url==='/api/video/search'){
   searches.push(query);
   if(query==='slow search')await new Promise(resolve=>setTimeout(resolve,1400));
   res.end(JSON.stringify({videos:[{id:'dQw4w9WgXcQ',title:'Wildlife in nature',channel:'Wildlife films'}]}));return;
  }
  completions.push(query);
  if(query==='old')await new Promise(resolve=>setTimeout(resolve,900));
  if(query==='offline'||query==='wildlife'){res.statusCode=503;res.end('{}');return;}
  res.end(JSON.stringify({suggestions:query==='nature'?['nature documentary','nature sounds','nature photography','nature rain sounds','nature videos']:[query+' ideas',query+' videos']}));return;
 }
 res.setHeader('content-type','text/html');res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}${css}</style><div id="root"></div><script>${js.replaceAll('</script','<\\/script')}</script>`);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://127.0.0.1:${server.address().port}/video`;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.VIDEO_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:width===390,isMobile:width===390}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await page.goto(url);
  const input=page.getByRole('combobox',{name:'Search videos or paste a YouTube link'});
  const ensureSearch=async()=>{if(await input.count()===0)await page.getByRole('navigation',{name:'Atlas Video navigation'}).getByRole('button',{name:'Search',exact:true}).click();};
  const typeQuery=async(text)=>{await ensureSearch();await input.fill(text);};
  const clear=page.getByRole('button',{name:'Clear search',exact:true});
  const clearSearch=async()=>{await ensureSearch();await clear.click();};
  const base=completions.length;
  await input.focus();await input.pressSequentially('nature',{delay:25});
  await page.getByRole('option',{name:'nature documentary',exact:true}).waitFor();
  assert.deepEqual(completions.slice(base),['nature'],'Rapid typing produces one completion request');
  assert.equal(await input.getAttribute('aria-expanded'),'true');
  await input.press('ArrowDown');
  assert.equal(await page.getByRole('option',{name:'nature documentary',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await input.getAttribute('aria-activedescendant'),await page.getByRole('option',{name:'nature documentary',exact:true}).getAttribute('id'));
  await input.press('Enter');
  await page.getByRole('heading',{name:'nature documentary',exact:true}).waitFor();
  assert.equal(searches.at(-1),'nature documentary');assert.equal(await input.count(),0,'Submitting search collapses the dock');
  const edit=page.getByRole('button',{name:'Edit search'});
  await edit.click();
  await input.fill('wildlife');
  await page.getByRole('option',{name:'Wildlife films',exact:true}).waitFor();
  await page.getByText('From these results',{exact:true}).waitFor();
  await clear.click();
  await page.getByRole('button',{name:'Wildlife in nature'}).waitFor();
  await input.fill('slow search');await input.press('Enter');
  await page.getByRole('button',{name:'Cancel search'}).waitFor();
  await edit.click();await input.fill('nature');
  const match=page.getByRole('option',{name:'nature documentary',exact:true});
  await match.waitFor();
  const header=await page.locator('.video-query-heading .video-search').boundingBox();
  const list=await page.getByRole('listbox').boundingBox();
  assert.ok(list.y>=header.y+header.height && list.y+list.height<=900);
  if(width===390)await match.tap();else await match.click();
  await page.getByRole('heading',{name:'nature documentary',exact:true}).waitFor();
  await clearSearch();await typeQuery('nature');await page.getByRole('option',{name:'nature sounds',exact:true}).waitFor();
  const beforeFill=searches.length;
  const fill=page.getByRole('button',{name:'Fill search with nature sounds',exact:true});
  if(width===390)await fill.tap();else await fill.click();
  assert.equal(await input.inputValue(),'nature sounds');assert.equal(searches.length,beforeFill,'Fill does not execute search');
  assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  await input.press('Escape');await page.waitForTimeout(350);assert.equal(await input.getAttribute('aria-expanded'),'false');
  await typeQuery('nature');await page.getByRole('option',{name:'nature documentary',exact:true}).waitFor();
  await input.press('ArrowDown');await input.press('ArrowRight');assert.equal(await input.inputValue(),'nature documentary');
  assert.equal(searches.length,beforeFill);await input.press('Escape');
  await clearSearch();await typeQuery('nature');await page.getByRole('option',{name:'nature sounds',exact:true}).waitFor();
  const option=page.getByRole('option',{name:'nature sounds',exact:true});
  if(width===390)await option.tap();else await option.click();
  await page.getByRole('heading',{name:'nature sounds',exact:true}).waitFor();assert.equal(searches.at(-1),'nature sounds');
  await clearSearch();
  const oldRequest=page.waitForRequest(request=>request.url().endsWith('/api/video/suggestions')&&request.postDataJSON().query==='old');
  await typeQuery('old');await oldRequest;await typeQuery('new');await page.getByRole('option',{name:'new ideas',exact:true}).waitFor();
  await page.waitForTimeout(1000);assert.equal(await page.getByRole('option',{name:'old ideas',exact:true}).count(),0,'Stale completion cannot replace a new prefix');
  await clearSearch();
  const beforeComposition=completions.length;
  await input.dispatchEvent('compositionstart');await typeQuery('compose');await page.waitForTimeout(350);
  assert.equal(completions.length,beforeComposition,'IME composition does not send fragments');
  await input.dispatchEvent('compositionend');await page.getByRole('option',{name:'compose ideas',exact:true}).waitFor();
  await page.getByRole('button',{name:'Browse videos',exact:true}).click();assert.equal(await input.getAttribute('aria-expanded'),'false');
  await typeQuery('offline');await page.waitForResponse(response=>response.url().endsWith('/api/video/suggestions')&&response.status()===503);
  assert.equal(await page.getByRole('listbox').count(),0);await input.press('Enter');
  await page.getByRole('heading',{name:'offline',exact:true}).waitFor();assert.equal(searches.at(-1),'offline','Ordinary search works when suggestions fail');
  await page.getByRole('button',{name:'Browse videos',exact:true}).click();const beforeURL=completions.length;await typeQuery('https://youtu.be/dQw4w9WgXcQ');await page.waitForTimeout(350);
  assert.equal(completions.length,beforeURL,'A pasted link is never sent for completion');
  await clearSearch();await typeQuery('nature');await page.getByRole('option',{name:'nature sounds',exact:true}).waitFor();
  const popup=await page.locator('.video-completion-panel').boundingBox(),form=await page.locator('.video-search').boundingBox();
  assert.ok(popup.y>=0&&popup.y+popup.height<form.y,'Completion panel is above the search field and inside viewport');
  await page.evaluate(()=>{Object.defineProperty(visualViewport,'height',{value:220,configurable:true});visualViewport.dispatchEvent(new Event('resize'));});
  const keyboardPopup=await page.locator('.video-completion-panel').boundingBox();
  assert.ok(keyboardPopup.y>=0,'Suggestion panel stays on-screen above a simulated tall keyboard');
  await input.press('ArrowUp');await page.waitForFunction(()=>document.querySelector('.video-completion-scroll').scrollTop>0);
  assert.equal(await page.getByRole('option',{name:'nature videos',exact:true}).getAttribute('aria-selected'),'true');
  await page.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'));});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await mkdir('work/qa-video-web',{recursive:true});await page.screenshot({path:`work/qa-video-web/autocomplete-${width}.png`,fullPage:true});
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[],'Autocomplete does not persist text or history');
  await page.reload();assert.equal(await input.inputValue(),'');assert.equal(await page.getByRole('listbox').count(),0);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS: debounced completion, mouse/touch selection, fill-only arrows, keyboard navigation/ARIA, Escape/outside dismissal, IME deferral, stale responses, provider failure fallback, URL suppression and no persisted history at 390/1280px.');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
