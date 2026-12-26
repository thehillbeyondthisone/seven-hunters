// Fine mapped normals must not create black grain-shaped cutoffs beneath a
// low-held flame. Exercise the real local-light hook, retaining frontal detail
// and ordinary point-light behaviour while the lantern is unshadowed.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { G } from '../src/engine/render/Frame.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { LocalLights, localLightsModule } from '../src/materials/LocalLights.js';
import { handLampShadowParams } from '../src/station/HandLampShadows.js';
import { PerspectiveCamera, Vector3 } from '../src/engine/index.js';
import { readFloatTexture } from './ocean-util.mjs';

await GPU.init( { headless: true } ); GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );
G.night.value = 1; G.seaLevel.value = -100;
handLampShadowParams.fields.enabled.value = 0;
const lights = new LocalLights(), camera = new PerspectiveCamera();
Object.assign( lights.flashlight, { on: true, lantern: true, at: new Vector3(),
	intensity: 10, range: 6.5, scale: 1, up: new Vector3( 0, 1, 0 ), cosInner: -1.5, cosOuter: -2 } );
const out = new RenderTarget( 64, 4, { colors: [ 'rgba16float' ] } );
const pass = new FullscreenPass( { modules: [ localLightsModule ], defines: { LOCAL_LIGHTS_CHEAP: 1 },
	code: `fn fragment( in: FSIn ) -> vec4f {
		let sign = select( -1.0, 1.0, ( u32( in.pos.x ) & 1u ) == 0u );
		let geomN = vec3f( 0.0, 1.0, 0.0 );
		let N = normalize( vec3f( sign * .35, 1.0, 0.0 ) );
		let P = vec3f( -2.0, -.24, 0.0 );
		var s = defaultSurface( geomN ); s.normal = N;
		var acc: LightAccum; hookLocalLights( s, P, N, geomN, geomN, &acc );
		let front = normalize( vec3f( .1, 1.0, 0.0 ) );
		let preserved = handLampShadingNormal( front, geomN, geomN );
		let away = handLampShadingNormal( N, geomN, -geomN );
		return vec4f( acc.directDiffuse.r, distance( front, preserved ), max( dot( away, -geomN ), 0.0 ), 1.0 );
	}` } );
async function draw( lantern ) {
	lights.flashlight.lantern = lantern; lights.update( camera, 0 );
	pass.render( { colorViews: [ out.texture ] } );
	return ( await readFloatTexture( out.texture ) ).data;
}
const lantern = await draw( true ), point = await draw( false );
lights.flashlight.scale = .5; const fading = await draw( true );
lights.flashlight.scale = 0; const dark = await draw( true );
for ( let i = 0; i < lantern.length; i += 4 ) {
	assert.ok( lantern[ i ] > .01, 'both grain directions receive light instead of making a black cutoff' );
	assert.ok( Math.abs( fading[ i ] - lantern[ i ] * .5 ) < .001, 'both grain directions fade continuously with the flame' );
	assert.equal( dark[ i ], 0, 'extinction leaves no residual lantern contribution' );
	assert.equal( lantern[ i + 1 ], 0, 'frontal authored normals remain exactly unchanged' );
	assert.equal( lantern[ i + 2 ], 0, 'the correction does not light the back of a surface' );
	if ( ( i / 4 ) % 2 ) assert.equal( point[ i ], 0, 'ordinary point lights retain their authored mapped-normal response' );
	else assert.ok( Math.abs( lantern[ i ] - point[ i ] ) < .001, 'well-lit normal detail is preserved by the actual hook' );
}
assert.equal( await GPU.device.popErrorScope(), null );
console.log( 'PASS lantern grazing-normal cutoff, frontal detail, geometric backfaces and unchanged ordinary point lights.' );
process.exit( 0 );
