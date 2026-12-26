import { standard, physical } from '../../materials/Materials.js';
import { villageMaterialModule, createHardMaterial } from '../village/VillageMaterials.js';
import { terrainShadingModule, rot2 } from '../terrain/TerrainShading.js';
import { Vector4 } from '../../engine/math/index.js';

// Static furniture footprints follow the generated layout, including yaw.
const MAX_FURNITURE = 20;
export function setFloorContacts( material, boxes, floor ) {
	const U = material.uniforms;
	let n = 0;
	for ( const b of boxes ) {
		if ( b.tag !== 'furniture' || Math.abs( b.bottom - floor ) > .05 || ! b.solid ) continue;
		U.footprint.value[n].set( b.center.x, b.center.z, b.half.x, b.half.z );
		U.orientation.value[n].set( b.cos, b.sin, floor, Math.min( .45, b.half.y ) );
		if ( ++n === MAX_FURNITURE ) break;
	}
	U.furnitureCount.value = n;
}

// Dedicated station finishes use baked normal/roughness detail at metre scale.
// tint is the actual linear albedo, rather than a multiplier on silver driftwood.
// vdata retains WOOD's seed / paint / pattern / weather layout. Board and panel
// construction belongs to geometry; the grain always follows the builder's u axis.
function stationSurface( T, names, params = {} ) {

	const textures = Object.fromEntries( names.map( ( name ) => [ 'station' + name, T[ name ] ] ) );
	return standard( {
		roughness: 0.75, metalness: 0, ...params,
		modules: [ villageMaterialModule ],
		attributes: { tint: 'vec3f', vdata: 'vec4f' },
		varyings: { vTint: 'vec3f', vData: 'vec4f' },
		vertex: '\to.vTint = v.tint;\n\to.vData = v.vdata;\n',
		textures,
	} );

}

export function createStationTimber( T, floor = false ) {

	const boxes = () => [ `vec4f[${ MAX_FURNITURE }]`, Array.from( { length: MAX_FURNITURE }, () => new Vector4() ) ];
	const m = stationSurface( T, [ 'indoorWoodA', 'indoorWoodN', 'keptPaintN' ], {
		defines: floor ? { STATION_BOARDS: 1 } : {},
		uniforms: floor ? { footprint: boxes(), orientation: boxes(), furnitureCount: [ 'i32', 0 ] } : {},
	} );
	if ( floor ) m.userData.warmup = 'station';
	m.name = floor ? 'StationFloorboards' : 'StationJoinery';
	m.surface = /* wgsl */`
	let data = in.vs.vData;
	let cap = step( 1500.0, in.uv.x );
	let end = step( 500.0, in.uv.x );
	var uv = in.uv - vec2f( mix( 1000.0, 2000.0, cap ) * end, 0.0 );
	var seed = data.x;
	var seam = 0.0;
	var seamSlope = vec2f( 0.0 );
	var nail = 0.0;
#if STATION_BOARDS
	// 190 mm boards with staggered 2.8 m lengths. Continuous planar mapping
	// keeps their scale and direction through the room, circular deck and hatch.
	let row = floor( uv.y / 0.19 );
	let offset = floor( vlmHash21( row, 2.7 ) * 4.0 ) * 0.7;
	let lengthId = floor( ( uv.x + offset ) / 2.8 );
	seed = vlmHash21( row + data.x * 19.0, lengthId + 4.1 );
	let across = fract( uv.y / 0.19 ) * 0.19;
	let along = fract( ( uv.x + offset ) / 2.8 ) * 2.8;
	let distance = vec2f( min( along, 2.8 - along ), min( across, 0.19 - across ) );
	let aa = max( fwidth( uv ), vec2f( 0.0003 ) );
	let gap = ( clamp( vec2f( 0.002 ) - distance + aa * 0.5, vec2f( 0.0 ), aa ) - clamp( vec2f( - 0.002 ) - distance + aa * 0.5, vec2f( 0.0 ), aa ) ) / aa;
	seam = max( gap.x, gap.y );
	let bevel = exp( - distance / vec2f( 0.003 ) ) * ( 1.0 - smoothstep( vec2f( 0.003 ), vec2f( 0.015 ), aa ) );
	seamSlope = bevel * select( vec2f( - 0.12 ), vec2f( 0.12 ), vec2f( along, across ) > vec2f( 1.4, 0.095 ) );
	// Small flush iron fixings belong to the board ends, not the grain map.
	// Filter their coverage once they become subpixel; ceilings and painted
	// panels share this batch but must never acquire floorboard nail heads.
	let fixing = vec2f( min( abs( along - 0.03 ), abs( along - 2.77 ) ), min( abs( across - 0.028 ), abs( across - 0.162 ) ) );
	let fixingAA = max( length( aa ) * 0.5, 0.0003 );
	nail = ( 1.0 - smoothstep( 0.0025 - fixingAA, 0.0025 + fixingAA, length( fixing ) ) )
		* min( 1.0, 0.0025 / fixingAA ) * smoothstep( 0.8, 0.98, in.N.y ) * ( 1.0 - step( 0.01, data.y ) );
#endif
	let off = vec2f( vlmHash21( seed * 137.0, 1.3 ), vlmHash21( seed * 137.0, 7.9 ) );
	let grainUV = uv / vec2f( 2.8, 0.76 ) + off;
	// Derivatives exclude per-board random offsets: crossing a board must not
	// select a coarse mip and erase the grain at its edge.
	let du = dpdx( uv ); let dv = dpdy( uv );
	let A = textureSampleGrad( stationindoorWoodA, smpAnisoRepeat, grainUV, du / vec2f( 2.8, 0.76 ), dv / vec2f( 2.8, 0.76 ) );
	let N = textureSampleGrad( stationindoorWoodN, smpAnisoRepeat, grainUV, du / vec2f( 2.8, 0.76 ), dv / vec2f( 2.8, 0.76 ) );
	let P = textureSampleGrad( stationkeptPaintN, smpAnisoRepeat, uv / vec2f( 1.0, 0.5 ) + off, du / vec2f( 1.0, 0.5 ), dv / vec2f( 1.0, 0.5 ) );
	let grain = A.rgb;
	let tone = 0.92 + vlmHash21( seed * 91.0, 3.8 ) * 0.16;
	let raw = in.vs.vTint * grain * tone * mix( 1.0, 0.82, end );
	let painted = step( 0.01, data.y );
	// Kept paint: brush relief and only a trace of exposed grain, no large flakes.
	let paint = in.vs.vTint * ( 0.99 + ( P.b - 0.54 ) * 0.045 );
	s.albedo = mix( raw, paint, painted ) * ( 1.0 - seam * 0.55 );
	s.roughness = clamp( mix( N.b + seam * 0.12, P.b, painted ), 0.42, 0.9 );
	s.ao = mix( 0.94 + N.a * 0.06, 1.0, painted ) * ( 1.0 - seam * 0.25 );
	s.albedo = mix( s.albedo, vec3f( 0.032, 0.029, 0.024 ), nail );
	s.roughness = mix( s.roughness, 0.53, nail );
	s.metalness = nail * 0.68;
#if STATION_BOARDS
	if ( in.N.y > .9 && abs( in.P.y - mat.orientation[0].z ) < .055 ) {
		var cover = 0.0;
		for ( var j = 0; j < mat.furnitureCount; j++ ) {
			let f = mat.footprint[j]; let o = mat.orientation[j];
			let delta = in.P.xz - f.xy;
			let localPos = vec2f( dot( delta, vec2f( o.x, -o.y ) ), dot( delta, o.yx ) );
			let edge = abs( localPos ) - f.zw;
			let outside = length( max( edge, vec2f( 0.0 ) ) ) + min( max( edge.x, edge.y ), 0.0 );
			cover = max( cover, 1.0 - smoothstep( -.18, .16 + o.w * .45, outside ) );
		}
		s.ao *= 1.0 - cover * .47;
		// Traffic burnishes the exposed boards, leaving dust in unworn seams.
		let worn = ( 1.0 - cover ) * ( 1.0 - seam ) * ( 1.0 - painted ) * ( 1.0 - nail );
		s.roughness = max( .34, s.roughness - worn * ( .05 + .08 * A.r ) );
		s.albedo *= 1.0 - cover * seam * .16;
	}
#endif
	let slope = mix( vlmSlopeOf( N ), vlmSlopeOf( P ) * 0.7 + vlmSlopeOf( N ) * 0.06, painted );
	s.normal = vlmNormalFromSlope( in.P, in.N, uv, slope + seamSlope );
`;
	return m;

}

