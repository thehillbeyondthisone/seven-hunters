// Actual Chrome/WebGL review of the isolated asset catalogue; no watch save is opened.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';

const output = resolve( 'artifacts/historical-review/browser' );
await mkdir( output, { recursive: true } );
await rm( join( output, 'seven-hunters-asset-choices.json' ), { force: true } );
const pause = ms => new Promise( r => setTimeout( r, ms ) );
const port = await new Promise( ( resolve, reject ) => { const s = createServer(); s.once( 'error', reject ); s.listen( 0, '127.0.0.1', () => { const p = s.address().port; s.close( () => resolve( p ) ); } ); } );
let binary;
for ( const file of [ process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' ].filter( Boolean ) ) {
	try { await access( file ); binary = file; break; } catch {}
}
assert.ok( binary, 'Chrome/Edge is available for the gallery review' );
const profile = await mkdtemp( join( tmpdir(), 'flannan-asset-review-' ) );
const browser = spawn( binary, [ '--headless=new', '--no-first-run', '--no-default-browser-check', '--window-size=1440,1000', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank' ], { stdio: 'ignore', windowsHide: true } );
let ws, command, evaluate; const errors = [], failed = [], checks = [];
try {
	let target;
	for ( let i = 0; i < 100; i++ ) { try { target = await fetch( `http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' } ).then( r => r.json() ); if ( target.webSocketDebuggerUrl ) break; } catch {} await pause( 100 ); }
	assert.ok( target?.webSocketDebuggerUrl, 'Isolated browser started' );
	ws = new WebSocket( target.webSocketDebuggerUrl ); await new Promise( r => ws.addEventListener( 'open', r, { once: true } ) );
	let id = 0; const pending = new Map();
	ws.addEventListener( 'message', e => { const m = JSON.parse( e.data ); if ( m.id ) { const p = pending.get( m.id ); if ( p ) { pending.delete( m.id ); m.error ? p.reject( Error( JSON.stringify( m.error ) ) ) : p.resolve( m.result ); } return; }
		if ( m.method === 'Runtime.exceptionThrown' ) errors.push( m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text );
		if ( m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' ) errors.push( m.params.args.map( a => a.value || a.description ).join( ' ' ) );
		if ( m.method === 'Network.responseReceived' && m.params.response.status >= 400 ) failed.push( m.params.response.url );
	} );
	command = ( method, params = {} ) => new Promise( ( resolve, reject ) => { const n = ++id; pending.set( n, { resolve, reject } ); ws.send( JSON.stringify( { id: n, method, params } ) ); } );
	evaluate = async expression => { const r = await command( 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true } ); if ( r.exceptionDetails ) throw Error( r.result.description ); return r.result.value; };
	const waitFor = async expression => { for ( let i = 0; i < 240; i++ ) { assert.deepEqual( errors, [] ); if ( await evaluate( expression ) ) return; await pause( 100 ); } throw Error( 'Timed out: ' + expression ); };
	const check = ( value, label ) => { assert.ok( value, label ); checks.push( label ); console.log( 'ok', label ); };
	const screenshot = async ( name, selector = null ) => { await pause( 150 );const clip=selector?await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1};})()`):null;const r = await command( 'Page.captureScreenshot', { format: 'png',...(clip?{clip,captureBeyondViewport:true}:{}) } ); await writeFile( join( output, name + '.png' ), Buffer.from( r.data, 'base64' ) ); };
	const base = process.env.ASSET_REVIEW_URL || 'http://127.0.0.1:5189/asset-review/index.html';
	await command( 'Page.enable' ); await command( 'Runtime.enable' ); await command( 'Network.enable' );
	await command( 'Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false } );
	await command( 'Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output } );
	await command( 'Page.navigate', { url: base } );
	await waitFor( `document.body.dataset.ready === 'sash-bolt'` );
	const ids = await evaluate( `[...document.querySelectorAll('[data-asset]')].map(b => b.dataset.asset)` );
	check( ids.length === 7 && ids[0] === 'sash-bolt', 'Drawing-led study is featured first, with all six earlier candidates preserved' );
	const featuredReady = await evaluate( `document.body.dataset.state === 'ready'` );
	check( featuredReady || process.env.ASSET_REVIEW_ALLOW_PENDING === '1', 'Featured assembly is delivered (or explicitly checking pending-export fallback)' );
	if ( ! featuredReady ) check( await evaluate( `document.body.dataset.state === 'pending' && !document.getElementById('assemblyControls').hidden && document.getElementById('operation').disabled && document.getElementById('glb').getAttribute('aria-disabled') === 'true'` ), 'Pending export is explained and unavailable controls/download are disabled' );
	for ( const asset of ids.filter( id => id !== 'sash-bolt' || featuredReady ) ) {
		await evaluate( `document.querySelector('[data-asset="${asset}"]').click()` ); await waitFor( `document.body.dataset.ready === '${asset}' && document.getElementById('loading').hidden` ); await pause( 150 );
		const visual = await evaluate( `(()=>{const c=document.getElementById('viewer'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let min=255,max=0;for(let i=0;i<p.length;i+=4){min=Math.min(min,p[i]);max=Math.max(max,p[i]);}return{range:max-min,error:g.getError(),parts:document.getElementById('part').options.length};})()` );
		check( visual.error === 0 && visual.range > 15 && visual.parts > 0, asset + ' renders with inspectable components and no WebGL error' );
		await screenshot( asset );
	}
	// Explicit exported tangents, including a mirrored basis, must drive the real fragment shader.
	const tangentBasis = await evaluate( `(async()=>{
	 const {ReviewViewer}=await import('/asset-review/viewer.js');const c=document.createElement('canvas');c.style.cssText='width:400px;height:240px';document.body.append(c);const v=new ReviewViewer(c),g=v.gl;
	 v.texture=async url=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);const rgb=url.includes('-normal')?[204,128,230,255]:url.includes('-metalrough')?[255,90,255,255]:[180,180,180,255];g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(rgb));g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);return t;};
	 const part=(x,t)=>({name:'Tangent fixture',material:'fixture',p:[x-.4,-.4,0,x+.4,-.4,0,x+.4,.4,0,x-.4,-.4,0,x+.4,.4,0,x-.4,.4,0],n:Array.from({length:6},()=>[0,0,1]).flat(),uv:[0,0,1,0,1,1,0,0,1,1,0,1],t:Array.from({length:6},()=>t).flat()});
	 await v.setModel({parts:[part(-.5,[1,0,0,1]),part(.5,[-1,0,0,-1])]});v.mode=3;v.yaw=0;v.pitch=0;v.draw();const left=new Uint8Array(4),right=new Uint8Array(4);g.readPixels(Math.round(c.width*.35),Math.round(c.height*.5),1,1,g.RGBA,g.UNSIGNED_BYTE,left);g.readPixels(Math.round(c.width*.65),Math.round(c.height*.5),1,1,g.RGBA,g.UNSIGNED_BYTE,right);const result={left:[...left],right:[...right],error:g.getError(),count:c.dataset.tangentParts};v.clear();c.remove();return result;
	})()` );
	check( tangentBasis.error === 0 && tangentBasis.count === '2' && tangentBasis.left[0] > 180 && tangentBasis.right[0] < 80, 'Exported xyzw tangents preserve mirrored normal-map orientation in the actual WebGL shader' );
	if ( featuredReady ) {
		await evaluate( `document.querySelector('[data-asset="sash-bolt"]').click()` ); await waitFor( `document.body.dataset.ready === 'sash-bolt' && document.body.dataset.state === 'ready'` );
		check( await evaluate( `!document.getElementById('comparison').hidden && document.getElementById('drawing').complete && document.getElementById('drawing').naturalWidth > 100 && document.getElementById('reference').options.length >= 4 && document.getElementById('provenance').textContent.includes('Provisional scale') && document.getElementById('interpretation').textContent.includes('No sash hinge')` ), 'Local drawing comparison and unresolved scale/finish are visible; sash motion is not invented' );
		const pixels = `(()=>{const c=document.getElementById('viewer'),g=c.getContext('webgl2'),p=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,p);let hash=2166136261;for(let i=0;i<p.length;i+=16)hash=Math.imul(hash^p[i],16777619);return{hash,count:Number(c.dataset.visibleParts),tangents:Number(c.dataset.tangentParts),error:g.getError()};})()`;
		const all = await evaluate( pixels );
		check( all.tangents > 0, 'Featured export binds real tangent attributes' );
		for ( const group of [ 'sash', 'horizontal-bolt', 'vertical-bolt' ] ) {
			await evaluate( `(()=>{const s=document.getElementById('focus');s.value='${group}';s.dispatchEvent(new Event('change'));})()` ); await pause( 180 ); const before = await evaluate( pixels );
			check( before.count > 0 && before.count < all.count && before.hash !== all.hash && before.error === 0, group + ' isolates and reframes at a useful inspection scale' );
			await screenshot( 'sash-bolt-' + group, '.specimen' );
			if ( group === 'horizontal-bolt' ) {
				await evaluate( `(()=>{const s=document.getElementById('operation');s.value='100';s.dispatchEvent(new Event('input'));})()` ); await pause( 180 ); const after = await evaluate( pixels );
				check( after.hash !== before.hash && after.error === 0 && await evaluate( `document.getElementById('operationValue').textContent.includes('100%')` ), 'Door-bolt slider visibly withdraws the shaft/ring assembly' ); await screenshot( 'sash-bolt-withdrawn', '.specimen' );
				await evaluate( `(()=>{const s=document.getElementById('operation');s.value='0';s.dispatchEvent(new Event('input'));})()` );
			}
		}
		await evaluate( `(()=>{const s=document.getElementById('focus');s.value='all';s.dispatchEvent(new Event('change'));document.getElementById('explode').value='100';document.getElementById('explode').dispatchEvent(new Event('input'));})()` ); await pause( 180 );const separated = await evaluate( pixels );
		check( separated.hash !== all.hash && separated.count === all.count && separated.error === 0, 'Exploded view separates actual construction pieces while preserving the complete set' );await screenshot( 'sash-bolt-exploded', '.specimen' );
		await evaluate( `document.getElementById('focusPart').click()` );await pause( 180 );check( (await evaluate( pixels )).count === 1, 'Component inspection frames exactly the selected mesh' );
		await evaluate( `(()=>{document.getElementById('focus').value='horizontal-bolt';document.getElementById('focus').dispatchEvent(new Event('change'));document.getElementById('explode').value='0';document.getElementById('explode').dispatchEvent(new Event('input'));})()` );await pause( 180 );const neutral = await evaluate( pixels );
		await evaluate( `(()=>{const s=document.getElementById('light');s.value='warm';s.dispatchEvent(new Event('change'));})()` );await pause( 180 );check( (await evaluate( pixels )).hash !== neutral.hash, 'Warm review lighting visibly differs from the neutral studio' );await screenshot( 'sash-bolt-warm', '.specimen' );
		await evaluate( `(()=>{const s=document.getElementById('light');s.value='day';s.dispatchEvent(new Event('change'));})()` );
	}
	for ( const asset of [ 'oil-can', 'tackle-box', 'watch-slate' ] ) {
		await evaluate( `document.querySelector('[data-asset="${asset}"]').click()` ); await waitFor( `document.body.dataset.ready === '${asset}' && document.body.dataset.finish === 'tiles' && document.getElementById('loading').hidden` );
		await evaluate( `(()=>{const s=document.getElementById('finish');s.value='atlas';s.dispatchEvent(new Event('change'));})()` );
		await waitFor( `document.body.dataset.ready === '${asset}' && document.body.dataset.finish === 'atlas' && document.getElementById('loading').hidden` ); await pause( 150 );
		check( await evaluate( `document.getElementById('glb').href.endsWith('${asset}-atlas.glb') && document.getElementById('mapNote').textContent.includes('512') && document.getElementById('part').options.length === 1 && document.getElementById('viewer').getContext('webgl2').getError() === 0` ), asset + ' atlas variant renders with complete-object UVs, 512px maps, and matching GLB download' );
		await screenshot( asset + '-atlas' );
	}
	await evaluate( `for(const id of ['oil-can','tackle-box','watch-slate','service-brush','rope-coil'])document.querySelector('[data-asset="'+id+'"]').click()` );
	await waitFor( `document.body.dataset.ready === 'rope-coil'` ); await pause( 400 );
	check( await evaluate( `document.getElementById('title').textContent==='Laid mooring rope' && document.getElementById('loading').hidden` ), 'Rapid selections settle on the final candidate' );
	for ( const mode of [ 1, 2, 3, 4, 0 ] ) { await evaluate( `(()=>{const s=document.getElementById('mode');s.value='${mode}';s.dispatchEvent(new Event('change'));})()` ); await pause( 80 ); }
	await evaluate( `document.querySelector('[data-asset="watch-slate"]').click()` ); await waitFor( `document.body.dataset.ready === 'watch-slate'` );
	await evaluate( `(()=>{const c=document.getElementById('choice'),n=document.getElementById('note');c.value='revise';c.dispatchEvent(new Event('change'));n.value='Review test: retain the documented proportions';n.dispatchEvent(new Event('input'));document.getElementById('export').click();})()` );
	for ( let i = 0; i < 60; i++ ) { try { await access( join( output, 'seven-hunters-asset-choices.json' ) ); break; } catch {} await pause( 100 ); }
	const exported = JSON.parse( await readFile( join( output, 'seven-hunters-asset-choices.json' ), 'utf8' ) );
	check( exported.decisions[ 'watch-slate' ].choice === 'revise' && exported.decisions[ 'watch-slate' ].finish === 'atlas', 'Decision, selected finish and notes export to a usable JSON file' );
	await command( 'Page.reload' ); await waitFor( `document.body.dataset.ready === 'sash-bolt'` );
	await evaluate( `document.querySelector('[data-asset="watch-slate"]').click()` ); await waitFor( `document.body.dataset.ready === 'watch-slate' && document.body.dataset.finish === 'atlas' && document.getElementById('loading').hidden` );
	check( await evaluate( `document.getElementById('choice').value==='revise'&&document.getElementById('note').value.includes('documented proportions')&&document.getElementById('finish').value==='atlas'` ), 'Choices, selected finish and notes survive reload in the isolated browser' );
	for ( const [ width, height ] of [ [ 1440, 1000 ], [ 390, 844 ] ] ) {
		await command( 'Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 } ); await pause( 150 );
		if ( featuredReady ) {
			await evaluate( `document.querySelector('[data-tab="objects"]').click();document.querySelector('[data-asset="sash-bolt"]').click()` );await waitFor( `document.body.dataset.ready === 'sash-bolt' && document.body.dataset.state === 'ready'` );await pause( 150 );
			check( await evaluate( `document.documentElement.scrollWidth <= innerWidth+1 && document.getElementById('viewer').getBoundingClientRect().width > 100 && !document.getElementById('comparison').hidden` ), 'Featured construction controls and drawing comparison fit the ' + width + 'px viewport' );
			await screenshot( 'sash-bolt-' + width );
		}
		for ( const tab of [ 'objects', 'materials', 'record' ] ) { await evaluate( `document.querySelector('[data-tab="${tab}"]').click()` ); await pause( 100 ); check( await evaluate( `document.documentElement.scrollWidth<=innerWidth+1` ), tab + ' fits the ' + width + 'px viewport' ); }
		await screenshot( 'evidence-' + width );
	}
	assert.deepEqual( errors, [] ); assert.deepEqual( failed.filter( url => !url.endsWith( '/favicon.ico' ) ), [] );
	await writeFile( join( output, 'verification.json' ), JSON.stringify( { passed: true, checks, errors, failed }, null, 2 ) );
	console.log( 'PASS historical asset gallery: real rendered props, rapid switching, inspection modes, export, persistence, and responsive panels.' );
} catch ( error ) {
	if ( command ) { const r = await command( 'Page.captureScreenshot', { format: 'png' } ).catch( () => null ); if ( r ) await writeFile( join( output, 'failure.png' ), Buffer.from( r.data, 'base64' ) ); }
	await writeFile( join( output, 'failure.json' ), JSON.stringify( { error: String( error.stack ), errors, failed, checks }, null, 2 ) ); throw error;
} finally { ws?.close(); browser.kill(); }
