// Automatic resolution: simulated machines (fast, slow, CPU-bound, capped, throttled, recovering),
// then the GPU frame timer on the real device. Run: node test/adaptive-resolution.mjs
import './headless.mjs';
import assert from 'node:assert/strict';

const { AdaptiveResolution, FrameTimer, BUDGET } = await import( '../src/core/AdaptiveResolution.js' );
const { GPU } = await import( '../src/engine/gpu/GPU.js' );

// A machine with vsync. gpu( t ): GPU ms at full resolution; the shape of the cost against the scale
// was measured in the game (12.4 / 10.4 / 8.7 / 6.8 ms at 1 / .85 / .7 / .5).
const cost = ( full, s ) => full * ( 0.38 + 0.62 * s * s );
function play( { gpu, cpu = 5, hz = 60, seconds = 60, timed = true, ceiling = 1, active = () => true, spike = () => 0, throttle = 0 } ) {

	const r = new AdaptiveResolution( { ceiling } ), changes = [], refresh = 1000 / hz;
	let t = 0, scale = ceiling, n = 0;
	while ( t < seconds * 1000 ) {

		const g = cost( gpu( t / 1000 ), scale ) * ( 1 + 0.03 * Math.sin( n * 1.7 ) );
		const busy = Math.max( g, cpu ) + spike( n );
		const interval = throttle || Math.ceil( busy / refresh - 1e-6 ) * refresh;
		t += interval;
		n ++;
		const next = r.update( { interval, gpu: timed && n % 2 ? g : null, timed, active: active( t / 1000 ) } );
		if ( next !== null ) changes.push( { t: t / 1000, scale: scale = next } );

	}

	return { changes, scale, r };

}

const steady = ( ms ) => () => ms;

// --- a machine that keeps up never changes
assert.deepEqual( play( { gpu: steady( 12.4 ), seconds: 300 } ).changes, [], 'a card inside the budget keeps full resolution' );
assert.deepEqual( play( { gpu: steady( 12.4 ), hz: 144, seconds: 300 } ).changes, [], 'a 144 Hz screen loses no sharpness' );
assert.deepEqual( play( { gpu: steady( 12.4 ), spike: ( n ) => n % 200 === 0 ? 90 : 0, seconds: 120 } ).changes, [], 'single slow frames change nothing' );

// --- a slow card settles at once and stays there
for ( const ms of [ 17.5, 19, 21, 24, 27, 40, 80 ] ) {

	const { changes, scale } = play( { gpu: steady( ms ), seconds: 600 } );
	assert.ok( changes.length >= 1 && changes.length <= 2, `${ ms } ms: settles in one or two changes, not ${ changes.length }` );
	assert.ok( changes.at( - 1 ).t < 6, `${ ms } ms: settles within seconds` );
	if ( cost( ms, 0.6 ) < BUDGET * 0.95 ) assert.ok( cost( ms, scale ) < BUDGET, `${ ms } ms: holds 60 frames a second at ${ scale }` );
	else assert.equal( scale, 0.6, `${ ms } ms: stops at the lowest level` );

}

// --- late frames that the card does not explain
assert.deepEqual( play( { gpu: steady( 10 ), cpu: 30, seconds: 120 } ).changes, [], 'a slow CPU does not cost sharpness' );
assert.deepEqual( play( { gpu: steady( 12 ), hz: 30, seconds: 120 } ).changes, [], 'nor does a 30 Hz screen' );
for ( const throttle of [ 120, 375, 1000 ] ) assert.deepEqual( play( { gpu: steady( 70 ), throttle, seconds: 120 } ).changes, [], 'nor a throttled tab, whose card slows down too' );
assert.deepEqual( play( { gpu: steady( 40 ), active: () => false } ).changes, [], 'nothing changes while hidden or in a headset' );

// --- a heavy passage, then an easy one
{
	const { changes, scale } = play( { gpu: ( t ) => t < 60 ? 24 : 9, seconds: 180 } );
	const lowest = Math.min( ...changes.map( ( c ) => c.scale ) );
	assert.ok( lowest < 1, 'lowered in the heavy passage' );
	assert.equal( scale, 1, 'full resolution comes back' );
	assert.ok( changes.every( ( c, i ) => ! i || c.t < 60 || c.scale > changes[ i - 1 ].scale ), 'and only rises once there is room' );
	assert.ok( changes.find( ( c ) => c.t > 60 ).t > 69, 'after ten seconds of clear room' );
}

// full resolution also comes back where frames are always late for another reason
for ( const [ why, limit ] of [ [ 'a 50 Hz screen', { hz: 50 } ], [ 'a slow CPU', { cpu: 30 } ] ] ) {

	const { changes, scale } = play( { gpu: ( t ) => t < 60 ? 34 : 9, seconds: 180, ...limit } );
	assert.ok( changes.length > 1 && scale === 1, `a heavy passage does not cost sharpness for good with ${ why }` );

}