// Flannan masonry has roughly squared stones and thin mortar beds. Keep this
// separate from Tidewater's cellular rubble and heavily weathered plaster.
export function createStationMasonry( T ) {
	const m = stationSurface( T, [ 'stoneN', 'limeA', 'limeN', 'grime', 'stoneGrainA', 'stoneGrainN' ], { roughness: 0.92 } );
	m.name = 'FlannanMasonry';
	m.surface = /* wgsl */`
	let data = in.vs.vData;
	// Modes 3/4 are physical stones / recessed mortar. Their joints and bevels
	// are geometry, so never stamp the legacy rectangular masonry pattern here.
	if ( data.y > 2.5 ) {
		let aN = abs( in.N );
		let sideUV = select( in.P.xy, in.P.zy, aN.x > aN.z );
		let stoneUV = select( sideUV, in.P.xz, aN.y > max( aN.x, aN.z ) );
		let grainUV = stoneUV * 1.3 + vec2f( data.x * .13, data.x * .07 );
		let grain = textureSample( stationstoneGrainN, smpAnisoRepeat, grainUV );
		let colour = textureSample( stationstoneGrainA, smpAnisoRepeat, grainUV ).rgb;
		let wash = textureSample( stationgrime, smpAnisoRepeat, stoneUV * .62 + vec2f( data.x * .31 ) );
		let mortar = step( 3.5, data.y );
		s.albedo = in.vs.vTint * mix( colour * (1.0 - wash.r*.035), vec3f(.96 + grain.a*.05), mortar );
		s.normal = vlmNormalFromSlope( in.P, in.N, stoneUV, vlmSlopeOf( grain ) * mix( .85, .12, mortar ) );
		s.roughness = mix( grain.b, .95 + grain.b * .025, mortar );
		s.ao = mix( data.w, .93, mortar );
	} else {
	let cap = step( 1500.0, in.uv.x );
	let end = step( 500.0, in.uv.x );
	let uv = in.uv - vec2f( mix( 1000.0, 2000.0, cap ) * end, 0.0 );
	let plaster = 1.0 - step( 0.5, abs( data.y - 1.0 ) );
	let coursed = 1.0 - step( 1.5, data.y );
	let rowCoord = ( uv.y + sin( uv.x * 1.9 + data.x * 8.0 ) * 0.013 ) / 0.29;
	let row = floor( rowCoord );
	let stoneWidth = 0.48 + vlmHash21( row, data.x * 19.0 ) * 0.35;
	let u = uv.x + vlmHash21( row, 3.7 ) * 2.0;
	let cell = floor( u / stoneWidth );
	let id = vlmHash21( cell + data.x * 113.0, row );
	let d = vec2f( min( fract( u / stoneWidth ), 1.0 - fract( u / stoneWidth ) ) * stoneWidth, min( fract( rowCoord ), 1.0 - fract( rowCoord ) ) * 0.29 );
	let aa = max( fwidth( uv ), vec2f( 0.0008 ) );
	let gap = 1.0 - clamp( ( d - vec2f( 0.006, 0.009 ) ) / aa + 0.5, vec2f( 0.0 ), vec2f( 1.0 ) );
	let mortar = max( gap.x, gap.y ) * coursed;
	let grain = textureSample( stationstoneN, smpAnisoRepeat, uv * 3.7 + vec2f( data.x ) ).a;
	// World projection keeps wash and trowel marks continuous around doorway
	// pieces; boxPart's timber UV axes rotate on long horizontal lintels.
	let aN = abs( in.N );
	let wallUV = select( in.P.xy, in.P.zy, aN.x > aN.z );
	let finishUV = mix( uv, select( wallUV, in.P.xz, aN.y > max( aN.x, aN.z ) ), plaster );
	let wash = textureSample( stationgrime, smpAnisoRepeat, finishUV * 0.13 + vec2f( data.x, 0.7 ) );
	let limeUV = finishUV / 1.6 + vec2f( data.x * .37, data.x * .13 );
	let paint = textureSample( stationlimeN, smpAnisoRepeat, limeUV );
	let lime = textureSample( stationlimeA, smpAnisoRepeat, limeUV );
	let body = textureSample( stationlimeA, smpAnisoRepeat, finishUV / 5.3 + vec2f( data.x * .71, data.x * .23 ) ).r;
	let stone = in.vs.vTint * ( 0.73 + id * 0.45 ) * ( 0.96 + grain * 0.08 );
	let jointCol = in.vs.vTint * 0.48;
	var raw = mix( stone, jointCol, mortar * 0.78 );
	// Chalk/sand and overlapping wash coats stay visible under frontal lamplight.
	// These are material masks, without directional shadows baked into the colour.
	let limeTone = 1.0 + ( lime.r - 0.5 ) * 0.12 + ( lime.b - 0.5 ) * 0.10
		+ ( lime.a - 0.5 ) * 0.08 + ( body - 0.5 ) * 0.06;
	// Surviving brush overlap and chalky repair patches follow world space.
	let overlap = smoothstep( .29, .69, body * .58 + lime.r * .22 + wash.a * .20 );
	let pigment = mix( vec3f( .91, .89, .85 ), vec3f( 1.05, 1.05, 1.04 ), overlap );
	let kept = in.vs.vTint * pigment * limeTone * ( 1.0 - wash.r * 0.045 - lime.g * 0.075 );
	var col = mix( raw, kept, plaster );
	let foot = 1.0 - smoothstep( 0.04, 0.42, uv.y );
	col *= 1.0 - foot * 0.12 * ( 1.0 - plaster );
	let bevel = exp( -d / vec2f( 0.024 ) ) * ( 1.0 - smoothstep( vec2f( 0.008 ), vec2f( 0.055 ), aa ) );
	let sign = select( vec2f( -1.0 ), vec2f( 1.0 ), vec2f( fract( u / stoneWidth ), fract( rowCoord ) ) > vec2f( 0.5 ) );
	let slope = bevel * sign * 0.22 * coursed;
	let film = vlmSlopeOf( paint ) * ( .82 + .27 * overlap );
	s.normal = vlmNormalFromSlope( in.P, in.N, finishUV, mix( slope, film, plaster ) );
	s.albedo = col;
	s.roughness = mix( 0.9 + grain * 0.06, clamp( paint.b + .09 * (.5 - overlap), .63, .99 ), plaster );
	s.ao = 1.0 - mortar * 0.16 * ( 1.0 - plaster );
	}
`;
	return m;
}

