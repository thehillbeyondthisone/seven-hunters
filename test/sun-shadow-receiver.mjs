// A depth map of a sloping receiver must not make the receiver shadow itself.
// The old constant-depth filter left it between 20% and 75% visible depending
// on subtexel phase. A real blocker must still cast a complete shadow.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { Texture, RenderTarget } from '../src/engine/gpu/Texture.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { readTexture } from '../src/engine/gpu/Readback.js';
import { Matrix4, Vector3 } from '../src/engine/math/index.js';
import { shadowModule, ShadowUniforms, setShadowMap } from '../src/engine/render/wgsl/lighting.js';

await GPU.init( { headless: true } );
GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );
const map = new Texture( { label: 'sloped receiver depths', width: 32, height: 32, depth: 1,
	dimension: '2d-array', format: 'depth32float', usage: [ 'sample', 'render' ] } );
setShadowMap( map );
const U = ShadowUniforms.fields;
U.mapSize.value = 32; U.bias.value = .00002;
U.cascades.value[ 0 ].set( 10, 1, 0, 1 );
const out = new RenderTarget( 256, 16, { colors: [ 'rgba8unorm' ] } );
const rotated = new Matrix4().makeScale( .65, .85, .05 ).multiply( new Matrix4().makeRotationY( .7 ) );
rotated.setPosition( .02, -.03, .4 );
for ( const projection of [ new Matrix4(), rotated ] ) {
	U.matrices.value[ 0 ].copy( projection );
	const inverse = projection.clone().invert().elements.map( n => n.toPrecision( 12 ) ).join( ', ' );
	for ( const slope of [ [ .4, .2 ], [ -.4, -.2 ], [ 0, 0 ] ] ) {
		const normal = new Vector3( -slope[0], -slope[1], 1 ).transformDirection( projection.clone().transpose() );
		for ( const blocker of [ false, true ] ) {
			const depth = new FullscreenPass( { label: 'sloped plane with optional blocker', colorFormats: [],
				depthFormat: 'depth32float', depthWrite: true,
				code: `@fragment fn fs( in: FSIn ) -> @builtin( frag_depth ) f32 {
					let receiver = .5 + ( in.uv.x * 2.0 - 1.0 ) * ${slope[0]} + ( 1.0 - in.uv.y * 2.0 ) * ${slope[1]};
					return ${blocker ? 'select( receiver, .05, in.uv.x < .45 )' : 'receiver'};
				}` } );
			const pass = new FullscreenPass( { label: 'sloped receiver visibility', modules: [ shadowModule ],
				colorFormats: [ 'rgba8unorm' ], code: `fn fragment( in: FSIn ) -> vec4f {
					let xy = vec2f( in.uv.x - .5, .5 - in.uv.y );
					let world = mat4x4f( ${inverse} ) * vec4f( xy, .5 + xy.x * ${slope[0]} + xy.y * ${slope[1]}, 1.0 );
					let P = world.xyz / world.w;
					let N = vec3f( ${normal.x}, ${normal.y}, ${normal.z} );
					let vis = sunShadowCascade( P, N, 0, 0.0, 0.0 );
					return vec4f( vec3f( vis ), 1.0 );
				}` } );
			for ( const pcss of [ false, true ] ) {
				U.pcssCascades.value = pcss ? 1 : 0;
				depth.render( { colorViews: [], depthView: map.view( { dimension: '2d', baseArrayLayer: 0, arrayLayerCount: 1 } ) } );
				pass.render( { colorViews: [ out.texture ] } ); GPU.submit();
				const pixels = new Uint8Array( ( await readTexture( out.texture ) ).data );
				for ( let y = 0; y < 16; y ++ ) for ( let x = 0; x < 256; x ++ ) {
					const value = pixels[ ( y * 256 + x ) * 4 ];
					if ( ! blocker || x > 192 ) assert.equal( value, 255, 'an unobstructed receiver stays lit at every subtexel phase' );
					if ( blocker && x < 64 ) assert.equal( value, 0, 'the real occluder retains its full cast shadow' );
				}
			}
		}
	}
}
assert.equal( await GPU.device.popErrorScope(), null, 'receiver-plane filtering has no GPU validation errors' );
console.log( 'PASS PCF/PCSS sloped receivers, rotated/scaled orthographic projection, flat identity, and retained cast shadows.' );
process.exit( 0 );
