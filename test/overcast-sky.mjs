// The overcast control must leave clear weather untouched, turn the whole sky an even
// cool grey, keep a storm at sunset readable and stay dark at night.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { ComputeKernel } from '../src/engine/gpu/Compute.js';
import { StorageBuffer } from '../src/engine/gpu/Texture.js';
import { readBuffer } from '../src/engine/gpu/Readback.js';
import '../src/engine/render/Frame.js'; // registers the shared frame uniforms
import { Atmosphere } from '../src/sky/Atmosphere.js';
import { Environment } from '../src/sky/Environment.js';
import { Vector3 } from '../src/engine/index.js';

await GPU.init( { headless: true } );
GPU.syncPipelines = true;
const errors = [];
GPU.device.addEventListener( 'uncapturederror', e => errors.push( e.error.message ) );
GPU.device.pushErrorScope( 'validation' );
const atmosphere = new Atmosphere();
const lum = c => c[ 0 ] * .2126 + c[ 1 ] * .7152 + c[ 2 ] * .0722;
// The sky as every consumer reads it: 24 bearings from the sun by 8 heights.
const B = 24, R = 8, samples = new StorageBuffer( { label: 'skySamples', count: B * R, type: 'vec4f' } );
const probe = new ComputeKernel( { label: 'sky probe', modules: [ atmosphere.module ], bindings: { skyOut: { storage: samples, access: 'read_write' } }, workgroupSize: [ 1, 1, 1 ], code: /* wgsl */`
@compute @workgroup_size( 1 ) fn main() {
	for ( var i = 0; i < ${ B * R }; i++ ) {
		let a = f32( i % ${ B } ) / ${ B }.0 * TWO_PI; let y = 0.02 + 0.97 * f32( i / ${ B } ) / ${ R - 1 }.0;
		skyOut[ i ] = vec4f( atmosphereSkyLuminance( vec3f( cos( a ) * sqrt( 1.0 - y * y ), y, sin( a ) * sqrt( 1.0 - y * y ) ) ),
			luminance( atmosphereSkyLuminance( vec3f( cos( a ) * 0.8, -0.6, sin( a ) * 0.8 ) ) ) ); // w: looking down
	}
}` } );

async function sky( sunY, overcast ) {
	atmosphere.sunDir.value.set( Math.sqrt( 1 - sunY * sunY ), sunY, 0 );
	atmosphere.overcast.value = overcast;
	// Two rounds: the second readback always belongs to this sky.
	for ( let i = 0; i < 2; i ++ ) {
		atmosphere.skyIrradiance = null; atmosphere._irrTimer = 0;
		for ( let k = 0; k < 100 && ! atmosphere.skyIrradiance; k ++ ) {
			GPU.beginFrame(); atmosphere.update( 1 / 60, 90 ); GPU.submit();
			await GPU.queue.onSubmittedWorkDone(); await new Promise( r => setTimeout( r, 2 ) );
		}
	}
	GPU.beginFrame(); probe.dispatch( 1 ); GPU.submit(); await GPU.queue.onSubmittedWorkDone();
	const data = await readBuffer( samples, B * R * 16 ), raw = Array.from( new Float32Array( data.buffer || data ) );
	const at = i => raw.slice( i * 4, i * 4 + 3 );
	return { raw, irradiance: atmosphere.skyIrradiance, horizon: atmosphere.horizon, above: Array.from( { length: B * R }, ( _, i ) => at( i ) ), sunward: at( 0 ), away: at( B / 2 ), zenith: at( B * ( R - 1 ) ), below: raw[ 3 ] };
}