export const EAST_STAIR_WEAR_RUN = 7;

// World-space mapping keeps the cast finish continuous across stage and steps.
export function createLandingConcrete( T ) {
	const m = stationSurface( T, [ 'stoneGrainN', 'grime', 'landingCastA', 'landingCastN' ], { roughness: 0.92, uniforms: { arrivalDetail: [ 'f32', 1 ] } } );
	m.name = 'FlannanLandingConcrete';
	m.surface = /* wgsl */`
	let n = abs( in.N );
	let wallUV = select( in.P.xy, in.P.zy, n.x > n.z );
	let data = in.vs.vData;
	let detail = mat.arrivalDetail;
	if ( data.y > 6.5 && data.y < 8.5 ) {
		let top = step( .80, in.N.y );
		let uv = select( wallUV, in.P.xz, n.y > max( n.x, n.z ) );
		let y = in.P.y;
		let local = in.uv;
		let stair = step( 7.5, data.y );
		let wall = 1.0 - top;
		let seaEdge = smoothstep( -.14, -.025, local.x - data.w );
		let castUV = uv * .5;
		let mineral = textureSample( stationlandingCastA, smpAnisoRepeat, castUV ).rgb * 1.4;
		let relief = textureSample( stationlandingCastN, smpAnisoRepeat, castUV );
		let weather = textureSample( stationgrime, smpAnisoRepeat, uv * .24 + vec2f( .23, .63 ) );
		let patches = textureSample( stationgrime, smpAnisoRepeat, uv * .81 + vec2f( .61, .38 ) );
		let runoff = textureSample( stationgrime, smpAnisoRepeat, wallUV * vec2f( .58, .19 ) + vec2f( .17, .59 ) );

		// The splash line follows elevation, broken by local wash and drying.
		let splashHeight = 1.77 + ( weather.a - .5 ) * 1.75 + ( patches.a - .5 ) * .50;
		let waveWash = 1.0 - smoothstep( -.39, .43, y - splashHeight );
		let runnel = wall * smoothstep( .42, .66, runoff.a * .66 + patches.a * .19 + runoff.r * .33 );
		let moisture = clamp( waveWash * .78 + runnel * (.19 + waveWash * .09) + weather.r * .15, 0.0, 1.0 );
		let drySplash = smoothstep( -.24, .18, y - splashHeight ) * ( 1.0 - smoothstep( .40, .98, y - splashHeight ) );
		let salt = drySplash * smoothstep( .10, .33, weather.g * .64 + patches.g * .58 ) * (.53 + mineral.r * .47);

		// Two faint, irregular casting lifts on the main wall.
		let liftY = y + ( patches.a - .5 ) * .042;
		let lift = min( abs( liftY - 1.06 ), abs( liftY - 2.27 ) );
		let liftAA = clamp( fwidth( liftY ), .002, .02 );
		let seam = ( 1.0 - smoothstep( .004, .012 + liftAA, lift ) ) * wall * ( 1.0 - stair ) * patches.a;

		// Orange-brown traces start at the two iron sockets of each rung.
		let rung = ceil( ( y - .38 ) / .31 );
		let belowRung = max( .38 + rung * .31 - y, 0.0 );
		let socket = min( abs( local.y - .85 ), abs( local.y - 1.43 ) );
		let rustAtRung = vlmHash21( rung, select( 4.1, 12.3, local.y > 1.14 ) );
		let rust = ( 1.0 - smoothstep( .009, .039 + belowRung * .10, socket ) )
			* ( 1.0 - smoothstep( .018, .09 + rustAtRung * .15, belowRung ) )
			* step( .25, y ) * seaEdge * wall * ( 1.0 - stair ) * (.23 + rustAtRung * .53);

		let treadCentre = 1.0 - smoothstep( .23, .50, abs( local.y ) );
		let footWear = top * stair * treadCentre * (.46 + patches.a * .54);
		let edge = ( 1.0 - smoothstep( .02, .105, abs( y - data.z ) ) ) * seaEdge;
		let chips = edge * smoothstep( .49, .68, patches.a * .72 + mineral.r * .28 );
		let rub = ( 1.0 - smoothstep( .21, .53, abs( y - 1.47 + ( patches.a - .5 ) * .25 ) ) )
			* smoothstep( .38, .68, patches.a * .68 + runoff.a * .32 ) * seaEdge * ( 1.0 - stair );
		let body = in.vs.vTint * mineral * (.75 + weather.a * .48 + patches.a * .12);
		s.albedo = body * mix( vec3f( 1.0 ), vec3f( .39, .43, .40 ), moisture );
		s.albedo *= ( 1.0 - seam * .24 - rub * .38 ) * ( 1.0 + footWear * (mineral.r - .85) * .32 );
		s.albedo = mix( s.albedo, vec3f( .49, .48, .42 ), salt * .29 + chips * .17 );
		s.albedo = mix( s.albedo, vec3f( .22, .094, .045 ), rust * .63 );
		s.roughness = clamp( relief.b - moisture * (.18 + detail * .13) - footWear * .10 + salt * .10, .40, .98 );
		s.ao = relief.a * ( 1.0 - seam * .08 );
		s.normal = vlmNormalFromSlope( in.P, in.N, uv, vlmSlopeOf( relief ) * (.80 + chips * .40) );
	} else {
		let top = step( 0.65, n.y );
		let uv = mix( wallUV, in.P.xz, top );
		let grain = textureSample( stationstoneGrainN, smpAnisoRepeat, uv * 4.5 );
		let broad = textureSample( stationgrime, smpAnisoRepeat, uv * 0.19 );
		let fine = textureSample( stationgrime, smpAnisoRepeat, uv * 2.3 );
		let aggregate = textureSample( stationstoneGrainN, smpAnisoRepeat, uv * 1.3 );
		let tide = 1.0 - smoothstep( 0.5, 2.5 + broad.a * .5, in.P.y );
		let damp = tide * 0.32 + top * broad.r * 0.13;
		let tone = 0.85 + broad.a * 0.28 + ( grain.a - 0.5 ) * 0.14;
		let runnel = smoothstep( .56, .77, fine.a * .55 + broad.a * .45 ) * ( 1.0 - top );
		let salt = smoothstep( .72, .9, grain.a ) * ( 1.0 - tide ) * .045;
		// Sparse construction lifts on vertical faces; no brick courses on concrete.
		let lift = min( fract( uv.y / 0.9 ), 1.0 - fract( uv.y / 0.9 ) ) * 0.9;
		let aa = max( fwidth( uv.y ), 0.0005 );
		let joint = clamp( ( 0.0015 - lift ) / aa + 0.5, 0.0, 1.0 ) * min( 1.0, 0.003 / aa ) * ( 1.0 - top );
		s.albedo = in.vs.vTint * tone * ( 1.0 - damp - fine.r * 0.07 - broad.r * 0.12 - joint * 0.2 - runnel * .12 ) + salt;
		s.roughness = 0.93 - tide * ( 0.17 + detail * 0.18 ) - top * broad.r * 0.06;
		s.ao = 1.0 - joint * 0.06;
		// Foot traffic exposes aggregate centrally on the uphill treads.
		let stair = select( step( 5.5, data.y ), ( 1.0 - step( 9.5, data.y ) ) * step( .85, n.y ), data.y > 8.5 );
		let margin = smoothstep( .48, .82, abs( in.uv.y ) );
		let traffic = ( 1.0 - margin ) * top * stair;
		let chips = smoothstep( .57, .76, aggregate.a );
		s.albedo *= 1.0 - margin * top * stair * (.08 + broad.r * .08);
		s.albedo = mix( s.albedo, in.vs.vTint * ( .78 + grain.a * .36 ), chips * traffic * .28 );
		s.roughness = clamp( s.roughness - traffic * .09 + margin * top * stair * .025, .35, .98 );
		let close = 1.0 - smoothstep( 0.006, 0.045, max( length( fwidth( uv ) ), 0.0001 ) );
		var slope = vlmSlopeOf( grain ) * 0.07 + vlmSlopeOf( aggregate ) * detail * close * 0.42;

		if ( data.y > 8.5 ) {
			// Treads carry plan coordinates and the nosing position. The cheeks
			// carry the metre marker and use the beam's UVs to interpolate uphill.
			let isTread = data.y < 9.5;
			let beamRun = clamp( in.uv.x / max( data.w, 1.0 ), 0.0, 1.0 );
			let run = select( data.z + beamRun, -in.uv.x, isTread );
			let wear = 1.0 - smoothstep( 1.8, ${ EAST_STAIR_WEAR_RUN.toFixed( 1 ) }, run );
			let castUV = uv * .5;
			let mineral = textureSample( stationlandingCastA, smpAnisoRepeat, castUV ).rgb * 1.4;
			let relief = textureSample( stationlandingCastN, smpAnisoRepeat, castUV );
			let across = abs( in.uv.y );
			let sheltered = select( .77, smoothstep( .42, .83, across + ( broad.a - .5 ) * .19 ), isTread );
			let dampEdge = sheltered * (.22 + broad.a * .42 + fine.r * .24);
			let walked = 1.0 - smoothstep( .20, .65, across );
			let noseDistance = length( vec2f( in.uv.x - data.w, in.P.y - data.z ) );
			let nosing = 1.0 - smoothstep( .016, .093, noseDistance );
			let scuff = select( 0.0, nosing * walked * smoothstep( .31, .70, fine.a ), isTread );
			let castBody = in.vs.vTint * mineral * (.68 + broad.a * .44 + fine.a * .12);
			let dampBody = castBody * mix( vec3f( 1.0 ), vec3f( .35, .43, .38 ), dampEdge );
			s.albedo = mix( s.albedo, dampBody * (1.0 + scuff * .56), wear );
			s.roughness = mix( s.roughness, clamp( relief.b - dampEdge * .21 - scuff * .12, .50, .98 ), wear );
			s.ao = mix( s.ao, relief.a * (1.0 - dampEdge * .06), wear );
			slope = mix( slope, vlmSlopeOf( relief ), wear );
		}
		s.normal = vlmNormalFromSlope( in.P, in.N, uv, slope );
	}
`;
	return m;
}

