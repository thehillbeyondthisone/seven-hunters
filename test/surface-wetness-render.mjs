// Exercise the production rain response on the GPU, independently of scene
// lighting: read back linear albedo and roughness rather than judging a screenshot.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { UniformBlock, ShaderModule } from '../src/engine/gpu/Shader.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { readTexture } from '../src/engine/gpu/Readback.js';
import { G, setFrameCamera } from '../src/engine/render/Frame.js';
import { Group, Scene, Vector3, Color, PerspectiveCamera, PlaneGeometry, Mesh } from '../src/engine/index.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { Terrain } from '../src/world/Terrain.js';
import { SeaWeather } from '../src/weather/SeaWeather.js';
import { TOWER } from '../src/world/flannan/Station.js';

await GPU.init( { headless: true } ); GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );
const errors = []; GPU.device.addEventListener( 'uncapturederror', e => errors.push( e.error.message ) );
const weather = new SeaWeather( {
	scene: new Scene(), qs: new URLSearchParams(),
	terrain: { mesh: new Group() }, rocks: { group: new Group() }, village: { group: new Group() },
	terrainGPU: { module: new ShaderModule( { name: 'wetnessFixtureTerrain', code: 'fn terrainHeightAt( p: vec2f ) -> f32 { return 0.0; }' } ) },
	fft: { local: {}, swell: {}, updateSpectrumUniforms() {} },
	shore: { period: { value: 14 }, amplitude: { value: .4 } },
	sky: { sunDiskIntensity: { value: 1 } }, surface: { amplitude: { value: 1 }, foamCoverage: { value: 1 } },
} );
const fixture = new UniformBlock( 'WetnessFixture', {
	origin: [ 'vec3f', new Vector3( 100, 20, 100 ) ],
	normal: [ 'vec3f', new Vector3( 0, 1, 0 ) ],
	albedo: [ 'vec3f', new Color( .4, .25, .1 ) ],
	roughness: [ 'f32', .9 ], metalness: [ 'f32', 0 ], bypass: [ 'f32', 0 ],
} );
const F = fixture.fields, W = 64, H = 32;
const target = new RenderTarget( W, H, { colors: [ 'rgba32float' ] } );
const pass = new FullscreenPass( {
	label: 'rain-surface-fixture', modules: [ weather.module ], bindings: { fixture: { uniform: fixture } }, colorFormats: [ 'rgba32float' ],
	code: /* wgsl */`
fn fragment( in: FSIn ) -> vec4f {
	let p = fixture.origin + vec3f( in.uv.x * 4.0, 0.0, in.uv.y * 4.0 );
	var result = vec2f( 1.0, fixture.roughness );
	if ( fixture.bypass < .5 && seaWeather.wet > 0.0 && ! seaWeatherShelter( p ) ) {
		result = rainWetSurface( p, fixture.normal, fixture.roughness, fixture.metalness, seaWeather.wet, seaRainVelocity() );
	}
	return vec4f( fixture.albedo * result.x, result.y );
}`, } );
G.windDir.value.set( 1, 0 ); G.windSpeed.value = 18;
const draw = async () => {
	GPU.beginFrame(); pass.render( { colorViews: [ target.texture ], clear: [ 0, 0, 0, 0 ] } ); GPU.submit();
	return new Float32Array( ( await readTexture( target.texture ) ).data );
};
const mean = ( pixels, channel ) => pixels.reduce( ( sum, v, i ) => sum + ( i % 4 === channel ? v : 0 ), 0 ) / ( pixels.length / 4 );
F.bypass.value = 1; const reference = await draw(); F.bypass.value = 0;
weather.uniforms.fields.wet.value = 0;
assert.deepEqual( await draw(), reference, 'zero wetness is exact albedo/roughness identity' );
weather.uniforms.fields.wet.value = 1;
F.normal.value.set( 0, -1, 0 );
assert.deepEqual( await draw(), reference, 'downward faces do not collect rain' );
F.normal.value.set( 1, 0, 0 );
assert.deepEqual( await draw(), reference, 'vertical lee face is outside the rain trajectory' );
F.normal.value.set( -1, 0, 0 ); const windward = await draw();
assert.ok( mean( windward, 0 ) < mean( reference, 0 ) - .015, 'windward wall absorbs wind-driven rain' );
G.windDir.value.set( -1, 0 );
assert.deepEqual( await draw(), reference, 'reversing rain direction reverses wall exposure' );
G.windDir.value.set( 1, 0 ); F.normal.value.set( 0, 1, 0 );

