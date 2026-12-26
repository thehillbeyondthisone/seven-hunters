// The lantern room from the places a player actually stands: the head of the stair, the
// balcony doorway (leaf folded back), the winding stance, and the nook beyond it.
// node tools/shots/lantern-room.mjs <tag>
import '../../test/headless.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installBrowser } from './browser.mjs';
import { bgraShot, writePNG, writeSheet } from './png.mjs';

const width = 960, height = 600;
const out = resolve( 'artifacts/lantern-room', process.argv[ 2 ] || 'after' );
mkdirSync( out, { recursive: true } );
installBrowser( { search: '?bench&noAudio&setting=flannan', width, height, root: resolve( 'public' ) } );
await import( '../../src/core/BenchSeed.js' );
const { App } = await import( '../../src/App.js' );
const { GPU } = await import( '../../src/engine/gpu/GPU.js' );
const { Texture } = await import( '../../src/engine/gpu/Texture.js' );
const { readTexture } = await import( '../../src/engine/gpu/Readback.js' );
const { Vector3 } = await import( '../../src/engine/index.js' );
const { TOWER: T, updateDoor } = await import( '../../src/world/flannan/Station.js' );
const errors = [];
const app = new App();
let stage = '';
await app.init( ( p, label ) => { if ( label && label !== stage ) console.log( `${ Math.round( p * 100 ) }% ${ stage = label }` ); } );
app.engine.stop(); app.setFreeCam( true );
GPU.device.pushErrorScope( 'validation' );
GPU.device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
app.settings.timeSpeed = 0; app.post.autoExposure.snap.value = 1;
const output = new Texture( { width, height, format: GPU.format, usage: [ 'render', 'copySrc', 'sample' ] } );
app.post.outputTexture = output;

const door = app.village.station.moving.doors.find( d => d.name === 'gallery' );
assert( door?.obj, 'the gallery door is assembled' );
const H = T.hatch, ga = T.galleryDoor, ca = T.crankAngle;
const at = ( r, a, y = 1.62 ) => [ Math.cos( a ) * r, T.deck + y, Math.sin( a ) * r ];
const stair = ( s, w = 0 ) => [ Math.cos( H.angle ) * ( H.r + w ) - Math.sin( H.angle ) * s, 0, Math.sin( H.angle ) * ( H.r + w ) + Math.cos( H.angle ) * s ];
const head = stair( H.run + .15 ), headAngle = Math.atan2( head[ 2 ], head[ 0 ] );
const views = [
	[ 'arrival', 1, at( 1.75, headAngle + .45 ), at( 1.0, headAngle + 1.25, 1.1 ) ],
	[ 'doorway-in', 1, at( 2.9, ga ), at( 0, 0, .95 ) ],
	[ 'reported', 1, at( 3.35, ga - .1 ), at( 2.2, ga - .22, 1.1 ) ],
	[ 'winding', 0, at( 1.3, ca + .45 ), at( .82, ca, 1.12 ) ],
	[ 'crank-approach', 0, at( 1.85, ca + .2 ), at( .6, ca, .9 ) ],
	[ 'stair-head', 0, at( 1.8, ga - .1 ), [ head[ 0 ] * .8, T.deck + .3, head[ 2 ] * .8 ] ],
	[ 'nook', 0, at( 1.85, ga + .25 ), at( 1.6, ga + 1.75, .8 ) ],
	[ 'leaf-outside', 1, at( 3.45, ga - .75 ), at( 2.6, ga - .25, 1.15 ) ],
	[ 'leaf-half', .5, at( 3.45, ga - .75 ), at( 2.6, ga - .15, 1.15 ) ],
	[ 'leaf-shut', 0, at( 3.5, ga - .35 ), at( 2.4, ga - .12, 1.15 ) ],
];
const only = process.argv[ 3 ]?.split( ',' ), shots = [], evidence = [];
for ( const [ name, open, eye, target ] of views ) {
	if ( only && ! only.includes( name ) ) continue;
	door.open = door.target = open; updateDoor( door, 0 );
	app.settings.timeOfDay = 14.25;
	const dir = new Vector3( ...target ).sub( new Vector3( ...eye ) ).normalize();
	app.fly.setPose( new Vector3( ...eye ), Math.atan2( - dir.x, - dir.z ), Math.asin( dir.y ) );
	app.cameraCut();
	for ( let i = 0; i < 24; i ++ ) { app.frame( 0 ); await GPU.queue.onSubmittedWorkDone(); }
	const raw = await readTexture( output ), bytes = new Uint8Array( 8 + raw.data.byteLength );
	new Uint32Array( bytes.buffer, 0, 2 ).set( [ width, height ] ); bytes.set( new Uint8Array( raw.data ), 8 );
	const shot = bgraShot( Buffer.from( bytes ) ); shots.push( shot );
	writePNG( resolve( out, `${ name }.png` ), width, height, shot.rgba );
	evidence.push( { name, open, eye, target } );
	console.log( 'captured', name );
}
writeSheet( resolve( out, 'sheet.png' ), shots, 2 );
await GPU.pipelinesReady(); await GPU.queue.onSubmittedWorkDone();
const validation = await GPU.device.popErrorScope(); assert.equal( validation, null, validation?.message ); assert.deepEqual( errors, [] );
writeFileSync( resolve( out, 'verification.json' ), JSON.stringify( { crankAngle: ca, evidence, gpuErrors: errors }, null, 2 ) );
console.log( 'PASS lantern room captures; no GPU validation errors.' );
process.exit( 0 );
