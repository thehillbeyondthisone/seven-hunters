// Numerical GPU checks for the shared finish filter and geometric shadow bias.
// The normal fixture deliberately changes at pixel scale; a flat authored
// finish must stay unchanged, and the ocean must retain its own variance model.
import './headless.mjs';
import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { Texture, RenderTarget } from '../src/engine/gpu/Texture.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { G, setFrameCamera } from '../src/engine/render/Frame.js';
import { Material } from '../src/engine/render/Material.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { Scene, Mesh, PlaneGeometry, OrthographicCamera } from '../src/engine/index.js';
import { surfaceModule, lightingModule, hookModules, shadowModule, ShadowUniforms, setShadowMap } from '../src/engine/render/wgsl/lighting.js';
import { readFloatTexture } from './ocean-util.mjs';

await GPU.init( { headless: true } );
GPU.syncPipelines = true;
GPU.device.pushErrorScope( 'validation' );

const out = new RenderTarget( 64, 4, { colors: [ 'rgba16float' ] } );
const code = `fn fragment( in: FSIn ) -> vec4f {
	let sign = select( -1.0, 1.0, ( u32( in.pos.x ) & 1u ) == 0u );
	let normal = normalize( vec3f( sign * .35, 0.0, 1.0 ) );
	return vec4f( filteredSpecularRoughness( .18, vec3f( 0.0, 0.0, 1.0 ) ),
		filteredSpecularRoughness( .18, normal ),
		filteredSpecularRoughness( .82, normal ),
		filteredSpecularRoughness( 1.0, normal ) );
}`;
for ( const water of [ false, true ] ) {
	const pass = new FullscreenPass( { label: water ? 'water variance unchanged' : 'pixel normal variance',
		modules: [ surfaceModule ], defines: { IS_WATER: water ? 1 : 0 }, code } );
	pass.render( { colorViews: [ out.texture ] } );
	const { data } = await readFloatTexture( out.texture );
	for ( let i = 0; i < data.length; i += 4 ) {
		assert.ok( Math.abs( data[ i ] - .18 ) < .001, 'flat normals preserve authored roughness' );
		assert.ok( data.slice( i, i + 4 ).every( Number.isFinite ), 'all finishes remain finite' );
		if ( water ) {
			assert.ok( Math.abs( data[ i + 1 ] - .18 ) < .001, 'water skips the shared normal filter' );
			assert.ok( Math.abs( data[ i + 2 ] - .82 ) < .001, 'water keeps authored roughness' );
		} else {
			assert.ok( data[ i + 1 ] > .3 && data[ i + 1 ] < .55, 'pixel-scale normals broaden a polished highlight within the cap' );
			assert.ok( data[ i + 2 ] >= .82 && data[ i + 2 ] < .86, 'an already matte finish changes only slightly' );
		}
		assert.equal( data[ i + 3 ], 1, 'a fully rough finish stays in range' );
	}
}

// The actual material pipeline filters both base and clearcoat once, after the
// material has supplied its detail normal, and presents the result to output.
const scene = new Scene(), camera = new OrthographicCamera( -1, 1, 1, -1, .1, 10 );
camera.position.set( 0, 0, 1 ); camera.lookAt( 0, 0, 0 );
const material = new Material( { roughness: .18, defines: { CLEARCOAT: 1 },
	surface: `let sign = select( -1.0, 1.0, ( u32( in.pixel.x ) & 1u ) == 0u );
		s.normal = normalize( vec3f( sign * .35, 0.0, 1.0 ) );
		s.clearcoatNormal = s.normal; s.clearcoatRoughness = .18;`,
	output: 'r.color = vec4f( s.roughness, s.clearcoatRoughness, 0.0, 1.0 );' } );
scene.add( new Mesh( new PlaneGeometry( 2, 2 ), material ) );
const renderer = new MeshRenderer();
for ( const water of [ false, true ] ) {
	material.setDefine( 'IS_WATER', water ? 1 : 0 );
	GPU.beginFrame();
	setFrameCamera( camera, 64, 4 );
	renderer.render( scene, { camera, kind: 'color', colorViews: [ out.texture.view() ], colorFormats: [ 'rgba16float' ], clearColors: [ [ 0, 0, 0, 0 ] ] } );
	const { data } = await readFloatTexture( out.texture );
	const expected = water ? .18 : Math.pow( Math.pow( .18, 4 ) + .08, .25 );
	for ( let i = 0; i < data.length; i += 4 ) {
		assert.ok( Math.abs( data[ i ] - expected ) < .001, `material pipeline filters the base finish exactly once (${ water }: ${ i }: ${ data[ i ] } / ${ expected })` );
		assert.ok( Math.abs( data[ i + 1 ] - expected ) < .001, 'clearcoat uses the same finish filter' );
		assert.equal( data[ i + 3 ], 1, 'the numerical material covers the whole fixture' );
	}
}