// Keep the footprint inside each actual station shelter, including the lantern.
for ( const origin of [ [ -9, TOWER.floor + .8, 1 ], [ -3, TOWER.floor + .8, 7 ], [ 0, TOWER.deck + .5, 0 ] ] ) {
	F.origin.value.set( ...origin );
	// A 4 m footprint crosses the narrow tower boundary, so use a sufficiently
	// deep room footprint for the planar fixture and check its sheltered pixels.
	const sheltered = await draw();
	const x = origin[ 0 ] + .5 / W * 4, z = origin[ 2 ] + .5 / H * 4;
	assert.ok( x < 1 && z < 12, 'fixture begins inside the selected shelter' );
	assert.deepEqual( Array.from( sheltered.slice( 0, 4 ) ), Array.from( reference.slice( 0, 4 ) ), 'station interior retains its dry material' );
}
F.origin.value.set( 100, 20, 100 ); const stone = await draw();
assert.ok( stone.every( Number.isFinite ), 'wet output remains finite' );
assert.ok( mean( stone, 0 ) < mean( windward, 0 ), 'upward surface catches more rain than the wall' );
assert.ok( mean( stone, 3 ) > .6 && mean( stone, 3 ) < .9, 'rough stone gains a satin sheen and retains micro roughness' );
assert.deepEqual( await draw(), stone, 'world-anchored wetting is deterministic' );
G.time.value = 5000;
assert.deepEqual( await draw(), stone, 'held wetting has no time-based shimmer' );
const values = Array.from( stone ).filter( ( _, i ) => i % 4 === 0 );
assert.ok( Math.max( ...values ) - Math.min( ...values ) > .002, 'wetting has smoothly broken coverage' );
let maxNeighbour = 0;
for ( let y = 0; y < H; y++ ) for ( let x = 1; x < W; x++ ) maxNeighbour = Math.max( maxNeighbour, Math.abs( stone[ ( y * W + x ) * 4 ] - stone[ ( y * W + x - 1 ) * 4 ] ) );
assert.ok( maxNeighbour < .006, 'coverage changes smoothly in world space' );
F.metalness.value = 1; const metal = await draw();
assert.ok( mean( metal, 0 ) > mean( stone, 0 ) + .04, 'metal does not absorb light like porous stone' );
F.metalness.value = 0; F.roughness.value = .7; const smootherStone = await draw();
assert.ok( mean( smootherStone, 3 ) < mean( stone, 3 ) - .1, 'wetting preserves the difference between material roughnesses' );

for ( const roughness of [ .04, .2, .5, .9, 1 ] ) for ( const metalness of [ 0, .5, 1 ] ) for ( const wetness of [ .1, .5, 1, 2 ] ) {
	F.roughness.value = roughness; F.metalness.value = metalness; weather.uniforms.fields.wet.value = wetness;
	const pixels = await draw();
	for ( let i = 0; i < pixels.length; i += 4 ) {
		assert.ok( pixels[ i ] >= .28 && pixels[ i ] <= .400001, 'bounded nonnegative absorption' );
		assert.ok( pixels[ i + 3 ] >= .039999 && pixels[ i + 3 ] <= roughness + .000001, 'roughness stays bounded by the original material' );
	}
}
F.roughness.value = .9; F.metalness.value = 0; weather.uniforms.fields.wet.value = 0;
assert.deepEqual( await draw(), reference, 'drying/reset removes the effect without temporal residue' );

