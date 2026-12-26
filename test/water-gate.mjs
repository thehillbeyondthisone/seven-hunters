// The refraction pass is skipped only when no water is on screen (src/ocean/WaterGate.js).
//   node test/water-gate.mjs
// Real app, story weather, landing surge included. For each view the water pixels actually drawn are
// counted and compared with the gate's answer: a view with water must never be skipped. The same views
// with the height limit set too low must fail, or the comparison proves nothing.
import './headless.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { installBrowser } from '../tools/shots/browser.mjs';

installBrowser( { search: '?bench&coastalReview&noAudio', width: 640, height: 360, root: resolve( 'public' ), onPost: async () => {} } );
await import( '../src/core/BenchSeed.js' );
const { GPU } = await import( '../src/engine/gpu/GPU.js' );
const { App } = await import( '../src/App.js' );
const { Bench } = await import( '../src/core/Bench.js' );
const { VIEWS } = await import( '../src/core/DebugViews.js' );
const { LAYERS } = await import( '../src/engine/render/SceneRenderer.js' );
const { ComputeKernel } = await import( '../src/engine/gpu/Compute.js' );
const { StorageBuffer } = await import( '../src/engine/gpu/Texture.js' );
const { readBuffer, readTexture } = await import( '../src/engine/gpu/Readback.js' );

const errors = [], init = GPU.init.bind( GPU );
GPU.init = async ( o ) => {

	const r = await init( o );
	GPU.device.addEventListener( 'uncapturederror', ( e ) => errors.push( e.error.message ) );
	return r;

};

const app = new App();
await app.init( () => {} );
app.engine.stop();
const bench = new Bench( app ), sr = app.sceneRenderer, mr = sr.meshRenderer, gate = app.refraction.gate;
bench.setSize( 640, 360 );
assert( app.coastal, 'the landing surge is part of this test' );

// count the water pixels of a frame, without the transparent meshes that overwrite the water mask
const hits = new StorageBuffer( { label: 'test hits', count: 2, type: 'atomic<i32>' } );
const probe = new ComputeKernel( {
	label: 'count water', workgroupSize: [ 8, 8, 1 ],
	bindings: { mask: { texture: () => sr.waterMaskTexture }, depth: { texture: () => sr.sceneRT.depthTexture, sampleType: 'unfilterable-float' }, hits: { storage: hits, access: 'read_write' } },
	code: /* wgsl */`
@compute @workgroup_size( 8, 8 ) fn main( @builtin( global_invocation_id ) g: vec3u ) {
	let size = textureDimensions( mask );
	if ( any( g.xy >= size ) || textureLoad( mask, min( g.xy, size - 1u ), 0 ).y < 0.5 ) { return; }
	atomicAdd( &hits[ 0 ], 1 );
	// and how high it reaches (cm; near enough for the curve of the Earth not to matter)
	let uv = ( vec2f( g.xy ) + 0.5 ) / vec2f( size );
	let h = frame.invViewProj * vec4f( uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, textureLoad( depth, g.xy, 0 ).x, 1.0 );
	let P = h.xyz / h.w;
	if ( length( P.xz - frame.cameraPos.xz ) < 3000.0 ) { atomicMax( &hits[ 1 ], i32( P.y * 100.0 ) + 100000 ); }
}`,} );
await GPU.pipelinesReady();
let counting = false, limit = null, asked = false, top = 0;
const draw = mr.render.bind( mr ), render = sr.render.bind( sr ), run = gate.run.bind( gate ), highest = app.refraction.highestWater;
mr.render = ( scene, pass ) => draw( scene, counting && pass.label === 'water + transparent' ? { ...pass, layerMask: 1 << LAYERS.WATER } : pass );
app.refraction.highestWater = ( sea ) => top = limit ?? highest( sea );
gate.run = ( ...a ) => asked = run( ...a );
sr.render = () => {

	render();
	if ( ! counting ) return;
	GPU.getEncoder().clearBuffer( hits.getGPU() );
	probe.dispatch( probe.groups( sr.width, sr.height ) );

};

const answer = async () => ! asked || new Float32Array( await readBuffer( gate.level, 4 ) )[ 0 ] > - 1e5;
async function look() {

	counting = true;
	app.frame( 1 / 60 );
	counting = false;
	const h = new Int32Array( await readBuffer( hits, 8 ) );
	return { water: h[ 0 ], high: h[ 0 ] && h[ 1 ] ? h[ 1 ] / 100 - 1000 : - Infinity, shown: await answer() };

}

// ---- views: the authored ones, a player turning on the spot, and steep looks at shallow water and wet rock
const T = app.terrainData;
const fixed = Object.keys( VIEWS ).filter( ( n ) => /^(i|d|f|stone)[A-Z]/.test( n ) && VIEWS[ n ].arrival === undefined );
const add = ( name, p, yaw, pitch, fov = 72 ) => ( VIEWS[ name ] = { p, yaw, pitch, fov, time: 12.4 }, name );
const turn = [], steep = [];
for ( const [ i, [ x, z ] ] of [ [ - 32, 35 ], [ - 10.5, 18.5 ], [ - 60, 60 ], [ 14, 20 ] ].entries() )
	for ( let k = 0; k < 24; k ++ ) turn.push( add( `turn${ i }.${ k }`, [ x, T.heightAt( x, z ) + 1.62, z ], k * Math.PI / 12, - 0.05 ) );
for ( const s of app.coastal.sites ) for ( let along = - 20; along <= 24; along += 4 ) {

	const x = s.x + s.dx * along, z = s.z + s.dz * along, y = T.heightAt( x, z );
	if ( y > - 12 && y < 8 ) steep.push( add( `steep.${ s.name }.${ along }`, [ x, 150, z ], 0, - 1.55, 2 ) );

}

