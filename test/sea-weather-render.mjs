// Compile and draw the new materials on WebGPU before the much slower full-scene review.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { ShaderModule } from '../src/engine/gpu/Shader.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { readTexture } from '../src/engine/gpu/Readback.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { Material } from '../src/engine/render/Material.js';
import { SunShadows } from '../src/engine/render/Shadows.js';
import { setFrameCamera, G } from '../src/engine/render/Frame.js';
import { CliffSurge } from '../src/ocean/CliffSurge.js';
import { SeaWeather } from '../src/weather/SeaWeather.js';
import { gustAt } from '../src/weather/Gust.js';
import { TOWER } from '../src/world/flannan/Station.js';
import { createLanternGlass } from '../src/world/flannan/StationMaterials.js';
import { craftMesh } from '../src/world/flannan/KeeperCraft.js';
import * as E from '../src/engine/index.js';

await GPU.init( { headless: true } );
GPU.syncPipelines = true;
const errors = [];
GPU.device.addEventListener( 'uncapturederror', ( e ) => errors.push( e.error.message ) );
GPU.device.pushErrorScope( 'validation' );
const terrain = {
	heightAt: ( x, z ) => Math.hypot( x, z ) < 60 ? 16 : - 12,
	landing: ( name ) => ( { stage: { x: name === 'west' ? - 60 : 60, z: 0 }, dir: [ name === 'west' ? - 1 : 1, 0 ] } ),
};
const terrainGPU = { module: new ShaderModule( { name: 'testCliffTerrain', code: 'fn terrainHeightAt( xz: vec2f ) -> f32 { return select( -12.0, 16.0, length( xz ) < 60.0 ); }' } ) };
const scene = new E.Scene(), camera = new E.PerspectiveCamera( 65, 1.5, 0.1, 1000 );
camera.position.set( - 90, 18, 28 ); camera.lookAt( - 60, 4, 0 );
const shore = { period: { value: 14 }, amplitude: { value: 0.4 } };
const surge = new CliffSurge( { scene, terrain, terrainGPU, shore, spray: { emit() {} } } );
const wet = new E.Mesh( new E.BoxGeometry( 5, 5, 5 ), new Material( { name: 'weather test stone', color: 0xccccaa } ) );
wet.position.set( - 62, 2, 0 ); scene.add( wet );
const root = new E.Group(); root.add( wet ); scene.add( root );
const app = { scene, camera, qs: new URLSearchParams( 'weatherPreview' ), terrain: { mesh: root }, terrainGPU,
	rocks: { group: new E.Group() }, village: { group: new E.Group() },
	fft: { local: {}, swell: {}, updateSpectrumUniforms() {} }, shore,
	sky: { sunDiskIntensity: { value: 1 } }, atmosphere: { overcast: { value: 0 } },
	surface: { amplitude: { value: 1 }, foamCoverage: { value: 1 } },
};
const pane = new E.Mesh( new E.PlaneGeometry( .78, 2.8 ), createLanternGlass() );
pane.position.set( -5.9, TOWER.floor + 1.62, -1.2 );
app.village.station = { moving: { glass: pane, doors: [] } };
const boards = new E.Mesh( new E.BoxGeometry( 3, .1, 2 ), new Material( { name: 'test floor', color: 0x886633 } ) );
boards.position.set( -6.5, TOWER.floor - .05, -.5 ); root.add( boards );
app.village.materials = { stationFloor: boards.material };
const keeper = app.keeperHands = { hands: [ { sleeve: craftMesh( 'keeperForearm' ), upperSleeve: craftMesh( 'keeperForearm' ) } ], group: new E.Group() };
const arm = keeper.hands[ 0 ].sleeve;
const originalCloth = arm.material;
keeper.group.add( arm );
const weather = new SeaWeather( app );
const target = new RenderTarget( 240, 160, { colors: [ 'rgba16float', 'rgba16float', 'rgba8unorm' ], depth: 'depth32float' } );
const renderer = new MeshRenderer();
const shadows = new SunShadows();
G.time.value = 29; G.sunColor.value.setRGB( 1, 1, 1 ); G.skyIrradiance.value.setRGB( 0.3, 0.4, 0.5 );
for ( let i = 0; i < 3; i ++ ) {
	GPU.beginFrame(); G.dt.value = 1 / 60;
	weather.update( 1 / 60 ); surge.update( 1 / 60, camera, weather.state );
	setFrameCamera( camera, 240, 160 );
	shadows.render( scene, renderer, shadows.update( camera, G.sunDir.value ) );
	renderer.render( scene, { camera, kind: 'main', colorViews: target.textures.map( ( t ) => t.view() ), colorFormats: target.formats,
		clearColors: [ [ 0.05, 0.1, 0.12, 1 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ] ], depthView: target.depthTexture.view(), depthFormat: 'depth32float', clearDepth: 0 } );
	GPU.submit(); await GPU.pipelinesReady(); await GPU.queue.onSubmittedWorkDone();
}
assert.ok( renderer.stats.draws >= 3, 'cliff sheet, rain and wet stone all draw' );

