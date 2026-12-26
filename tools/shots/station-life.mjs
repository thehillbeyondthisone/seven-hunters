// Native, deterministic review of the coast, rooms and revolving optic.
import '../../test/headless.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { installBrowser } from './browser.mjs';
import { bgraShot, writePNG } from './png.mjs';

const out = resolve( 'artifacts/station-life' ), width = 1152, height = 720;
mkdirSync( out, { recursive: true } );
installBrowser( {
	search: '?bench&noAudio&setting=flannan&adapt&lamp&weatherPreview&seaWeather=settled',
	width, height, root: resolve( 'public' ),
	onPost: async ( url, body ) => {
		const name = url.split( '/' ).pop().replace( /\.bgra$/, '' );
		const shot = bgraShot( Buffer.from( body.buffer, body.byteOffset, body.byteLength ) );
		writePNG( resolve( out, name + '.png' ), shot.w, shot.h, shot.rgba );
		console.log( 'saved', name );
	},
} );
await import( '../../src/core/BenchSeed.js' );
const { App } = await import( '../../src/App.js' );
const { Bench } = await import( '../../src/core/Bench.js' );
const { GPU } = await import( '../../src/engine/gpu/GPU.js' );
const { VIEWS } = await import( '../../src/core/DebugViews.js' );
const { SEA_WEATHER } = await import( '../../src/weather/SeaWeatherState.js' );
const init = GPU.init.bind( GPU ), errors = [];
GPU.init = async options => {
	const result = await init( options );
	GPU.device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
	GPU.device.pushErrorScope( 'validation' );
	return result;
};
const app = new App();
await app.init( ( fraction, label ) => { if ( label ) console.log( Math.round( fraction * 100 ), label ); } );
app.engine.stop();
const bench = new Bench( app );
app.post.autoExposure.snap.value = 1;
app.seaWeather.reset();
const shot = ( tag, views ) => bench.shots( views, { tag, width, height, frames: 36, dt: 0 } );
await shot( 'island', [ 'fApproach', 'dRoomNight', 'dBeams' ] );
VIEWS.optic = { ...VIEWS.iOpticNight, fov: 85 };
app.lamp.angle = Math.atan2( VIEWS.optic.p[2], VIEWS.optic.p[0] );
await shot( 'flash', [ 'optic' ] );
app.lamp.angle += Math.PI / 2;
await shot( 'between', [ 'optic' ] );
await shot( 'inside', [ 'dLantern' ] );
app.seaWeather.select( 'gale' );
Object.assign( app.seaWeather.model.state, SEA_WEATHER.gale, { wet: SEA_WEATHER.gale.rain } );
app.seaWeather.update( 0 );
VIEWS.sash = { p: [ -6.46, 82.63, -.19 ], yaw: 0, pitch: -.02, time: 14.3, fov: 68 };
await shot( 'gale', [ 'sash', 'fWestWatch' ] );
await GPU.pipelinesReady();
await GPU.queue.onSubmittedWorkDone();
assert.equal( await GPU.device.popErrorScope(), null );
assert.deepEqual( errors, [] );
console.log( 'PASS station and coast captures', out );
process.exit( 0 );
