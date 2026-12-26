// Matched captures from the native game renderer. Preserve src under the ignored
// artifacts/realism-pass/baseline-src/ before editing; never reset the checkout.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installBrowser } from './browser.mjs';
import { bgraShot, writePNG } from './png.mjs';

const baseline = process.argv.includes( '--baseline' );
const mobile = process.argv.includes( '--mobile' );
if ( mobile ) process.env.WEBGPU_DEFAULT_LIMITS = '1';
await import( '../../test/headless.mjs' );
const source = baseline ? 'artifacts/realism-pass/baseline-src/src' : 'src';
const load = name => import( pathToFileURL( resolve( source, name ) ).href );
const files = [ 'engine/render/MeshShader.js', 'engine/render/wgsl/lighting.js', 'materials/LocalLights.js', 'world/Terrain.js', 'world/flannan/StationMaterials.js', 'weather/SeaWeather.js' ];
const hashes = Object.fromEntries( files.map( name => [ name, createHash( 'sha256' ).update( readFileSync( resolve( source, name ) ) ).digest( 'hex' ) ] ) );
const tag = baseline ? 'before' : 'after';
const width = mobile ? 844 : 1280, height = mobile ? 550 : 800;
const out = resolve( 'artifacts/realism-pass', mobile ? 'mobile' : 'desktop' );
mkdirSync( out, { recursive: true } );
installBrowser( {
	search: '?bench&noAudio&setting=flannan&adapt&lamp&weatherPreview&seaWeather=settled' + ( mobile ? '&mobile' : '' ),
	width, height, root: resolve( 'public' ),
	onPost: async ( url, body ) => {
		const name = decodeURIComponent( url.split( '/' ).pop() ).replace( /\.bgra$/, '' );
		const shot = bgraShot( Buffer.from( body.buffer, body.byteOffset, body.byteLength ) );
		writePNG( resolve( out, name + '.png' ), shot.w, shot.h, shot.rgba );
		console.log( 'saved', name );
	},
} );
await load( 'core/BenchSeed.js' );
const { App } = await load( 'App.js' );
const { Bench } = await load( 'core/Bench.js' );
const { GPU } = await load( 'engine/gpu/GPU.js' );
const { VIEWS } = await load( 'core/DebugViews.js' );
const { SEA_WEATHER } = await load( 'weather/SeaWeatherState.js' );
const errors = [], init = GPU.init.bind( GPU );
GPU.init = async options => {
	const result = await init( options );
	GPU.device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
	GPU.device.pushErrorScope( 'validation' );
	return result;
};
const views = {
	approach: { ...VIEWS.fApproach },
	path: { p: [ -70, 0, 27.2 ], terrainEye: 1.62, at: [ -55, 0, 27.3 ], terrainTarget: .1, fov: 67, time: 12.4 },
	floor: { ...VIEWS.dFloor },
	flags: { ...VIEWS.dTowerFloor },
	glass: { p: [ 4.1, 100.6, 1.8 ], at: [ 0, 100.6, 0 ], fov: 64, time: 14.2 },
	apparatus: { ...VIEWS.iOptic },
	night: { ...VIEWS.dRoomNight },
	wetLanding: { ...VIEWS.dLandingStage, weather: 'gale' },
	wetGallery: { p: [ 4.2, 100.3, 1.5 ], at: [ 1.3, 98.3, 2 ], fov: 65, time: 12.4, weather: 'gale' },
};
for ( const [ name, v ] of Object.entries( views ) ) {
	const [ x, y, z ] = v.p, [ a, b, c ] = v.at;
	VIEWS[ name ] = { ...v, yaw: Math.atan2( x - a, z - c ), pitch: Math.atan2( b - y, Math.hypot( a - x, c - z ) ) };
}
const selection = process.argv.find( arg => arg.startsWith( '--views=' ) )?.slice( 8 );
const selected = selection ? selection.split( ',' ) : Object.keys( views );
selected.forEach( name => assert( views[ name ], `Unknown view ${name}` ) );
const app = new App();
let stage = '';
await app.init( ( fraction, label ) => { if ( stage !== label ) console.log( `${Math.round( fraction * 100 )}% ${stage = label}` ); } );
app.engine.stop();
const bench = new Bench( app ), resize = bench.setSize.bind( bench );
bench.setSize = ( w = width, h = height ) => resize( w, h );
app.post.autoExposure.snap.value = 1;
const report = { source, tag, width, height, mobile, views, capturedViews: selected, hashes, errors,
	method: 'Native WebGPU game renderer, deterministic seed, identical camera/time, 48 settling frames, stopped simulation. Mobile profile uses desktop adapter with 16-texture limit.' };
for ( const name of selected ) {
	const preset = views[ name ].weather;
	if ( preset ) {
		app.seaWeather.select( preset );
		Object.assign( app.seaWeather.model.state, SEA_WEATHER[ preset ], { wet: SEA_WEATHER[ preset ].rain } );
		app.seaWeather.update( 0 );
	} else app.seaWeather.reset();
	await bench.shots( [ name ], { tag, width, height, frames: 48, dt: 0 } );
}
await GPU.pipelinesReady();
await GPU.queue.onSubmittedWorkDone();
const validation = await GPU.device.popErrorScope();
if ( validation ) errors.push( validation.message );
report.hashesUnchanged = Object.entries( hashes ).every( ( [ name, hash ] ) => createHash( 'sha256' ).update( readFileSync( resolve( source, name ) ) ).digest( 'hex' ) === hash );
writeFileSync( resolve( out, `${tag}-verification.json` ), JSON.stringify( report, null, 2 ) );
assert.deepEqual( errors, [] );
assert( report.hashesUnchanged, 'rendered sources must remain unchanged during the capture run' );
console.log( 'PASS realism scene captures and native GPU validation', out );
process.exit( 0 );
