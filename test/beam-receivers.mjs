import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { readTexture } from '../src/engine/gpu/Readback.js';
import { Lamp } from '../src/station/Lamp.js';
import { beamReceiverModule } from '../src/station/Beams.js';
import { createStationTimber, setFloorContacts } from '../src/world/flannan/StationMaterials.js';

const floor = createStationTimber( {}, true );
const box = { solid: true, tag: 'furniture', bottom: 81, center: { x: 4, z: 8 },
	half: { x: .4, y: .5, z: .3 }, cos: 0, sin: 1 };
setFloorContacts( floor, [ box, { ...box, tag: 'door' }, { ...box, bottom: 82 } ], 81 );
assert.equal( floor.uniforms.furnitureCount.value, 1 );
assert.deepEqual( floor.uniforms.footprint.value[0].toArray(), [ 4, 8, .4, .3 ] );
assert.deepEqual( floor.uniforms.orientation.value[0].toArray(), [ 0, 1, 81, .45 ] );

await GPU.init( { headless: true } );
GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );
const target = new RenderTarget( 6, 1, { colors: [ 'rgba8unorm' ] } );
const lamp = new Lamp();
const pass = new FullscreenPass( { label: 'beacon receivers', modules: [ beamReceiverModule ], colorFormats: [ 'rgba8unorm' ],
	code: `fn fragment( in: FSIn ) -> vec4f {
		let values = array<vec4f,6>(
			vec4f( 1.9, 101., 0., .35 ), vec4f( 0., 101., 1.9, .35 ),
			vec4f( 0., 82., 2., 10. ), vec4f( 3., 101., 0., 1. ),
			vec4f( 2000., 0., 0., 240. ), vec4f( 120., 0., 0., 500. ) );
		let p = values[u32( in.uv.x * 6.0 )];
		return vec4f( beaconIrradiance( p.xyz ) * p.w, 1.0 );
	}` } );
async function draw( angle, glow ) {
	lamp.lit = !!glow; lamp.glow = glow; lamp.angle = angle; lamp.update( 0 );
	GPU.beginFrame();
	pass.render( { colorViews: [ target.texture ] } );
	GPU.submit();
	const pixels = new Uint8Array( ( await readTexture( target.texture ) ).data );
	return Array.from( { length: 6 }, ( _, i ) => pixels[i * 4] );
}
const east = await draw( 0, 1 ), south = await draw( Math.PI / 2, 1 );
assert.equal( await GPU.device.popErrorScope(), null );
console.log( { east, south } );
assert.ok( east[0] > 40 && east[1] < east[0] * .1 && south[0] === east[1] && south[1] === east[0], 'rotation and soft spill follow the live lens' );
assert.ok( east[3] > 0 && east[4] > 10 && south[4] === 0, 'gallery and distant sea' );
assert.equal( east[2] + east[5], 0, 'shaft and near shore are shielded' );
assert.ok( ( await draw( 0, .5 ) )[0] < east[0] / 2, 'burner warmup' );
assert.deepEqual( await draw( 0, 0 ), [ 0, 0, 0, 0, 0, 0 ] );
console.log( 'PASS WebGPU lens rotation, sea and gallery illumination, shielding, burner output and floor contacts.' );
process.exit( 0 );