assert( steep.length > 6, `steep views over the landings: ${ steep.length }` );

const bad = [];
let checks = 0, skipped = 0, margin = Infinity;
async function sweep( label, names, prepare = null ) {

	for ( const n of names ) {

		bench.pose( n );
		if ( prepare ) prepare();
		app.frame( 1 / 60 );
		if ( prepare ) prepare();
		const r = await look();
		checks ++;
		if ( ! r.shown ) skipped ++;
		if ( limit === null ) margin = Math.min( margin, top - r.high );
		if ( r.water && ! r.shown ) bad.push( `${ label } ${ n }: ${ r.water } water pixels` );

	}

}

const sea = ( amplitude, surf, strength, rogue ) => () => {

	app.surface.amplitude.value = amplitude;
	app.shore.amplitude.value = surf;
	app.coastal.strength = strength;
	app.coastal.rogue = rogue;
	app.coastal.sync();

};
const calm = sea( 0.32, 0.6, 0.22, 0 ), gale = sea( 1.3, 2, 1, 0 );
const wild = sea( 3.1, 4.2, 2.2, 48 ); // hurricane sea, full surge and the rogue wave at once
// (the weather writes these every frame: hold them)
const weather = app.seaWeather.update.bind( app.seaWeather ), coast = app.coastal.update.bind( app.coastal );
let hold = null;
app.seaWeather.update = ( ...a ) => { weather( ...a ); hold?.(); };
app.coastal.update = ( ...a ) => { coast( ...a ); hold?.(); };

for ( const [ label, state ] of [ [ 'calm', calm ], [ 'gale', gale ], [ 'wild', wild ] ] ) {

	hold = state;
	if ( state !== wild ) await sweep( label, [ ...fixed, ...turn ] ); // (its limit is above the station: always drawn)
	for ( let k = 0; k < 4; k ++ ) { // through the surge

		app.coastal.time += 3.1;
		await sweep( label, steep );

	}

}

// the settings panel's sliders at their ends (wind, fetch, swell): bigger waves than any weather makes
const { local, swell } = app.fft, before = [ { ...local }, { ...swell } ], stormLimit = ( calm(), highest( 0 ) );
Object.assign( local, { windSpeed: 30, fetch: 2000 } );
swell.scale = 2;
app.fft.updateSpectrumUniforms();
hold = sea( 3.1, 1.4, 1, 0 );
await sweep( 'sliders', [ ...steep, 'fWestWatch', 'fCliffGale', 'fEastSea', 'dLandingStage' ] );
for ( const n of [ 'fWestWatch', 'fEastSea' ] ) for ( let k = 0; k < 12; k ++ ) { app.frame( 0.1 ); await sweep( 'sliders', [ n ] ); }
calm();
assert( highest( 0 ) > stormLimit + 2, 'the limit follows the wave settings' );
Object.assign( local, before[ 0 ] );
Object.assign( swell, before[ 1 ] );
app.fft.updateSpectrumUniforms();
calm();
assert.equal( highest( 0 ), stormLimit );
assert( margin > 3, `the water stays well below the limit (${ margin.toFixed( 1 ) } m)` );
console.log( `PASS highest water stays at least ${ margin.toFixed( 1 ) } m below the limit, sliders at their ends included` );

assert.deepEqual( bad, [], 'water on screen, refraction pass skipped' );
assert( skipped > 40, `views without water are skipped (${ skipped } of ${ checks })` );
console.log( `PASS ${ checks } views: never skipped with water on screen, ${ skipped } skipped` );

// the same comparison with a limit that is too low must catch it: below the shallow bottom, and at the
// still sea level, which the surge over the rocks exceeds
for ( const low of [ - 30, 0 ] ) {

	limit = low;
	bad.length = 0;
	for ( let k = 0; k < 4; k ++ ) { app.coastal.time += 3.1; await sweep( `limit ${ low }`, steep ); }
	assert( bad.length > 0, `a limit of ${ low } m has to miss water` );
	console.log( `PASS a limit of ${ low } m is caught: ${ bad.length } views with water skipped` );

}

limit = null;

// ---- the picture is the same to the last bit, with the gate and without it
hold = gale;
for ( const [ n, want ] of [ [ 'fYard', false ], [ 'fLewis', true ], [ steep[ 3 ], true ], [ 'fWestWatch', true ], [ 'fYard', false ], [ 'dLandingStage', true ] ] ) {

	bench.pose( n );
	for ( let k = 0; k < 3; k ++ ) app.frame( 1 / 60 );
	const shots = [];
	for ( const on of [ false, true, false ] ) {

		gate.enabled = on;
		sr.render();
		GPU.submit();
		if ( on ) assert.equal( await answer(), want, `${ n }: water in view` );
		shots.push( Buffer.from( ( await readTexture( sr.sceneRT.texture ) ).data ) );

	}

	gate.enabled = true;
	assert( shots[ 0 ].equals( shots[ 1 ] ), `${ n }: picture changed by the gate` );
	assert( shots[ 0 ].equals( shots[ 2 ] ), `${ n }: picture changed after the gate was used` );

}

console.log( 'PASS pictures identical with and without the gate, and after a skipped frame' );

// ---- no useful limit, or a camera below it: assume water
app.extremeSea.active = true;
assert.equal( highest( 0 ), Infinity );
app.extremeSea.active = false;
assert( Number.isFinite( highest( 0 ) ) );
assert.equal( run( { cameraPos: { value: { y: 12 } } }, 8, 8, 0, 12 ), false );
assert.equal( run( { cameraPos: { value: { y: NaN } } }, 8, 8, 0, 12 ), false );
assert.deepEqual( errors, [], 'WebGPU errors' );
console.log( 'PASS extreme sea and low cameras always draw it' );
process.exit( 0 );
