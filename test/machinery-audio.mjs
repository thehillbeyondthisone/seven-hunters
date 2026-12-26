// Real decoded recordings through the production Web Audio/HRTF graph.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:net';
const root=resolve('.'),out=join(root,'artifacts/machinery-audio');await mkdir(out,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const port=()=>new Promise(r=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p))})});
const http=await port(),debug=await port(),base=`http://127.0.0.1:${http}`;
let chrome;for(const p of [process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean)){try{await access(p);chrome=p;break}catch{}}assert(chrome);
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(http),'--strictPort'],{cwd:root,stdio:'ignore',windowsHide:true});
let browser,ws;const errors=[];
try{
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break}catch{}await pause(100)}
 const profile=await mkdtemp(join(tmpdir(),'flannan-machinery-'));
 browser=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check',`--remote-debugging-port=${debug}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
 let target;for(let i=0;i<100;i++){try{target=await fetch(`http://127.0.0.1:${debug}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());if(target.webSocketDebuggerUrl)break}catch{}await pause(100)}
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const waiting=new Map();
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=waiting.get(m.id);waiting.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;waiting.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 await call('Runtime.enable');await call('Page.navigate',{url:base+'/test/machinery-audio.html'});
 for(let i=0;i<100;i++){if(await evaluate('window.audioReady===true'))break;await pause(100)}
 const results={};for(const[name,options]of Object.entries({near:{},far:{offset:[0,0,12]},left:{offset:[1,0,0]},right:{offset:[-1,0,0]},turned:{offset:[1,0,0],forward:[0,0,1]},stopped:{speed:0},winding:{speed:0,wind:true},muted:{wind:true,mute:true},slow:{speed:.15}}))results[name]=await evaluate(`renderMachinery(${JSON.stringify(options)})`);
 const {TOWER:T}=await import('../src/world/flannan/Station.js');
 const p={x:Math.cos(T.galleryDoor)*3.1,y:T.deck+1.62,z:Math.sin(T.galleryDoor)*3.1};
 for(const[name,gallery]of [['closed',0],['open',1]])results[name]=await evaluate(`renderMachinery(${JSON.stringify({position:p,gallery})})`);
 results.hatch=await evaluate(`renderMachinery(${JSON.stringify({position:{x:1,y:T.landing+1.62,z:0}})})`);
 results.directNear=await evaluate('renderMachinery({unobstructed:true})');
 results.directFar=await evaluate('renderMachinery({unobstructed:true,offset:[0,0,12]})');
 assert(results.directFar.power>0&&results.directNear.power>results.directFar.power*50,'panner itself attenuates distance independently of walls');
 assert(results.near.power>results.far.power*50,'distance audibly attenuates the mechanism');
 assert(results.left.rms[0]>results.left.rms[1]*1.2,'source to player left is louder at left ear');
 assert(results.right.rms[1]>results.right.rms[0]*1.2,'source to player right is louder at right ear');
 assert(results.turned.rms[1]>results.turned.rms[0]*1.2,'turning reverses ear dominance for a stationary source');
 assert(results.stopped.power<1e-12&&results.muted.power<1e-12,'stopped gears and isolated machinery are silent');
 assert(results.winding.power>1e-6,'winding works with the revolving mechanism stopped');
 assert(results.open.power>results.closed.power*1.5,'opening the gallery door increases audible machinery');
 assert(results.hatch.power<results.near.power,'sound is subdued down the shaft');
 assert(results.slow.power<results.near.power,'slowing mechanism fades down');
 assert(results.near.durations.every(d=>d>4)&&results.near.panner==='HRTF','real nonempty recordings use binaural panning');
 const interior = {};
 for ( const [ name, options ] of Object.entries( {
  dry: {}, cold: { fire: false }, fire: { fire: true }, banked: { fire: true, banked: true },
  windward: { rain: 1 }, sheltered: { rain: 1, west: false }, quiet: { rain: 1, silent: true },
  door: { action: 'door' }, match: { action: 'match' }, pickup: { action: 'pickup' }, steps: { action: 'steps' },
  exposure: { action: 'shutter' }, film: { action: 'wind' },
 } ) ) interior[ name ] = await evaluate( 'renderInterior(' + JSON.stringify( options ) + ')' );
 assert( interior.fire.power > interior.banked.power * 20 && interior.banked.power > 0 && interior.cold.power < 1e-12 );
 assert( interior.windward.power > 2 * interior.sheltered.power && interior.sheltered.power > 0 );
 assert( interior.dry.power < 1e-12 && interior.quiet.power < 1e-12 );
 assert( interior.exposure.cameraSlice === 0 && interior.film.cameraSlice === 1 && interior.exposure.power > 0 && interior.film.power > 0 );
 for ( const [ action, bank ] of [ [ 'door', 'door_catch' ], [ 'match', 'match_strike' ], [ 'pickup', 'coat' ], [ 'steps', 'step_wetsand' ] ] ) {
  assert( interior[ action ].sources.includes( bank ) && interior[ action ].power > 0, action + ' recording' );
 }
 assert( Object.values( interior ).every( r => r.peak < .98 ), 'interior recordings have headroom' );
 await writeFile( join( out, 'interior-verification.json' ), JSON.stringify( interior, null, 2 ) );
 console.log( 'PASS decoded rain direction, kitchen fire levels, muted room, door, match, pickup, wet boots and camera.' );
 assert(Object.values(results).every(r=>r.peak<.98),'all tested poses have headroom');assert.deepEqual(errors,[]);
 await writeFile(join(out,'verification.json'),JSON.stringify({passed:true,results},null,2));console.log('PASS real recorded machinery: decoding, HRTF left/right and turning, near/far levels, hatch/door acoustics, winding, coast-down, mute and headroom.');
}finally{ws?.close();browser?.kill();server.kill()}