// a minute in another tab arrives as one long gap: it is not a minute of spare time
{
	const r = new AdaptiveResolution(), run = ( ms, gpu ) => { let out = null; for ( let t = 0; t < ms; t += 17 ) out = r.update( { interval: Math.max( 17, gpu ), gpu } ) ?? out; return out; };
	assert.ok( run( 3000, 24 ) < 1, 'lowered' );
	run( 1000, 8 );
	assert.equal( r.update( { interval: 60000, gpu: 8 } ), null, 'coming back to the page does not raise it at once' );
	assert.equal( run( 9000, 8 ), null, 'the ten seconds start again after the gap' );
	assert.ok( run( 5000, 8 ) > 0, 'then it rises' );
}

// --- a load that swings between the two: raises come further and further apart
{
	const { changes } = play( { gpu: ( t ) => t % 24 < 14 ? 9 : 22, seconds: 1200 } );
	const early = changes.filter( ( c ) => c.t < 300 ).length, late = changes.filter( ( c ) => c.t > 900 ).length;
	assert.ok( late <= 2 && late < early, `a swinging load stops causing changes (${ early } then ${ late } per five minutes)` );
}

// --- without GPU times
{
	const slow = play( { gpu: steady( 19 ), timed: false, seconds: 120 } );
	assert.ok( slow.changes.length && cost( 19, slow.scale ) < BUDGET, 'lowering works without GPU times' );
	const bound = play( { gpu: steady( 10 ), cpu: 30, timed: false, seconds: 120 } );
	assert.equal( bound.scale, 1, 'when it brings nothing, full resolution comes back' );
	assert.ok( bound.changes.length <= 3, 'and it stops trying' );
}

// --- a phone starts at 70% and never goes above it
{
	assert.deepEqual( new AdaptiveResolution( { ceiling: 0.7 } ).levels, [ 0.7, 0.6 ] );
	assert.ok( play( { gpu: ( t ) => t < 30 ? 40 : 5, ceiling: 0.7, seconds: 120 } ).changes.every( ( c ) => c.scale <= 0.7 ) );
}

// --- switched off, and on again
{
	const { r } = play( { gpu: steady( 40 ) } );
	r.enabled = false;
	for ( let i = 0; i < 600; i ++ ) assert.equal( r.update( { interval: 50, gpu: 45 } ), null );
	r.reset();
	assert.equal( r.scale, 1, 'switching it on starts from full resolution' );
}

// --- the frame timer: real GPU work, measured from the first pass to the last
await GPU.init( {} );
const problems = [];
GPU.device.addEventListener( 'uncapturederror', ( e ) => problems.push( e.error.message ) );
const timer = new FrameTimer();
if ( timer.enabled ) {

	const buffer = GPU.device.createBuffer( { size: 4, usage: GPUBufferUsage.STORAGE } );
	const pipeline = GPU.device.createComputePipeline( { layout: 'auto', compute: { module: GPU.device.createShaderModule( { code: /* wgsl */`
@group( 0 ) @binding( 0 ) var<storage, read_write> o: array<atomic<u32>>;
@compute @workgroup_size( 64 ) fn main( @builtin( global_invocation_id ) id: vec3u ) {
	var x = f32( id.x ); for ( var i = 0; i < 400; i ++ ) { x = sin( x ) * 1.7 + 0.3; } if ( x > 9.0 ) { atomicAdd( &o[ 0 ], 1u ); }
}` } ) } } );
	const group = GPU.device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer } } ] } );
	const measure = async ( groups ) => {

		const times = [];
		for ( let i = 0; i < 24; i ++ ) {

			timer.begin();
			GPU.beginFrame();
			for ( const label of [ 'first', 'second' ] ) GPU.computePass( label, ( pass ) => { pass.setPipeline( pipeline ); pass.setBindGroup( 0, group ); pass.dispatchWorkgroups( groups ); } );
			GPU.submit();
			await GPU.queue.onSubmittedWorkDone();
			await new Promise( ( r ) => setTimeout( r, 1 ) );
			const ms = timer.take();
			if ( ms !== null ) times.push( ms );

		}

		assert.ok( times.length > 10, 'results keep arriving' );
		return times.sort( ( a, b ) => a - b )[ times.length >> 1 ];

	};

	await measure( 2000 );
	const small = await measure( 2000 ), large = await measure( 40000 );
	assert.ok( large > small * 4, `twenty times the work takes far longer (${ small.toFixed( 3 ) } then ${ large.toFixed( 3 ) } ms)` );
	assert.equal( timer.take(), null, 'each result is reported once' );

}

assert.deepEqual( problems, [] );
console.log( `PASS automatic resolution: fast, slow, CPU-bound, capped, throttled, swinging and untimed machines; GPU frame timer ${ timer.enabled ? 'measured' : 'unavailable here' }.` );
process.exit( 0 );