// One merged batch of bedrock at the east landing, using existing baked maps.
// Grey mineral faces, oblique quartz seams, ochre lichen above a dark tidal belt.
export function createLandingRock( T ) {
	const m = stationSurface( T, [ 'grime' ], { roughness: .86 } );
	m.modules = [ villageMaterialModule, terrainShadingModule( T.stoneGrainN ) ];
	m.name = 'EastLandingBedrock';
	m.surface = /* wgsl */`
	let p = in.P;
	let g = terrainImplicitGrad( p );
	let mcr = textureSample( terrainDetailTex, smpAniso4Repeat, ${ rot2( 'p.xz', .9 ) } / 61.0 ).w * .6
		+ textureSample( terrainDetailTex, smpAniso4Repeat, ${ rot2( 'p.xz', 2.3 ) } / 17.0 ).w * .4;
	// The same metre-scale fractured stone as the terrain, so the exposed
	// shelves read as the cliff's bedrock rather than separate pale boulders.
	let R = terrainRockSurface( p, in.N, p.y, mcr, .5, .65, g );
	let detail = terrainStoneDetail( p, in.N, g );
	let broad = textureSample( stationgrime, smpAnisoRepeat, p.xz * .22 );
	let axis = dot( p, vec3f( .17, .38, -.09 ) ) + ( broad.a-.5 ) * .16;
	let aa = max( fwidth( axis ), .001 );
	let quartz = ( 1.0-smoothstep( .009, .022 + aa, abs( fract( axis * .57 + .13 )-.5 ) ) )
		* smoothstep( .35, .6, broad.a );
	let grey = dot( R.albedo, vec3f( .2126, .7152, .0722 ) ) * vec3f( .93, .98, 1.0 );
	s.albedo = mix( grey, R.albedo, R.moss * .22 ) + quartz * .016 * ( 1.0-R.wet );
	s.roughness = mix( detail.rough, .34 + detail.rough * .13, R.wet );
	s.ao = .84 + smoothstep( .0, .35, R.height ) * .16;
	s.normal = terrainStoneNormal( terrainPerturbNormal( p, in.N, R.hd, 1.4 ), detail.slope );
`;
	return m;
}

