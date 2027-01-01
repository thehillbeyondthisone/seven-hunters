// Delivery checks establish geometry/texture/export contracts, not visual quality.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGLB } from '../src/engine/loaders/GLTF.js';

const root = resolve( 'public/asset-review/assets' );
const read = name => JSON.parse( readFileSync( resolve( root, name ), 'utf8' ) );
const quality = read( 'quality.json' ), bakes = read( 'bakes.json' ), roundtrip = read( 'roundtrip.json' );
const legacyOnly = process.argv.includes( '--legacy-only' );
const legacy = [ 'oil-can', 'tackle-box', 'rope-coil', 'keeper-stool', 'service-brush', 'watch-slate' ];
const required = legacyOnly ? legacy : [ ...legacy, 'sash-bolt' ];
assert.deepEqual( quality.assets.map( asset => asset.id ).filter( id => ! legacyOnly || id !== 'sash-bolt' ).sort(), [ ...required ].sort() );
assert.equal( new Set( quality.materials.map( material => material.id ) ).size, quality.materials.length, 'material identifiers are unique' );
const materialById = new Map( quality.materials.map( material => [ material.id, material ] ) );
const legacyBakes = bakes.assets.filter( bake => legacy.includes( bake.id ) );
assert.equal( legacyBakes.length, 3 );
assert.ok( legacyBakes.every( bake => bake.pipelineVersion >= 2 && bake.sourceUVPreserved && bake.occlusionTextureBound ),
	'legacy transfers record preserved source UVs and portable AO delivery' );
