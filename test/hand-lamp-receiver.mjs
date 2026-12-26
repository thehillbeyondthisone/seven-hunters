// A coarse cubemap makes the grazing-receiver bug measurable: the former
// constant-depth filter darkened an unobstructed floor at subtexel phases.
// Keep real cast shadows, cube-face crossings, translated/tilted receivers,
// volume samples and the lantern's fade/extinction path in the same fixture.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { Material } from '../src/engine/render/Material.js';
import { SunShadows } from '../src/engine/render/Shadows.js';
import { HandLampShadows, handLampShadowModule, handLampShadowParams } from '../src/station/HandLampShadows.js';
import { Scene, Mesh, Group, BoxGeometry, Vector3 } from '../src/engine/index.js';
import { readTexture } from '../src/engine/gpu/Readback.js';

await GPU.init( { headless: true } ); GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );
const atlas = new SunShadows( { size: 768, splits: [ 10 ], localShadowLayer: true } );
const shadow = new HandLampShadows( atlas, { size: 32 } );
const renderer = new MeshRenderer(), scene = new Scene(), root = new Group(); scene.add( root );
const floor = new Mesh( new BoxGeometry( 14, .1, 14 ), new Material( { color: 0xffffff } ) );
floor.position.y = -.9; floor.castShadow = true; root.add( floor );
const blocker = new Mesh( new BoxGeometry( .3, .7, .5 ), floor.material );
blocker.position.set( .75, -.5, 0 ); blocker.castShadow = true; root.add( blocker );
const light = { on: true, lantern: true, position: new Vector3(), range: 6.5, scale: 1 };
const W = 193, H = 129, out = new RenderTarget( W, H, { colors: [ 'rgba8unorm' ] } );
for ( const [ height, tilt ] of [ [ 0, 0 ], [ 82.67, .6 ] ] ) {
	shadow.size = tilt ? 64 : 32; shadow.valid = false;
	root.position.y = height; root.rotation.z = tilt; root.updateMatrixWorld( true );
	light.position.set( 0, height, 0 );
	const transform = root.matrixWorld.elements.map( n => n.toPrecision( 12 ) ).join( ', ' );
	const normal = new Vector3( 0, 1, 0 ).transformDirection( root.matrixWorld );
	const pass = new FullscreenPass( { label: 'grazing cubemap receiver', modules: [ handLampShadowModule ], colorFormats: [ 'rgba8unorm' ],
		code: `fn fragment( in: FSIn ) -> vec4f {
			let local = vec3f( ( in.uv.x - .5 ) * 10.0, -.85, ( in.uv.y - .5 ) * 10.0 );
			let P = ( mat4x4f( ${transform} ) * vec4f( local, 1.0 ) ).xyz;
			let surface = handLampShadowVisibility( P, vec3f( ${normal.x}, ${normal.y}, ${normal.z} ) );
			let volume = handLampShadowVisibility( P + vec3f( ${normal.x}, ${normal.y}, ${normal.z} ) * .2, vec3f( 0.0 ) );
			return vec4f( surface, volume, 0.0, 1.0 );
		}` } );
	async function draw() {
		GPU.beginFrame(); shadow.render( scene, renderer, light );
		pass.render( { colorViews: [ out.texture ] } ); GPU.submit();
		return new Uint8Array( ( await readTexture( out.texture ) ).data );
	}
	blocker.visible = false;
	for ( const scale of [ 1, .75, .25 ] ) {
		light.scale = scale;
		const pixels = await draw();
		for ( let i = 0; i < pixels.length; i += 4 ) assert.equal( pixels[ i ], 255,
			`a grazing receiver stays lit: height=${height}, tilt=${tilt}, scale=${scale}, pixel=${i / 4}` );
	}
	light.scale = 1; blocker.visible = true;
	const blocked = await draw();
	for ( let y = 0; y < H; y ++ ) for ( let x = 0; x < W; x ++ ) {
		const px = ( ( x + .5 ) / W - .5 ) * 10, pz = ( ( y + .5 ) / H - .5 ) * 10;
		if ( Math.abs( pz ) > .12 ) continue;
		if ( px > 1.5 && px < 2.5 ) {
			assert.ok( blocked[ ( y * W + x ) * 4 ] < 10, 'the small solid blocker retains its surface shadow' );
			assert.ok( blocked[ ( y * W + x ) * 4 + 1 ] < 10, 'volume samples retain their unmodified point comparisons' );
		}
		if ( px < -1 ) assert.equal( blocked[ ( y * W + x ) * 4 ], 255, 'the opposite floor stays unoccluded' );
	}
	light.scale = 0; const extinguished = await draw();
	assert.equal( handLampShadowParams.fields.enabled.value, 0 );
	for ( let i = 0; i < extinguished.length; i += 4 ) assert.equal( extinguished[ i ], 255, 'an extinguished lantern leaves no stale shadow resolve' );
	light.scale = 1; await draw(); assert.equal( shadow.stats.passes, 6, 'relighting refreshes all faces' );
}
assert.equal( await GPU.device.popErrorScope(), null );
console.log( 'PASS grazing cubemap receiver planes, translated/tilted faces, retained blockers/volume samples, fade and extinction.' );
process.exit( 0 );