// Alpha-cut surfaces still calculate normal derivatives with their neighbours
// active, then discard their transparent pixels without changing the finish.
material.setDefine( 'IS_WATER', 0 ); material.alphaTest = .5;
material.surface += '\ns.alpha = select( 0.0, 1.0, sign > 0.0 );'; material.needsUpdate = true;
GPU.beginFrame(); setFrameCamera( camera, 64, 4 );
renderer.render( scene, { camera, kind: 'color', colorViews: [ out.texture.view() ], colorFormats: [ 'rgba16float' ], clearColors: [ [ 0, 0, 0, 0 ] ] } );
const alphaImage = await readFloatTexture( out.texture );
for ( let i = 0; i < alphaImage.data.length; i += 4 ) {
	if ( ( i / 4 ) % 2 === 0 ) {
		assert.ok( Math.abs( alphaImage.data[ i ] - Math.pow( Math.pow( .18, 4 ) + .08, .25 ) ) < .001, 'alpha-cut detail keeps its filtered finish' );
		assert.equal( alphaImage.data[ i + 3 ], 1 );
	} else assert.equal( alphaImage.data[ i + 3 ], 0, 'alpha-cut holes remain discarded' );
}

// A receiver sits safely inside a cast shadow. Its small-scale normal points
// toward the light side of the edge: using that normal for bias would move the
// sample through the edge and falsely illuminate it. The physical face normal
// must keep the receiver in shadow even with this exaggerated bias.
const map = new Texture( { label: 'geometric bias edge', width: 32, height: 32, depth: 1,
	dimension: '2d-array', format: 'depth32float', usage: [ 'sample', 'render' ] } );
setShadowMap( map );
const U = ShadowUniforms.fields;
U.enabled.value = 1; U.count.value = 1; U.fade.value = 0;
U.mapSize.value = 32; U.pcssCascades.value = 0; U.bias.value = 0;
U.cascades.value[ 0 ].set( 10, 1, .5, 1 );
const depth = new FullscreenPass( { label: 'geometric bias depths', colorFormats: [], depthFormat: 'depth32float', depthWrite: true,
	code: '@fragment fn fs( in: FSIn ) -> @builtin( frag_depth ) f32 { return select( .35, .95, in.uv.x > .5 ); }' } );
depth.render( { colorViews: [], depthView: map.view( { dimension: '2d', baseArrayLayer: 0, arrayLayerCount: 1 } ) } );
G.sunDir.value.set( 0, 0, 1 ); G.sunColor.value.setRGB( 1, 1, 1 ); G.envIntensity.value = 0;
const shadow = new FullscreenPass( { label: 'physical face shadow bias', modules: [ ...hookModules(), lightingModule, shadowModule ],
	code: `fn fragment( in: FSIn ) -> vec4f {
		let P = vec3f( -.2, 0.0, .25 );
		let geomN = vec3f( 0.0, 0.0, 1.0 );
		var s = defaultSurface( geomN );
		s.normal = normalize( vec3f( 1.0, 0.0, 1.0 ) ); s.specularIntensity = 0.0;
		let color = shadeSurface( s, P, geomN, geomN, in.pos.xy );
		let incorrect = sunShadow( P, s.normal, in.pos.xy );
		return vec4f( color.r, incorrect, 0.0, 1.0 );
	}` } );
shadow.render( { colorViews: [ out.texture ] } );
const { data } = await readFloatTexture( out.texture );
for ( let i = 0; i < data.length; i += 4 ) {
	assert.ok( data[ i ] < .001, 'a detailed normal cannot move the receiver out of its geometric shadow' );
	assert.ok( data[ i + 1 ] > .95, 'the fixture exposes the old shading-normal bias leak' );
}

// Procedural terrain supplies its macro normal in the material, while its
// vertex grid carries a placeholder up-normal. Exercise that override through
// the actual mesh pipeline: the placeholder would incorrectly leave this plane
// in front of the shadow depth, and the detail normal would cross the edge.
scene.clear();
const geometry = new PlaneGeometry( .02, .02 );
for ( let i = 0; i < geometry.attributes.normal.count; i++ ) geometry.attributes.normal.setXYZ( i, 0, 1, 0 );
const receiver = new Mesh( geometry, new Material( { roughness: .8,
	surface: 's.geometricNormal = vec3f( 0.0, 0.0, 1.0 ); s.normal = normalize( vec3f( 1.0, 0.0, 1.0 ) ); s.specularIntensity = 0.0;' } ) );
receiver.position.set( -.2, 0, .25 ); scene.add( receiver );
const closeCamera = new OrthographicCamera( -.01, .01, .01, -.01, .1, 10 );
closeCamera.position.set( -.2, 0, 1 ); closeCamera.lookAt( -.2, 0, .25 );
GPU.beginFrame(); setFrameCamera( closeCamera, 64, 4 );
renderer.render( scene, { camera: closeCamera, kind: 'color', colorViews: [ out.texture.view() ], colorFormats: [ 'rgba16float' ], clearColors: [ [ 1, 0, 0, 0 ] ] } );
const macroImage = await readFloatTexture( out.texture );
for ( let i = 0; i < macroImage.data.length; i += 4 ) {
	assert.ok( macroImage.data[ i ] < .001, 'material macro-normal override controls the real shadow bias' );
	assert.equal( macroImage.data[ i + 3 ], 1, 'macro-normal receiver covers the fixture' );
}
assert.equal( await GPU.device.popErrorScope(), null, 'finish filtering and geometric bias have no GPU validation errors' );
console.log( 'PASS stable specular finishes, unchanged water variance, and geometric shadow bias.' );
process.exit( 0 );