export function createStationFlags( T ) {

	const m = stationSurface( T, [ 'stoneGrainN', 'grime' ] );
	m.name = 'StationStoneFlags';
	m.surface = /* wgsl */`
	// Planar metres: radial wall UVs collapsed to a fan on the tower floor.
	let uv = in.P.xz;
	let row = floor( uv.y / 0.56 );
	let q = uv + vec2f( fract( row * 0.5 ) * 0.76, 0.0 );
	let cell = floor( q / vec2f( 0.76, 0.56 ) );
	let local = fract( q / vec2f( 0.76, 0.56 ) ) * vec2f( 0.76, 0.56 );
	var distance = min( local, vec2f( 0.76, 0.56 ) - local );
	let gallery = step( 4.5, in.vs.vData.y );
	let radius = length( uv );
	let angleCell = ( atan2( uv.y, uv.x ) / VLM_TAU + 0.5 ) * 32.0;
	let across = fract( ( radius - 2.6 ) / .59 ) * .59;
	let arc = min( fract( angleCell ), 1.0 - fract( angleCell ) ) * VLM_TAU * radius / 32.0;
	distance = mix( distance, vec2f( arc, min( across, .59 - across ) ), gallery );
	let aa = mix( max( fwidth( uv ), vec2f( 0.0005 ) ), vec2f( max( length( fwidth( uv ) ), 0.0005 ) ), gallery );
	let gaps = clamp( ( vec2f( 0.002 ) - distance ) / aa + 0.5, vec2f( 0.0 ), vec2f( 1.0 ) ) * min( vec2f( 1.0 ), vec2f( 0.004 ) / aa );
	let seam = max( gaps.x, gaps.y );
	let G = textureSample( stationgrime, smpAnisoRepeat, uv * 0.7 );
	let N = textureSample( stationstoneGrainN, smpAnisoRepeat, uv * 1.3 );
	let slabId = mix( cell, vec2f( floor( angleCell ), floor( ( radius - 2.6 ) / .59 ) ), gallery );
	let tone = 0.9 + vlmHash21( slabId.x, slabId.y + in.vs.vData.x ) * 0.16;
	// A shallow rounded arris catches grazing light on the actual slab edges.
	// The gallery's joints follow the radius and arc, so rotate their slopes
	// into the world-planar frame used by the shared stone-grain normal.
	let bevel = exp( -distance / vec2f( 0.006 ) ) * ( 1.0 - smoothstep( vec2f( 0.004 ), vec2f( 0.035 ), aa ) );
	let rectSign = select( vec2f( -1.0 ), vec2f( 1.0 ), local > vec2f( 0.38, 0.28 ) );
	let radial = uv / max( radius, 0.001 );
	let arcSign = select( -1.0, 1.0, fract( angleCell ) > 0.5 );
	let radialSign = select( -1.0, 1.0, across > 0.295 );
	let gallerySlope = vec2f( -radial.y, radial.x ) * bevel.x * arcSign + radial * bevel.y * radialSign;
	let jointSlope = mix( bevel * rectSign, gallerySlope, gallery ) * 0.16;
	s.albedo = in.vs.vTint * tone * ( 0.94 + G.a * 0.12 ) * ( 1.0 - seam * 0.5 );
	s.roughness = clamp( N.b - G.a * 0.1 + seam * 0.12, 0.7, 0.96 );
	s.ao = 1.0 - seam * 0.2;
	s.normal = vlmNormalFromSlope( in.P, in.N, uv, vlmSlopeOf( N ) * 0.45 + jointSlope );
`;
	return m;

}

