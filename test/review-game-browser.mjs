// Actual Chrome/WebGPU integration review. Run after the final production build:
//   npm run build
//   node test/review-game-browser.mjs
//   node test/review-game-browser.mjs --boot-only  # final asset/source refresh
//   node test/review-game-browser.mjs --profile-startup  # fresh profile through fast landing
//   node test/review-game-browser.mjs --boot-only --reset-check  # isolated confirmed reset
// A dedicated localhost preview and fresh temporary Chrome profile are used.
// Only isolated arrivalPreview / firstWatchPreview save namespaces are opened.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPNG } from '../tools/shots/png.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const profileStartup=process.argv.includes('--profile-startup');
const quick=profileStartup||process.argv.includes('--boot-only'),resetCheck=process.argv.includes('--reset-check');
assert.ok(!resetCheck||quick,'--reset-check is a bounded extension of --boot-only.');
const mode=profileStartup?'startup':resetCheck?'boot-reset':quick?'boot-only':'full-flow';
const output=join(root,'artifacts','story-review','browser',...(quick?[profileStartup?'startup':resetCheck?'quick-reset':'quick-boot']:[]));await mkdir(output,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const freePort=()=>new Promise((resolve,reject)=>{const server=createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p))})});
const requiredModels=['GateWorkModel','KeeperHandPosesModel','DomesticCraftModel','StormWorkModel'];
const sourcePaths=['test/review-game-browser.mjs','src/story/StoryUI.js','src/story/ArrivalConversation.js','src/story/BoatArrival.js','src/App.js','src/post/AirHaze.js','src/story/Story.js','src/story/NextWatchCutscenes.js','src/world/flannan/ChimneySmoke.js','src/player/KeeperHands.js','tools/build/packed-models.mjs','src/world/flannan/GateWorkModel.js','src/world/flannan/KeeperHandPosesModel.js','src/world/flannan/DomesticCraftModel.js','src/world/flannan/StormWorkModel.js'];
const hashes={};for(const path of sourcePaths){try{hashes[path]=createHash('sha256').update(await readFile(join(root,path))).digest('hex')}catch{}}
const builtNames=await readdir(join(root,'dist','assets'));const builtModels={};for(const name of requiredModels){const file=builtNames.find(n=>n.startsWith(name+'-')&&n.endsWith('.bin'));assert.ok(file,`Final build includes ${name}.bin`);const bytes=await readFile(join(root,'dist','assets',file));builtModels[name]={file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}}
let chromePath;for(const path of [process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean)){try{await access(path);chromePath=path;break}catch{}}
assert.ok(chromePath,'Chrome or Edge is required for actual WebGPU integration review.');
const serverPort=await freePort(),debugPort=await freePort(),base=process.env.REVIEW_GAME_BASE||`http://127.0.0.1:${serverPort}`;
let preview,browser,ws,closing=false,captureFailure=async()=>({});const events=[],requests=new Map(),responses=[],failures=[],exceptions=[],consoleErrors=[],warnings=[],checks=[],captures=[];let phase='setup',id=0;const pending=new Map();
const report=()=>({passed:false,mode,phase,scope:'Production Chrome WebGPU, real DOM mouse/keyboard input, noAudio visual review, isolated preview storage; no normal user watch is opened or edited.',checks,captures,sourceHashes:hashes,builtModels,binResponses:responses.filter(r=>/\.bin(?:\?|$)/.test(r.url)),requestFailures:failures,exceptions,consoleErrors,warnings,events});
try{
 if(!process.env.REVIEW_GAME_BASE){preview=spawn(process.execPath,[join(root,'node_modules','vite','bin','vite.js'),'preview','--host','127.0.0.1','--port',String(serverPort),'--strictPort'],{cwd:root,stdio:'ignore',windowsHide:true});let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/')).ok){ready=true;break}}catch{}await pause(100)}assert.ok(ready,'Dedicated production preview starts.');}
 const profile=await mkdtemp(join(tmpdir(),'flannan-game-browser-'));
 browser=spawn(chromePath,['--headless=new','--enable-unsafe-webgpu','--no-first-run','--no-default-browser-check','--force-color-profile=srgb','--window-size=1280,720',`--remote-debugging-port=${debugPort}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
 let target;for(let i=0;i<100;i++){try{target=await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());if(target.webSocketDebuggerUrl)break}catch{}await pause(100)}assert.ok(target?.webSocketDebuggerUrl,'Isolated Chrome session starts.');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
 ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result)}return}const p=m.params;if(closing)return;
  if(m.method==='Runtime.exceptionThrown')exceptions.push({phase,text:p.exceptionDetails.exception?.description||p.exceptionDetails.text,url:p.exceptionDetails.url,line:p.exceptionDetails.lineNumber});
  if(m.method==='Runtime.consoleAPICalled'&&['error','warning','warn'].includes(p.type)){const row={phase,text:p.args.map(a=>String(a.value??a.description??a.type)).join(' ').slice(0,7000)};(p.type==='error'?consoleErrors:warnings).push(row);}
  if(m.method==='Network.requestWillBeSent')requests.set(p.requestId,{url:p.request.url,phase});
  if(m.method==='Network.responseReceived'){const row={requestId:p.requestId,url:p.response.url,status:p.response.status,mime:p.response.mimeType,fromDiskCache:!!p.response.fromDiskCache,phase};responses.push(row);if(p.response.status>=400&&p.response.url.startsWith(base))failures.push({...row,error:'HTTP '+p.response.status});}
  if(m.method==='Network.loadingFinished'){const row=responses.findLast(r=>r.requestId===p.requestId);if(row)row.encodedBytes=p.encodedDataLength;}
  if(m.method==='Network.loadingFailed'&&!p.canceled){const row=requests.get(p.requestId);failures.push({phase,...row,error:p.errorText});}
 });
 const command=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
 const evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.result?.description||r.exceptionDetails.text);return r.result?.value};
 captureFailure=async()=>{const data=await command('Page.captureScreenshot',{format:'png'});await writeFile(join(output,'failure.png'),Buffer.from(data.data,'base64'));return await evaluate(`({url:location.href,loader:document.querySelector('.loader-status')?.textContent,body:document.body.innerText.slice(0,3500),gameErrors:window.__gameReviewErrors||[]})`)};
 const check=(value,label,detail=null)=>{assert.ok(value,label);checks.push({label,detail});console.log('ok',label)};
 const waitFor=async(label,expression,limit=420000)=>{const started=Date.now();let ping=0;while(Date.now()-started<limit){if(exceptions.length||consoleErrors.length)throw new Error(`Runtime error while ${label}: ${exceptions.at(-1)?.text||consoleErrors.at(-1)?.text}`);let value;try{value=await evaluate(expression)}catch(error){if(!/context|destroyed|Cannot find context/i.test(error.message))throw error}if(value)return value;if(Date.now()-ping>20000){ping=Date.now();const stage=await evaluate(`document.querySelector('.loader-status')?.textContent||document.querySelector('.sh-card-title')?.textContent||''`).catch(()=>'?');console.log('waiting',label,Math.round((Date.now()-started)/1000)+'s',stage)}await pause(250)}throw new Error('Timed out: '+label)};
 const click=async(selector,text=null)=>{const point=await evaluate(`(()=>{const nodes=[...document.querySelectorAll(${JSON.stringify(selector)})];const b=nodes.find(n=>!n.disabled&&!n.closest('[hidden]')&&n.getClientRects().length&&(!n.closest('.sh-page')?._paper||n.closest('.sh-page')._paper.visible(n))&&n.getBoundingClientRect().left>=0&&n.getBoundingClientRect().right<=innerWidth${text===null?'':`&&n.textContent.includes(${JSON.stringify(text)})`});if(!b)return null;const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,text:b.textContent}})()`);assert.ok(point,`Visible control: ${text||selector}`);await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});await command('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});await pause(100);return point.text};
 const choosePaper=async label=>{for(let i=0;i<30;i++){const visible=await evaluate(`(()=>{const p=document.querySelector('.sh-page-wrap.is-on .sh-page');return [...p.querySelectorAll('.sh-option')].some(n=>n.textContent.includes(${JSON.stringify(label)})&&p._paper.visible(n))})()`);if(visible){await click('.sh-option',label);return}const more=await evaluate(`!document.querySelector('.sh-page-wrap.is-on .sh-sheet-pager button:last-child').disabled`);assert.ok(more,'Paper option is reachable: '+label);await click('.sh-sheet-pager button','Next sheet')}throw new Error('Too many packet sheets: '+label)};
 const key=async(code,keyValue,hold=100,repeat=false)=>{const vk=code==='Enter'?13:code==='Escape'?27:code.startsWith('Key')?code.charCodeAt(3):0;await command('Input.dispatchKeyEvent',{type:'keyDown',code,key:keyValue,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,autoRepeat:repeat});await pause(hold);await command('Input.dispatchKeyEvent',{type:'keyUp',code,key:keyValue,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});await pause(100)};
 const state=()=>evaluate(`(()=>{const a=window.__app,s=a?.story;return s?{beat:s.beat,h:s.h,saveKey:s.saveKey,paused:s.paused,modal:s.ui.modal,input:a.input.enabled,busy:a.player.busy,position:a.player.position.toArray(),arrivalIndex:s.flags.arrivalConversation?.index??0,arrivalDone:!!s.flags.arrivalConversation?.done,arrivalReady:s.arrival.ready,landed:!!s.flags.landed,goal:s.goal(),frame:a.gpu.frame,normalSave:localStorage.getItem('sevenhunters.night1.v1')}:null})()`);
 const shot=async(name,world=false)=>{await pause(150);const data=await command('Page.captureScreenshot',{format:'png'});const bytes=Buffer.from(data.data,'base64');await writeFile(join(output,name+'.png'),bytes);const png=readPNG(bytes);let sum=0,sq=0,n=0,nonblack=0;for(let y=Math.floor(png.height*.12);y<Math.floor(png.height*.70);y+=3)for(let x=Math.floor(png.width*.61);x<Math.floor(png.width*.94);x+=3){const i=(y*png.width+x)*4,l=(png.rgba[i]+png.rgba[i+1]+png.rgba[i+2])/3;sum+=l;sq+=l*l;n++;if(l>8)nonblack++}const signature={mean:sum/n,std:Math.sqrt(Math.max(0,sq/n-(sum/n)**2)),nonblack:nonblack/n};if(world)check(signature.std>3&&signature.nonblack>.2,'Actual game pixels are rendered: '+name,signature);captures.push({name,state:await state(),signature});};
 const bookGone=async label=>{const t=Date.now();await waitFor(label+' book closes',`__app.book.view.el.hidden`,60000);events.push({phase,bookClosedMs:Date.now()-t});console.log('book closed after',Date.now()-t,'ms')};
 const boot=async(query,label)=>{phase=label;console.log('phase',phase);await command('Page.navigate',{url:base+'/'+query});await command('Page.bringToFront');await waitFor(label+' title ready',`Boolean(window.__app?.story&&window.__ui?.startEl?.classList.contains('is-on')&&document.getElementById('loader')?.style.display==='none')`);const adapter=await evaluate(`(()=>{const a=__app.gpu.adapter,i=a.info||{};return{description:i.description,vendor:i.vendor,architecture:i.architecture,device:i.device,fallback:a.isFallbackAdapter,format:__app.gpu.format}})()`);events.push({phase,adapter});check(!!adapter.format,label+' creates a real WebGPU device',adapter);await waitFor(label+' log book open',`Boolean(__app.book?.view.isOpen&&document.querySelector('.lb .page [data-act]'))`,15000);await pause(2600);await shot(label+'-title');if(await evaluate(`Boolean(document.querySelector('.lb .page [data-act="start"]'))`)){await click('.lb .page [data-act="start"]');await bookGone(label)}};
 await command('Page.enable');await command('Runtime.enable');await command('Network.enable');await command('Log.enable');await command('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
 await command('Page.addScriptToEvaluateOnNewDocument',{source:`window.__gameReviewErrors=[];window.addEventListener('error',e=>{if(e.message)__gameReviewErrors.push(e.message)});window.addEventListener('unhandledrejection',e=>__gameReviewErrors.push(String(e.reason)));`});
 if(profileStartup) await command('Page.addScriptToEvaluateOnNewDocument',{source:`
  window.startupTrace = { stages: [], sourceChars: 0, modules: 0, pendingDraws: {} };
  const trace = window.startupTrace;
  const create = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function(desc) {
    trace.sourceChars += desc.code.length;
    trace.modules++;
    return create.call(this, desc);
  };
  function sample(){
    const a=window.__app, stage=document.querySelector('.loader-status')?.textContent;
    if(stage && trace.stages.at(-1)?.stage!==stage) trace.stages.push({stage,ms:Math.round(performance.now())});
    if(a?.engine?.meshRenderer && !trace.tracking){
      trace.tracking = true;
      const mr = a.engine.meshRenderer, lookup = mr._pipeline;
      mr._pipeline = function(...args){
        const p = lookup.apply(this,args);
        if(!this.precompiling && !p.handle.pipeline){
          const label = (trace.title?'crossing ':'loading ')+p.label;
          trace.pendingDraws[label] = (trace.pendingDraws[label]||0)+1;
        }
        return p;
      };
    }
    if(!trace.title && window.__ui?.startEl?.classList.contains('is-on')){
      trace.title=Math.round(performance.now());
      trace.meshPipelines=a.engine.meshRenderer.stats.pipelines;
      trace.deferred=(a.sceneWarmup?.handles.length||0)+(a.openWater?1:0);
    }
    if(trace.title && a?.story?.beat==='crossing' && !a.story.paused && !a.story.ui.open && a.input.enabled)
      trace.playable ||= Math.round(performance.now());
    if(trace.title && (!a.sceneWarmup || a.sceneWarmup.ready)) trace.prepared ||= Math.round(performance.now());
    if(!trace.playable || !trace.prepared) requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 `});
 await boot('?arrivalPreview&noAudio','fresh-arrival');
 await waitFor('fresh arrival card',`Boolean(document.querySelector('.sh-card.is-on .sh-card-more'))`,15000);await pause(700);await click('.sh-card.is-on .sh-card-more');await waitFor('live crossing',`__app.story.beat==='crossing'&&!__app.story.ui.open&&!__app.story.paused`,15000);await pause(1000);
 let before=await state();check(before.saveKey==='sevenhunters.arrival-preview.v1'&&before.normalSave===null,'Fresh arrival uses only its isolated save namespace');await shot('arrival-live',true);
 if(profileStartup){
  console.log('Opening',await evaluate('startupTrace'));
  for(let i=0;i<40&&!(await state()).arrivalDone;i++){
   await waitFor('remark ready',`(__app.story.flags.arrivalConversation?.elapsed||0)>=.18`,10000);
   await key('Enter','Enter',80);
  }
  if(!(await state()).arrivalReady)await key('Enter','Enter',80);
  check((await state()).arrivalReady,'Fast crossing reaches the landing');
  const step=await evaluate('performance.now()');
  await key('Enter','Enter',80);
  await waitFor('landing readiness',`__app.story.beat==='climb'&&__app.story.flags.landed&&!__app.story.paused&&!__app.story.ui.open`,180000);
  const landingMs=await evaluate(`Math.round(performance.now()-${step})`);
  await waitFor('optional open-water pipeline',`!__app.openWater || (__app.openWater.pipeline && __app.waterMaterial.hullOverride===null)`,120000);
  const timing={...await evaluate(`({...startupTrace,skips:__app.engine.meshRenderer.pipelineSkips})`),landingMs};
  events.push({timing});console.log('Startup profile',JSON.stringify(timing));
  check(timing.playable&&timing.prepared&&(await state()).input,'Crossing renders and preparation finishes before landing');
  check(!Object.keys(timing.pendingDraws).some(label=>/^crossing (water |skinned-Boatman)/.test(label)),'Water and boatman shaders are ready throughout the crossing');
  await shot('fast-landing',true);
 }
 if(resetCheck){
 phase='save-before-confirmed-reset';
 // Use real play to create progress; never seed or mutate localStorage directly.
 await pause(2000);await waitFor('first remark ready to advance',`(__app.story.flags.arrivalConversation?.elapsed||0)>=.18`,10000);await key('Enter','Enter',80);
 const progressed=await state(),oldText=await evaluate(`localStorage.getItem(__app.story.saveKey)`);assert.ok(oldText,'The contextual arrival action writes a save.');const oldSave=JSON.parse(oldText);
 check(progressed.arrivalIndex===1&&oldSave.flags.arrivalConversation.index===1&&oldSave.voyage.elapsed>1,'A real arrival remark is saved before confirmed reset',{state:progressed,saved:oldSave});await shot('reset-progressed-crossing',true);
 await boot('?arrivalPreview&noAudio','reset-saved-arrival');await waitFor('saved watch menu before confirmed reset',`Boolean(document.querySelector('.lb .page [data-act="new"]'))`,15000);
 check(await evaluate(`localStorage.getItem(__app.story.saveKey)`)===oldText,'Reboot presents the existing save without changing it');await shot('reset-saved-menu');
 await click('.lb .page [data-act="new"]');await waitFor('actual replace-save confirmation',`Boolean(document.querySelector('.lb .page [data-act="replace"]'))`,10000);await shot('reset-confirmation');
 check(await evaluate(`localStorage.getItem(__app.story.saveKey)`)===oldText,'The confirmation holds the existing save until Begin again is clicked');
 await click('.lb .page [data-act="replace"]','Begin again');await bookGone('replacement');await waitFor('replacement arrival card',`Boolean(document.querySelector('.sh-card.is-on .sh-card-more'))`,15000);
 check(await evaluate(`localStorage.getItem(__app.story.saveKey)===null&&localStorage.getItem('sevenhunters.night1.v1')===null`),'Confirmed replacement clears only the isolated save before starting again');await pause(700);await click('.sh-card.is-on .sh-card-more');
 await waitFor('fresh crossing after confirmed reset',`__app.story.beat==='crossing'&&!__app.story.ui.open&&!__app.story.paused`,15000);
 const reset=await state(),freshSave=await evaluate(`JSON.parse(localStorage.getItem(__app.story.saveKey)||'null')`),fresh=await evaluate(`(()=>{const s=__app.story;return{flags:s.flags,rows:s.rows,obs:s.obs,elapsed:s.arrival.elapsed,departure:s.arrival.departure,signal:s.signal,tel:s.tel,hasTelescope:s.hasTelescope}})()`);
 check(reset.saveKey==='sevenhunters.arrival-preview.v1'&&reset.beat==='crossing'&&reset.arrivalIndex===0&&!reset.arrivalDone&&!reset.arrivalReady&&!reset.landed&&reset.input&&!reset.paused&&reset.modal===0,'Confirmed reset restores the first crossing remark and usable controls',reset);
 check(fresh.flags.keeperRoutine===true&&fresh.flags.unpacking.stage===0&&fresh.flags.roomArrival.elapsed===0&&!fresh.flags.roomArrival.done&&!fresh.flags.arrivalConversation?.departed&&fresh.rows.length===0&&Object.keys(fresh.obs).length===0&&fresh.departure===null&&!fresh.signal&&fresh.tel===0&&!fresh.hasTelescope,'Confirmed reset restores fresh task flags and apparatus state',fresh);
 check(freshSave?.beat==='crossing'&&freshSave.h===13.5&&freshSave.voyage.elapsed===0&&freshSave.voyage.departure===null&&(freshSave.flags.arrivalConversation?.index??0)===0&&freshSave.rows.length===0&&reset.h>=13.5&&reset.h<13.51&&fresh.elapsed<oldSave.voyage.elapsed,'Confirmed reset rewrites the fresh 13.30 clock and beginning of the approach',{saved:freshSave,liveHour:reset.h,liveElapsed:fresh.elapsed,previousElapsed:oldSave.voyage.elapsed});await shot('reset-fresh-crossing',true);
 await waitFor('reset first remark ready for input',`(__app.story.flags.arrivalConversation?.elapsed||0)>=.18`,10000);await key('Enter','Enter',80);const advanced=await state();
 check(advanced.arrivalIndex===1&&advanced.input&&!advanced.paused&&advanced.modal===0&&await evaluate(`JSON.parse(localStorage.getItem(__app.story.saveKey)).flags.arrivalConversation.index===1`),'A fresh contextual advance works and saves after confirmed reset',advanced);
 check(advanced.normalSave===null&&await evaluate(`localStorage.getItem('sevenhunters.night1.v1')===null`),'Confirmed reset leaves the protected normal-save namespace absent');
 }
 if(!quick){
 await key('KeyQ','q',100);let after=await state();check(after.arrivalIndex===before.arrivalIndex+1&&!after.arrivalReady,'An ordinary key advances one contextual arrival remark');
 await key('KeyB','b',80);await waitFor('coat packet',`__app.story.ui.open&&document.querySelector('.sh-page-title')?.textContent.includes('papers')`,10000);
 const during=await state();await choosePaper('Keeping the evening light');await waitFor('technical document is selected',`document.querySelector('.sh-page-wrap.is-on .sh-page-title')?.textContent==='Keeping the evening light'`,10000);await pause(250);let paper=await evaluate(`(()=>{const p=document.querySelector('.sh-page-wrap.is-on .sh-page');return{sheets:Number(p.dataset.sheets),sheet:Number(p.dataset.sheet),title:p.querySelector('.sh-page-title')?.textContent}})()`);check(paper.sheets>1,'A real technical paper opens as discrete sheets',paper);await shot('technical-paper-first');await click('.sh-sheet-pager button','Next sheet');check(await evaluate(`document.querySelector('.sh-page-wrap.is-on .sh-page').dataset.sheet==='2'`),'Paper page turn advances one sheet');
 await command('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:false});await pause(300);const fit=await evaluate(`(()=>{const p=document.querySelector('.sh-page-wrap.is-on .sh-page'),r=p.getBoundingClientRect();return{fit:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,scrolling:[p,...p.querySelectorAll('*')].filter(n=>/auto|scroll/.test(getComputedStyle(n).overflowX+' '+getComputedStyle(n).overflowY)).map(n=>n.className),sheets:p.dataset.sheets}})()`);check(fit.fit&&fit.scrolling.length===0,'Actual game paper fits short viewport without scrolling',fit);await shot('technical-paper-short-viewport');const held=await state();check(Math.abs(held.h-during.h)<1e-8,'Reading sheets holds the story clock');await click('.sh-sheet-actions button','Put the papers away');await waitFor('paper controls restored',`!__app.story.ui.open&&__app.input.enabled`,10000);check((await state()).arrivalIndex===after.arrivalIndex,'Paper reading preserves the current arrival remark');
 await command('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await pause(250);const saveText=await evaluate(`localStorage.getItem(__app.story.saveKey)`);assert.ok(saveText,'Reading creates a legitimate isolated watch save.');const saved=JSON.parse(saveText);
 await boot('?arrivalPreview&noAudio','saved-arrival');await waitFor('saved watch menu',`Boolean(document.querySelector('.lb .page [data-act="continue"]'))`,15000);await shot('saved-watch-menu');await click('.lb .page [data-act="new"]');await waitFor('restart confirmation',`Boolean(document.querySelector('.lb .page [data-act="replace"]'))`,10000);await shot('restart-confirmation');await click('.lb .page [data-act="keep"]','Keep this watch');await waitFor('restart cancelled',`!document.querySelector('.lb .page [data-act="replace"]')`,10000);check(await evaluate(`localStorage.getItem(__app.story.saveKey)`)===saveText,'Cancelling restart preserves the exact watch save');await click('.lb .page [data-act="continue"]');await bookGone('continue');await waitFor('continued crossing',`__app.story.beat==='crossing'&&!__app.story.ui.open&&!__app.story.paused`,15000);const continued=await state();check(continued.arrivalIndex===saved.flags.arrivalConversation.index&&continued.input,'Continue restores arrival state and controls',continued);
 while(!(await state()).arrivalDone){await waitFor('new remark has appeared',`(__app.story.flags.arrivalConversation?.elapsed||0)>=.18`,10000);const a=await state();await key('Enter','Enter',80);const b=await state();check(b.arrivalIndex===a.arrivalIndex+1,'Each further arrival press advances exactly one remark');}
 await key('Enter','Enter',80);check((await state()).arrivalReady&&(await state()).beat==='crossing','After the exchange, arrival control brings the boat to landing');await shot('arrival-ready-to-land',true);await key('Enter','Enter',80);await waitFor('step ashore and scene readiness',`__app.story.beat==='climb'&&__app.story.flags.landed&&!__app.story.paused&&!__app.story.ui.open`,180000);await pause(2500);const landed=await state();check(landed.input&&landed.landed,'Stepping ashore returns usable controls after shader readiness');await shot('landed-on-east-stage',true);const pos=landed.position;await key('KeyW','w',450);const walked=await state();check(Math.hypot(...walked.position.map((v,i)=>v-pos[i]))>.08,'Actual walking input works after arrival');
 await boot('?firstWatchPreview&noAudio','first-watch');await waitFor('first watch card',`Boolean(document.querySelector('.sh-card.is-on .sh-card-more'))`,15000);await pause(700);await click('.sh-card.is-on .sh-card-more');await waitFor('first watch room checkpoint',`__app.story.beat==='room'&&!__app.story.ui.open&&!__app.story.paused`,15000);const room=await state();check(room.saveKey==='sevenhunters.first-watch-preview.v1'&&room.input&&room.normalSave===null,'First-watch review opens independently with working controls',room);await shot('first-watch-exterior',true);
 await key('KeyE','e',80);await waitFor('room door opens',`__app.story.doors.house[0].target>.5`,10000);await pause(700);await command('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w',windowsVirtualKeyCode:87,nativeVirtualKeyCode:87});try{await waitFor('walk into keepers room',`__app.story.beat==='letter'`,10000)}finally{await command('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w',windowsVirtualKeyCode:87,nativeVirtualKeyCode:87})}check((await state()).input,'Door interaction and walking reach the room without stuck controls');await shot('first-watch-inside-room',true);
 }
 for(const name of requiredModels){const built=builtModels[name];const loaded=responses.filter(r=>r.url.includes('/'+built.file)&&r.status===200);check(loaded.length>0&&loaded.some(r=>(r.encodedBytes||0)>0),name+' packed binary is successfully fetched by the actual browser',{file:built.file,requests:loaded.length});}
 const pageErrors=await evaluate('window.__gameReviewErrors');check(pageErrors.length===0&&exceptions.length===0&&consoleErrors.length===0,'No TLA, runtime, console or WebGPU errors during browser flows');
 check(failures.filter(r=>r.url?.startsWith(base)&&!r.url.endsWith('/favicon.ico')).length===0,'All game assets load successfully');
 phase='complete';await writeFile(join(output,'verification.json'),JSON.stringify({...report(),passed:true,normalSaveUntouched:await evaluate(`localStorage.getItem('sevenhunters.night1.v1')===null`)},null,2));console.log(`PASS ${resetCheck?'actual Chrome/WebGPU fresh boot, confirmed isolated reset and four packed asset fetches':quick?'actual Chrome/WebGPU fresh boot and four packed asset fetches':'actual Chrome/WebGPU startup, packed assets, fresh/continue/reset-cancel, arrival, paper sheets and first-watch room'}. Evidence: ${output}`);
}catch(error){const context=await captureFailure().catch(()=>({}));await writeFile(join(output,'failure.json'),JSON.stringify({...report(),context,error:error.stack||String(error)},null,2));console.error(error);process.exitCode=1;
}finally{closing=true;ws?.close();browser?.kill();preview?.kill();}