const variants = [ ...required, ...legacyBakes.map( bake => bake.id + '-atlas' ) ];
for ( const id of variants ) {
	const data = read( id + '.json' ), report = roundtrip.assets.find( asset => asset.id === id );
	assert.ok( report, `${id}: Blender reimport record` );
	assert.equal( report.dimensionsMatch, true ); assert.equal( report.uvLayersPresent, true );
	const atlas = id.endsWith( '-atlas' ), prototype = id === 'sash-bolt';
	if ( prototype ) {
		assert.ok( data.quality?.uvPolicy && data.quality?.normalPolicy && data.quality?.physicalScale && data.quality?.finish,
			'sash-bolt: source/UV/material assumptions are documented' );
		assert.ok( data.provenance && data.unknowns?.length && data.references?.length, 'sash-bolt: drawing evidence and unverified details' );
		assert.ok( new Set( data.parts.map( part => part.group ) ).size >= 3, 'sash-bolt: separately inspectable sash and door-bolt groups' );
		assert.ok( data.parts.every( part => part.group && part.source && part.explode?.length === 3 ), 'sash-bolt: component attribution and exploded-view coordinates' );
		assert.ok( data.parts.some( part => part.motion?.distance > 0 ), 'sash-bolt: an inspectable bolt motion' );
	}
	let triangles = 0;
	for ( const part of data.parts ) {
		assert.equal( part.p.length % 9, 0 ); assert.equal( part.p.length, part.n.length );
		assert.equal( part.uv.length / 2, part.p.length / 3 );
		assert.ok( [ part.p, part.n, part.uv ].every( values => values.every( Number.isFinite ) ), `${id}: finite geometry` );
		assert.ok( part.uv.every( value => value >= -.00001 && value <= 1.00001 ), `${id}: UVs remain in atlas` );
		for ( let i = 0; i < part.n.length; i += 3 ) assert.ok( Math.abs( Math.hypot( ...part.n.slice( i, i + 3 ) ) - 1 ) < .0001, `${id}: unit normals` );
		for ( let i = 0; i < part.uv.length; i += 6 ) {
			const uv = part.uv;
			const area = Math.abs( ( uv[i + 2] - uv[i] ) * ( uv[i + 5] - uv[i + 1] ) - ( uv[i + 4] - uv[i] ) * ( uv[i + 3] - uv[i + 1] ) );
			assert.ok( area > 1e-12, `${id}: non-degenerate UV triangle` );
		}
		if ( atlas || prototype ) {
			assert.ok( part.t, `${id}: exported tangent basis` );
			assert.equal( part.t.length / 4, part.p.length / 3 );
			assert.ok( part.t.every( Number.isFinite ) );
			for ( let i = 0; i < part.t.length; i += 4 ) {
				const tangent = part.t.slice( i, i + 3 ), normal = part.n.slice( i / 4 * 3, i / 4 * 3 + 3 );
				assert.ok( Math.abs( Math.hypot( ...tangent ) - 1 ) < .0001, `${id}: unit tangent` );
				assert.ok( Math.abs( tangent.reduce( ( sum, value, axis ) => sum + value * normal[axis], 0 ) ) < .0001, `${id}: orthogonal tangent` );
				assert.ok( part.t[i + 3] === 1 || part.t[i + 3] === -1, `${id}: tangent handedness` );
			}
		}
		triangles += part.p.length / 9;
		const material = materialById.get( part.material );
		const bake = atlas ? legacyBakes.find( entry => entry.id + '-atlas' === id ) : null;
		const resolution = material?.resolution ?? bake?.resolution;
		assert.ok( resolution, `${id}: documented material resolution for ${part.material}` );
		const [ width, height ] = Array.isArray( resolution ) ? resolution : [ resolution, resolution ];
		for ( const suffix of [ 'basecolor', 'normal', 'metalrough' ] ) {
			const path = resolve( root, part.material + '-' + suffix + '.png' );
			assert.ok( existsSync( path ), `${id}: texture delivery` );
			const bytes = readFileSync( path ); assert.equal( bytes.subarray( 1, 4 ).toString(), 'PNG' );
			assert.equal( bytes.readUInt32BE( 16 ), width, `${id}: texture width follows material contract` );
			assert.equal( bytes.readUInt32BE( 20 ), height, `${id}: texture height follows material contract` );
		}
	}
	assert.equal( triangles, report.triangles );
	const entry = quality.assets.find( asset => asset.id === id );
	assert.ok( triangles <= ( entry?.triangleBudget ?? 30000 ), `${id}: declared near-view triangle budget` );
	const bytes = readFileSync( resolve( root, id + '.glb' ) );
	const parsed = parseGLB( bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.byteLength ) );
	assert.equal( parsed.meshes.length, report.reimportedMeshes, `${id}: game parser reads each mesh` );
	for ( const material of parsed.materials ) {
		if ( prototype && material.extensions?.KHR_materials_transmission ) {
			// Constant clear glass needs no image maps. Its portable GLB contract
			// is transmission/IOR plus physical scalar PBR factors.
			assert.equal( material.extensions.KHR_materials_transmission.transmissionFactor, 1 );
			assert.ok( material.extensions.KHR_materials_ior.ior > 1 );
			assert.ok( material.pbrMetallicRoughness.roughnessFactor > 0 );
			assert.equal( material.pbrMetallicRoughness.metallicFactor, 0 );
		} else {
			assert.ok( material.normalTexture && material.pbrMetallicRoughness.baseColorTexture && material.pbrMetallicRoughness.metallicRoughnessTexture, `${id}: embedded opaque PBR maps` );
		}
	}
	if ( atlas || prototype ) {
		for ( const material of parsed.materials ) {
			const transparent = material.alphaMode === 'BLEND' || material.extensions?.KHR_materials_transmission;
			if ( transparent ) continue;
			assert.ok( material.occlusionTexture, `${id}: opaque atlas AO is exported` );
			const ao = parsed.textures[ material.occlusionTexture.index ];
			const orm = parsed.textures[ material.pbrMetallicRoughness.metallicRoughnessTexture.index ];
			assert.equal( ao.source, orm.source, `${id}: AO and roughness/metallic use the packed ORM image` );
		}
		for ( const mesh of parsed.meshes ) for ( const primitive of mesh ) {
			assert.ok( primitive.attributes.TANGENT, `${id}: GLB tangent basis` );
			assert.ok( ! primitive.attributes.TEXCOORD_1, `${id}: portable single destination UV set` );
		}
	}
	assert.ok( existsSync( resolve( root, id + '-views.png' ) ), `${id}: six-view exported-asset render` );
	console.log( 'ok', id, triangles, 'triangles; geometry, UVs, maps, tangents and GLB delivery' );
}
console.log( `PASS ${variants.length} asset variants with per-material texture sizes and UV/ORM delivery contracts.` );