// Negative finish codes mark painted iron with local wear masks. The third
// attribute is the foot elevation for a post or the length of a grip span.
export const LANDING_RAIL_WEAR = { foot: -2, post: -3, grip: -4 };
export function landingRailFinish( tint, seed, finish, measure = 0 ) {
	return { tint, data: [ seed, finish, measure, .5 ] };
}

// Keep the hard material's rope/tidal handling, with finer maintained cast iron.
// The replacement is per-station; the shared village hard material is untouched.
export function createStationIron( T ) {
	const m = createHardMaterial( { ...T, hardN: T.castIronN } );
	m.name = 'StationIronwork';
	m.defines.STATION_IRON = 1;
	m.surface += /* wgsl */`
	// Use a metric weave for the hung towels and folded blankets. Fade the
	// cross threads before either axis becomes subpixel at oblique angles.
	let footprintM = max( fwidth( uv0 ).x, fwidth( uv0 ).y );
	if ( aData.z < -1.5 ) {
		let warp = sin( uv0 * ( VLM_TAU / .0034 ) );
		let thread = warp.x * warp.y * ( 1.0 - smoothstep( .00065, .0017, footprintM ) );
		let fuzz = pow( 1.0 - sat( abs( dot( in.N, in.V ) ) ), 3.0 );
		s.albedo = aTint * ( .98 + thread * .14 + ( HN.b - .5 ) * .18 ) + vec3f( .035 * fuzz );
		s.normal = normalize( mix( in.N, s.normal, .23 ) );
		s.roughness = .94;
		s.metalness = 0.0;
		s.ao = .97;
	} else if ( aData.z > .72 && aTint.r > aTint.g * 1.15 && aTint.g > aTint.b * 1.45 && aData.y >= 0.0 && isRope < .5 ) {
		// Tarnish collects in the low spots. High points and rubbed brass
		// respond to the real passing lamp without an emissive highlight.
		let tarnish = smoothstep( .35, .76, HA.r * .66 + HN.b * .34 ) * ( 1.0 - rust );
		let polished = smoothstep( .55, .92, HA.g + HN.a * .34 ) * ( 1.0 - tarnish );
		s.albedo *= mix( vec3f( 1.0 ), vec3f( .77, .82, .72 ), tarnish );
		s.roughness = clamp( s.roughness + .15 * tarnish - .11 * polished, .19, .9 );
	} else if ( aData.y < ${ LANDING_RAIL_WEAR.grip + .5 } ) {
		// The crown of the rail sees contact in short, staggered patches.
		let along = uv0.x;
		let first = aData.z * mix( .22, .49, vlmHash21( seed, 3.2 ) );
		let next = aData.z * mix( .65, .81, vlmHash21( seed, 7.4 ) );
		let fray = ( HA.r - .4 ) * .08;
		let firstRub = 1.0 - smoothstep( .059, .20, abs( along - first ) + fray );
		let nextRub = ( 1.0 - smoothstep( .046, .16, abs( along - next ) - fray ) ) * step( 2.15, aData.z );
		let crown = smoothstep( -.04, .77, in.N.y );
		let rub = max( firstRub, nextRub ) * crown * (.75 + HA.g * .25);
		let iron = mix( vec3f( .10, .108, .106 ), vec3f( .27, .27, .24 ), smoothstep( .26, .61, HA.b + HA.g * .25 ) );
		s.albedo = mix( s.albedo, iron, rub * .83 );
		s.roughness = mix( s.roughness, .29 + HA.b * .08, rub );
		s.metalness = mix( .55, .85, rub ) * ( 1.0 - res.wet );
		s.normal = normalize( mix( s.normal, in.N, rub * .66 ) );
	} else if ( aData.y < ${ LANDING_RAIL_WEAR.foot + .5 } ) {
		// Oxide collects where the shafts meet their shoes and follows the
		// cast texture as it feathers out a short way up the post.
		let grain = HA.r * .64 + HA.b * .29 + HN.b * .17;
		let flecks = smoothstep( .32, .57, grain );
		let height = in.P.y - aData.z + ( HA.r - .42 ) * .11;
		let upPost = 1.0 - smoothstep( .03, .105 + vlmHash21( seed, 4.7 ) * .063, height );
		let atFoot = aData.y > ${ LANDING_RAIL_WEAR.post + .5 };
		let oxide = select( upPost * (.13 + flecks * .51), .06 + flecks * .64, atFoot ) * (1.0 - res.wet * .60);
		let rustColour = mix( vec3f( .10, .036, .016 ), vec3f( .27, .105, .047 ), flecks );
		s.albedo = mix( s.albedo, rustColour, oxide );
		s.roughness = mix( s.roughness, .88, oxide );
		s.metalness = .55 * (1.0 - oxide) * (1.0 - res.wet );
	}
`;
	return m;
}

