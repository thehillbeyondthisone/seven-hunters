// Isolated Chromium/WebGPU review of dialogue and explicit stair decisions.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

const root = resolve( '.' ), output = join( root, 'artifacts', 'signal-dialogue-browser' );
const fixturesOnly = process.argv.includes( '--fixtures-only' );
await mkdir( output, { recursive: true } );
const pause = ms => new Promise( r => setTimeout( r, ms ) );
const port = () => new Promise( ( resolve, reject ) => { const s = createServer(); s.once( 'error', reject ); s.listen( 0, '127.0.0.1', () => { const p = s.address().port; s.close( () => resolve( p ) ); } ); } );
const serverPort = await port(), debugPort = await port(), base = `http://127.0.0.1:${ serverPort }`;
console.log( 'Isolated review ports', { serverPort, debugPort } );
let chromePath;
for ( const p of [ process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' ].filter( Boolean ) ) { try { await access( p ); chromePath = p; break; } catch {} }
assert( chromePath, 'Chrome/Edge is installed.' );
const server = spawn( process.execPath, [ join( root, 'node_modules/vite/bin/vite.js' ), '--host', '127.0.0.1', '--port', String( serverPort ), '--strictPort' ], { cwd: root, stdio: 'ignore', windowsHide: true } );
let browser, ws, id = 0, phase = 'boot'; const waiting = new Map(), errors = [], checks = [], captures = [];
const check = ( value, label, detail ) => { if ( ! value ) console.error( 'FAILED DETAIL', label, detail ); assert( value, label ); checks.push( { label, detail } ); console.log( 'ok', label ); };
try {
	for ( let i = 0; i < 100; i++ ) { try { if ( ( await fetch( base ) ).ok ) break; } catch {} await pause( 100 ); }
	const profile = await mkdtemp( join( tmpdir(), 'flannan-signal-review-' ) );
	browser = spawn( chromePath, [ '--headless=new', '--enable-unsafe-webgpu', '--no-first-run', '--no-default-browser-check', '--force-color-profile=srgb', '--window-size=1280,720', `--remote-debugging-port=${ debugPort }`, `--user-data-dir=${ profile }`, 'about:blank' ], { stdio: 'ignore', windowsHide: true } );
	let target;
	for ( let i = 0; i < 100; i++ ) { try { target = await fetch( `http://127.0.0.1:${ debugPort }/json/new?about:blank`, { method: 'PUT' } ).then( r => r.json() ); if ( target.webSocketDebuggerUrl ) break; } catch {} await pause( 100 ); }
	assert( target?.webSocketDebuggerUrl );
	ws = new WebSocket( target.webSocketDebuggerUrl ); await new Promise( r => ws.addEventListener( 'open', r, { once: true } ) );
	ws.addEventListener( 'message', e => { const m = JSON.parse( e.data ); if ( m.id ) { const p = waiting.get( m.id ); if ( p ) { waiting.delete( m.id ); m.error ? p.reject( new Error( JSON.stringify( m.error ) ) ) : p.resolve( m.result ); } } else if ( m.method === 'Runtime.exceptionThrown' ) errors.push( { phase, text: m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text } ); else if ( m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' ) errors.push( { phase, text: m.params.args.map( a => a.value || a.description ).join( ' ' ) } ); } );
	const c = ( method, params = {} ) => new Promise( ( resolve, reject ) => { const n = ++id; waiting.set( n, { resolve, reject } ); ws.send( JSON.stringify( { id: n, method, params } ) ); } );
	const evaluate = async expression => { const r = await c( 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true } ); if ( r.exceptionDetails ) throw new Error( r.result?.description || r.exceptionDetails.text ); return r.result?.value; };
	const waitFor = async ( label, expression, limit = 240000 ) => { const start = Date.now(); let ping = 0; while ( Date.now() - start < limit ) { let v; try { v = await evaluate( expression ); } catch ( e ) { if ( ! /context|destroyed/i.test( e.message ) ) throw e; } if ( v ) return v; if ( Date.now() - ping > 20000 ) { ping = Date.now(); console.log( 'waiting', label, await evaluate( `document.querySelector('.loader-status')?.textContent||''` ).catch( () => '' ) ); } await pause( 200 ); } throw new Error( 'Timeout: ' + label ); };
	const shot = async name => { await pause( 300 ); const r = await c( 'Page.captureScreenshot', { format: 'png' } ); const path = join( output, name + '.png' ); await writeFile( path, Buffer.from( r.data, 'base64' ) ); captures.push( path ); console.log( 'capture', path ); };
	const keyEvent = ( type, code, key, autoRepeat = false ) => c( 'Input.dispatchKeyEvent', { type, code, key, autoRepeat, windowsVirtualKeyCode: code === 'Space' ? 32 : code === 'Escape' ? 27 : code.startsWith( 'Key' ) ? code.charCodeAt( 3 ) : 13 } );
	const key = async ( code, text, hold = 100 ) => { await keyEvent( 'keyDown', code, text ); await pause( hold ); await keyEvent( 'keyUp', code, text ); await pause( 150 ); };
	const click = async ( selector, text = '' ) => { const p = await evaluate( `(()=>{const n=[...document.querySelectorAll(${ JSON.stringify( selector ) })].find(n=>!n.disabled&&n.getClientRects().length&&n.textContent.includes(${ JSON.stringify( text ) })&&(!n.closest('.sh-page')?._paper||n.closest('.sh-page')._paper.visible(n)));if(!n)return null;const r=n.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()` ); assert( p, 'Visible button ' + text ); await c( 'Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', clickCount: 1 } ); await c( 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', clickCount: 1 } ); await pause( 150 ); };
	const metrics = async ( width, height, mobile = false ) => { await c( 'Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 } ); await pause( 100 ); };
	const layout = () => evaluate( `(()=>{
		const p=document.querySelector('.sh-page-wrap.is-on .sh-page'),s=document.querySelector('.sh-strip'),n=p||s,r=n.getBoundingClientRect();
		const w=p?.querySelector('.sh-sheet-window'),cuts=[];
		if(p){const b=(w||p).getBoundingClientRect(),flow=p.querySelector('.sh-sheet-flow')||p,walker=document.createTreeWalker(flow,NodeFilter.SHOW_TEXT);
		while(walker.nextNode()){const t=walker.currentNode;if(!t.textContent.trim()||t.parentElement.closest('[hidden]'))continue;const q=document.createRange();q.selectNodeContents(t);for(const x of q.getClientRects())if(x.width&&x.height&&(x.top<b.top-2||x.bottom>b.bottom+2||!w&&(x.left<b.left-2||x.right>b.right+2)))cuts.push(t.textContent.slice(0,60));}}
		const inside=n=>{const q=n.getBoundingClientRect();return q.width>0&&q.height>0&&q.top>=r.top-1&&q.bottom<=r.bottom+1&&q.left>=r.left-1&&q.right<=r.right+1};
		return{onscreen:r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,cuts,sheets:p?.dataset.sheets,paginated:!!p?._paper,allChoicesOnscreen:!p||[...p.querySelectorAll('.sh-option,button.sh-btn')].every(inside),mask:getComputedStyle(document.querySelector('.sh-telescope')).backgroundImage,marks:!!document.querySelector('.sh-strip-marks,.sh-strip-morse,.sh-guided-signal'),scrolling:p?[...p.querySelectorAll('*')].filter(n=>/auto|scroll/.test(getComputedStyle(n).overflowX+' '+getComputedStyle(n).overflowY)).map(n=>n.className):[]};})()` );
	await c( 'Page.enable' ); await c( 'Runtime.enable' ); await metrics( 1280, 720 );
	let l;
	if ( ! fixturesOnly ) {
	await c( 'Page.navigate', { url: base + '/?keeperPreview&noAudio' } );
	await waitFor( 'game title', `Boolean(window.__app?.story&&window.__ui?.startEl?.classList.contains('is-on')&&document.getElementById('loader')?.style.display==='none')`, 420000 );
	await waitFor( 'log book', `Boolean(__app.book?.view.isOpen&&document.querySelector('.lb .page [data-act="start"]'))` ); await pause( 2600 );
	await click( '.lb .page [data-act="start"]' ); await waitFor( 'book closes', '__app.book.view.el.hidden' ); await waitFor( 'keeper card', `Boolean(document.querySelector('.sh-card.is-on .sh-card-more'))` ); await pause( 700 ); await click( '.sh-card.is-on .sh-card-more' );
	await waitFor( 'keeper ready', `!__app.story.paused&&!__app.story.ui.open` );
	check( await evaluate( `__app.story.saveKey==='sevenhunters.keeper-duty-preview.v1'&&localStorage.getItem('sevenhunters.night1.v1')===null` ), 'isolated keeper preview leaves normal watch absent' );
	// Establish a reproducible approved story exchange; actual Space/click inputs operate it.
	await evaluate( `(()=>{const a=__app,s=a.story;s.flags.unpacking={stage:4,examined:true};s.flags.roomArrival={done:true,elapsed:20};s.flags.signalLamp={examined:true};s.lamp.wind=.95;s.lamp.ignite();s.lamp.start();s.lamp.glow=s.lamp.speed=1;s.keeper.sync();s.h=16.85;s.beat='answer';s.watcher.appear();s.watcher.call();s._applyClock();s._enterSignal();a.cameraCut?.();})()` );
	await waitFor( 'incoming dialogue', `(()=>{const s=__app.story;if(s.signal&&s.watcher.state==='sending'&&__app.camera.fov<16.05){s.paused=true;return true}return false})()` );
	const optics = await evaluate( `({fov:__app.camera.fov,mask:getComputedStyle(__app.story.ui.vignette).backgroundImage,marks:!!document.querySelector('.sh-guided-signal,.sh-strip-marks,.sh-strip-morse')})` );
	check( Math.abs( optics.fov - 16 ) < .06 && ! optics.mask.includes( 'radial-gradient' ) && ! optics.marks, 'signal uses 16 degree view, gradient edges and no Morse teaching/marks', optics );
	await evaluate( `__app.story.h=15.2;__app.story._applyClock();__app.cameraCut?.()` ); await pause( 1000 ); await shot( 'scene-sunset-incoming' );
	await evaluate( `__app.story.h=16.85;__app.story._applyClock();__app.cameraCut?.()` ); await shot( 'scene-dusk-incoming' );
	await evaluate( `__app.story.paused=false` ); await key( 'Space', ' ' ); await waitFor( 'story reply choices', `Boolean(document.querySelector('.is-signal-reply.is-on .sh-option'))` ); await shot( 'scene-sunset-reply' );
	l = await layout(); check( l.onscreen && ! l.cuts.length && ! l.scrolling.length && ! l.marks, 'actual scene reply panel fits without clipped or scrolling text', l );
	await click( '.is-signal-reply .sh-option' ); await waitFor( 'outgoing story', `(()=>{const s=__app.story;if(s.watcher.state==='replying'&&!s.ui.open){s._updateWatcher(0,__app.haze.density.value);s.paused=true;return true}return false})()` ); await shot( 'scene-sunset-outgoing' );
	await evaluate( `__app.story.h=18.5;__app.story._applyClock();__app.cameraCut?.()` ); await pause( 1500 ); await shot( 'scene-night-outgoing' );
	await evaluate( `__app.story.paused=false` ); await key( 'Space', ' ' ); await waitFor( 'next incoming', `(()=>{const s=__app.story;if(s.watcher.state==='sending'){s.paused=true;return true}return false})()` ); await shot( 'scene-night-incoming' );
	await evaluate( `__app.story.paused=false` ); await key( 'Space', ' ' ); await waitFor( 'night reply', `Boolean(document.querySelector('.is-signal-reply.is-on .sh-option'))` ); await shot( 'scene-night-reply' );
	await key( 'Escape', 'Escape' ); await waitFor( 'cancelled signal', `!__app.story.signal&&!__app.story.ui.open&&__app.input.enabled&&!__app.player.busy` );
	check( true, 'Escape from reply choice restores camera and walking controls' );
	phase = 'stairs';
	await evaluate( `(()=>{const a=__app,s=a.story,p=a.player,q=s.towerTravel.bottom;p.position.copy(q);p.velocity.set(0,0,0);p.grounded=true;p.busy=false;p._camY=null;s.tel=0;s._updateOptics(1);p.update(0);const it=s.interact.get('towerUp'),at=it.at;const dx=at.x-a.camera.position.x,dy=at.y-a.camera.position.y,dz=at.z-a.camera.position.z;p.yaw=Math.atan2(-dx,-dz);p.pitch=Math.atan2(dy,Math.hypot(dx,dz));p.update(0);a.camera.updateMatrixWorld();a.cameraCut?.()})()` );
	await waitFor( 'stair target', `__app.story.interact.pick()?.id==='towerUp'` );
	const before = await evaluate( `__app.player.position.toArray()` );
	await keyEvent( 'keyDown', 'KeyE', 'e' ); await waitFor( 'stair confirmation', `__app.story.towerTravel.confirming&&__app.story.ui.open` );
	for ( let i = 0; i < 3; i++ ) { await keyEvent( 'keyDown', 'KeyE', 'e', true ); await pause( 150 ); }
	check( await evaluate( `__app.story.towerTravel.confirming&&!__app.story.towerTravel.active` ), 'held E and key repeat leave explicit stair confirmation pending' ); await shot( 'scene-stair-confirm' );
	await keyEvent( 'keyUp', 'KeyE', 'e' ); await click( '.sh-page-wrap.is-on button', 'Stay here' ); await waitFor( 'stay recovery', `!__app.story.ui.open&&__app.input.enabled&&!__app.story.towerTravel.confirming` );
	check( await evaluate( `__app.player.position.distanceTo(new __app.player.position.constructor(...${ JSON.stringify( before ) }))<.01` ), 'Stay here cancels without moving the player' );
	await key( 'KeyE', 'e' ); await waitFor( 'confirmation again', `__app.story.towerTravel.confirming` ); await click( '.sh-option', 'Go upstairs' ); await waitFor( 'stairs finish', `!__app.story.towerTravel.active&&!__app.story.ui.open&&!__app.story.paused`, 15000 );
	check( await evaluate( `__app.input.enabled&&!__app.player.busy&&__app.player.position.y>95` ), 'explicit upstairs choice finishes travel and restores walking' );
	}
	phase = 'layouts';
	for ( const [ width, height, mobile ] of [ [ 1280, 720, false ], [ 844, 390, true ], [ 390, 844, true ], [ 320, 568, true ] ] ) {
		await metrics( width, height, mobile );
		await c( 'Page.navigate', { url: `${ base }/test/story-ui.html?view=kit${ mobile ? '&mobile' : '' }` } );
		await waitFor( 'packet', 'window.reviewReady===true && !!document.querySelector(".sh-sheet-window")' );
		for ( const [ name, label ] of [ [ 'watch', 'Pocket watch' ], [ 'chart', 'Unfold' ] ] ) {
			await pause( 250 );
			for ( let i = 0; i < 4; i++ ) {
				if ( await evaluate( `[...document.querySelectorAll('.sh-option')].some(b=>b.textContent.includes(${JSON.stringify(label)})&&b.closest('.sh-page')._paper.visible(b))` ) ) break;
				await click( '.sh-sheet-pager button', 'Next sheet' );
			}
			await click( '.sh-option', label );
			await waitFor( name, name === 'watch' ? '!!document.querySelector(".sh-watch-dial")' : 'document.querySelector(".sh-folded-chart img")?.naturalWidth > 0' );
			await pause( 250 );
			const paper = await layout();
			check( paper.onscreen && !paper.cuts.length && !paper.scrolling.length, `${name} fits ${width}x${height}`, paper );
			if ( name === 'watch' ) check( await evaluate( 'document.querySelector(".sh-minute").style.transform==="rotate(270deg)" && document.querySelector(".sh-hour").style.transform==="rotate(202.5deg)"' ), 'watch hands show 18.45' );
			await shot( `${name}-${width}x${height}` );
			if ( name === 'chart' ) {
				const folds = await evaluate( `(() => {
					const button = document.querySelector('.sh-folded-chart'), image = button.querySelector('img');
					return Array.from({length:5}, () => { button.click(); return image.style.transform; });
				})()` );
				check( new Set( folds.slice(0,4) ).size === 4 && folds[4] === '', 'chart visits all four folds and returns to the whole sheet', folds );
			}
			await click( '.sh-sheet-actions button', 'Back to the packet' );
		}
		for ( const view of [ 'signal-incoming', 'signal-reply', 'signal-outgoing', 'stairs' ] ) {
			await c( 'Page.navigate', { url: `${ base }/test/story-ui.html?view=${ view }${ mobile ? '&mobile' : '' }` } ); await waitFor( 'UI fixture', `window.reviewReady===true` ); await pause( 400 );
			l = await layout(); check( l.onscreen && ! l.cuts.length && ! l.scrolling.length && ! l.marks, `${ view } fits ${ width }x${ height }${ mobile ? ' touch' : '' }`, l );
			if ( view === 'signal-reply' ) { check( await evaluate( `getComputedStyle(document.querySelector('.is-signal-reply .sh-page'),'::before').display==='none'` ), `reply panel has no parchment overlay at ${ width }x${ height }` ); check( ! l.paginated && l.allChoicesOnscreen, `all reply choices visible together at ${ width }x${ height }`, l ); }
			await shot( `${ view }-${ width }x${ height }` );
			if ( view === 'signal-reply' || view === 'stairs' ) { await key( 'Escape', 'Escape' ); check( await evaluate( `reviewResult===null&&!reviewUI.open&&reviewInput.enabled` ), `${ view } Escape restores fixture input at ${ width }x${ height }` ); }
			if ( view === 'signal-reply' ) {
				await evaluate( `reviewResult='pending';reviewOpenReply();true` ); await pause( 200 );
				const last = await evaluate( `(()=>{const a=[...document.querySelectorAll('.sh-page-wrap.is-on .sh-option')];return{label:a.at(-1).textContent,index:a.length-1}})()` );
				for ( let i = 0; i < 20; i++ ) {
					if ( await evaluate( `(()=>{const p=document.querySelector('.sh-page-wrap.is-on .sh-page');return !p._paper||p._paper.visible(p.querySelectorAll('.sh-option')[${ last.index }])})()` ) ) break;
					await click( '.sh-page-wrap.is-on .sh-sheet-pager button', 'Next sheet' );
				}
				await click( '.sh-page-wrap.is-on .sh-option', last.label );
				check( await evaluate( `reviewResult===${ last.index }&&!reviewUI.open&&reviewInput.enabled` ), `last reply remains reachable and restores controls at ${ width }x${ height }` );
			}
		}
	}
	for ( const [ width, height ] of [ [ 320, 568 ], [ 844, 390 ] ] ) {
		await metrics( width, height, true ); await c( 'Page.navigate', { url: base + '/test/story-ui.html?view=signal-reply&mobile' } ); await waitFor( 'reply catalog fixture', `window.reviewReady===true` ); await pause( 200 ); await key( 'Escape', 'Escape' );
		const nodes = await evaluate( `reviewSignalNodes.map(n=>({id:n.id,options:n.options.length}))` );
		for ( const node of nodes ) {
			await evaluate( `reviewUseNode(${ JSON.stringify( node.id ) });true` ); await pause( 30 ); l = await layout();
			check( l.onscreen && ! l.cuts.length && ! l.paginated && l.allChoicesOnscreen && ! l.scrolling.length, `all ${ node.options } replies fit ${ node.id } at ${ width }x${ height }`, l );
			if ( [ 'first:ceit', '3:time', 'prepare:weather', '2:thanks' ].includes( node.id ) ) await shot( `catalog-${ node.id.replace( ':', '-' ) }-${ width }x${ height }` );
			await key( 'Escape', 'Escape', 25 ); check( await evaluate( `!reviewUI.open&&reviewInput.enabled` ), `catalog ${ node.id } input recovers` );
		}
	}
	check( errors.length === 0, 'no runtime, console or WebGPU errors', errors );
	await writeFile( join( output, fixturesOnly ? 'fixtures-verification.json' : 'verification.json' ), JSON.stringify( { passed: true, mode: fixturesOnly ? 'responsive-fixtures' : 'actual-scene-and-fixtures', checks, captures, errors }, null, 2 ) );
	await Promise.all( [ 'failure.json', 'failure.png' ].map( name => unlink( join( output, name ) ).catch( () => {} ) ) );
	console.log( `PASS ${ fixturesOnly ? 'Chromium responsive signal/stair fixtures and full reply catalog' : 'actual Chromium WebGPU signal/stair flows and responsive fixtures' }: ${ output }` );
} catch ( error ) {
	if ( ws?.readyState === 1 ) { try { const n = ++id; const r = await new Promise( ( resolve, reject ) => { waiting.set( n, { resolve, reject } ); ws.send( JSON.stringify( { id: n, method: 'Page.captureScreenshot', params: { format: 'png' } } ) ); } ); await writeFile( join( output, 'failure.png' ), Buffer.from( r.data, 'base64' ) ); } catch {} }
	await writeFile( join( output, 'failure.json' ), JSON.stringify( { phase, error: error.stack, checks, captures, errors }, null, 2 ) ); console.error( error ); process.exitCode = 1;
} finally { ws?.close(); browser?.kill(); server.kill(); }
