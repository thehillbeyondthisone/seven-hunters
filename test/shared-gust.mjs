// Turf, rain, spray and sound share one gust: the shaders and the script must agree on it, it
// must travel downwind, and no change of wind speed may move it. (The rain: sea-weather-render.)
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { ComputeKernel } from '../src/engine/gpu/Compute.js';
import { StorageBuffer } from '../src/engine/gpu/Texture.js';
import { ShaderModule } from '../src/engine/gpu/Shader.js';
import { readBuffer } from '../src/engine/gpu/Readback.js';
import { G } from '../src/engine/render/Frame.js';
import { gustAt, gustModule, lullLevel, GUST_SPEED } from '../src/weather/Gust.js';
import { MARITIME_TURF_WGSL } from '../src/world/flannan/MaritimeTurf.js';
import { SoundScape } from '../src/audio/SoundScape.js';

await GPU.init( { headless: true } ); GPU.syncPipelines = true;
const errors = []; GPU.device.addEventListener( 'uncapturederror', e => errors.push( e.error.message ) );
G.windDir.value.set( Math.SQRT1_2, - Math.SQRT1_2 );
const dir = G.windDir.value, N = 256, out = new StorageBuffer( { label: 'gusts', count: N, type: 'vec4f' } );
const turf = new ShaderModule( { name: 'turfGust', deps: [ gustModule ], code: MARITIME_TURF_WGSL } );
const probe = new ComputeKernel( { label: 'gust probe', modules: [ gustModule, turf ], bindings: { gustOut: { storage: out, access: 'read_write' } }, workgroupSize: [ 1, 1, 1 ], code: /* wgsl */`
@compute @workgroup_size( 1 ) fn main() {
	for ( var i = 0; i < ${ N }; i++ ) {
		let p = vec2f( f32( i % 16 ) * 23.0 - 180.0, f32( i / 16 ) * 21.0 - 160.0 );
		gustOut[ i ] = vec4f( p, gustAt( p, frame.time ), maritimeGust( p, frame.time ) );
	}
}` } );
const field = async () => { probe.dispatch( [ 1, 1, 1 ] ); GPU.submit(); return new Float32Array( await readBuffer( out.buffer ?? out, N * 16 ) ); };

for ( const time of [ 0, 41.7, 1000, 7200 ] ) {
	G.time.value = time; G.windSpeed.value = 9; const calm = await field();
	for ( let i = 0; i < N; i ++ ) {
		const [ x, z, gust, grass ] = calm.slice( i * 4, i * 4 + 4 ), here = gustAt( x, z, time, dir );
		assert.ok( Math.abs( gust - here ) < 2e-3, `shader and script agree at ${ x }, ${ z }, ${ time } s: ${ gust } ${ here }` );
		assert.ok( grass >= gust * .699 && grass <= gust * 1.301, 'the turf rises and falls inside the shared gust' );
	}
	G.windSpeed.value = 30; const gale = await field();
	assert.ok( calm.every( ( v, i ) => v === gale[ i ] ), 'the wind speed never moves the gusts' );
}
assert.deepEqual( errors, [] );

// a gust reaches a place 60 m downwind five seconds later
for ( let t = 0; t < 200; t += 7 ) assert.ok( Math.abs( gustAt( dir.x * 60, dir.y * 60, t + 60 / GUST_SPEED, dir ) - gustAt( 0, 0, t, dir ) ) < 1e-9, 'gusts travel downwind' );
const run = Array.from( { length: 36000 }, ( _, i ) => gustAt( 0, 0, i / 10, dir ) ), mean = run.reduce( ( a, b ) => a + b ) / run.length;
assert.ok( Math.min( ...run ) >= .05 && Math.max( ...run ) <= 1 && Math.abs( mean - .5 ) < .04, 'lulls, full gusts and an even average' );
assert.ok( run.every( ( v, i ) => ! i || Math.abs( v - run[ i - 1 ] ) < .06 ), 'no sudden steps' );

// the wind heard: follows the same gust, near silent in the lulls of a light wind but not of a gale
const sound = ( wind, windGust ) => {
	const s = new SoundScape( { flannan: true } ), node = () => ( { frequency: {}, gain: {} } ), end = new Error( 'mixed' ); let level;
	Object.assign( s, { muffle: [ node(), node() ], aboveOut: node(), under: node(), windLP: node(), _ramp() {}, _want() {},
		_bed( name, v ) { if ( name === 'wind' ) { level = v; throw end; } } } );
	Object.assign( s.env, { wind, gust: windGust } );
	try { s._mix( 0, 1 / 60 ); } catch ( e ) { if ( e !== end ) throw e; }
	return level;
};
for ( const wind of [ 6, 9, 21, 30 ] ) {
	const levels = [ .05, .3, .6, 1 ].map( g => sound( wind, g ) );
	assert.ok( levels.every( ( v, i ) => v > 0 && ( ! i || v > levels[ i - 1 ] ) ), 'the wind is louder in a gust' );
	const lull = levels[ 0 ] / levels[ 3 ];
	if ( wind < 10 ) assert.ok( lull < .08, 'a light wind falls nearly silent' ); else assert.ok( lull > .5, 'a gale never does' );
}
for ( const wind of [ 6, 9, 21, 30 ] ) assert.equal( lullLevel( 1, wind ), 1, 'the top of a gust keeps its mixed level' );
assert.ok( Number.isFinite( sound( 9, null ) ), 'a scene without a shared gust keeps its own' );
console.log( 'PASS shared gust: shaders match script, travels downwind, wind speed never moves it, lull level rises with the wind.' );
process.exit( 0 );