// Materials of the light station's own (Station.js assembleStation): the lantern's glazing and the lens.

// The lantern's sixteen panes: thin clear glass with a salt bloom (the boat's glass, src/world/boat/
// BoatMaterials.js), blended in the late pass so the lens and the lamp show through.
export function createLanternGlass() {

	const m = physical( {
		color: 0xe0e7e3, roughness: 0.05, metalness: 0, ior: 1.5,
		transparent: true, opacity: 0.2, side: 'double', depthWrite: false,
		// what is seen through the glass moves, the glass doesn't: keep the velocity of what lies behind
		velocityWeight: 0,
	} );
	m.name = 'lanternGlass';
	m.surface = /* wgsl */`
	let u = in.uv;
	let edgeDistance = min( min( u.x, 1.0 - u.x ), min( u.y, 1.0 - u.y ) );
	let edge = 1.0 - smoothstep( 0.015, 0.15, edgeDistance );
	let bloom = sat( sin( u.x * 37.0 + sin( u.y * 11.0 ) * 2.0 ) * sin( u.y * 23.0 + u.x * 5.0 ) * 0.5 + 0.5 );
	// The wiped pane centres stay clear. Salt survives close to the putty and
	// forms faint vertical drying tracks rather than frosting the whole pane.
	let tracks = pow( 0.5 + 0.5 * sin( u.x * 51.0 + sin( u.y * 5.0 ) * 0.7 ), 8.0 );
	let salt = bloom * ( 0.08 + edge * 0.72 ) + tracks * edge * 0.2;
	// Very shallow broad waviness changes reflected light without pretending
	// to refract the view behind this blended thin-glass surface.
	let height = ( sin( u.x * 8.3 + u.y * 1.7 ) + sin( u.y * 11.7 - u.x * 2.1 ) * 0.45 ) * 0.00016;
	let dx = dpdx( in.P ); let dy = dpdy( in.P );
	let r1 = cross( dy, in.N ); let r2 = cross( in.N, dx );
	let det = dot( dx, r1 );
	s.normal = normalize( abs( det ) * in.N - sign( det ) * ( dpdx( height ) * r1 + dpdy( height ) * r2 ) + in.N * 1e-12 );
	let grazing = pow( 1.0 - abs( dot( s.normal, in.V ) ), 5.0 );
	s.albedo = mat.color;
	s.alpha = 0.045 + grazing * 0.34 + salt * 0.14 + edge * 0.035;
	s.roughness = 0.035 + salt * 0.18;
`;
	m.output = /* wgsl */`
	r.velocity = vec4f( 0.0 );
`;
	return m;

}