{
	// Reflections are rebuilt at once only when the weather is cut. A storm coming on, however
	// bright its deck or slow the frame rate, must keep to one small step per frame.
	const refresh = ( greys ) => {
		let steps = 0; const atmosphere = { sunDir: { value: new Vector3( 0, 1, 0 ) }, greyness: greys[ 0 ] };
		const e = Object.assign( Object.create( Environment.prototype ), { sky: { atmosphere }, lastSun: new Vector3( 0, 1, 0 ), lastOvercast: 0, prevOvercast: 0,
			timer: 3, interval: 3, step: - 1, primed: true, steps: Array.from( { length: 16 }, () => () => steps ++ ) } );
		e.update( 0, true );
		let most = 0, total = 0;
		for ( const g of greys ) { atmosphere.greyness = g; steps = 0; e.update( 1 / 20 ); most = Math.max( most, steps ); total += steps; }
		return { most, total };
	};
	const ramp = refresh( Array.from( { length: 100 }, ( _, i ) => 7 * i / 99 ) );
	assert.equal( ramp.most, 1, 'a storm coming on refreshes reflections a step at a time' );
	assert.ok( ramp.total > 60, 'and keeps refreshing them all the way' );
	assert.equal( refresh( [ 0, 0, 1, 1 ] ).most, 16, 'a cut to other weather refreshes them at once' );
}
const table = [];
for ( const [ name, sunY ] of [ [ 'midday', .16 ], [ 'low', .07 ], [ 'sunset storm', .005 ], [ 'dusk', - .06 ], [ 'night', - .5 ] ] ) {
	const clear = await sky( sunY, 0 ), grey = await sky( sunY, 1 ), part = await sky( sunY, .5 ), again = await sky( sunY, 0 );
	table.push( { name, clear: + lum( clear.irradiance ).toFixed( 4 ), grey: + lum( grey.irradiance ).toFixed( 4 ), rgb: grey.irradiance.map( v => + v.toFixed( 4 ) ).join( ' ' ) } );
	assert.ok( clear.raw.every( ( v, i ) => v === again.raw[ i ] ), `${ name }: clear weather returns exactly` );
	assert.ok( grey.above.flat().every( v => Number.isFinite( v ) && v >= 0 ) );
	if ( name === 'night' ) { assert.ok( lum( grey.irradiance ) < .0005, 'cloud adds no light at night' ); continue; }
	for ( const c of [ ...grey.above, grey.irradiance, grey.horizon ] ) {
		assert.ok( Math.max( ...c ) / Math.min( ...c ) < 1.35, `${ name }: the overcast is close to neutral in every direction` );
		assert.ok( c[ 2 ] >= c[ 0 ], `${ name }: and never warm` );
	}
	assert.ok( Math.abs( lum( grey.sunward ) / lum( grey.away ) - 1 ) < .02, `${ name }: no bright side toward the hidden sun` );
	assert.ok( grey.below < lum( grey.away ) * .15, `${ name }: the dark ground does not light things from below` );
	const slope = lum( grey.zenith ) / lum( grey.away );
	assert.ok( slope > 1.1 && slope < 1.7, `${ name }: a little brighter overhead (${ slope.toFixed( 2 ) })` );
	assert.ok( lum( part.irradiance ) > Math.min( lum( clear.irradiance ), lum( grey.irradiance ) ) * .99 && lum( part.irradiance ) < Math.max( lum( clear.irradiance ), lum( grey.irradiance ) ) * 1.01, `${ name }: half overcast lies between` );
}
// A scene set late in the day asks for more light through the deck: brighter, same grey.
const plain = await sky( .005, 1 ); atmosphere.overcastLight.value = 4;
const lifted = await sky( .005, 1 ), untouched = await sky( .005, 0 ); atmosphere.overcastLight.value = 1;
assert.ok( lifted.irradiance.every( ( v, i ) => Math.abs( v / plain.irradiance[ i ] - 4 ) < .05 ), 'the lift is even' );
assert.deepEqual( untouched.raw, ( await sky( .005, 0 ) ).raw, 'and does nothing to a clear sky' );
console.table( table );
const [ midday, low, sunset, dusk ] = table.map( r => r.grey );
assert.ok( midday > low && low > sunset && sunset > dusk, 'the grey follows the hour' );
assert.ok( sunset > table[ 2 ].clear * .4, 'a storm at sunset is not black' );
const error = await GPU.device.popErrorScope();
assert.equal( error, null, error?.message ); assert.deepEqual( errors, [] );
console.log( 'PASS overcast sky: clear weather exact, neutral and even grey, follows the hour, dark at night.' );
process.exit( 0 );