// Look out from the keepers' room using the actual rain shader. A sheltered
// listener must still see the shower beyond the opening; a view clipped to the
// dry metre around that same listener must contain no drops.
const rainScene = new E.Scene(); rainScene.add( weather.rain );
camera.position.set( -5, TOWER.floor + 1.62, 2 );
camera.lookAt( -5, camera.position.y, -20 );
weather.uniforms.fields.rain.value = 1;
const rainPixels = async ( far ) => {
	camera.far = far; camera.updateProjectionMatrix();
	GPU.beginFrame(); setFrameCamera( camera, 240, 160 );
	renderer.render( rainScene, { camera, kind: 'main', colorViews: target.textures.map( ( t ) => t.view() ), colorFormats: target.formats,
		clearColors: [ [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ] ], depthView: target.depthTexture.view(), depthFormat: 'depth32float', clearDepth: 0 } );
	GPU.submit(); await GPU.pipelinesReady(); await GPU.queue.onSubmittedWorkDone();
	const bits = new Uint16Array( ( await readTexture( target.texture ) ).data );
	let count = 0;
	for ( let i = 0; i < bits.length; i += 4 ) if ( bits[ i ] || bits[ i + 1 ] || bits[ i + 2 ] ) count ++;
	return count;
};
assert.ok( await rainPixels( 30 ) > 20, 'outside rain remains visible when looking out from the sheltered room' );
assert.equal( await rainPixels( 1 ), 0, 'the sheltered space around the listener stays dry' );
// A drop at the eye would cover the view as a broad smear, so none is drawn that near,
// wherever the shower happens to be. A little farther off they still are.
{
	const indoors = camera.position.clone(), offset = weather.uniforms.fields.rainOffset.value, was = offset.clone();
	camera.position.set( 0, TOWER.floor + 8, -20 ); camera.lookAt( 0, camera.position.y, -40 );
	const half = Math.tan( camera.fov * Math.PI / 360 ), reach = .39 / Math.hypot( 1, half, half * camera.aspect ); // its corners lie 39 cm away
	assert.ok( reach > camera.near * 1.5, 'there is space to check' );
	let near = 0, beyond = 0;
	for ( let i = 0; i < 150; i ++ ) { offset.set( i * 7.31 % 24, i * 3.77 % 24, i * 5.93 % 24, 0 ); near += await rainPixels( reach ); if ( i < 10 ) beyond += await rainPixels( 3 ); }
	assert.equal( near, 0, 'no drop is drawn at the eye' );
	assert.ok( beyond > 100, 'drops a step away are' );
	offset.copy( was ); camera.position.copy( indoors ); camera.lookAt( -5, camera.position.y, -20 );
}// Late in a long session a gust must not re-place the drops: they move only by
// the distance travelled this frame, and the clock alone moves nothing.
const rainImage = async () => { await rainPixels( 30 ); return new Uint16Array( ( await readTexture( target.texture ) ).data ); };
const early = await rainImage(); G.time.value = 1800;
const late = await rainImage();
assert.ok( early.every( ( v, i ) => v === late[ i ] ), 'the session clock alone does not move the rain' );
const offset = weather.uniforms.fields.rainOffset.value, wrapped = d => d - 24 * Math.round( d / 24 );
const winds = new Set(), leans = []; weather.select( 'settled' );
for ( let i = 0; i < 600; i ++ ) {
	const from = offset.clone(), dt = i % 50 ? 1 / 60 : .25; // includes a slow frame
	G.time.value += dt; weather.update( dt );
	const drift = weather.uniforms.fields.rainWind.value, lean = drift.length() / ( G.windSpeed.value * .45 );
	winds.add( drift.x.toFixed( 3 ) ); leans.push( lean );
	assert.ok( Math.abs( lean - .8 - .4 * gustAt( app.camera.position.x, app.camera.position.z, G.time.value, G.windDir.value ) ) < 1e-6, 'the rain leans with the shared gust' );
	for ( const [ moved, speed ] of [ [ offset.x - from.x, drift.x ], [ offset.y - from.y, -19 ], [ offset.z - from.z, drift.y ] ] )
		assert.ok( Math.abs( wrapped( moved - speed * dt ) ) < 1e-3, 'rain travels at its own speed while the wind changes' );
	assert.ok( [ offset.x, offset.y, offset.z ].every( v => v >= 0 && v <= 24 ), 'the offset stays small and precise' );
}
assert.ok( winds.size > 50 && Math.max( ...leans ) - Math.min( ...leans ) > .1, 'the wind and the gust really changed during the check' );
const moved = await rainImage();
assert.ok( moved.some( ( v, i ) => v !== late[ i ] ), 'the rain still falls' );
const held = offset.clone(); weather.update( 0 );
assert.deepEqual( offset.toArray(), held.toArray(), 'a paused frame holds the drops' );
weather.select( 'gale' );
for ( let i = 0; i < 600; i ++ ) weather.update( .1 );
assert.ok( app.atmosphere.overcast.value > .99, 'a full gale closes the sky' );
rainScene.remove( weather.rain );
rainScene.add( weather.windows, pane, boards );
camera.position.set( -6.5, TOWER.floor + 1.62, -.5 );
camera.lookAt( -6.5, TOWER.floor + 1.62, -2 );
weather.update( .016 );
assert.ok( await rainPixels( 6 ) > 1000, 'wet sash and lantern panes draw' );
const wetPixels = new Uint16Array( ( await readTexture( target.texture ) ).data );
weather.reset();
assert.equal( app.atmosphere.overcast.value, 0, 'clearing the weather gives the sky back' );
await rainPixels( 6 );
const dryPixels = new Uint16Array( ( await readTexture( target.texture ) ).data );
assert.ok( wetPixels.filter( ( v, i ) => v !== dryPixels[ i ] ).length > 30, 'changing rain changes glass' );
camera.lookAt( -6.5, TOWER.floor, -1.5 );
await rainPixels( 6 );
const dryBoards = new Uint16Array( ( await readTexture( target.texture ) ).data );
const walker = { grounded: true, mode: 'walk', position: new E.Vector3( -6.5, TOWER.floor, -.91 ), stepDist: .58 };
weather.boots.update( .016, walker, 1, false, 0 );
walker.position.z -= .05; walker.stepDist = 0;
weather.boots.update( .016, walker, 1, true, 0 );
await rainPixels( 6 );
const trackedBoards = new Uint16Array( ( await readTexture( target.texture ) ).data );
assert.ok( trackedBoards.filter( ( v, i ) => v !== dryBoards[ i ] ).length > 15, 'wet step leaves a visible mark on the boards' );
rainScene.add( keeper.group );
arm.position.set( -6.5, TOWER.floor + .98, -.95 );
camera.lookAt( -6.5, TOWER.floor + 1.08, -.95 );
assert.notEqual( arm.material, originalCloth, 'sleeves do not wet the shared props material' );
const visitor = { position: new E.Vector3( -6.5, TOWER.floor, -.5 ) };
const sleeves = weather.sleeves;
assert.equal( arm.material.userData.warmup, 'station' );
assert.equal( sleeves.drop.material.userData.warmup, 'station' );
assert.notEqual( originalCloth.userData.warmup, 'station', 'boat fittings using the original material stay ready for the crossing' );
for ( let i=0; i<65; i++ ) sleeves.update( .1, visitor, .95, false );
const saturation = sleeves.params.fields.moisture.value;
assert.ok( saturation > .6 );
for ( let i=0; i<5; i++ ) sleeves.update( .1, visitor, .95, true );
assert.ok( sleeves.drop.visible, 'a wet sleeve drips shortly after entering shelter' );
const released = sleeves.drop.position.y;
await rainPixels( 6 );
sleeves.update( .1, visitor, .95, true );
assert.ok( sleeves.drop.position.y < released && sleeves.params.fields.moisture.value < saturation, 'free fall and cloth drying' );
sleeves.reset();
assert.ok( !sleeves.drop.visible && !sleeves.params.fields.moisture.value );
const error = await GPU.device.popErrorScope();
assert.equal( error, null, error?.message ); assert.deepEqual( errors, [] );
console.log( 'PASS WebGPU cliff run-up, sheltered rain, weathered panes, floorboards, soaking and dripping sleeves, no shader or validation errors.' );
process.exit( 0 );
