// Exercise the real water vertex shader and shore run-up at low shore and a
// dry 48 m ridge. The former lifted the ocean to 47.9 m on the dry ridge.
import './headless.mjs';
import assert from 'node:assert/strict';
import { CDLOD } from '../src/core/CDLOD.js';
import { WaterSurface } from '../src/ocean/WaterSurface.js';
import { ShoreWaves } from '../src/ocean/ShoreWaves.js';
import { OceanFFT } from '../src/ocean/OceanFFT.js';
import { ComputeKernel, GPU, G, readBuffer, ShaderModule, StorageBuffer, Texture, UniformBlock } from '../src/engine/webgpu.js';

await GPU.init( { headless: true } );
const errors = []; GPU.device.addEventListener( 'uncapturederror', e => errors.push( e.error.message ) ); GPU.device.pushErrorScope( 'validation' );
const terrain = { module: new ShaderModule( { name: 'dryLandTerrain', code: `
fn terrainHeightAt( p: vec2f ) -> f32 { return select( .05, 48.0, abs( p.x ) > 50.0 ); }
fn terrainNormalRockLevel( p: vec2f, level: f32 ) -> vec4f { return vec4f( 0.0, 0.0, 0.0, 1.0 ); }
fn terrainShoreSample( p: vec2f ) -> vec4f { return vec4f( 0.0, 1.0, 0.0, 0.0 ); }
` } ) };
const surface = new WaterSurface( { fft: new OceanFFT( null ), cdlod: new CDLOD(),
	foamTexture: new Texture( { width: 1, height: 1, format: 'rgba8unorm', data: new Uint8Array( 4 ) } ) } );
surface.terrain = terrain; surface.shore = new ShoreWaves( terrain ); surface.amplitude.value = 0; surface.coastalSafe.value = 1;
const wash = new UniformBlock( 'TestWash', { height: [ 'f32', 0 ] } );
surface.coastal = { module: new ShaderModule( { name: 'dryLandWash', uniforms: wash, uniformName: 'wash', code: `
fn coastalSample( p: vec2f ) -> vec4f { return vec4f( wash.height, 0.0, 0.0, 0.0 ); }
fn coastalNormal( p: vec2f ) -> vec3f { return vec3f( 0.0, 1.0, 0.0 ); }
` } ) };
const samples = new StorageBuffer( { label: 'dry-land vertices', count: 3, type: 'vec4f' } );
const probe = new ComputeKernel( { label: 'Dry-land water vertices', modules: [ surface.module ], bindings: { samples: { storage: samples, access: 'read_write' } },
	workgroupSize: [ 3, 1, 1 ], code: `@compute @workgroup_size( 3 ) fn main( @builtin( global_invocation_id ) id: vec3u ) {
	let points = array<vec2f, 3>( vec2f( 0.0 ), vec2f( 80.0, 0.0 ), vec2f( 160.0, 32.0 ) );
	let p = points[ id.x ]; let r = waterSurfaceVertex( vec4f( p, 8.0, 0.0 ), vec2f( 0.0 ) );
	let sw = shoreEvaluate( p, -terrainHeightAt( p ), terrainHeightAt( p ) );
	samples[ id.x ] = vec4f( r.position.y, terrainHeightAt( p ), sw.runup, sw.inland );
}` } );
await GPU.pipelinesReady();
let wetShore = false;
for ( const surge of [ 0, 6 ] ) for ( const time of [ 1, 2, 3, 6 ] ) {
	wash.fields.height.value = surge; G.time.value = time; G.seaLevel.value = 0;
	GPU.beginFrame(); probe.dispatch( 1 ); GPU.submit(); await GPU.queue.onSubmittedWorkDone();
	const values = new Float32Array( await readBuffer( samples, 3 * 16 ) );
	for ( const index of [ 1, 2 ] ) {
		assert( values[ index * 4 + 3 ] > values[ index * 4 + 2 ] + 100, 'ridge is far beyond the actual swash front' );
		assert( Math.abs( values[ index * 4 ] - surge ) < .001, 'unreached high ground cannot lift sea triangles above mean water / authored surge' );
	}
	if ( surge === 0 && values[ 0 ] > values[ 1 ] ) wetShore = true;
	if ( surge ) assert( Math.abs( values[ 0 ] - surge ) < .05, 'authored coastal surge still contributes above the small shoreline wave' );
}
assert( wetShore, 'the reached low shore still receives its run-up film' );
assert.equal( await GPU.device.popErrorScope(), null ); assert.deepEqual( errors, [] );
console.log( 'PASS native water vertex regression: no highland swash triangles, reached shoreline film retained and authored surge preserved.' );
process.exit( 0 );