// The lens: a drum of prism rings round the flame with four bullseye panels in two pairs, 25° apart in a
// pair, the pairs opposite: turning once a minute, it gives the light's character, two flashes every 30 s
// (src/station/Lamp.js). Its local frame has y = 0 on the focal plane; the group turns by -angle about y,
// so a panel at local azimuth c faces world azimuth c + angle (atan2( z, x )).
//   glow: the flame (0 out .. 1 burning bright); angle: the lens's turn (radians)
export const BULLSEYES = [ 0, 25 * Math.PI / 180, Math.PI, Math.PI + 25 * Math.PI / 180 ];

export function createBurnerFlameMaterial() {

	const m = physical( {
		transparent: true, depthWrite: false, side: 'double',
		defines: { NO_LOCAL_LIGHTS: 1 }, uniforms: { glow: [ 'f32', 0 ] },
	} );
	m.name = 'fixedBurnerFlame';
	m.userData.warmup = 'station';
	m.surface = /* wgsl */`
	s.albedo = vec3f( 0.0 );
	s.alpha = mat.glow * 0.78;
	s.emissive = vec3f( 1.0, 0.57, 0.17 ) * mat.glow * 3.0;
`;
	return m;

}

export function createLensMaterial() {

	const m = physical( {
		color: 0xdbe5df, roughness: 0.06, metalness: 0, ior: 1.52,
		transparent: true, opacity: .26, side: 'double', depthWrite: false,
		defines: { NO_LOCAL_LIGHTS: 1 },
		uniforms: { glow: [ 'f32', 0 ], angle: [ 'f32', 0 ] },
		varyings: { vLocal: 'vec3f' },
		vertex: /* wgsl */`
	o.vLocal = v.position;
`,
	} );
	m.name = 'lens';
	m.surface = /* wgsl */`
	let lp = in.vs.vLocal;
	let az = atan2( lp.z, lp.x );
	let R = max( length( lp.xz ), 0.05 );
	// the horizontal prism rings of the refracting belt and the crowns
	let belt = 0.5 + 0.5 * cos( lp.y * 6.2831853 / 0.045 );
	// which way the viewer looks at the lens, about its axis, and how far above or below its plane
	let vaz = atan2( in.V.z, in.V.x );
	let vy = in.V.y;
	var bull = 0.0;
	var nearest = 10.0;
	var flash = 0.0;
	var cs = array<f32, 4>( ${ BULLSEYES.map( ( v ) => v.toFixed( 6 ) ).join( ', ' ) } );
	for ( var i = 0; i < 4; i++ ) {
		let c = cs[ i ];
		let da = atan2( sin( az - c ), cos( az - c ) );
		let d = length( vec2f( da * R, lp.y ) );
		nearest = min( nearest, d );
		let inside = 1.0 - smoothstep( 0.32, 0.40, d );
		// concentric rings round the bullseye
		let rings = 0.5 + 0.5 * cos( d * 6.2831853 / 0.04 );
		bull = max( bull, inside * ( 0.55 + 0.45 * rings ) );
		// the panel's beam, as it sweeps past the viewer
		let w = c + mat.angle;
		let dv = atan2( sin( vaz - w ), cos( vaz - w ) );
		flash = max( flash, exp( - dv * dv / ( 2.0 * 0.09 * 0.09 ) ) * exp( - vy * vy / 0.35 ) * inside );
	}
	let flame = vec3f( 1.0, 0.78, 0.5 );
	let glass = mix( 0.25 + 0.35 * belt, 1.0, bull );
	let annuli = 0.5 + 0.5 * cos( nearest * 6.2831853 / 0.065 );
	let prism = mix( belt, annuli, 1.0 - smoothstep( 0.85, 1.25, nearest ) );
	// Concentric prism faces around the paired eyes bend the reflected light.
	// This is a surface study; the engine does not solve the optic's refraction.
	let height = annuli * 0.006 * ( 1.0 - smoothstep( 0.85, 1.25, nearest ) );
	let dx = dpdx( in.P ); let dy = dpdy( in.P );
	let r1 = cross( dy, in.N ); let r2 = cross( in.N, dx );
	let det = dot( dx, r1 );
	s.normal = normalize( abs( det ) * in.N - sign( det ) * ( dpdx( height ) * r1 + dpdy( height ) * r2 ) + in.N * 1e-12 );
	let grazing = pow( 1.0 - abs( dot( s.normal, in.V ) ), 3.0 );
	s.alpha = 0.33 + grazing * 0.32 + prism * 0.18;
	s.albedo = mat.color * ( 0.60 + prism * 0.30 );
	s.roughness = mix( 0.035, 0.075, prism );
	// The flame's local point light is deliberately excluded: inverse-square
	// lighting a shell from inside flattened every prism to white. Preserve dark
	// grooves and concentrate the bright flash in the bullseyes themselves.
	let transmission = 0.006 + prism * 0.025 + bull * 0.012;
	s.emissive = flame * mat.glow * ( transmission + flash * 1.8 );
`;
	return m;

}