// Exercise the actual terrain surface and the installed weather suffix through
// MeshShader. Its displaced-grid vertex normal points upward, while the macro
// heightfield normal faces downwind. Reading only the helper would miss this.
const terrainScene = new Scene();
const terrain = new Terrain( {
	scene: terrainScene, terrainData: { size: 16, boundsFor: () => [ 20, 20 ] }, sunShadow: false, gridSize: 2,
	terrainGPU: { module: new ShaderModule( {
		name: 'wetnessMacroTerrain', bindings: { fixture: { uniform: fixture } }, code: /* wgsl */`
fn terrainHeightAt( p: vec2f ) -> f32 { return 20.0; }
fn terrainNormalRock( p: vec2f ) -> vec4f { return vec4f( fixture.normal.xz, 0.0, 1.0 ); }
fn terrainSplat( p: vec2f ) -> vec4f { return vec4f( 0.0, .85, 0.0, 0.0 ); }
fn terrainSunShadowAt( p: vec3f ) -> f32 { return 1.0; }
`, } ) },
} );
terrainScene.remove( terrain.mesh );
const material = terrain.material;
material.attributes = {};
material.vertex = 'v.useWorld = true; v.worldPos = v.position + vec3f( 100.0, 20.0, 100.0 ); v.worldNormal = vec3f( 0.0, 1.0, 0.0 );';
material.lit = false;
material.output = 'r.color = vec4f( s.albedo, s.roughness );';
material.uniforms.maritime.value = 1;
const panel = new Mesh( new PlaneGeometry( 2, 2 ), material ); panel.frustumCulled = false; terrainScene.add( panel );
SeaWeather.prototype.installWetSurfaces.call( {
	module: weather.module,
	app: { terrain: { mesh: panel }, rocks: { group: new Group() }, village: { group: new Group() } },
} );
const terrainTarget = new RenderTarget( 32, 32, { colors: [ 'rgba32float', 'rgba16float', 'rgba8unorm' ], depth: 'depth32float' } );
const renderer = new MeshRenderer(), camera = new PerspectiveCamera( 40, 1, .1, 10 );
camera.position.set( 100, 20, 104 ); camera.lookAt( 100, 20, 100 );
const drawTerrain = async () => {
	GPU.beginFrame(); setFrameCamera( camera, 32, 32 );
	renderer.render( terrainScene, { camera, kind: 'main',
		colorViews: terrainTarget.textures.map( t => t.view() ), colorFormats: terrainTarget.formats,
		clearColors: [ [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ] ],
		depthView: terrainTarget.depthTexture.view(), depthFormat: 'depth32float', clearDepth: 0,
	} );
	GPU.submit(); return new Float32Array( ( await readTexture( terrainTarget.texture ) ).data );
};
F.normal.value.set( .995, .1, 0 );
const dryLeeTerrain = await drawTerrain(); weather.uniforms.fields.wet.value = 1;
assert.deepEqual( await drawTerrain(), dryLeeTerrain, 'terrain rain uses its lee-facing macro normal rather than the up-facing vertex normal' );
F.normal.value.set( -.995, .1, 0 ); weather.uniforms.fields.wet.value = 0;
const dryFacingTerrain = await drawTerrain(); weather.uniforms.fields.wet.value = 1;
const wetFacingTerrain = await drawTerrain();
assert.ok( mean( wetFacingTerrain, 0 ) < mean( dryFacingTerrain, 0 ) - .001, 'actual terrain material responds on its rain-facing slope' );
assert.ok( wetFacingTerrain.every( Number.isFinite ), 'installed terrain material remains finite' );
const validation = await GPU.device.popErrorScope(); assert.equal( validation, null ); assert.deepEqual( errors, [] );
console.log( 'PASS native rain wetness: dry/reset identity, station shelter, downward/lee exposure, wind direction, porous vs metal response, roughness, smooth deterministic coverage, finite bounds and actual terrain macro-normal integration.' );
GPU.device.destroy();
