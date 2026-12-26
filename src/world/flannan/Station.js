import { gateWorkPart } from './GateWorkProps.js';
import { keeperCraft } from './KeeperCraft.js';
import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, Vector3 } from '../../engine/index.js';
import { createLanternGlass, createLensMaterial, createBurnerFlameMaterial, createStationTimber, createStationFlags, createStationMasonry, createLandingConcrete, createLandingRock, createStationIron, EAST_STAIR_WEAR_RUN, LANDING_RAIL_WEAR, landingRailFinish } from './StationMaterials.js';
import { dressEastLanding } from './LandingCraft.js';
import { bolt, railShoe } from './ApparatusCraft.js';
import { balconyCraft } from './BalconyCraft.js';
import { buildDaySignals } from './DaySignals.js';
import { stationCraft, workingDoorHardware, exteriorDoorFrame, doorPanelBorder } from './StationCraft.js';
import { portholeDrum } from './ReferenceDetails.js';
import { fittedStoneWall, stoneBlock, islandStoneScatter } from './StoneMasonry.js';
import { dressKeepersRoom, deskOilLamp } from './InteriorDressing.js';
import { keeperTable, keeperChair, rangeDetails } from './InteriorCraft.js';
import { roomCraft, roomLampGlassMaterial, roomLampFlameMaterial } from './RoomCraft.js';
import { nextRooms, haulingShed, KITCHEN, HAULING_SHED } from './NextRooms.js';
import { keepsakesRooms, workshopBench } from './KeepsakesRooms.js';
import { ChimneySmoke } from './ChimneySmoke.js';
import { morningServiceProps, serviceGlass } from './MorningServiceProps.js';
import { Builder, Part, quad01Part, sagPoints } from '../village/GeoBuilder.js';
import { SIGNAL_LAMP } from './SignalLampModel.js';
import { instrumentBuilder, stationInstrument } from './InstrumentCraft.js';
import { buildYardFence, assembleYardFence } from './YardFence.js';
import { gradeBothies, buildBothies } from './IslandHistory.js';
import { winterCoverMaterial, buildWinterCover } from './WinterCover.js';
import { windowUnit } from '../village/Buildings.js';
import { lin, WOOD, HARD, C, bollard, ropeCoil, lantern } from '../Props.js';
import { smoothstep, lerp, clamp, mulberry32 } from '../../util/Noise.js';

// The Flannan Isles light station as it stood in the winter of 1900-01 (docs/PLAN.md §3), on the island
// FlannanTerrain.js makes from the real DEM. Engine frame: the light at x = z = 0, x east, z south.
//
//   the tower      three stages, 23 m (D. A. Stevenson, lit 7 December 1899): a white shaft on an ochre
//                  base; a corbelled walkway with iron railings; a boarded deck on iron girders and the lantern, glazed
//                  in a diamond lattice under a black cupola. The focal plane is 101 m above the sea.
//   the house      one storey, L-plan, flat roofed, limewashed, with the Northern Lighthouse Board's ochre
//                  margins, base course and blocking course; on the inland side, the tower at its north-east
//                  corner
//   the compound   the boundary wall and gatepiers; an oil store in the north-east corner
//   the landings   east and west: a concrete stage at the head of a geo, a flight of steps up the cliff
//                  with iron railings, a derrick crane; on the west flight the box of ropes 33 m up (the
//                  "110 feet above sea level" of Superintendent Muirhead's report)
//   the tramways   narrow-gauge rails from the head of each flight to the compound gates
//   the flagstaff  east of the compound, facing the relief boat's approach (no flag flew on 26 December 1900)
//   the chapel     Teampull Beannachadh, St Flannan's drystone chapel, 28 m south of the wall (Canmore 3971:
//                  2.5 x 1.5 m inside, walls 0.65-0.97 m, a doorway 0.45 x 0.95 m in the west wall)
//
// buildStation( ctx, village ) is Village's `build` option: it grades the ground first (the yard, the
// tracks, the chapel's platform), then builds into ctx.B with the village's materials and adds colliders,
// footprints, `buildings` entries and lights.

export const STATION = {
	yard: 80.6, // m above the sea: the level of the compound (the ground at the light is 80 m)
	tower: { x: 0, z: 0 },
	focal: 101, // the light's focal plane
	compound: { x0: - 27, x1: 13, z0: - 6, z1: 21 }, // outer faces of the boundary wall
	southGate: { x: - 12, z: 21, w: 3.4 },
	eastGate: { x: 13, z: 6, w: 3.4 },
	chapel: { x: - 35, z: 50 }, // NRHE grid offsets from the light, rotated approximately to true north
	flagstaff: { x: 21, z: - 1 },
};

const Y0 = STATION.yard;

// Reconstruction palette in display hex; exact 1901 paint colours are unverified.
const P = {
	white: lin( 0xeeeae1 ), // limewash, white paint
	ochre: lin( 0xbdb296 ), // restrained buff reconstruction; photographs do not establish 1901 colour
	black: lin( 0x1c1d1d ), // lantern, cupola, railings
	door: lin( 0x536151 ), // restrained green paint; its 1901 colour is unverified
	trim: lin( 0xf0ede4 ),
	roof: lin( 0x3a3a38 ), // asphalt
	concrete: lin( 0xaaa79e ),
	cope: lin( 0xd8d5cc ),
	flags: lin( 0x8f8d86 ), // stone flags of the walkway
	curtain: lin( 0xd8cdb4 ),
	gneiss: lin( 0x8c8a86 ),
	pot: lin( 0x9a5a3e ),
	rail: lin( 0x3a2f28 ),
	sleeper: lin( 0x6f6252 ),
	box: lin( 0x5b6a5d ),
};

// stone vdata (VillageMaterials STONE): seed, style (0 coursed rubble, 1 plaster over stone), plaster
// cover (0.25: whole), splash near the ground (1: peat). One seed per building keeps the plaster
// continuous across the pieces of a wall.
const PLASTER = ( seed, cover = 0.38 ) => [ seed, 1, cover, 1 ];
const RUBBLE = ( seed ) => [ seed, 0, 0, 1 ];
const IRON = ( seed, rust = 0.3 ) => HARD( seed, rust, 0.55, 0.5 );
// the signal lamp's finishes (SignalLampModel.js groups): [ builder key, tint, data ]. Glass, chimney glass and
// flame are not builder materials: they stay raw for assembleStation.
const SIGNAL_FINISH = {
	iron: [ 'hard', lin( 0x1c1d1d ), IRON( 0.47, 0.25 ) ],
	brass: [ 'hard', lin( 0xb08a3e ), HARD( 0.31, 0, 0.9, 0.3 ) ],
	copper: [ 'hard', lin( 0xb0603a ), HARD( 0.52, 0, 0.9, 0.38 ) ],
	silver: [ 'hard', lin( 0xc8c8c2 ), HARD( 0.6, 0, 1, 0.15 ) ],
	tin: [ 'hard', lin( 0x77776f ), HARD( 0.33, 0.06, 0.8, 0.45 ) ],
	cotton: [ 'hard', lin( 0xc9c0a6 ), HARD( 0.5, 0, 0, 0.95 ) ],
	wood: [ 'wood', lin( 0x5a3a22 ), WOOD( 0.44, 0.3 ) ],
};

const I4 = new Matrix4();
const WINDOW = { trim: P.trim, trimPaint: 0.95, weather: 0.12, accent: P.door, paint: 0.8, curtain: P.curtain, litChance: 0.45, interior: true };

// Separate boards carry vertical grain; ledges carry horizontal grain. The old
// tongue-and-groove shader swapped u/v after boxPart had already aligned them.
function boardedLeaf( B, cx, bottom, width, height, seed ) {

	const count = Math.ceil( width / 0.14 ), w = width / count;
	for ( let i = 0; i < count; i ++ ) B.box( 'stationTimber', cx - width / 2 + ( i + 0.5 ) * w, bottom + height / 2, 0, w - 0.0015, height, 0.045, { grain: 1, tint: P.door, data: WOOD( seed + i * 0.017, 0.08, 0.96 ) } );

}

function stationDoorUnit( B, rand, cx, floorY, interior = false ) {

	const w = 0.92, h = 2.08, trim = { tint: P.trim, data: WOOD( 0.44, 0.02, 1 ) };
	if ( interior ) {

		// Four recessed panels: a period-plausible joinery choice, not an archive detail.
		const leaf = { tint: P.door, data: WOOD( rand.next(), 0.02, 1 ) };
		B.box( 'stationTimber', cx, floorY + h / 2, 0.002, w, h, 0.028, { grain: 1, ...leaf } );
		for ( const x of [ cx - w / 2 + 0.055, cx, cx + w / 2 - 0.055 ] ) B.box( 'stationTimber', x, floorY + h / 2, 0.029, 0.095, h, 0.027, { grain: 1, ...leaf } );
		for ( const [ y, rh ] of [ [ 0.065, 0.13 ], [ 0.9, 0.12 ], [ h - 0.055, 0.11 ] ] ) B.box( 'stationTimber', cx, floorY + y, 0.029, w, rh, 0.027, { grain: 0, ...leaf } );

	} else {

		boardedLeaf( B, cx, floorY, w, h, rand.next() );
		const paint = { tint: P.door, data: WOOD( .72, .08, .96 ) };
		// Framed boarding, a weather bar and visible hinge straps keep the yard
		// doors readable beside the stone reveals even in oblique lamplight.
		doorPanelBorder( B, 'stationTimber', cx, floorY + h / 2, 0, w, h,
			[ [ 0, .0225 ], [ .007, .035 ], [ .055, .035 ], [ .066, .023 ] ], paint, [ 1 ] );
		B.box( 'stationTimber', cx, floorY + .1, .046, w - .035, .075, .065, { grain: 0, ...paint } );
		const hinge = { tint: lin( 0x39413c ), data: HARD( .63, -1, .1, .59 ) };
		for ( const y of [ .3, 1.79 ] ) {
			B.box( 'hard', cx - w / 2 + .12, floorY + y, .039, .2, .033, .012, hinge );
			B.cyl( 'hard', cx - w / 2 + .012, floorY + y - .047, .041, .012, .012, .094, { segs: 8, ...hinge } );
			for ( const dx of [ .06, .17 ] ) bolt( B, [ cx - w / 2 + dx, floorY + y, .045 ], [ 0, 0, 1 ], hinge, .004 );
		}

	}
	for ( const x of [ cx - w / 2 - 0.045, cx + w / 2 + 0.045 ] ) B.box( 'stationTimber', x, floorY + h / 2 + 0.02, 0.02, 0.09, h + 0.04, 0.04, { grain: 1, ...trim } );
	B.box( 'stationTimber', cx, floorY + h + 0.1, 0.024, w + 0.24, 0.14, 0.048, { grain: 0, ...trim } );
	B.box( 'stationTimber', cx, floorY + h + 0.18, 0.045, w + 0.3, 0.025, 0.09, { grain: 0, ...trim } );
	doorPanelBorder( B, 'stationTimber', cx, floorY + h / 2 + .02, .041, w + .18, h + .04,
		[ [ 0, 0 ], [ .008, .013 ], [ .025, .013 ], [ .038, .002 ] ], trim, [ 1 ] );
	B.box( 'stationTimber', cx, floorY + 0.015, 0.05, w + 0.12, 0.03, 0.1, { grain: 0, tint: lin( 0x8d7656 ), data: WOOD( 0.48, 0.05 ) } );
	B.box( 'hard', cx + w / 2 - .1, floorY + .93, .03, .055, .17, .009, { tint: C.brass, data: HARD( .48, .015, .85, .42 ) } );
	B.lathe( 'hard', cx + w / 2 - 0.1, floorY + 0.98, 0.045, [ [ 0, 0 ], [ 0.012, 0 ], [ 0.012, 0.03 ], [ 0.028, 0.045 ], [ 0, 0.065 ] ], { segs: 8, rx: Math.PI / 2, tint: C.brass, data: HARD( 0.49, 0.03, 0.9, 0.35 ) } );
	B.rod( 'hard', [ cx + w / 2 - .1, floorY + .88, .035 ], [ cx + w / 2 - .1, floorY + .88, .04 ], .006, .006, { segs: 8, tint: lin( 0x282c29 ), data: HARD( .49, -1, 0, .7 ) } );

}

// ------------------------------------------------------------------ geometry helpers

// a box in the builder's current frame with uvs in metres continuous over a whole wall: u = x + u0 along
// the faces (z across on the ends), v = y - v0. skip: 1 +x, 2 -x, 4 +y, 8 -y, 16 +z, 32 -z
function wallBox( B, key, x0, x1, y0, y1, z0, z1, { v0 = Y0, u0 = 0, tint, data, skip = 0, planarUV = false } ) {

	if ( x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3 ) return;
	const p = [], n = [], uv = [], idx = [];
	const face = ( a, b, c, d, nx, ny, nz, uvs ) => {

		const base = p.length / 3;
		p.push( ...a, ...b, ...c, ...d );
		for ( let k = 0; k < 4; k ++ ) n.push( nx, ny, nz );
		uv.push( ...( planarUV ? [ a[0], a[2], b[0], b[2], c[0], c[2], d[0], d[2] ] : uvs ) );
		idx.push( base, base + 1, base + 2, base, base + 2, base + 3 );

	};

	const U = ( x ) => x + u0, V = ( y ) => y - v0;
	if ( ! ( skip & 16 ) ) face( [ x0, y0, z1 ], [ x1, y0, z1 ], [ x1, y1, z1 ], [ x0, y1, z1 ], 0, 0, 1, [ U( x0 ), V( y0 ), U( x1 ), V( y0 ), U( x1 ), V( y1 ), U( x0 ), V( y1 ) ] );
	if ( ! ( skip & 32 ) ) face( [ x1, y0, z0 ], [ x0, y0, z0 ], [ x0, y1, z0 ], [ x1, y1, z0 ], 0, 0, - 1, [ U( x1 ), V( y0 ), U( x0 ), V( y0 ), U( x0 ), V( y1 ), U( x1 ), V( y1 ) ] );
	if ( ! ( skip & 4 ) ) face( [ x0, y1, z1 ], [ x1, y1, z1 ], [ x1, y1, z0 ], [ x0, y1, z0 ], 0, 1, 0, [ U( x0 ), z1, U( x1 ), z1, U( x1 ), z0, U( x0 ), z0 ] );
	if ( ! ( skip & 8 ) ) face( [ x0, y0, z0 ], [ x1, y0, z0 ], [ x1, y0, z1 ], [ x0, y0, z1 ], 0, - 1, 0, [ U( x0 ), z0, U( x1 ), z0, U( x1 ), z1, U( x0 ), z1 ] );
	if ( ! ( skip & 1 ) ) face( [ x1, y0, z1 ], [ x1, y0, z0 ], [ x1, y1, z0 ], [ x1, y1, z1 ], 1, 0, 0, [ z1, V( y0 ), z0, V( y0 ), z0, V( y1 ), z1, V( y1 ) ] );
	if ( ! ( skip & 2 ) ) face( [ x0, y0, z0 ], [ x0, y0, z1 ], [ x0, y1, z1 ], [ x0, y1, z0 ], - 1, 0, 0, [ z0, V( y0 ), z1, V( y0 ), z1, V( y1 ), z0, V( y1 ) ] );
	B.add( key, new Part( p, n, uv, idx ), I4, tint, data );

}

// a flat polygon (convex, counter-clockwise seen from the front) in the current frame; uvs from a function.
// face: a direction the front should face (the points are reversed if they wind the other way)
function poly( B, key, pts, uvOf, { tint, data, face = null } ) {

	// Newell's normal (robust when points coincide: a strip that narrows to a triangle)
	let nrm = new Vector3();
	for ( let i = 0; i < pts.length; i ++ ) {

		const p = pts[ i ], q = pts[ ( i + 1 ) % pts.length ];
		nrm.x += ( p[ 1 ] - q[ 1 ] ) * ( p[ 2 ] + q[ 2 ] );
		nrm.y += ( p[ 2 ] - q[ 2 ] ) * ( p[ 0 ] + q[ 0 ] );
		nrm.z += ( p[ 0 ] - q[ 0 ] ) * ( p[ 1 ] + q[ 1 ] );

	}

	nrm.normalize();
	if ( face && nrm.x * face[ 0 ] + nrm.y * face[ 1 ] + nrm.z * face[ 2 ] < 0 ) {

		pts = pts.slice().reverse();
		nrm = nrm.negate();

	}
	const p = [], n = [], uv = [], idx = [];
	for ( const q of pts ) {

		p.push( ...q );
		n.push( nrm.x, nrm.y, nrm.z );
		uv.push( ...uvOf( q ) );

	}

	for ( let i = 1; i < pts.length - 1; i ++ ) idx.push( 0, i, i + 1 );
	B.add( key, new Part( p, n, uv, idx ), I4, tint, data );

}

// surface of revolution around the frame's y axis (profile [[r, y], ...] bottom to top, flat shaded along
// the profile) with stone uvs in metres: u around (whole 2 m periods), v = y - v0. arc: [ a0, a1 ] (radians,
// atan2( z, x )) for part of the way round (a doorway's sides); a profile given top to bottom faces inward
function revolve( B, key, profile, { segs = 48, v0 = Y0, tint, data, arc = null } ) {

	const rRef = Math.max( ...profile.map( ( q ) => Math.abs( q[ 0 ] ) ) ), C0 = 2 * Math.PI * rRef;
	const ws = Math.max( 1, Math.round( C0 / 2 ) ) * 2 / C0;
	const a0 = arc ? arc[ 0 ] : 0, a1 = arc ? arc[ 1 ] : Math.PI * 2;
	if ( arc ) segs = Math.max( 2, Math.ceil( segs * ( a1 - a0 ) / ( Math.PI * 2 ) ) );
	const p = [], n = [], uv = [], idx = [];
	for ( let i = 0; i < profile.length - 1; i ++ ) {

		const [ r0, y0 ] = profile[ i ], [ r1, y1 ] = profile[ i + 1 ];
		const dr = r1 - r0, dy = y1 - y0, l = Math.hypot( dr, dy ) || 1;
		const nr = dy / l, ny = - dr / l, base = p.length / 3;
		for ( let j = 0; j <= segs; j ++ ) {

			const t = a0 + j / segs * ( a1 - a0 ), c = Math.cos( t ), s = Math.sin( t ), u = t * rRef * ws;
			p.push( c * r0, y0, s * r0, c * r1, y1, s * r1 );
			n.push( c * nr, ny, s * nr, c * nr, ny, s * nr );
			uv.push( u, y0 - v0, u, y1 - v0 );

		}

		for ( let j = 0; j < segs; j ++ ) {

			const a = base + j * 2;
			idx.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 );

		}

	}

	B.add( key, new Part( p, n, uv, idx ), I4, tint, data );

}

// frame along a wall from a to b (x along it, +z out of the outer face: the outside is on the left
// walking from a to b in the x-east / z-south plan)
function wallFrame( a, b ) {

	const L = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), ux = ( b[ 0 ] - a[ 0 ] ) / L, uz = ( b[ 1 ] - a[ 1 ] ) / L;
	return { L, ry: Math.atan2( - uz, ux ), n: [ - uz, ux ] };

}

// ------------------------------------------------------------------ the ground

// level a rectangle to height h (smooth falloff outside), clear its rock and wear its surface
function padRect( T, x0, z0, x1, z1, h, falloff, wear = 150 ) {

	const n = T.res;
	const i0 = Math.max( 0, Math.floor( ( x0 - falloff - T.origin ) / T.texel ) ), i1 = Math.min( n - 1, Math.ceil( ( x1 + falloff - T.origin ) / T.texel ) );
	const j0 = Math.max( 0, Math.floor( ( z0 - falloff - T.origin ) / T.texel ) ), j1 = Math.min( n - 1, Math.ceil( ( z1 + falloff - T.origin ) / T.texel ) );
	for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

		const x = T.origin + ( i + 0.5 ) * T.texel, z = T.origin + ( j + 0.5 ) * T.texel;
		const d = Math.hypot( Math.max( x0 - x, 0, x - x1 ), Math.max( z0 - z, 0, z - z1 ) );
		const t = 1 - smoothstep( 0, falloff, d ), k = j * n + i;
		T.heights[ k ] = lerp( T.heights[ k ], h, t );
		T.rock[ k ] *= 1 - t;
		if ( d <= 0 ) T.path[ k ] = Math.max( T.path[ k ], wear );

	}

}

function mean( T, x, z, r ) {

	let s = 0, c = 0;
	for ( let a = - r; a <= r; a += r / 2 ) for ( let b = - r; b <= r; b += r / 2 ) {

		s += T.heightAt( x + a, z + b );
		c ++;

	}

	return s / c;

}

// the top of a flight's tread at t metres up its run (Station.js landing(): one riser per 0.19 m or less of
// each metre of the graded profile)
function flightTop( pts, t ) {

	const i = Math.min( Math.max( Math.ceil( t ), 1 ), pts.length - 1 );
	const y0 = pts[ i - 1 ][ 1 ], dy = pts[ i ][ 1 ] - y0, n = Math.max( 1, Math.round( dy / 0.19 ) );
	const f = clamp( t - ( i - 1 ), 0, 1 );
	return y0 + dy * Math.max( 1, Math.ceil( f * n - 1e-6 ) ) / n;

}

// Excavate below the full concrete bed, so interpolated terrain cannot cover
// risers and leave disconnected pale tread strips. Walking uses tread colliders.
function cutUnderFlight( T, L ) {

	const pts = L.steps.pts, [ dx, dz ] = L.dir, hx = L.head.x, hz = L.head.z, n = T.res;
	// Include the neighbouring heightmap samples used by bilinear filtering.
	// Cutting only samples inside the 1.3 m bed left high samples bleeding
	// through both the apron and the distant risers.
	const end = pts.length - 1, margin = Math.SQRT2 * T.texel, half = 1.3 + margin;
	const xs = [ hx + dx * 7.5, hx - dx * end ], zs = [ hz + dz * 7.5, hz - dz * end ];
	const pad = 3.3 + margin;
	const i0 = Math.max( 0, Math.floor( ( Math.min( ...xs ) - pad - T.origin ) / T.texel ) ), i1 = Math.min( n - 1, Math.ceil( ( Math.max( ...xs ) + pad - T.origin ) / T.texel ) );
	const j0 = Math.max( 0, Math.floor( ( Math.min( ...zs ) - pad - T.origin ) / T.texel ) ), j1 = Math.min( n - 1, Math.ceil( ( Math.max( ...zs ) + pad - T.origin ) / T.texel ) );
	for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

		const x = T.origin + ( i + 0.5 ) * T.texel, z = T.origin + ( j + 0.5 ) * T.texel;
		const t = - ( ( x - hx ) * dx + ( z - hz ) * dz ), w = - ( x - hx ) * dz + ( z - hz ) * dx;
		const apron = t >= -7.5 - margin && t <= 1.5 + margin && Math.abs( w ) <= 3.3 + margin;
		const flight = t >= -margin && t <= end && Math.abs( w ) <= half;
		if ( ! apron && ! flight ) continue;
		const k = j * n + i;
		const floor = apron ? L.stage.y - 0.55 : flightTop( pts, Math.max( 0, t - margin ) ) - 0.95;
		T.heights[ k ] = Math.min( T.heights[ k ], floor );

	}

}

// ------------------------------------------------------------------ buildings

// One wall of a flat-roofed station building in its own frame (wallFrame): limewashed rubble with its
// openings cut, the Board's ochre margins round them, an ochre base course, cornice and blocking course,
// long-and-short quoins at the outer corners. S: the building ({ floor, eaves, top, t, seed }); W: { a, b,
// u0, quoins: [ atA, atB ], openings: [ { at, kind: 'window' | 'door' } ] }. Returns the lit windows.
function stationWall( ctx, S, W ) {

	const { B, rand } = ctx;
	const { L, ry, n } = wallFrame( W.a, W.b );
	const white = { u0: W.u0, tint: P.white, data: PLASTER( S.seed ) };
	const ochre = { u0: W.u0, tint: P.ochre, data: PLASTER( S.seed + 0.31 ) };
	const base = Y0 - 0.45, T = S.t, lit = [];
	const ops = ( W.openings || [] ).map( ( o ) => {

		const door = o.kind === 'door';
		const w = door ? 1.1 : ( o.w ?? 0.88 );
		const y0 = o.y0 ?? ( door ? S.floor - 0.02 : S.floor + 0.68 ), y1 = o.y1 ?? S.floor + ( door ? 2.3 : 2.65 );
		return { ...o, door, w, x0: o.at - w / 2, x1: o.at + w / 2, y0, y1 };

	} ).sort( ( p, q ) => p.at - q.at );

	B.pushAt( W.a[ 0 ], 0, W.a[ 1 ], ry );

	// the wall, cut round its openings
	let x = 0;
	for ( const o of ops ) {

		wallBox( B, 'stationMasonry', x, o.x0, base, S.eaves, - T, 0, white );
		wallBox( B, 'stationMasonry', o.x0, o.x1, base, o.y0, - T, 0, white );
		wallBox( B, 'stationMasonry', o.x0, o.x1, o.y1, S.eaves, - T, 0, white );
		x = o.x1;

	}

	wallBox( B, 'stationMasonry', x, L, base, S.eaves, - T, 0, white );

	// base course (broken by the doors), cornice, blocking course and cope
	x = 0;
	for ( const o of ops ) {

		if ( ! o.door ) continue;
		wallBox( B, 'stationMasonry', x, o.x0 - 0.2, base, S.floor + 0.05, 0, 0.05, ochre );
		x = o.x1 + 0.2;

	}

	wallBox( B, 'stationMasonry', x, L, base, S.floor + 0.05, 0, 0.05, ochre );
	wallBox( B, 'stationMasonry', 0, L, S.eaves - 0.1, S.eaves + 0.015, 0, 0.085, ochre );
	wallBox( B, 'stationMasonry', 0, L, S.eaves + 0.015, S.top, - T + 0.15, 0.025, white );
	wallBox( B, 'stationMasonry', - 0.035, L + 0.035, S.top, S.top + 0.065, - T + 0.1, 0.085, { ...ochre, tint: P.roof } );

	// long-and-short quoins at the outer corners
	for ( const [ end, on ] of [ [ 0, W.quoins && W.quoins[ 0 ] ], [ L, W.quoins && W.quoins[ 1 ] ] ] ) {

		if ( ! on ) continue;
		let k = 0;
		for ( let y = S.floor + 0.05; y < S.eaves - 0.34; y += 0.3, k ++ ) {

			const w = k % 2 ? 0.26 : 0.46, y1 = Math.min( y + 0.3, S.eaves - 0.32 );
			if ( end === 0 ) wallBox( B, 'stationMasonry', - 0.035, w, y, y1 - 0.012, 0, 0.035, ochre );
			else wallBox( B, 'stationMasonry', L - w, L + 0.035, y, y1 - 0.012, 0, 0.035, ochre );

		}

	}

	// the openings: margins, sills, sashes and doors, set back in the reveals
	for ( const o of ops ) {

		const m = 0.14, pr = 0.035;
		wallBox( B, 'stationMasonry', o.x0 - m, o.x0, o.door ? S.floor + 0.05 : o.y0 - 0.06, o.y1, 0, pr, ochre );
		wallBox( B, 'stationMasonry', o.x1, o.x1 + m, o.door ? S.floor + 0.05 : o.y0 - 0.06, o.y1, 0, pr, ochre );
		wallBox( B, 'stationMasonry', o.x0 - m, o.x1 + m, o.y1, o.y1 + m + 0.05, 0, pr, ochre );
		if ( o.door ) {

			// (leaf: false: the door is a moving part of its own)
			if ( o.leaf !== false ) {

				B.pushAt( 0, 0, - 0.16 );
				stationDoorUnit( B, rand, o.at, S.floor );
				B.pop();

			} else exteriorDoorFrame( B, o.at, S.floor, o.w, P );
			// two steps up to the threshold
			if ( S.floor - Y0 > 0.2 ) {

				// Same tread tops and footprint; Blender bevels soften only the visible edges.
				stationCraft( B, 'entranceSteps', o.at, Y0, 0, { sx: ( o.w + .7 ) / 1.8, sy: ( S.floor - Y0 ) / .45 } );

			}

		} else {

			wallBox( B, 'stationMasonry', o.x0 - 0.1, o.x1 + 0.1, o.y0 - 0.1, o.y0, - 0.12, 0.1, { ...ochre, tint: P.cope } );
			B.pushAt( 0, 0, - 0.14 );
			const w = windowUnit( B, rand, o.at, o.y0 + 0.02, o.w - 0.16, o.y1 - o.y0 - 0.2, { ...WINDOW, litChance: o.lit ?? WINDOW.litChance } );
			B.pop();
			if ( w ) lit.push( { position: B.toWorld( w.x, w.y, 0.1 ), dir: new Vector3( n[ 0 ], 0, n[ 1 ] ) } );

		}

	}

	B.pop();
	return lit;

}

// a flat roof over a rectangle of the plan (inside the parapets), asphalt
function flatRoof( ctx, x0, z0, x1, z1, y ) {

	ctx.B.box( 'hard', ( x0 + x1 ) / 2, y - 0.12, ( z0 + z1 ) / 2, x1 - x0, 0.24, z1 - z0, { tint: P.roof, data: HARD( 0.41, 0, 0, 0.93 ) } );

}

function chimney( ctx, x, z, y0, y1, seed ) {

	const { B } = ctx;
	B.pushAt( x, 0, z );
	const white = { tint: P.white, data: PLASTER( seed ) }, ochre = { tint: P.ochre, data: PLASTER( seed + 0.3 ) };
	wallBox( B, 'stationMasonry', - 0.6, 0.6, y0, y1, - 0.4, 0.4, white );
	wallBox( B, 'stationMasonry', - 0.66, 0.66, y1, y1 + 0.12, - 0.46, 0.46, ochre );
	for ( const px of [ - 0.3, 0.3 ] ) B.cyl( 'stationMasonry', px, y1 + 0.12, 0, 0.12, 0.14, 0.42, { segs: 10, tint: P.pot, data: [ seed + px, 1, 0.3, 0 ] } );
	B.pop();

}

// a level rectangle less the tower's disc (radius r about the origin, which lies inside the rectangle),
// facing up or down: a fan of strips from the disc's edge out to the rectangle's
function rectAroundTower( B, key, x0, z0, x1, z1, r, y, up, o ) {

	const angles = [];
	for ( let i = 0; i < 96; i ++ ) angles.push( i / 96 * Math.PI * 2 );
	for ( const [ x, z ] of [ [ x0, z0 ], [ x1, z0 ], [ x1, z1 ], [ x0, z1 ] ] ) angles.push( ( Math.atan2( z, x ) + Math.PI * 2 ) % ( Math.PI * 2 ) );
	angles.sort( ( a, b ) => a - b );
	angles.push( angles[ 0 ] + Math.PI * 2 );
	// how far a ray from the origin runs to the rectangle's edge
	const edge = ( a ) => {

		const c = Math.cos( a ), s = Math.sin( a );
		const tx = c > 1e-9 ? x1 / c : c < - 1e-9 ? x0 / c : Infinity;
		const tz = s > 1e-9 ? z1 / s : s < - 1e-9 ? z0 / s : Infinity;
		return Math.min( tx, tz );

	};

	for ( let i = 0; i < angles.length - 1; i ++ ) {

		const a = angles[ i ], b = angles[ i + 1 ];
		if ( b - a < 1e-6 ) continue;
		const ea = edge( a ), eb = edge( b );
		if ( ea <= r && eb <= r ) continue;
		const ra = Math.min( r, ea ), rb = Math.min( r, eb );
		const q = [ [ Math.cos( a ) * ra, y, Math.sin( a ) * ra ], [ Math.cos( a ) * ea, y, Math.sin( a ) * ea ], [ Math.cos( b ) * eb, y, Math.sin( b ) * eb ], [ Math.cos( b ) * rb, y, Math.sin( b ) * rb ] ];
		// counter-clockwise in x / z (a to b) faces down
		poly( B, key, up ? q.reverse() : q, ( p ) => [ p[ 0 ], p[ 2 ] ], o );

	}

}

// The keepers' room: the one room of the house that is open (the rest waits for docs/PLAN.md §5.3's
// interiors), off the yard by the east door, with the tower's doorway in its north-east corner
export const ROOM = { x0: - 9, x1: 1.2, z0: - 1.2, z1: 5.4, ceiling: Y0 + 3.6, door: { x: 1.8, z: 4.6, w: 1.1 } };

// the keepers' house: an L round the tower's south-west, the tower at its north-east corner
function keepersHouse( ctx, village, parts ) {

	const S = { floor: TOWER.floor, eaves: Y0 + 3.95, top: Y0 + 4.19, t: 0.6, seed: 0.37 };
	// outline (outer faces) from the tower corner, counter-clockwise in plan: north face west, west face
	// south, the south faces and the inner corner, the east face back north to the tower (the tower's own
	// wall closes the corner)
	const walls = [
		{ a: [ - 2.6, - 1.8 ], b: [ - 22, - 1.8 ], quoins: [ false, true ], openings: [ { at: 3.9 }, { at: 7.9 }, { at: 11.9 }, { at: 15.9, kind: 'door' } ] },
		{ a: [ - 22, - 1.8 ], b: [ - 22, 6 ], quoins: [ true, true ], openings: [ { at: 2.2 }, { at: 5.6 } ] },
		{ a: [ - 22, 6 ], b: [ - 6, 6 ], quoins: [ true, false ], openings: [ { at: 3.6 }, { at: 10.9, kind: 'door' } ] },
		{ a: [ - 6, 6 ], b: [ - 6, 15 ], quoins: [ false, true ], openings: [ { at: 2.4, kind: 'door' }, { at: 6.0 } ] },
		{ a: [ - 6, 15 ], b: [ 1.8, 15 ], quoins: [ true, true ], openings: [ { at: 1.35 }, { at: 3.9 }, { at: 6.45 } ] },
		{ a: [ 1.8, 15 ], b: [ 1.8, 2.6 ], quoins: [ true, false ], openings: [ { at: 2.0 }, { at: 5.4 }, { at: 15 - ROOM.door.z, kind: 'door', leaf: false } ] },
	];
	let u0 = 0;
	const lit = [];
	for ( const W of walls ) {

		W.u0 = u0;
		lit.push( ...stationWall( ctx, S, W ) );
		u0 += wallFrame( W.a, W.b ).L;

	}

	// the roof round the tower, the south wing's
	rectAroundTower( ctx.B, 'hard', - 21.6, - 1.4, 1.4, 5.6, 3.0, S.eaves, true, { tint: P.roof, data: HARD( 0.41, 0, 0, 0.93 ) } );
	rectAroundTower( ctx.B, 'hard', - 21.6, - 1.4, 1.4, 5.6, 3.0, S.eaves - 0.24, false, { tint: P.roof, data: HARD( 0.41, 0, 0, 0.93 ) } );
	flatRoof( ctx, - 5.6, 5.6, 1.4, 14.6, S.eaves );
	chimney( ctx, - 15.5, 2.1, S.eaves - 0.2, Y0 + 5.9, 0.61 );
	chimney( ctx, - 8.5, 2.1, S.eaves - 0.2, Y0 + 5.9, 0.67 );
	chimney( ctx, - 2.1, 10.5, S.eaves - 0.2, Y0 + 5.9, 0.73 );

	// walls to bump into: the closed parts of the house solid, the keepers' room walled
	const { colliders } = ctx, R = ROOM, hy = new Vector3( 0, 2.6, 0 );
	const box = ( x0, z0, x1, z1, tag = 'house' ) => colliders.addBox( new Vector3( ( x0 + x1 ) / 2, Y0 + 2.2, ( z0 + z1 ) / 2 ), hy.clone().setX( ( x1 - x0 ) / 2 ).setZ( ( z1 - z0 ) / 2 ), 0, { tag } );
	box( - 6, R.z1, - 5.4, 15, 'wall' );
	box( 1.2, R.z1, 1.8, 15, 'wall' );
	box( - 5.4, 14.4, 1.2, 15, 'wall' ); // playable kitchen and spare berth in the south wing
	box( R.x0, 5.4, - 6, 6, 'wall' ); // the room's south wall, west of the wing
	box( R.x0, - 1.8, - 2.6, R.z0, 'wall' ); // its north wall, to the tower
	box( R.x1, 2.6, 1.8, R.door.z - R.door.w / 2, 'wall' ); // its east wall, either side of the door
	box( R.x1, R.door.z + R.door.w / 2, 1.8, R.z1 + 0.6, 'wall' );
	village.buildings.push( { name: 'house', x: - 10.1, z: 2.1, floorY: S.floor, roofTop: S.top, stilts: false } );
	village.buildings.push( { name: 'house-south', x: - 2.1, z: 10.5, floorY: S.floor, roofTop: S.top, stilts: false } );

	keepersRoom( ctx, parts, S );
	return lit;

}

// inside the keepers' room: boards and a plaster ceiling, the partitions with the house's other doors
// (shut), the desk with the station journal and the slate, the barometer, the clock, the stove, a table,
// the oilskins on their pegs by the door
function keepersRoom( ctx, parts, S ) {

	const { B, rand, colliders, lights } = ctx;
	const R = ROOM, F = S.floor;
	const plaster = { tint: P.white, data: PLASTER( 0.43, 0.25 ) };
	const boards = { tint: lin( 0x9b815f ), data: WOOD( 0.5, 0.08 ) };
	rectAroundTower( B, 'stationFloor', R.x0, R.z0, R.x1 + 0.6, R.z1, 3.3, F, true, boards );
	rectAroundTower( B, 'stationFloor', R.x0, R.z0, R.x1, R.z1, 3.0, R.ceiling, false, { tint: lin( 0xcfcbbb ), data: WOOD( .54, .015, 1 ) } );
	// the threshold through the tower's wall, and the step up at the yard door
	sectorSlab( B, 'stationFlags', TOWER.rIn - 0.05, 3.5, TOWER.doorAngle - DOOR_HALF, TOWER.doorAngle + DOOR_HALF, F - 0.12, F, { tint: P.flags, data: RUBBLE( 0.45 ) } );
	colliders.addBox( new Vector3( ( R.x0 + 1.8 ) / 2, F - 0.25, ( R.z0 + R.z1 ) / 2 ), new Vector3( ( 1.8 - R.x0 ) / 2, 0.25, ( R.z1 - R.z0 ) / 2 ), 0, { walkable: true, solid: false, tag: 'floor' } );
	colliders.addBox( new Vector3( 2.16, Y0 + 0.11, R.door.z ), new Vector3( 0.36, 0.115, 0.75 ), 0, { walkable: true, tag: 'step' } );
	colliders.addBox( new Vector3( 1.98, F - 0.2, R.door.z ), new Vector3( 0.18, 0.19, 0.75 ), 0, { walkable: true, tag: 'step' } );

	// the partitions: west (to the bedrooms) and south (to the kitchen), each with a shut door
	const part = ( x0, z0, x1, z1 ) => wallBox( B, 'stationMasonry', x0, x1, F - 0.1, R.ceiling + 0.1, z0, z1, { u0: 0, ...plaster } );
	keepsakesRooms( ctx, parts, F, R.ceiling, door );
	R.westDoor = new Vector3( R.x0 + 0.1, F + 1.0, 2.6 );
	R.kitchenDoor = new Vector3( - 2.2, F + 1.0, R.z1 - 0.1 );

	// the yard door: a ledged and braced leaf, hinged on the north jamb, opening in
	parts.doors.push( door( ctx, {
		name: 'house', hinge: new Vector3( 1.62, F, R.door.z - 0.5 ), ry: - Math.PI / 2, swing: - 1.6, width: 1.0, height: 2.08,
		leaf: ( L ) => {

			const wood = ( s ) => ( { tint: P.door, data: WOOD( s, 0.08, 0.96 ) } );
			boardedLeaf( L, 0.5, 0, 1.0, 2.08, 0.81 );
			doorPanelBorder( L, 'stationTimber', .5, 1.04, 0, 1, 2.08,
				[ [ 0, .0225 ], [ .006, .034 ], [ .042, .034 ], [ .055, .023 ] ], wood( .81 ), [ -1 ] );
			L.box( 'stationTimber', .5, .105, -.048, .96, .075, .055, { grain: 0, ...wood( .82 ) } );
			for ( const y of [ 0.25, 1.04, 1.83 ] ) L.box( 'stationTimber', 0.5, y, 0.04, 0.9, 0.14, 0.03, { grain: 0, ...wood( 0.83 ) } );
			L.beam( 'stationTimber', [ 0.09, 0.32, 0.04 ], [ 0.9, 1.77, 0.04 ], 0.085, 0.03, wood( 0.84 ) );
			workingDoorHardware( L, 1.0 );

		},
	} ) );

	// furniture
	const wood = ( s, w = 0.4 ) => ( { tint: lin( 0x5a4430 ), data: WOOD( s, w, 0, 0 ) } );
	const iron = { tint: P.black, data: IRON( 0.87, 0.2 ) };
	const brass = { tint: C.brass, data: HARD( 0.89, 0.1, 0.9, 0.35 ) };
	const table = ( x, z, w, d, h, ry, s ) => {

		keeperTable( B, x, F, z, w, d, h, ry, s, z < 0 );
		colliders.addBox( new Vector3( x, F + h / 2, z ), new Vector3( w / 2, h / 2, d / 2 ), ry, { tag: 'furniture' } );

	};

	const chair = ( x, z, ry, s ) => {

		keeperChair( B, x, F, z, ry, s );

	};

	// the desk under the north window, with the journal open on it, ink, pen, the slate, the Board's letter
	const desk = { x: - 6.5, z: R.z0 + 0.38 };
	table( desk.x, desk.z, 1.3, 0.62, 0.76, 0, 0.91 );
	chair( desk.x, desk.z + 0.62, 0, 0.93 );
	const top = F + 0.76;
	roomCraft(B,'journal',desk.x+.05,top,desk.z+.04);
	roomCraft(B,'inkpot',desk.x+.34,top,desk.z-.06);
	B.pushAt( desk.x - 0.48, top, desk.z - 0.2, 0, - 0.25 );
	roomCraft(B,'slate');
	B.pop();
	B.box( 'stationTimber', desk.x - 0.36, top + 0.004, desk.z + 0.14, 0.21, 0.004, 0.28, { grain: 0, tint: lin( 0xe8e0cc ), data: WOOD( 0.11, 0.05, 0.9, 0 ) } );
	R.journal = new Vector3( desk.x + 0.05, top + 0.05, desk.z + 0.04 );
	R.slate = new Vector3( desk.x - 0.48, top + 0.2, desk.z - 0.18 );
	R.letter = new Vector3( desk.x - 0.36, top + 0.01, desk.z + 0.14 );
	// the desk lamp
	const deskFlame = deskOilLamp( B, desk.x + 0.5, top, desk.z - 0.12, 0.31 );
	lights.push( { position: deskFlame, dir: new Vector3( 0, -1, 0 ), cosInner: .15, cosOuter: -.8, color: new Color( 1.0, 0.72, 0.43 ), intensity: 4.6, range: 4.8, kind: 'lamp', flicker: 0.025, story: 'deskLamp' } );

	// the barometer and the thermometer on the north wall by the tower, the clock over the kitchen door
	R.barometer = parts.barometerFace = new Vector3( - 3.6, F + 1.95, R.z0 + 0.083 );
	stationInstrument( B, 'barometer', parts.barometerFace );
	// Shaded north-facing air thermometer: plausible placement, not an archive inventory.
	R.thermometer = parts.thermometerFace = new Vector3( - 5, F + 1.6, R.z0 - .69 );
	stationInstrument( B, 'thermometer', parts.thermometerFace, Math.PI );
	B.pushAt( - 2.2, F, R.z1, Math.PI );
	roomCraft(B,'clock',0,2.55,0);
	parts.clockFace = new Vector3( -2.2, F+2.55, R.z1-.067 );
	B.pop();
	R.clock = new Vector3( - 2.2, F + 2.55, R.z1 - 0.06 );

	// the stove against the west partition, its pipe to the ceiling
	B.box( 'hard', R.x0 + 0.4, F + 0.49, 3.9, 0.65, 0.70, 0.58, iron );
	B.box( 'hard', R.x0 + 0.4, F + 0.86, 3.9, 0.7, 0.04, 0.62, iron );
	B.cyl( 'hard', R.x0 + 0.35, F + 0.88, 3.9, 0.07, 0.07, R.ceiling - F - 0.88, { segs: 32, ...iron } );
	colliders.addBox( new Vector3( R.x0 + 0.4, F + 0.45, 3.9 ), new Vector3( 0.35, 0.45, 0.31 ), 0, { tag: 'furniture' } );
	R.stove = new Vector3( R.x0 + 0.5, F + 0.6, 3.9 );
	rangeDetails( B, R.x0 + .4, F, 3.9, .65, .58 );

	// the table and chairs
	table( - 5.4, 3.3, 1.4, 0.8, 0.74, 0.1, 0.23 );
	chair( - 5.95, 4.05, Math.PI + 0.25, 0.25 );
	chair( - 4.7, 2.55, - 0.2, 0.27 );
	chair( - 6.4, 2.6, Math.PI * 0.6, 0.29 );

	// the oilskins: one set on the pegs by the door, a peg rail with two empty pegs
	B.pushAt( .45, F, R.z1 - .05, Math.PI );
	B.box( 'stationTimber', 0, 1.75, 0.03, 0.9, 0.08, 0.04, { grain: 0, ...wood( 0.31, 0.3 ) } );
	for ( const x of [ - 0.3, 0, 0.3 ] ) B.rod( 'stationTimber', [ x, 1.75, 0.05 ], [ x, 1.78, 0.14 ], 0.012, 0.012, { segs: 5, ...wood( 0.33, 0.3 ) } );
	roomCraft(B,'oilskins');
	B.pop();
	R.oilskins = new Vector3( .15, F + 1.4, R.z1 - .23 );
	colliders.addBox( new Vector3( .28, F + 1.32, R.z1 - .21 ), new Vector3( .47, .59, .2 ), 0, { tag: 'furniture' } );
	dressKeepersRoom( ctx, R, F, parts );
	nextRooms( ctx, parts, F, R.ceiling, P, door );

}

// the oil store in the compound's north-east corner: one room, a door to the yard
function oilStore( ctx, village, parts ) {

	const S = { floor: Y0 + 0.15, eaves: Y0 + 3.2, top: Y0 + 3.6, t: 0.45, seed: 0.83 };
	const walls = [
		{ a: [ 11.8, - 4.8 ], b: [ 6.8, - 4.8 ], quoins: [ true, true ] },
		{ a: [ 6.8, - 4.8 ], b: [ 6.8, - 0.4 ], quoins: [ true, true ], openings: [ { at: 2.2, w: 0.7, y0: Y0 + 1.2, y1: Y0 + 2.3, lit: 0 } ] },
		{ a: [ 6.8, - 0.4 ], b: [ 11.8, - 0.4 ], quoins: [ true, true ], openings: [ { at: 2.5, kind: 'door', leaf: ! (ctx.morningStudy || ctx.keeperStudy) } ] },
		{ a: [ 11.8, - 0.4 ], b: [ 11.8, - 4.8 ], quoins: [ true, true ] },
	];
	let u0 = 0;
	for ( const W of walls ) {

		W.u0 = u0;
		stationWall( ctx, S, W );
		u0 += wallFrame( W.a, W.b ).L;

	}

	flatRoof( ctx, 7.2, - 4.4, 11.4, - 0.8, S.eaves );
	if ( ctx.morningStudy || ctx.keeperStudy ) {
		const box = ( x, z, hx, hz ) => ctx.colliders.addBox( new Vector3( x, S.floor + 1.5, z ), new Vector3( hx, 1.5, hz ), 0, { tag: 'oil-store-wall' } );
		box( 7.025, -2.6, .225, 2.2 ); box( 11.575, -2.6, .225, 2.2 ); box( 9.3, -4.575, 2.5, .225 );
		box( 7.775, -.625, .975, .225 ); box( 10.825, -.625, .975, .225 );
		ctx.B.box( 'stationFlags', 9.3, S.floor - .06, -2.6, 4.1, .12, 3.5, { tint: lin( 0x827e6d ), data: HARD( .5, 0, 0, .95 ) } );
		ctx.colliders.addBox( new Vector3( 9.3, S.floor - .12, -2.6 ), new Vector3( 2.1, .12, 1.85 ), 0, { walkable: true, solid: false, tag: 'oil-store-floor' } );
		parts.doors.push( door( ctx, { name: 'oilStore', hinge: new Vector3( 8.79, S.floor, -.58 ), ry: 0, swing: 1.65, width: 1.02, height: 2.08,
			leaf: L => {
				boardedLeaf( L, .51, 0, 1.02, 2.08, .62 );
				for ( const y of [ .25, 1.04, 1.83 ] ) L.box( 'stationTimber', .51, y, .035, .92, .12, .027, { grain: 0, tint: P.door, data: WOOD( .64, .03, 1 ) } );
				workingDoorHardware( L, 1.02 );
			} } ) );
		workshopBench(ctx,S.floor);
	} else ctx.colliders.addBox( new Vector3( 9.3, Y0 + 1.6, - 2.6 ), new Vector3( 2.5, 2.0, 2.2 ), 0, { tag: 'shed' } );
	village.buildings.push( { name: 'store', x: 9.3, z: - 2.6, floorY: S.floor, roofTop: S.top, stilts: false } );
	// paraffin barrels by the door
	for ( const [ x, z, ry ] of [ [ 7.6, 0.35, 0.3 ], [ 8.35, 0.5, 1.2 ], [ 7.95, 1.15, 2.6 ] ] ) {

		ctx.inst.add( 'barrel', x, Y0 - 0.02, z, ry, [ 0.55, 0.62, 0.6 ] );
		ctx.colliders.addCylinder( x, z, 0.32, Y0, Y0 + 0.9, { tag: 'barrel' } );

	}

}

// ------------------------------------------------------------------ the tower

// The tower inside (docs/PLAN.md §5.3): a doorway from the keepers' room at the foot, a cast-iron stair winding
// round the weight tube up the shaft to a landing under the lantern, a steep iron stair through a hatch into
// the lantern, and a door from the lantern onto the walkway. Angles are atan2( z, x ) about the tower.
const DOOR_HALF = 0.5 / 3.2; // the doorway: 1 m wide at the outer face
const GALLERY_PANE = 1; // the lantern pane the walkway door replaces (centred at 33.75°, east: Gallan Head)
export const TOWER = {
	floor: Y0 + 0.45, // the keepers' house floor, and the tower's
	rIn: 2.35, // the shaft's inside face
	newel: 0.2, // the weight tube the stair winds round
	doorAngle: Math.PI * 0.75, // the doorway from the keepers' room (south-west)
	doorTop: Y0 + 2.55,
	perTurn: 14, // treads per turn
	landing: Y0 + 15.6, // the head of the cast-iron stair
	deck: Y0 + 17.61, // the walkway, and the lantern floor
	galleryDoor: ( GALLERY_PANE + 0.5 ) / 16 * Math.PI * 2,
	gallery: { wallInner: 2.2, wallOuter: 2.6, ledgeOuter: 2.78, cleaningRail: 2.7, rail: 3.72, railTube: 0.032, floorOuter: 3.82 },
	hatch: { r: 0.9, run: 1.45, half: 0.36, steps: 10 }, // the iron stair: along the tangent at r, 1.45 m run
};
{

	const T = TOWER;
	T.start = T.doorAngle + Math.PI / 6; // the first tread, round from the doorway
	T.count = Math.round( ( T.landing - T.floor ) / ( 2.4 / T.perTurn ) );
	T.riser = ( T.landing - T.floor ) / T.count;
	T.pitch = T.riser * T.perTurn;
	T.dTread = Math.PI * 2 / T.perTurn;
	// the landing: the sector after the last tread; the iron stair leaves it along the tangent at hatch.r
	T.landingFrom = T.start + T.count * T.dTread;
	T.landingTo = T.landingFrom + 110 * Math.PI / 180;
	T.hatch.angle = T.landingFrom + 20 * Math.PI / 180;

}

// the tread top under ( x, z ) on the tower's stair, or the landing: the highest not above maxY
export function towerStairHeight( x, z, maxY ) {

	const T = TOWER, r = Math.hypot( x, z );
	if ( r < T.newel || r > T.rIn ) return - Infinity;
	const a = Math.atan2( z, x ), turn = Math.PI * 2;
	const u = ( ( a - T.start ) % turn + turn ) % turn;
	const i0 = Math.floor( u / T.dTread );
	let best = - Infinity;
	for ( let i = i0; i < T.count; i += T.perTurn ) {

		const top = T.floor + ( i + 1 ) * T.riser;
		if ( top <= maxY ) best = top;

	}

	const ul = ( ( a - T.landingFrom ) % turn + turn ) % turn;
	if ( ul <= T.landingTo - T.landingFrom && T.landing <= maxY ) best = Math.max( best, T.landing );
	return best;

}

// the iron stair's frame: s along the run from its foot, w across it (out from the tower's axis)
function hatchFrame( x, z ) {

	const h = TOWER.hatch, c = Math.cos( h.angle ), s = Math.sin( h.angle );
	return { s: - x * s + z * c, w: x * c + z * s - h.r };

}

export function inHatch( x, z ) {

	const f = hatchFrame( x, z ), h = TOWER.hatch;
	return f.s > - 0.15 && f.s < h.run && Math.abs( f.w ) < h.half + 0.06;

}

// an annular sector, solid: radii r0..r1, angles a0..a1, heights y0..y1 (uvs in metres)
function sectorSlab( B, key, r0, r1, a0, a1, y0, y1, o, segs = 3 ) {

	const p = [], n = [], uv = [], idx = [];
	const quad = ( a, b, c, d, nn, uvs ) => {

		const base = p.length / 3;
		p.push( ...a, ...b, ...c, ...d );
		for ( let k = 0; k < 4; k ++ ) n.push( ...( typeof nn === 'function' ? nn( k ) : nn ) );
		uv.push( ...uvs );
		idx.push( base, base + 1, base + 2, base, base + 2, base + 3 );

	};

	const at = ( r, a, y ) => [ Math.cos( a ) * r, y, Math.sin( a ) * r ];
	for ( let j = 0; j < segs; j ++ ) {

		const aa = a0 + ( a1 - a0 ) * j / segs, ab = a0 + ( a1 - a0 ) * ( j + 1 ) / segs;
		const ua = aa * r1, ub = ab * r1;
		// top and bottom (counter-clockwise seen from outside the solid)
		quad( at( r0, aa, y1 ), at( r0, ab, y1 ), at( r1, ab, y1 ), at( r1, aa, y1 ), [ 0, 1, 0 ], [ r0, ua, r0, ub, r1, ub, r1, ua ] );
		quad( at( r0, aa, y0 ), at( r1, aa, y0 ), at( r1, ab, y0 ), at( r0, ab, y0 ), [ 0, - 1, 0 ], [ r0, ua, r1, ua, r1, ub, r0, ub ] );
		// the outer and inner edges
		const no = ( a ) => [ Math.cos( a ), 0, Math.sin( a ) ];
		quad( at( r1, aa, y0 ), at( r1, aa, y1 ), at( r1, ab, y1 ), at( r1, ab, y0 ), ( k ) => no( k < 2 ? aa : ab ), [ ua, y0, ua, y1, ub, y1, ub, y0 ] );
		quad( at( r0, ab, y0 ), at( r0, ab, y1 ), at( r0, aa, y1 ), at( r0, aa, y0 ), ( k ) => no( k < 2 ? ab : aa ).map( ( v ) => - v ), [ ub, y0, ub, y1, ua, y1, ua, y0 ] );

	}

	// the two radial ends
	const ta = [ Math.sin( a0 ), 0, - Math.cos( a0 ) ], tb = [ - Math.sin( a1 ), 0, Math.cos( a1 ) ];
	quad( at( r0, a0, y0 ), at( r0, a0, y1 ), at( r1, a0, y1 ), at( r1, a0, y0 ), ta, [ r0, y0, r0, y1, r1, y1, r1, y0 ] );
	quad( at( r1, a1, y0 ), at( r1, a1, y1 ), at( r0, a1, y1 ), at( r0, a1, y0 ), tb, [ r1, y0, r1, y1, r0, y1, r0, y0 ] );
	B.add( key, new Part( p, n, uv, idx ), I4, o.tint, o.data );

}

// the lantern floor inside the pedestal (r < 2.24), in strips across the iron stair's frame so the hatch
// has straight edges: top at y, underside 0.2 below, the hatch's sides
function lanternFloor( B, y, top, under ) {

	const H = TOWER.hatch, R = 2.24, c = Math.cos( H.angle ), s = Math.sin( H.angle );
	// frame: x = r̂ ( H.r + w ) + t̂ s, so a point is ( w + H.r ) along r̂ and s along t̂
	const P = ( S, W, yy ) => [ c * W - s * S, yy, s * W + c * S ];
	const w0 = H.r - H.half - 0.06, w1 = H.r + H.half + 0.06, s0 = - 0.15, s1 = H.run;
	const bands = [];
	for ( let w = w0; w > - R; w -= 0.14 ) bands.unshift( [ Math.max( w - 0.14, - R ), w ] );
	for ( let k = 0; k < 6; k ++ ) bands.push( [ w0 + k * ( w1 - w0 ) / 6, w0 + ( k + 1 ) * ( w1 - w0 ) / 6 ] );
	for ( let w = w1; w < R; w += 0.14 ) bands.push( [ w, Math.min( w + 0.14, R ) ] );
	const ext = ( W ) => Math.sqrt( Math.max( R * R - W * W, 0 ) );
	const quad = ( Sa0, Sa1, Sb0, Sb1, W0, W1 ) => {

		// a strip from S..S at W0 to S..S at W1: top face up, underside down
		const t = [ P( Sa0, W0, y ), P( Sb0, W1, y ), P( Sb1, W1, y ), P( Sa1, W0, y ) ];
		poly( B, 'stationFloor', t, ( q ) => [ q[ 0 ], q[ 2 ] ], { ...top, face: [ 0, 1, 0 ] } );
		const b = [ P( Sa0, W0, y - 0.2 ), P( Sa1, W0, y - 0.2 ), P( Sb1, W1, y - 0.2 ), P( Sb0, W1, y - 0.2 ) ];
		poly( B, 'stationMasonry', b, ( q ) => [ q[ 0 ], q[ 2 ] ], { ...under, face: [ 0, - 1, 0 ] } );

	};

	for ( const [ W0, W1 ] of bands ) {

		const e0 = ext( W0 ), e1 = ext( W1 );
		if ( e0 < 1e-3 && e1 < 1e-3 ) continue;
		if ( W0 >= w0 - 1e-6 && W1 <= w1 + 1e-6 ) {

			quad( - e0, s0, - e1, s0, W0, W1 );
			quad( s1, e0, s1, e1, W0, W1 );

		} else quad( - e0, e0, - e1, e1, W0, W1 );

	}

	// the hatch's sides (facing into the opening)
	const mid = P( ( s0 + s1 ) / 2, H.r, y );
	const side = ( a, b ) => poly( B, 'stationTimber', [ a, b, [ b[ 0 ], y - 0.2, b[ 2 ] ], [ a[ 0 ], y - 0.2, a[ 2 ] ] ], ( q ) => [ q[ 0 ] + q[ 2 ], q[ 1 ] ], { ...top, face: [ mid[ 0 ] - ( a[ 0 ] + b[ 0 ] ) / 2, 0, mid[ 2 ] - ( a[ 2 ] + b[ 2 ] ) / 2 ] } );
	side( P( s1, w0, y ), P( s0, w0, y ) );
	side( P( s0, w1, y ), P( s1, w1, y ) );
	side( P( s0, w0, y ), P( s0, w1, y ) );
	side( P( s1, w1, y ), P( s1, w0, y ) );

}

// a door that swings about a vertical hinge: the leaf is built by leaf( B ) in a frame with the hinge at
// the origin, the leaf along +x, its outside toward -z; open( 0..1 ) turns it by up to `swing` (radians, +:
// the free end toward -z). While shut, `block` (a solid collider box) fills the opening.
function door( ctx, { name, hinge, ry, swing, width, height, leaf, prompt, leafCollision = false } ) {

	const B = new Builder();
	leaf( B );
	const c = Math.cos( ry ), s = Math.sin( ry ), mid = width / 2;
	const center = new Vector3( hinge.x + c * mid, hinge.y + height / 2, hinge.z - s * mid );
	const block = ctx.colliders.addBox( center, new Vector3( mid, height / 2, leafCollision ? .04 : .12 ), ry, { tag: 'door-' + name } );
	return { name, B, hinge, ry, swing, width, height, block, center, prompt, leafCollision, open: 0, target: 0 };

}

// the walkway door: an iron leaf with a glazed upper half, hinged at the jamb ah (atan2 angle)
function lanternDoor( ctx, hinge, angle, width, height, rand ) {

	return door( ctx, {
		// Align the shut leaf with the chord across the opening. The outside hinge
		// lets it fold back along the drum's tangent: any less and the free end
		// stands out into the balcony lane, at the signal lamp.
		name: 'gallery', hinge, ry: Math.atan2( - Math.cos( angle ), - Math.sin( angle ) ), swing: Math.PI + angle - Math.atan2( hinge.z, hinge.x ), width, height, leafCollision: true,
		leaf: ( B ) => {

			const iron = { tint: lin( 0x4a5750 ), data: HARD( 0.61, -1, 0, .54 ) };
			const panel = { tint: lin( 0x536057 ), data: HARD( .67, -1, 0, .61 ) };
			B.box( 'hard', width / 2, height * 0.3, 0, width, height * 0.6, 0.04, panel );
			// Raised cast frame around an inset lower panel, with shallow bevels
			// rather than a featureless slab. Relief stays within the old leaf's
			// hardware depth and uses the adjacent drum's maintained enamel finish.
			doorPanelBorder( B, 'hard', width / 2, height * .3, 0, width, height * .6,
				[ [ 0, .02 ], [ .008, .033 ], [ .07, .033 ], [ .083, .023 ], [ .099, .021 ] ], iron );
			doorPanelBorder( B, 'hard', width / 2, height * .3, 0, width - .21, height * .6 - .21,
				[ [ 0, .021 ], [ .006, .026 ], [ .018, .026 ], [ .025, .021 ] ], panel );
			for ( const x of [ 0.03, width - 0.03 ] ) B.box( 'hard', x, height * 0.8, 0, 0.06, height * 0.4, 0.05, iron );
			B.box( 'hard', width / 2, height - 0.03, 0, width, 0.06, 0.05, iron );
			doorPanelBorder( B, 'hard', width / 2, height * .8, 0, width - .025, height * .4 - .025,
				[ [ 0, .025 ], [ .007, .034 ], [ .022, .034 ], [ .039, .018 ] ], iron );
			B.part( 'glass', quad01Part( width - 0.1, height * 0.38 ), width / 2, height * 0.8, - 0.01, { tint: [ 0.2, 0.22, 0.2 ], data: [ rand.next() * 0.3, 0, 0, 0 ] } );
			workingDoorHardware( B, width, height, height * .5 );
			for ( const side of [ -1, 1 ] ) {
				B.box( 'hard', width / 2, height * .6, side * .031, width - .09, .055, .018, iron );
				B.box( 'hard', width / 2, .082, side * .026, width - .13, .032, .014, iron );
				for ( const x of [ .075, width - .075 ] ) for ( const y of [ .09, height * .56, height - .08 ] ) bolt( B, [ x, y, side * .022 ], [ 0, 0, side ], iron, .006 );
			}

		},
	} );

}

// the lens's cast-iron pedestal with the rotation machine in it (the crank is a moving part), the lens
// table, the burner; the lens itself (brass frame and glass drum, centred on the focal plane gm) turns
function lensPedestal( ctx, parts, deck, gm ) {

	const { B } = ctx;
	const iron = { tint: lin( 0x2c3a33 ), data: IRON( 0.71, 0.15 ) };
	const brass = { tint: lin( 0xb08a3e ), data: HARD( 0.73, 0, 0.9, 0.35 ) };
	B.cyl( 'hard', 0, deck, 0, 0.55, 0.6, 0.15, { segs: 24, ...iron } );
	for ( let i = 0; i < 8; i ++ ) {
		const a = i / 8 * Math.PI * 2;
		bolt( B, [ Math.cos( a ) * .49, deck + .151, Math.sin( a ) * .49 ], [ 0, 1, 0 ], iron, .021 );
	}
	B.cyl( 'hard', 0, deck + 0.15, 0, 0.36, 0.42, 1.55, { segs: 24, ...iron } );
	// On the side you arrive at, between the balcony door and the telescope. Facing the
	// stair head itself puts the hatch's guard rail across the crank; the far side hides
	// it behind the column and crowds the stool and drawings.
	const ca = TOWER.crankAngle = TOWER.hatch.angle + 132 * Math.PI / 180;
	// where to stand, or put a camera, by the wall: past the telescope lying on the sill
	TOWER.crankView = ca + .45;
	B.pushAt( Math.cos( ca ) * .12, .12, Math.sin( ca ) * .12, Math.PI / 2 - ca );
	B.box( 'hard', 0, deck + 0.95, 0.45, 0.62, 0.7, 0.3, iron );
	B.box( 'hard', 0, deck + 0.95, 0.61, 0.5, 0.58, 0.02, brass );
	// Recessed service-door seam, hinge knuckles and fasteners around the winding square.
	for ( const x of [ -.265, .265 ] ) B.box( 'hard', x, deck + .95, .615, .014, .61, .012, iron );
	for ( const y of [ deck + .65, deck + 1.25 ] ) B.box( 'hard', 0, y, .615, .54, .014, .012, iron );
	for ( const x of [ -.22, .22 ] ) for ( const y of [ deck + .70, deck + 1.20 ] ) bolt( B, [ x, y, .624 ], [ 0, 0, 1 ], brass );
	for ( const y of [ deck + .79, deck + 1.10 ] ) B.cyl( 'hard', -.275, y, .622, .018, .018, .10, { segs: 8, ...iron } );
	B.cyl( 'hard', 0, deck + 1.0, .626, .085, .085, .012, { rx: Math.PI / 2, segs: 20, ...iron } );
	B.cyl( 'hard', 0, deck + 1.0, 0.62, 0.05, 0.05, 0.08, { rx: Math.PI / 2, segs: 10, ...brass } );
	B.pop();
	TOWER.crank = new Vector3( Math.cos( ca ) * .82, deck + 1.12, Math.sin( ca ) * .82 );
	const crank = new Builder();
	keeperCraft(crank,'crank');
	parts.crank = { B: crank, position: TOWER.crank.clone(), ry: Math.PI / 2 - ca };
	B.cyl( 'hard', 0, deck + 1.7, 0, 0.62, 0.58, 0.12, { segs: 24, ...brass } );
	// the burner: a brass column with the concentric wicks at the focus
	B.cyl( 'hard', 0, deck + 1.82, 0, 0.09, 0.12, gm - deck - 1.92, { segs: 12, ...brass } );
	// The fixed burner sits inside the revolving glass. Oil feed, adjustment
	// wheel and nested wick cups make its job legible even with the flame out.
	B.rod( 'hard', [ .23, deck + 1.80, .05 ], [ .23, gm - .25, .05 ], .013, .013, { segs: 10, ...brass } );
	B.rod( 'hard', [ .23, gm - .25, .05 ], [ .08, gm - .18, .05 ], .013, .013, { segs: 10, ...brass } );
	B.torus( 'hard', .23, gm - .28, .09, .045, .008, { rx: Math.PI / 2, radial: 6, tubular: 20, ...brass } );
	B.lathe( 'hard', 0, gm - .14, 0, [ [ .105, 0 ], [ .16, .018 ], [ .16, .035 ], [ .12, .048 ], [ .12, .073 ] ], { segs: 32, ...brass } );
	if ( ! ctx.morningStudy ) for ( const r of [ .046, .079, .113 ] ) B.torus( 'hard', 0, gm - .063, 0, r, .006, { radial: 6, tubular: 32, tint: lin( 0x302a20 ), data: HARD( .77, 0, 0, .85 ) } );
	const flame = new Builder();
	flame.lathe( 'flame', 0, gm - .056, 0, [ [ .085, 0 ], [ .11, .045 ], [ .078, .11 ], [ .032, .19 ], [ .001, .24 ] ], { segs: 24 } );
	parts.flame = flame;

	// Original 1899 hyper-radial optic (museum SLM.1997.9316). The museum photograph
	// guides the broad bivalve silhouette and paired bullseyes. Frame/clearances are reconstructed.
	const L = new Builder(), G = new Builder(), rL = 1.33;
	const profile = [ [ 0.60, -1.30 ], [ 0.92, -1.08 ], [ 1.18, -0.72 ],
		[ rL, -0.28 ], [ rL, 0.28 ], [ 1.18, 0.72 ], [ 0.92, 1.08 ], [ 0.60, 1.30 ] ];
	const radiusAt = ( y ) => {
		for ( let i = 1; i < profile.length; i ++ ) if ( y <= profile[ i ][ 1 ] ) {
			const [ r0, y0 ] = profile[ i - 1 ], [ r1, y1 ] = profile[ i ];
			return lerp( r0, r1, ( y - y0 ) / ( y1 - y0 ) );
		}
		return 0.60;
	};
	// Individual refracting faces catch light as real glass rather than painted
	// stripes. Ring pitch/depth are visual reconstruction, not recovered optics.
	const prisms = [];
	for ( let y = -1.30; y < 1.299; y += .045 ) {
		const end = Math.min( y + .045, 1.30 );
		// Separate sloping and return faces at every ring, avoiding collapsed
		// duplicate endpoints in the prism profile.
		prisms.push( [ radiusAt( y ), y ], [ radiusAt( end ) + .014, end ], [ radiusAt( end ), end ] );
	}
	if ( ctx.morningStudy ) parts.servicePanel = serviceGlass( G, prisms, ca );
	else G.lathe( 'lens', 0, 0, 0, prisms, { segs: 96 } );
	for ( const y of [ -1.31, -.72, .72, 1.31 ] ) L.torus( 'hard', 0, y, 0, radiusAt( clamp( y, -1.3, 1.3 ) ) + 0.018, 0.016, { radial: 7, tubular: 96, ...brass } );
	for ( let i = 0; i < 12; i ++ ) {
		const a = ( i + 0.5 ) / 12 * Math.PI * 2;
		const rib = profile.map( ( [ r, y ] ) => new Vector3( Math.cos( a ) * ( r + 0.018 ), y, Math.sin( a ) * ( r + 0.018 ) ) );
		L.tube( 'hard', rib, 0.014, { radial: 5, ...brass } );
		for ( const y of [ -1.28, -.72, .72, 1.28 ] ) {
			const rr = radiusAt( y ) + .023, n = [ Math.cos( a ), 0, Math.sin( a ) ];
			bolt( L, [ n[ 0 ] * rr, y, n[ 2 ] * rr ], n, brass, .009 );
		}
	}
	// Curved concentric prism edges, clipped at the seam between each paired bullseye.
	for ( const c of [ 0, 25 * Math.PI / 180, Math.PI, Math.PI + 25 * Math.PI / 180 ] ) {
		const second = Math.sin( c * 2 ) > 0.1;
		for ( let r = 0.07; r < 1.29; r += 0.065 ) {
			let arc = [];
			const flush = () => { if ( arc.length > 1 ) G.tube( 'lens', arc, 0.005, { radial: 3 } ); arc = []; };
			for ( let k = 0; k <= 96; k ++ ) {
				const t = k / 96 * Math.PI * 2, da = Math.cos( t ) * r / rL, y = Math.sin( t ) * r;
				if ( second ? da < -12.5 * Math.PI / 180 : da > 12.5 * Math.PI / 180 ) { flush(); continue; }
				const rr = radiusAt( y ) + 0.006;
				if ( parts.servicePanel && Math.abs( y ) < .72 && Math.abs( Math.atan2( Math.sin( c + da - parts.servicePanel.angle ), Math.cos( c + da - parts.servicePanel.angle ) ) ) < Math.PI / 12 ) { flush(); continue; }
				arc.push( new Vector3( Math.cos( c + da ) * rr, y, Math.sin( c + da ) * rr ) );
			}
			flush();
		}
	}
	for(let i=0;i<6;i++){const a=i*Math.PI/3;keeperCraft(B,'opticRoller',Math.cos(a)*.58,gm-1.51,Math.sin(a)*.58,{ry:-a});}
	for(let i=0;i<12;i++){const a=(i+.5)*Math.PI/6,r=radiusAt(-.72)+.023;keeperCraft(L,'opticClamp',Math.cos(a)*r,-.72,Math.sin(a)*r,{ry:Math.PI/2-a});}
	L.cyl( 'hard', 0, -1.40, 0, 0.68, 0.68, 0.10, { segs: 48, ...brass } );
	parts.lens = { B: L, glass: G, position: new Vector3( 0, gm, 0 ), radius: rL };

}

// the lantern's fittings for the watch: a brass telescope on the sill (a moving part: taken up), a stool, and
// on the walkway, a Begbie signalling lamp on its tripod facing Gallan Head (east by north)
function lanternFittings( ctx, parts, deck, top ) {

	const { B } = ctx;
	const brass = { tint: lin( 0xb08a3e ), data: HARD( 0.31, 0, 0.9, 0.3 ) };
	const iron = { tint: P.black, data: IRON( 0.37, 0.3 ) };
	const wood = { tint: lin( 0x6b5036 ), data: WOOD( 0.41, 0.4 ) };
	const ga = TOWER.galleryDoor;
	// the telescope, lying on the sill to the right of the door
	// Keep the scope inside the glazing so the glass does not veil it indoors.
	const ta = ga + 0.42, tr = 1.88;
	const T = instrumentBuilder( 'telescope' );
	parts.telescope = { B: T, position: new Vector3( Math.cos( ta ) * tr, top + 0.28, Math.sin( ta ) * tr ), ry: Math.atan2( - Math.cos( ta ), - Math.sin( ta ) ) }; // along the sill
	TOWER.telescope = parts.telescope.position.clone();
	// A narrow timber rest bridges the inner edge of the existing sill.
	B.pushAt( parts.telescope.position.x, parts.telescope.position.y, parts.telescope.position.z, parts.telescope.ry );
	B.box( 'wood', 0, -.059, -.04, .88, .038, .2, { grain: 0, ...wood } );
	B.pop();
	// the stool, by the lens
	const sa = ga + Math.PI * 0.75, sr = 1.45;
	B.pushAt( Math.cos( sa ) * sr, deck, Math.sin( sa ) * sr, 0.3 );
	B.cyl( 'wood', 0, 0.44, 0, 0.17, 0.17, 0.05, { segs: 12, ...wood } );
	for ( let i = 0; i < 3; i ++ ) {

		const a = i / 3 * Math.PI * 2;
		B.rod( 'wood', [ Math.cos( a ) * 0.13, 0, Math.sin( a ) * 0.13 ], [ Math.cos( a ) * 0.09, 0.44, Math.sin( a ) * 0.09 ], 0.018, 0.016, { segs: 5, ...wood } );

	}

	B.pop();
	TOWER.stool = new Vector3( Math.cos( sa ) * sr, deck + 0.5, Math.sin( sa ) * sr );
	// the signal lamp: a Begbie-pattern oil signalling lamp (the Army's "Lamp, Signalling, B", in service
	// c.1885-1915) on its wooden tripod. Black sheet-iron box, brass-bezelled lens, copper chimney, the shutter
	// worked by the brass plunger on top. Modelled in tools/props/signal-lamp.blend, references in
	// reference/signal-lamp/. The tripod stands back from the railing so its forward legs clear the stanchions,
	// and the lamp sits low enough that the chimney stays under a standing keeper's eye line.
	const la = 0.166, lr = 3.45;
	B.pushAt( Math.cos( la ) * lr, deck, Math.sin( la ) * lr, Math.PI / 2 - la );
	for ( const k in SIGNAL_LAMP.static ) {

		const g = SIGNAL_LAMP.static[ k ], f = SIGNAL_FINISH[ k ];
		if ( f ) B.add( f[ 0 ], new Part( g.p, g.n, g.uv, g.idx ), I4, f[ 1 ], f[ 2 ] );

	}

	// the moving parts (door, shutter vanes and key, chimney, wick, glass chimney, flame, lens): built apart,
	// assembled by assembleStation, worked by src/story/SignalLampStudy.js
	parts.signalLamp = { position: B.toWorld( 0, 0, 0 ), ry: Math.PI / 2 - la, parts: {} };
	for ( const [ name, part ] of Object.entries( SIGNAL_LAMP.parts ) ) {

		const P0 = new Builder(), raw = {};
		for ( const k in part.mesh ) {

			const g = part.mesh[ k ], f = SIGNAL_FINISH[ k ];
			if ( f ) P0.add( f[ 0 ], new Part( g.p, g.n, g.uv, g.idx ), I4, f[ 1 ], f[ 2 ] );
			else raw[ k ] = g;

		}

		parts.signalLamp.parts[ name ] = { pivot: new Vector3( ...part.pivot ), B: P0, raw };

	}

	TOWER.signalLamp = { position: parts.signalLamp.position.clone(), ry: parts.signalLamp.ry };
	B.pop();
	TOWER.signal = new Vector3( Math.cos( la ) * ( lr + 0.17 ), deck + 1.09, Math.sin( la ) * ( lr + 0.17 ) );
	const standR = TOWER.gallery.ledgeOuter + 0.35;
	TOWER.signalStand = new Vector3( Math.cos( la ) * standR, deck, Math.sin( la ) * standR );

}

function tower( ctx, parts ) {

	const { B, rand, lights, colliders } = ctx;
	const T = TOWER;
	const white = { tint: P.white, data: PLASTER( 0.13 ) }, ochre = { tint: P.ochre, data: PLASTER( 0.19 ) };
	const iron = { tint: lin( 0x343c38 ), data: HARD( 0.23, -1, 0, .57 ) };
	const r = ( y ) => lerp( 3.2, 2.95, clamp( ( y - Y0 - 0.9 ) / 15.7, 0, 1 ) );
	const dA = T.doorAngle, dw = DOOR_HALF, past = [ dA + dw, dA - dw + Math.PI * 2 ];

	// stage 1: the ochre base and the white shaft, cut for the doorway from the keepers' room
	revolve( B, 'stationMasonry', [ [ 3.45, Y0 - 0.5 ], [ 3.45, Y0 + 0.72 ], [ 3.3, Y0 + 0.92 ], [ 3.2, Y0 + 0.92 ] ], { ...ochre, arc: past } );
	revolve( B, 'stationMasonry', [ [ 3.2, Y0 + 0.9 ], [ r( T.doorTop ), T.doorTop ] ], { ...white, arc: past } );
	revolve( B, 'stationMasonry', [ [ r( T.doorTop ), T.doorTop ], [ 2.95, Y0 + 16.6 ] ], white );
	// the inside: limewashed, the doorway cut through; a flagged floor; the reveals and the lintel
	const inside = { tint: P.white, data: PLASTER( 0.17, 0.2 ) };
	revolve( B, 'stationMasonry', [ [ T.rIn, T.deck - 0.2 ], [ T.rIn, T.doorTop ] ], inside );
	revolve( B, 'stationMasonry', [ [ T.rIn, T.doorTop ], [ T.rIn, T.floor ] ], { ...inside, arc: past } );
	revolve( B, 'stationFlags', [ [ T.rIn + 0.1, T.floor ], [ 0.001, T.floor ] ], { segs: 32, tint: P.flags, data: RUBBLE( 0.47 ) } );
	revolve( B, 'stationMasonry', [ [ T.rIn, T.doorTop ], [ 3.24, T.doorTop ] ], { ...inside, arc: [ dA - dw, dA + dw ] } );
	for ( const s of [ - 1, 1 ] ) {

		// each side faces into the opening
		const a = dA + s * dw, c = Math.cos( a ), sn = Math.sin( a );
		const q = [ [ T.rIn * c, T.floor, T.rIn * sn ], [ 3.46 * c, T.floor, 3.46 * sn ], [ 3.46 * c, T.doorTop, 3.46 * sn ], [ T.rIn * c, T.doorTop, T.rIn * sn ] ];
		poly( B, 'stationMasonry', q, ( p ) => [ Math.hypot( p[ 0 ], p[ 2 ] ), p[ 1 ] - Y0 ], { ...inside, face: [ s * sn, 0, - s * c ] } );

	}

	// HES LB48143: cast-iron stair with timber handrail. Exact tread pattern is reconstructed.
	const tread = { tint: lin( 0x424946 ), data: IRON( 0.51, 0.04 ) };
	for ( let i = 0; i < T.count; i ++ ) {

		const a = T.start + i * T.dTread, top = T.floor + ( i + 1 ) * T.riser;
		sectorSlab( B, 'hard', T.newel, T.rIn + 0.05, a - 0.012, a + T.dTread + 0.012, top - 0.045, top, tread );
		// A small rounded cast nosing catches the carried lamp without adding a
		// bright painted stripe or changing the tread's collision height.
		B.rod( 'hard', [ Math.cos( a - .012 ) * .26, top - .004, Math.sin( a - .012 ) * .26 ], [ Math.cos( a - .012 ) * ( T.rIn + .035 ), top - .004, Math.sin( a - .012 ) * ( T.rIn + .035 ) ], .004, .004, { segs: 6, ...tread } );
		// Cast rib beneath each tread, with a slim outer baluster.
		B.beam( 'hard', [ Math.cos( a ) * 0.25, top - 0.09, Math.sin( a ) * 0.25 ], [ Math.cos( a ) * 2.18, top - 0.09, Math.sin( a ) * 2.18 ], 0.035, 0.13, tread );
		sectorSlab( B, 'hard', T.newel - .006, T.newel + .055, a - .035, a + .16, top - .14, top - .045, iron );
		B.pushAt( 0, 0, 0, Math.PI / 2 - a );
		B.box( 'hard', 0, top - .11, 2.30, .14, .20, .05, iron );
		for ( const x of [ -.043, .043 ] ) bolt( B, [ x, top - .10, 2.268 ], [ 0, 0, -1 ], tread, .009 );
		B.pop();
		if ( i % 2 === 0 ) {
			const x = Math.cos( a ) * 2.17, z = Math.sin( a ) * 2.17;
			railShoe( B, x, top, z, tread );
			B.rod( 'hard', [ x, top + .045, z ], [ x, top + .93, z ], .014, .014, { segs: 8, ...tread } );
			B.box( 'hard', x, top + .923, z, .064, .016, .036, { ry: -a, ...tread } );
		}

	}

	if ( ctx.keeperStudy ) {
		// Authored observation slot below the inner end of the lantern hatch.
		// The first-watch weight lesson is viewed from the deck, behind its rail.
		const a0 = T.hatch.angle - .22, a1 = T.hatch.angle + .14;
		sectorSlab( B, 'hard', T.newel, T.rIn + .05, T.landingFrom, a0, T.landing - .06, T.landing, tread, 3 );
		sectorSlab( B, 'hard', T.newel, T.rIn + .05, a1, T.landingTo, T.landing - .06, T.landing, tread, 6 );
		sectorSlab( B, 'hard', 1.5, T.rIn + .05, a0, a1, T.landing - .06, T.landing, tread, 2 );
	} else sectorSlab( B, 'hard', T.newel, T.rIn + 0.05, T.landingFrom, T.landingTo, T.landing - 0.06, T.landing, tread, 8 );
	if ( ctx.keeperStudy ) {
		// An exposed teaching section, only in the keeper study. Retain the solid
		// newel collider and stair connections; this is not an original Flannan opening.
		// Keep the raised teaching weight below the landing slab, where it can
		// actually be seen from the upper treads rather than through that floor.
		parts.weightWay = { bottom: T.floor + .65, top: T.landing - .75, anchor: T.deck - .25, angle: T.hatch.angle };
		// The closed tube remains available for legacy watches and scene previews.
		// The first-watch lesson exposes it only while that routine is enabled.
		parts.weightCover = new Builder();
		parts.weightCover.cyl( 'hard', 0, T.floor, 0, T.newel + .002, T.newel + .002, T.deck - T.floor, { segs: 16, ...iron } );
		sectorSlab( B, 'hard', T.newel - .025, T.newel, T.hatch.angle + Math.PI / 3, T.hatch.angle + 5 * Math.PI / 3, T.floor, T.deck - .2, iron, 16 );
		for ( const a of [ T.hatch.angle - Math.PI / 3, T.hatch.angle + Math.PI / 3 ] ) {
			B.rod( 'hard', [ Math.cos( a ) * T.newel, T.floor, Math.sin( a ) * T.newel ], [ Math.cos( a ) * T.newel, T.deck - .2, Math.sin( a ) * T.newel ], .012, .012, { segs: 6, ...iron } );
		}
		for ( const y of [ T.floor + .25, T.deck - .35 ] ) B.torus( 'hard', 0, y, 0, T.newel, .014, { radial: 6, tubular: 24, ...iron } );
	} else B.cyl( 'hard', 0, T.floor, 0, T.newel, T.newel, T.deck - T.floor, { segs: 16, ...iron } );
	// Timber handrail, sampled at each tread to keep the curve smooth
	const rail = [];
	for ( let sample = 0; sample <= T.count * 4; sample ++ ) {
		const i = sample / 4;

		const a = T.start + i * T.dTread, y = T.floor + Math.min( i + 1, T.count ) * T.riser + 0.95;
		rail.push( new Vector3( Math.cos( a ) * 2.17, y, Math.sin( a ) * 2.17 ) );

	}

	for ( let i = 1; i <= 10; i ++ ) {
		const a = lerp( T.landingFrom, T.landingTo, i / 10 );
		rail.push( new Vector3( Math.cos( a ) * 2.17, T.landing + .95, Math.sin( a ) * 2.17 ) );
		if ( i % 2 === 0 ) {
			const x = Math.cos( a ) * 2.17, z = Math.sin( a ) * 2.17;
			railShoe( B, x, T.landing, z, tread );
			B.rod( 'hard', [ x, T.landing + .04, z ], [ x, T.landing + .94, z ], .014, .014, { segs: 8, ...tread } );
		}
	}
	B.tube( 'stationTimber', rail, 0.035, { radial: 10, tint: lin( 0x795b3c ), data: WOOD( 0.56, 0.1 ) } );
	colliders.addRing( 0, 0, T.rIn, 3.45, Y0 - 0.5, T.deck - 0.05, { gaps: [ [ dA - dw, dA + dw ] ], tag: 'tower' } );
	colliders.addCylinder( 0, 0, T.newel, T.floor, T.deck, { tag: 'newel' } );
	colliders.addSurface( ( x, z, maxY ) => Math.hypot( x, z ) < T.rIn + 0.05 && T.floor <= maxY ? T.floor : - Infinity, { inside: ( x, z ) => x * x + z * z < 6, kind: 'rock', tag: 'towerFloor' } );
	colliders.addSurface( towerStairHeight, { inside: ( x, z ) => x * x + z * z < T.rIn * T.rIn, kind: 'rock', tag: 'stair' } );

	// the iron stair from the landing up through the hatch: open treads between two plate stringers
	const H = T.hatch, hc = Math.cos( H.angle ), hs = Math.sin( H.angle );
	const hp = ( s, w, y ) => [ hc * ( H.r + w ) - hs * s, y, hs * ( H.r + w ) + hc * s ];
	const rise = ( T.deck - T.landing ) / H.steps, run = H.run / ( H.steps - 1 );
	const hry = Math.atan2( - hc, - hs ); // a box's x along the run
	for ( let j = 1; j < H.steps; j ++ ) {

		const y = T.landing + j * rise, c = hp( ( j - 0.5 ) * run, 0, 0 );
		for ( const w of [ -H.half + .052, H.half - .052 ] ) bolt( B, hp( ( j - .5 ) * run, w, y + .001 ), [ 0, 1, 0 ], tread, .008 );
		B.box( 'hard', c[ 0 ], y - 0.02, c[ 2 ], run + 0.04, 0.04, H.half * 2, { ry: hry, ...iron } );
		colliders.addBox( new Vector3( c[ 0 ], y - 0.1, c[ 2 ] ), new Vector3( run / 2 + 0.02, 0.1, H.half ), hry, { walkable: true, solid: false, tag: 'hatchStair' } );

	}

	for ( const w of [ - H.half - 0.02, H.half + 0.02 ] ) {

		B.beam( 'hard', hp( - 0.1, w, T.landing - 0.05 ), hp( H.run + 0.05, w, T.deck - 0.05 ), 0.025, 0.24, iron );
		B.rod( 'hard', hp( 0.05, w, T.landing + 0.95 ), hp( H.run, w, T.deck + 0.9 ), 0.018, 0.018, { segs: 5, ...iron } );
		B.rod( 'hard', hp( 0.05, w, T.landing ), hp( 0.05, w, T.landing + 0.95 ), 0.018, 0.018, { segs: 5, ...iron } );
		for ( const [ s, y ] of [ [ .05, T.landing ], [ H.run, T.deck ] ] ) {
			const p = hp( s, w, y ); railShoe( B, p[ 0 ], p[ 1 ], p[ 2 ], iron );
		}
		B.rod( 'hard', hp( H.run, w, T.deck + .9 ), hp( H.run, Math.sign( w ) * ( H.half + .08 ), T.deck + 1 ), .018, .018, { segs: 8, ...iron } );
		const normal = [ Math.sign( w ) * hc, 0, Math.sign( w ) * hs ];
		for ( const [ s, y ] of [ [ .05, T.landing + .02 ], [ H.run - .05, T.deck - .16 ] ] ) bolt( B, hp( s, w, y ), normal, tread, .011 );

	}

	// a guard rail round the hatch, open at the stair's head
	const top1 = T.deck + 1.0, hq = H.half + 0.08;
	const guard = [ [ H.run, - hq ], [ - 0.2, - hq ], [ - 0.2, hq ], [ H.run, hq ] ];
	for ( let k = 0; k < guard.length; k ++ ) {

		const [ s0, w0 ] = guard[ k ];
		const foot = hp( s0, w0, T.deck ); railShoe( B, foot[ 0 ], foot[ 1 ], foot[ 2 ], iron );
		B.rod( 'hard', hp( s0, w0, T.deck ), hp( s0, w0, top1 ), 0.02, 0.02, { segs: 5, ...iron } );
		if ( k === 0 ) continue;
		const [ s1, w1 ] = guard[ k - 1 ];
		B.rod( 'hard', hp( s1, w1, top1 ), hp( s0, w0, top1 ), 0.02, 0.02, { segs: 5, ...iron } );
		B.rod( 'hard', hp( s1, w1, T.deck + 0.5 ), hp( s0, w0, T.deck + 0.5 ), 0.014, 0.014, { segs: 4, ...iron } );
		const m = hp( ( s0 + s1 ) / 2, ( w0 + w1 ) / 2, T.deck + 0.5 ), along = s0 === s1;
		colliders.addBox( new Vector3( m[ 0 ], m[ 1 ], m[ 2 ] ), new Vector3( along ? 0.03 : Math.abs( s1 - s0 ) / 2, 0.5, along ? Math.abs( w1 - w0 ) / 2 : 0.03 ), hry, { tag: 'hatchRail' } );

	}

	// Angle-iron edging and girder flanges stay outside the open hatch.
	for ( const w of [ -hq, hq ] ) {
		B.beam( 'hard', hp( -.2, w, T.deck - .018 ), hp( H.run + .02, w, T.deck - .018 ), .036, .045, iron );
		B.beam( 'hard', hp( -.85, w, T.deck - .27 ), hp( H.run + .2, w, T.deck - .27 ), .038, .18, iron );
		B.beam( 'hard', hp( -.85, w, T.deck - .18 ), hp( H.run + .2, w, T.deck - .18 ), .13, .022, iron );
		for ( const s of [ -.1, .5, 1.1 ] ) bolt( B, hp( s, w, T.deck + .007 ), [ 0, 1, 0 ], iron, .008 );
	}

	// stage 2: the corbelled walkway (a stone floor, iron railings)
	revolve( B, 'stationMasonry', [ [ 2.95, Y0 + 16.2 ], [ 3.02, Y0 + 16.35 ], [ 3.02, Y0 + 16.5 ], [ 3.28, Y0 + 16.65 ], [ 3.28, Y0 + 16.85 ], [ 3.58, Y0 + 17.05 ], [ 3.58, Y0 + 17.22 ], [ 3.86, Y0 + 17.32 ], [ 3.86, Y0 + 17.58 ], [ 3.82, Y0 + 17.6 ] ], white );
	revolve( B, 'stationFlags', [ [ 3.82, T.deck ], [ 2.2, T.deck ] ], { segs: 96, tint: lin( 0x878b83 ), data: [ .29, 5, 0, 1 ] } );
	revolve( B, 'stationMasonry', [ [ 2.2, T.deck - 0.2 ], [ T.rIn + 0.6, T.deck - 0.2 ] ], { segs: 48, tint: P.white, data: PLASTER( 0.31, 0.2 ) } );
	// HES LB48143 describes a boarded timber deck supported on iron girders.
	// Board width, species and finish are reconstruction; retain the open hatch.
	lanternFloor( B, T.deck, { tint: lin( 0x907657 ), data: WOOD( 0.37, 0.08 ) }, { tint: P.white, data: PLASTER( 0.33, 0.2 ) } );
	const G = T.gallery, railR = G.rail, deck = T.deck;
	// Separate the study cutaway from the static station; collision remains intact.
	const balconyRail = new Builder();
	balconyRail.frame = B.frame.clone();
	parts.balconyRail = balconyRail;
	for ( let i = 0; i < 40; i ++ ) {

		const a = ( i + 0.5 ) / 40 * Math.PI * 2;
		balconyRail.rod( 'hard', [ Math.cos( a ) * railR, deck, Math.sin( a ) * railR ], [ Math.cos( a ) * railR, deck + 1.06, Math.sin( a ) * railR ], 0.022, 0.018, { segs: 10, tint: lin( 0x3c4441 ), data: HARD( .23, -1, 0, .57 ) } );

	}

	const railPaint = { tint: lin( 0x3c4441 ), data: HARD( .23, -1, 0, .57 ) };
	balconyRail.torus( 'hard', 0, deck + 1.06, 0, railR, G.railTube, { radial: 10, tubular: 192, ...railPaint } );
	balconyRail.torus( 'hard', 0, deck + 0.55, 0, railR, 0.018, { radial: 8, tubular: 192, ...railPaint } );
	balconyRail.torus( 'hard', 0, deck + 0.08, 0, railR, 0.014, { radial: 8, tubular: 192, ...railPaint } );
	balconyCraft( B, balconyRail, T );
	T.daySignals = buildDaySignals( B, T );

	// stage 3: the lantern's cast-iron pedestal and deck, with a light rail for cleaning the glazing; a
	// door through the pedestal and one pane's height onto the walkway (pane 11, north-west)
	const ga = T.galleryDoor, gw = 0.16, gPast = [ ga + gw, ga - gw + Math.PI * 2 ];
	const top = deck + 1.38;
	const drumPaint = { tint: lin( 0xc4c0b3 ), data: HARD( 0.29, -1, 0, 0.64 ) };
	portholeDrum( B, { bottom: deck, top, radius: G.wallOuter, doorAngle: ga, doorHalf: gw, paint: drumPaint, iron } );
	// Keep the cleaning ledge inside the walking lane, including room to turn
	// clear of the doorway. Its former overhang pinched a standing capsule.
	// It stops short of the arc where the open door parks against the drum, as do the
	// skirting and the lower cleaning rail; the upper rail passes over the leaf.
	const park = ga - gw - 0.36, railEnds = [ ga + gw + 0.05, park - 0.03 + Math.PI * 2 ];
	const arcOf = ( a0, a1 ) => ( { arc: a1 - a0, ry: - a0 } );
	sectorSlab( B, 'hard', G.wallInner, G.ledgeOuter, gPast[ 0 ], park + Math.PI * 2, top, top + 0.1, drumPaint, 60 );
	sectorSlab( B, 'hard', G.wallInner, G.wallOuter, park + Math.PI * 2, gPast[ 1 ], top, top + 0.1, drumPaint, 6 );
	B.torus( 'hard', 0, deck + 0.035, 0, 2.6, 0.035, { radial: 6, tubular: 64, ...arcOf( gPast[ 0 ], gPast[ 1 ] - 0.2 ), ...drumPaint } );
	const posts = [ ...railEnds ];
	for ( let i = 0; i < 24; i ++ ) {

		const a = ( i + 0.5 ) / 24 * Math.PI * 2;
		if ( a < park || a > ga + gw + 0.12 ) posts.push( a );

	}

	for ( const a of posts ) {

		B.rod( 'hard', [ Math.cos( a ) * G.cleaningRail, top + 0.1, Math.sin( a ) * G.cleaningRail ], [ Math.cos( a ) * G.cleaningRail, top + 0.95, Math.sin( a ) * G.cleaningRail ], 0.016, 0.014, { segs: 5, ...iron } );

	}

	B.torus( 'hard', 0, top + 0.95, 0, G.cleaningRail, 0.022, { radial: 5, tubular: 64, ...iron } );
	B.torus( 'hard', 0, top + 0.48, 0, G.cleaningRail, 0.012, { radial: 5, tubular: 64, ...arcOf( ...railEnds ), ...iron } );
	// the door's frame: jambs through the pedestal and the sill, a head; the leaf is a moving part
	const doorTop = deck + 1.95;
	const frameRadius = ( G.wallInner + G.wallOuter ) / 2;
	const frameDepth = G.wallOuter - G.wallInner;
	const hingeRadius = G.wallOuter + .035;
	const apertureWidth = 2 * hingeRadius * Math.sin( gw );
	const doorPaint = { tint: lin( 0x4a5750 ), data: HARD( .64, -1, 0, .54 ) };
	for ( const a of [ ga - gw, ga + gw ] ) {

		B.pushAt( 0, 0, 0, Math.PI / 2 - a );
		B.box( 'hard', 0, ( deck + doorTop ) / 2, frameRadius, 0.06, doorTop - deck, frameDepth, doorPaint );
		colliders.addBox( new Vector3( Math.cos( a ) * frameRadius, ( deck + doorTop ) / 2, Math.sin( a ) * frameRadius ),
			new Vector3( .041, ( doorTop - deck ) / 2, frameDepth / 2 + .012 ), Math.PI / 2 - a, { tag: 'galleryJamb' } );
		for ( const radius of [ G.wallInner - .006, G.wallOuter + .006 ] ) {
			B.box( 'hard', 0, ( deck + doorTop ) / 2, radius, .082, doorTop - deck, .012, doorPaint );
			for ( const y of [ deck + .15, deck + 1.08, doorTop - .13 ] ) bolt( B, [ 0, y, radius ], [ 0, 0, radius < frameRadius ? -1 : 1 ], doorPaint, .006 );
		}
		B.pop();

	}

	B.pushAt( 0, 0, 0, Math.PI / 2 - ga );
	B.box( 'hard', 0, doorTop + 0.03, frameRadius, apertureWidth + .06, 0.06, frameDepth + .04, doorPaint );
	B.box( 'hard', 0, doorTop + .065, frameRadius, apertureWidth + .14, .025, frameDepth + .06, doorPaint );
	B.box( 'hard', 0, deck + .014, frameRadius, apertureWidth, .028, frameDepth + .04, { tint: lin( 0x7e887e ), data: HARD( .69, -1, .15, .65 ) } );
	// The inner stop and outer drip edge make the frame meet the drum as a
	// fitted assembly. Their small relief leaves the walking aperture intact.
	for ( const [ radius, face ] of [ [ G.wallInner - .025, -1 ], [ G.wallOuter + .025, 1 ] ] ) {
		doorPanelBorder( B, 'hard', 0, deck + 1, radius, apertureWidth + .1, 2,
			[ [ 0, 0 ], [ .008, .012 ], [ .033, .012 ], [ .049, .003 ] ], doorPaint, [ face ] );
	}
	B.pop();
	const leafHinge = new Vector3( Math.cos( ga - gw ) * hingeRadius, deck, Math.sin( ga - gw ) * hingeRadius );
	parts.doors.push( lanternDoor( ctx, leafHinge, ga, apertureWidth - .02, doorTop - deck - .02, rand ) );

	// the lantern: sixteen panes (a transparent mesh of their own), a diamond lattice of astragals, a sill
	// and a cornice ring
	const g0 = top + 0.12, g1 = g0 + 2.8, R = 2.0, N = 16;
	// the sill ends with the panes, so its cut ends sit behind the door frame
	sectorSlab( B, 'hard', 1.98, 2.1, ga + Math.PI / N, ga - Math.PI / N + Math.PI * 2, top + 0.1, top + 0.24, iron, 32 );

	const pw = 2 * R * Math.sin( Math.PI / N ), pc = R * Math.cos( Math.PI / N );
	for ( let i = 0; i < N; i ++ ) {

		const a = ( i + 0.5 ) / N * Math.PI * 2, y0 = i === GALLERY_PANE ? doorTop + 0.06 : g0;
		parts.glass.pushAt( 0, 0, 0, Math.PI / 2 - a );
		parts.glass.part( 'glass', quad01Part( pw, g1 - y0 ), 0, ( y0 + g1 ) / 2, pc, { tint: [ 0.2, 0.22, 0.2 ], data: [ rand.next(), 0, 0, 0 ] } );
		parts.glass.pop();

	}

	const at = ( k, y, rr = R + 0.04 ) => {

		const a = k / N * Math.PI * 2;
		return [ Math.cos( a ) * rr, y, Math.sin( a ) * rr ];

	};

	const gm = ( g0 + g1 ) / 2;
	// Sheet 4 shows bolted astragal intersections. Give the lattice real collars
	// and bolt heads; exact fastener size is a modelling reconstruction.
	for(let k=0;k<N;k++) {
		const a=k/N*Math.PI*2, p=at(k,gm,2.043);
		B.cyl('hard',...p,.042,.042,.018,{rz:Math.PI/2,ry:-a,segs:10,...iron});
		B.rod('hard',at(k,gm,2.038),at(k,gm,2.085),.012,.012,{segs:6,...iron});
	}
	for ( let k = 0; k < N; k ++ ) {

		for ( const s of [ 1, - 1 ] ) {

			// (not across the doorway)
			if ( ! ( ( k === GALLERY_PANE && s === 1 ) || ( k === GALLERY_PANE + 1 && s === - 1 ) ) ) B.rod( 'hard', at( k, g0 ), at( k + s, gm ), 0.024, 0.024, { segs: 4, ...iron } );
			B.rod( 'hard', at( k + s, gm ), at( k + 2 * s, g1 ), 0.024, 0.024, { segs: 4, ...iron } );

		}

	}

	const paneEnd = ( GALLERY_PANE + 1 ) / N * Math.PI * 2;
	B.torus( 'hard', 0, g0, 0, R + 0.04, 0.04, { radial: 5, tubular: 44, arc: Math.PI * 2 * ( 1 - 1 / N ), ry: - paneEnd, ...iron } );
	B.torus( 'hard', 0, g1, 0, R + 0.04, 0.05, { radial: 5, tubular: 48, ...iron } );

	// inside the lantern: the lens on its pedestal (the lens and its carriage turn: a moving part), the
	// clockwork in the pedestal, the burner's chimney up to the ventilator
	lensPedestal( ctx, parts, deck, gm );
	B.rod( 'hard', [ 0, gm + 0.75, 0 ], [ 0, g1 + 1.2, 0 ], 0.05, 0.05, { segs: 8, ...iron } );
	lanternFittings( ctx, parts, deck, top );
	// Original drawings on a shallow rack, clear of the hatch and machinery.
	const rackAngle=2.55,rackRotation=Math.PI*1.5-rackAngle;
	const rackX=Math.cos(rackAngle)*2.04,rackZ=Math.sin(rackAngle)*2.04;
	B.pushAt(rackX,deck+.8,rackZ,rackRotation);
	const rackWood={tint:lin(0x596555),data:WOOD(.63,.025,1)};
	B.box('stationTimber',0,0,-.012,1.38,.63,.035,{grain:0,...rackWood});
	B.box('stationTimber',0,-.3,.02,1.4,.05,.065,{grain:0,...rackWood});
	B.pop();
	parts.archiveDisplays ||= [];
	for(const [id,offset] of [['lanternElevation',-.345],['lanternDetails',.345]]) parts.archiveDisplays.push({id,x:rackX+Math.cos(rackRotation)*offset+Math.sin(rackRotation)*.018,y:deck+.8,z:rackZ-Math.sin(rackRotation)*offset+Math.cos(rackRotation)*.018,width:.65,height:.47,ry:rackRotation,rx:0});

	// walls to stand inside or outside of, the floor, the door
	colliders.addRing( 0, 0, G.wallInner, G.wallOuter + 0.035, deck - 0.05, g1, { gaps: [ [ ga - gw, ga + gw ] ], tag: 'lantern' } );
	// The cleaning ledge projects beyond the drum at shoulder height. A standing
	// capsule must clear it too; the old wall stopped inside the visible pedestal.
	colliders.addRing( 0, 0, G.wallInner, G.ledgeOuter, top, top + 0.95, { gaps: [ [ park, ga + gw ] ], tag: 'lanternLedge' } );
	colliders.addRing( 0, 0, G.rail - G.railTube, G.rail + G.railTube, deck - 0.05, deck + 2.6, { tag: 'railing' } );
	colliders.addCylinder( 0, 0, 0.55, deck - 0.05, gm + 0.8, { tag: 'pedestal' } );
	// Stepped collision follows the optic crown; the existing hatch and walking ring stay clear.
	colliders.addCylinder( 0, 0, 0.95, gm - 1.4, gm - 0.72, { tag: 'optic' } );
	colliders.addCylinder( 0, 0, 1.35, gm - 0.72, gm + 1.32, { tag: 'optic' } );
	colliders.addSurface( ( x, z, maxY ) => deck <= maxY && x * x + z * z < G.floorOuter * G.floorOuter && ! inHatch( x, z ) ? deck : - Infinity, { inside: ( x, z ) => x * x + z * z < 15, kind: 'rock', tag: 'deck' } );

	// the cupola, the ventilator and the vane
	B.lathe( 'hard', 0, g1, 0, [ [ 2.24, 0 ], [ 2.24, 0.1 ], [ 2.02, 0.22 ], [ 1.72, 0.48 ], [ 1.3, 0.78 ], [ 0.78, 1.0 ], [ 0.36, 1.12 ], [ 0.3, 1.16 ], [ 0.3, 1.2 ] ], { segs: 32, ...iron } );
	B.lathe( 'hard', 0, g1 + 1.2, 0, [ [ 0.3, 0 ], [ 0.42, 0.14 ], [ 0.45, 0.3 ], [ 0.38, 0.46 ], [ 0.12, 0.58 ], [ 0.05, 0.62 ] ], { segs: 16, ...iron } );
	B.rod( 'hard', [ 0, g1 + 1.8, 0 ], [ 0, g1 + 2.6, 0 ], 0.022, 0.012, { segs: 5, ...iron } );
	parts.windVane = new Vector3( 0, g1 + 2.35, 0 );

	// small windows lighting the stair, above the house's roof: their margins and sashes stand just
	// proud of the curved wall
	for ( const [ deg, h ] of [ [ 90, 6.4 ], [ 0, 9.4 ], [ - 90, 12.4 ], [ 180, 14.9 ] ] ) {

		const a = deg * Math.PI / 180, y = Y0 + h, rr = r( y );
		B.pushAt( 0, 0, 0, Math.PI / 2 - a );
		const w = 0.56, hh = 0.95, z0 = rr - 0.07, o = { tint: P.ochre, data: PLASTER( 0.19 ), u0: 0 };
		wallBox( B, 'stationMasonry', - w / 2 - 0.16, - w / 2, y - hh / 2 - 0.06, y + hh / 2, z0, rr + 0.05, o );
		wallBox( B, 'stationMasonry', w / 2, w / 2 + 0.16, y - hh / 2 - 0.06, y + hh / 2, z0, rr + 0.05, o );
		wallBox( B, 'stationMasonry', - w / 2 - 0.16, w / 2 + 0.16, y + hh / 2, y + hh / 2 + 0.18, z0, rr + 0.05, o );
		wallBox( B, 'stationMasonry', - w / 2 - 0.08, w / 2 + 0.08, y - hh / 2 - 0.1, y - hh / 2, z0, rr + 0.1, { ...o, tint: P.cope } );
		B.part( 'glass', quad01Part( w, hh ), 0, y, rr + 0.02, { tint: P.curtain, data: [ rand.next() * 0.3, 0, 0, 0 ] } );
		B.box( 'wood', 0, y, rr + 0.035, w, 0.04, 0.03, { grain: 0, tint: P.trim, data: WOOD( rand.next(), 0.3, 0.85 ) } );
		B.pop();

	}

	// the light itself: the flame inside the lens (src/station/Lamp.js lights it and turns the lens); it
	// lights the lantern and the walkway, and down the hatch
	lights.push( { position: new Vector3( 0, gm, 0 ), color: new Color( 1.0, 0.8, 0.52 ), intensity: 10, range: 6, kind: 'lantern', story: 'lamp' } );
	return { focal: gm };

}

// ------------------------------------------------------------------ the compound

// Slender iron palings visible in the supplied older principal-elevation photo.
// Exact spacing, finial shape and the masonry plinth height are reconstructed.
function compound( ctx, village, parts ) {

	const { B, colliders } = ctx;
	const { x0, x1, z0, z1 } = STATION.compound, sg = STATION.southGate, eg = STATION.eastGate;
	const top = Y0 + 1.75, T = 0.5;
	// HES and the exterior photograph show exposed rubble boundaries, not a white rendered wall.
	const cope = { tint: P.cope, data: RUBBLE( 0.59 ) };
	// the four sides (outside on the left walking a -> b) and the gaps for the gates, in metres along each
	const sides = [
		{ a: [ x1, z0 ], b: [ x0, z0 ], gaps: [] },
		{ a: [ x0, z0 ], b: [ x0, z1 ], gaps: [] },
		{ a: [ x0, z1 ], b: [ x1, z1 ], palings: true, gaps: [ [ sg.x - x0 - sg.w / 2, sg.x - x0 + sg.w / 2 ] ] },
		{ a: [ x1, z1 ], b: [ x1, z0 ], gaps: [ [ z1 - eg.z - eg.w / 2, z1 - eg.z + eg.w / 2 ] ] },
	];
	let u0 = 0;
	for ( const s of sides ) {

		const { L, ry } = wallFrame( s.a, s.b );
		B.pushAt( s.a[ 0 ], 0, s.a[ 1 ], ry );
		let x = 0;
		const runs = [];
		for ( const [ g0, g1 ] of s.gaps ) {

			runs.push( [ x, g0 ] );
			x = g1;

		}

		runs.push( [ x, L ] );
		for ( const [ a, b ] of runs ) {

			const masonryTop = s.palings ? Y0 + 0.62 : top;
			// Full-thickness fitted blocks, with a narrow recessed mortar web.
			wallBox( B, 'stationMasonry', a + .01, b - .01, Y0 - .5, masonryTop - .015, -T + .055, -.055,
				{ tint: lin( 0xaaa69a ), data: [ .53, 4, 0, 1 ] } );
			B.pushAt( a, 0, 0 );
			parts.masonry.compound += fittedStoneWall( B, { length: b-a, bottom: Y0-.35, top: masonryTop, depth: T,
				seed: .53 + u0*.03 + a*.07, tint: P.gneiss } );
			B.pop();
			// Saddleback coping, rather than a uniformly flat concrete strip.
			for ( let x = a; x < b - 0.01; x += 0.78 ) {
				const to = Math.min( b, x + 0.765 );
				B.slab( 'stationMasonry', [ new Vector3( x, masonryTop, -T - 0.04 ), new Vector3( to, masonryTop, -T - 0.04 ), new Vector3( to, masonryTop + 0.13, -T / 2 ), new Vector3( x, masonryTop + 0.13, -T / 2 ) ], 0.05, { ...cope } );
				B.slab( 'stationMasonry', [ new Vector3( x, masonryTop + 0.13, -T / 2 ), new Vector3( to, masonryTop + 0.13, -T / 2 ), new Vector3( to, masonryTop, 0.04 ), new Vector3( x, masonryTop, 0.04 ) ], 0.05, { ...cope } );
			}
			if ( s.palings ) buildYardFence( B.frame, parts, a + 0.035, b - 0.035, masonryTop + 0.13, -T / 2, { tint: P.black, data: IRON( 0.63, 0.035 ) } );
			const c = B.toWorld( ( a + b ) / 2, ( Y0 + top ) / 2, - T / 2 );
			colliders.addBox( c, new Vector3( ( b - a ) / 2, ( top - Y0 ) / 2 + 0.3, T / 2 ), ry, { tag: 'wall' } );

		}

		// gatepiers either side of each gap: square, white, with an ochre cap
		for ( const [ g0, g1 ] of s.gaps ) {

			for ( const gx of [ g0 - 0.36, g1 + 0.36 ] ) {

				// Gate piers use larger dressed corner stones, preserving their caps.
				for ( let row = 0; row < 9; row ++ ) {
					const y = Y0 - .35 + row * ( 2.6 / 9 );
					stoneBlock( B, { x0: gx-.38, x1: gx+.38, y0: y+.006, y1: y+2.6/9-.006,
						back: -T/2-.38, front: -T/2+.38, seed: .71+gx*.13+row*.77, tint: P.gneiss, relief: .5 } );
					parts.masonry.piers ++;
				}
				wallBox( B, 'stationMasonry', gx - 0.44, gx + 0.44, Y0 + 2.25, Y0 + 2.4, - T / 2 - 0.44, - T / 2 + 0.44, { tint: P.ochre, data: PLASTER( 0.77 ) } );
				B.lathe( 'stationMasonry', gx, Y0 + 2.4, - T / 2, [ [ 0.001, 0 ], [ 0.52, 0 ], [ 0.44, 0.06 ], [ 0.001, 0.4 ] ], { segs: 4, ry: Math.PI / 4, tint: P.ochre, data: PLASTER( 0.79 ) } );
				const c = B.toWorld( gx, Y0 + 1.2, - T / 2 );
				colliders.addBox( c, new Vector3( 0.4, 1.3, 0.4 ), ry, { tag: 'wall' } );

			}

		}

		B.pop();
		u0 += L;

	}

	village.footprints.push( { x: ( x0 + x1 ) / 2, z: ( z0 + z1 ) / 2, r: Math.hypot( x1 - x0, z1 - z0 ) / 2 + 1, kind: 'building' } );

	// the east gate: two ledged and braced leaves hung on the gatepiers, opening into the yard
	const gx = x1 - T / 2, gh = 1.4, gl = eg.w / 2 - 0.02;
	const leaf = ( L, back, latch ) => {

		const wood = ( s ) => ( { tint: P.door, data: WOOD( s, 0.1, 0.94 ) } );
		boardedLeaf( L, gl / 2, 0.15, gl, gh, 0.51 );
		for ( const y of [ 0.35, 0.15 + gh - 0.2 ] ) {
			L.box( 'stationTimber', gl / 2, y, back * .035, gl - 0.06, 0.12, 0.03, { grain: 0, ...wood( 0.53 ) } );
			stationCraft( L, 'gateHinge', 0, y, 0, { sz: back } );
		}
		L.beam( 'stationTimber', [ 0.08, 0.38, back * .035 ], [ gl - 0.08, 0.15 + gh - 0.24, back * .035 ], 0.1, 0.03, wood( 0.55 ) );
		stationCraft( L, latch ? 'gateLatch' : 'gateCatch', gl - ( latch ? .025 : .015 ), .94, 0, { sz: back } );

	};

	for ( const [ hz, ry, swing, back, latch ] of [ [ eg.z + eg.w / 2, Math.PI / 2, 1.45, -1, true ], [ eg.z - eg.w / 2, - Math.PI / 2, - 1.45, 1, false ] ] ) {

		parts.doors.push( door( ctx, { name: 'gate', hinge: new Vector3( gx, Y0, hz ), ry, swing, width: gl, height: gh + 0.2, leaf: L => leaf( L, back, latch ) } ) );

	}


    // The west tramway has its own physical gate. Earlier interaction code
    // accidentally drove the second leaf of the east gate from this opening.
    for (const [hx,ry,swing] of [[sg.x-sg.w/2,0,-1.45],[sg.x+sg.w/2,Math.PI,1.45]]) {
        parts.doors.push(door(ctx,{name:'southGate',hinge:new Vector3(hx,Y0,sg.z),ry,swing,width:gl,height:gh+.2,leaf:L=>gateWorkPart(L,'southLeaf')}));
    }

}

// ------------------------------------------------------------------ the landings

function landing( ctx, name, L ) {

	const { B, rand, colliders, terrain } = ctx;
	const [ dx, dz ] = L.dir, ry = Math.atan2( - dz, dx );
	// The newly cast west works must separate from the dark, wet gneiss in the
	// lookout view. This is the concrete's diffuse colour, without edge lighting.
	const concrete = ( s ) => ( { tint: name === 'west' ? P.concrete : lin( 0x727974 ), data: [ s, 0, 0, 0 ], v0: 0 } );
	const iron = { tint: P.black, data: IRON( 0.43, 0.55 ) };
	const head = L.head, pts = L.steps.pts, stageY = L.stage.y;
	B.pushAt( head.x, 0, head.z, ry ); // local x: seaward along the geo, z across it

	// Cast landing plinth with clipped corners and a slightly battered sea face.
	// Its dimensions and fittings are a reconstruction, not a measured dock plan.
	const plinth = ( x0, x1, z0, z1, bottom, top ) => {
		const c = 0.28, outline = [ [ x0 + c, z0 ], [ x1 - c, z0 ], [ x1, z0 + c ], [ x1, z1 - c ], [ x1 - c, z1 ], [ x0 + c, z1 ], [ x0, z1 - c ], [ x0, z0 + c ] ];
		const east = name === 'east', bevel = east ? .034 : 0;
		const inset = ( value, min, max ) => value + ( value > ( min + max ) / 2 ? -bevel : bevel );
		const upper = outline.map( ( [ x, z ] ) => [ inset( x, x0, x1 ), top, inset( z, z0, z1 ) ] );
		const lip = outline.map( ( [ x, z ] ) => [ x, top - bevel, z ] );
		const lower = outline.map( ( [ x, z ] ) => [ x + ( x > ( x0 + x1 ) / 2 ? 0.16 : -0.16 ), bottom, z + ( z > ( z0 + z1 ) / 2 ? 0.16 : -0.16 ) ] );
		const finish = east ? { ...concrete( .11 ), data: [ .11, 7, top, x1 ] } : concrete( .11 );
		const uv = east ? ( p => [ p[0], p[2] ] ) : ( p => [ p[0] + p[2] * 0.4, p[1] ] );
		poly( B, 'landingConcrete', upper, uv, { ...finish, face: [ 0, 1, 0 ] } );
		for ( let i = 0; i < outline.length; i ++ ) {
			const j = ( i + 1 ) % outline.length;
			const face = [ outline[i][0] + outline[j][0] - x0 - x1, 0, outline[i][1] + outline[j][1] - z0 - z1 ];
			poly( B, 'landingConcrete', [ lip[i], lower[i], lower[j], lip[j] ], uv, { ...finish, face } );
			if ( east ) poly( B, 'landingConcrete', [ upper[i], lip[i], lip[j], upper[j] ], uv, { ...finish, face } );
		}
	};
	plinth( -1.5, 7.5, -3.3, 3.3, -2.5, stageY );
	bollard( B, 6.6, stageY, - 2.6, rand.next() );
	bollard( B, 6.6, stageY, 2.6, rand.next() );
	if ( name === 'east' ) derrick( B, 3.8, stageY, 2.2, rand );
	colliders.addBox( B.toWorld( 3, stageY - 1.5, 0 ), new Vector3( 4.5, 1.5, 3.3 ), ry, { walkable: true, tag: 'stage' } );

	// the flight: one riser per 0.19 m (or less) of the graded profile, one metre of run per point
	const W = 1.7, riser = 0.19;
	const wearRun = name === 'east' ? EAST_STAIR_WEAR_RUN : 0;
	const at = ( t ) => {

		const i = clamp( Math.floor( t ), 0, pts.length - 2 ), f = clamp( t - i, 0, 1 );
		return lerp( pts[ i ][ 1 ], pts[ i + 1 ][ 1 ], f );

	};

	for ( let i = 1; i < pts.length; i ++ ) {

		const y0 = pts[ i - 1 ][ 1 ], dy = pts[ i ][ 1 ] - y0, n = Math.max( 1, Math.round( dy / riser ) );
		for ( let k = 1; k <= n; k ++ ) {

			const ta = i - 1 + ( k - 1 ) / n, tb = i - 1 + k / n, y = y0 + dy * k / n;
			const weathered = ta < wearRun;
			const stepFinish = { ...concrete( .13 ), data: weathered ? [ .13, 9, y, -ta ] : [ .13, 6, ta, tb ] };
			wallBox( B, 'landingConcrete', - tb, - ta, y - 2.7, y - 0.018, - W / 2, W / 2, { ...stepFinish, planarUV: weathered } );
			// Small cast arris rather than a razor-thin luminous edge at each riser.
			poly( B, 'landingConcrete', [ [ -tb, y, -W/2 ], [ -tb, y, W/2 ], [ -ta-0.018, y, W/2 ], [ -ta-0.018, y, -W/2 ] ], p => [ p[0], p[2] ], { ...stepFinish, face: [0,1,0] } );
			poly( B, 'landingConcrete', [ [ -ta-0.018, y, -W/2 ], [ -ta-0.018, y, W/2 ], [ -ta, y-0.018, W/2 ], [ -ta, y-0.018, -W/2 ] ], p => [ p[0], p[2] ], { ...( weathered ? stepFinish : concrete( .13 ) ), face: [1,1,0] } );
			colliders.addBox( B.toWorld( - ( ta + tb ) / 2, y - 0.3, 0 ), new Vector3( ( tb - ta ) / 2, 0.3, W / 2 ), ry, { walkable: true, solid: false, tag: 'steps' } );

		}

	}

	// Continuous concrete cheeks support iron sockets and tie the flight to rock.
	for ( let t = 0; t < pts.length - 1; t ++ ) for ( const side of [ -1, 1 ] ) {
		const z = side * ( W/2 + 0.19 );
		const y0 = at( t ) - .16, y1 = at( t + 1 ) - .16;
		const finish = t < wearRun ? { ...concrete( .19 ), data: [ .19, 10, t, Math.hypot( 1, y1 - y0 ) ] } : concrete( .19 );
		B.beam( 'landingConcrete', [ -t, y0, z ], [ -t-1, y1, z ], 0.32, 0.38, finish );
	}
	// Iron stanchions with flanged feet and collars, two restrained horizontal rails.
	const end = pts.length - 1;
	for ( const side of [ - 1, 1 ] ) {

		const zs = side * ( W / 2 + 0.08 ), posts = [];
		for ( let t = 0.3; t <= end; t += 1.6 ) posts.push( [ - t, at( t ), zs ] );
		for ( let i = 0; i < posts.length; i ++ ) {

			const [ x, y, z ] = posts[ i ];
			const seed = i * .327 + side * .17;
			const weathered = -x < wearRun;
			const shoe = weathered ? landingRailFinish( iron.tint, seed, LANDING_RAIL_WEAR.foot ) : iron;
			const shaft = weathered ? landingRailFinish( iron.tint, seed, LANDING_RAIL_WEAR.post, y ) : iron;
			B.box( 'hard', x, y + 0.03, z, 0.15, 0.055, 0.15, shoe );
			B.cyl( 'hard', x, y + 0.055, z, .036, .045, .08, { segs: 8, ...shaft } );
			B.rod( 'hard', [ x, y - 0.25, z ], [ x, y + 1.0, z ], 0.022, 0.02, { segs: 5, ...shaft } );
			B.cyl( 'hard', x, y + .93, z, .029, .029, .04, { segs: 8, ...iron } );
			if ( i === 0 ) continue;
			const [ px, py, pz ] = posts[ i - 1 ];
			const grip = weathered ? landingRailFinish( iron.tint, seed, LANDING_RAIL_WEAR.grip, Math.hypot( x - px, y - py ) ) : iron;
			B.rod( 'hard', [ px, py + 1.0, pz ], [ x, y + 1.0, z ], 0.02, 0.02, { segs: 5, ...grip } );
			B.rod( 'hard', [ px, py + 0.5, pz ], [ x, y + 0.5, z ], 0.014, 0.014, { segs: 4, ...iron } );
			colliders.addBox( B.toWorld( (px+x)/2, (py+y)/2+.55, zs ), new Vector3( Math.abs(x-px)/2+.025, .55, .035 ), ry, { tag: `landingRail-${name}` } );

		}

	}

	// Muirhead's report places the WEST crane platform at 70 ft above the sea.
	// Keep a separate lower boat stage. Platform footprint/connection are inferred.
	if ( name === 'west' ) {
		// Maintained iron access rungs on the lower stage; their exact pattern is authored.
		for(let h=.38;h<stageY+.28;h+=.31) {
			for(const z of [.85,1.43]) B.rod('hard',[7.47,h,z],[7.73,h,z],.021,.021,{segs:8,...iron});
			B.rod('hard',[7.73,h,.85],[7.73,h,1.43],.021,.021,{segs:8,...iron});
		}
		let t = 1; while ( t < end && pts[t][1] < 70 * .3048 ) t ++;
		const y = at(t), z = 3.7;
		// Cut a seat for the elevated platform before terrain meshes are derived.
		for ( let j=0; j<terrain.res; j++ ) for ( let i=0; i<terrain.res; i++ ) {
			const wx=terrain.origin+(i+.5)*terrain.texel, wz=terrain.origin+(j+.5)*terrain.texel;
			const along=(wx-head.x)*dx+(wz-head.z)*dz, across=-(wx-head.x)*dz+(wz-head.z)*dx;
			if ( along < -t-2 || along > -t+3 || across < 1.3 || across > 6.8 ) continue;
			const k=j*terrain.res+i;
			terrain.heights[k]=Math.min(terrain.heights[k],y-.35);
			terrain.rock[k]=1;
		}
		plinth( -t-1.5, -t+2.5, .7, 6.4, y-2.4, y );
		colliders.addBox( B.toWorld(-t+.5,y-1.2,3.55), new Vector3(2,1.2,2.85), ry, { walkable:true, tag:'cranePlatform' } );
		derrick( B, -t+.8, y, z, rand );
		for ( const zz of [ 6.05 ] ) {
			for ( const xx of [ -t-1.2, -t+2.15 ] ) B.rod('hard',[xx,y,zz],[xx,y+1,zz],.025,.022,{segs:6,...iron});
			B.rod('hard',[-t-1.2,y+1,zz],[-t+2.15,y+1,zz],.023,.023,{segs:6,...iron});
		}
	}
	// Small local working details on the east stage; no modern quay equipment.
	if ( name === 'east' ) {
		dressEastLanding( ctx, L, at );
		keeperCraft(B,'ropeCoil',2.6,stageY+.015,-2.05,{lod:'far',sx:1.3,sy:1.3,sz:1.3});
		keeperCraft(B,'ropeKnot',2.34,stageY+.02,-1.9,{lod:'far'});
		B.box( 'stationTimber', .1, stageY+.25, 2.45, 1.05, .5, .65, { tint:P.box, data:WOOD(.41,.15,.25,3) } );
		for ( const x of [ -.27, .47 ] ) B.box( 'hard', x, stageY+.25, 2.45, .045, .52, .67, iron );
	}

	// the box of ropes and landing gear on the west flight, in a cleft beside the steps 33 m up
	if ( name === 'west' ) {

		let t = 0;
		while ( t < end && pts[ t ][ 1 ] < 33 ) t ++;
		const x = - t - 0.5, z = W / 2 + 1.1, w = B.toWorld( x, 0, z ), gy = terrain.heightAt( w.x, w.z );
		B.pushAt( x, gy, z, 0.06 );
		B.box( 'wood', 0, 0.36, 0, 1.5, 0.72, 0.82, { grain: 0, tint: P.box, data: WOOD( rand.next(), 0.55, 0.62, 3 ) } );
		B.box( 'wood', 0, 0.76, 0, 1.58, 0.07, 0.9, { grain: 0, tint: P.box, data: WOOD( rand.next(), 0.5, 0.6, 0 ) } );
		for ( const sx of [ - 0.5, 0.5 ] ) B.box( 'hard', sx, 0.38, 0, 0.05, 0.76, 0.84, { tint: C.iron, data: HARD( rand.next(), 0.7, 0.4, 0.6 ) } );
		ropeCoil( B, 1.25, 0, 0.1, 0.07, 0.3, 4, rand.next() );
		B.pop();
		colliders.addBox( B.toWorld( x, gy + 0.4, z ), new Vector3( 0.8, 0.4, 0.45 ), ry + 0.06, { tag: 'ropeBox' } );
		if ( ctx.marks ) ctx.marks.ropeBox = B.toWorld( x, gy + 0.6, z );

	}

	B.pop();
	return { top: L.steps.to };

}

// a derrick crane on a landing stage: a mast, a jib over the water, a stay, the fall and hook, a winch
function derrick( B, x, y, z, rand ) {

	const iron = { tint: lin( 0x2a2c2c ), data: IRON( rand.next(), 0.5 ) };
	B.box( 'hard', x, y + 0.06, z, 1.1, 0.12, 1.05, iron );
	for ( const xx of [ -.4, .4 ] ) for ( const zz of [ -.38, .38 ] ) B.cyl( 'hard', x+xx, y+.12, z+zz, .035, .035, .07, {segs:6,...iron} );
	const mastTop = [ x, y + 4.4, z ], jibFoot = [ x + 0.1, y + 0.5, z ];
	const a = 38 * Math.PI / 180, jl = 5.6;
	const tip = [ x + 0.1 + Math.cos( a ) * jl, y + 0.5 + Math.sin( a ) * jl, z - 0.4 ];
	B.rod( 'hard', [ x, y+.12, z ], mastTop, 0.17, 0.12, { segs: 12, ...iron } );
	for ( const h of [ .35, .75, 3.95 ] ) B.cyl('hard',x,y+h,z,.20,.20,.1,{segs:12,...iron});
	// Riveted web and two flanges give the jib a readable iron section.
	B.beam( 'hard', jibFoot, tip, .055, .28, iron );
	for ( const h of [ -.14, .14 ] ) B.beam( 'hard', [jibFoot[0],jibFoot[1]+h,jibFoot[2]], [tip[0],tip[1]+h,tip[2]], .24, .045, iron );
	for ( let i=0; i<=8; i++ ) {
		const t=i/8, px=lerp(jibFoot[0],tip[0],t), py=lerp(jibFoot[1],tip[1],t), pz=lerp(jibFoot[2],tip[2],t);
		B.rod('hard',[px,py,pz-.055],[px,py,pz+.055],.024,.024,{segs:6,...iron});
	}
	B.torus('hard',tip[0],tip[1],tip[2],.19,.035,{rx:Math.PI/2,radial:6,tubular:20,...iron});
	B.rod('hard',[tip[0],tip[1],tip[2]-.16],[tip[0],tip[1],tip[2]+.16],.05,.05,{segs:8,...iron});
	B.tube( 'rope', [ new Vector3( ...mastTop ), new Vector3( ...tip ) ], 0.012, { tint: C.iron, data: [ rand.next(), 0, 0, 0 ] } );
	B.tube( 'rope', sagPoints( tip, [ tip[ 0 ] + 0.05, y + 1.6, tip[ 2 ] ], 0.02, 3 ), 0.012, { tint: C.iron, data: [ rand.next(), 0, 0, 0 ] } );
	B.torus( 'hard', tip[ 0 ] + 0.05, y + 1.45, tip[ 2 ], 0.12, 0.024, { rx: Math.PI / 2, radial: 6, tubular: 18, arc:Math.PI*1.65, ...iron } );
	// the winch: two cheeks, the drum, a crank each side
	for ( const s of [ - 0.37, 0.37 ] ) {
		B.box( 'hard', x - 0.62, y + 0.5, z + s, 0.65, 1.0, 0.06, iron );
		B.rod('hard',[x-.62,y+.65,z+s-.04],[x-.62,y+.65,z+s+.04],.24,.24,{segs:16,...iron});
	}
	B.rod( 'hard', [ x - 0.62, y + 0.65, z - 0.32 ], [ x - 0.62, y + 0.65, z + 0.32 ], 0.18, 0.18, { segs: 16, ...iron } );
	for(let i=0;i<13;i++)B.torus('hard',x-.62,y+.65,z-.29+i*.048,.185,.014,{rx:Math.PI/2,radial:5,tubular:20,...iron});
	// Handwheel, spokes, coarse gear teeth and crank beside the wire-rope drum.
	B.torus('hard',x-.62,y+.65,z-.5,.33,.028,{rx:Math.PI/2,radial:6,tubular:24,...iron});
	for(let i=0;i<6;i++){
		const a=i*Math.PI/3;
		B.rod('hard',[x-.62,y+.65,z-.5],[x-.62+Math.cos(a)*.31,y+.65+Math.sin(a)*.31,z-.5],.015,.015,{segs:5,...iron});
	}
	for(let i=0;i<16;i++){
		const a=i*Math.PI/8;
		B.box('hard',x-.62+Math.cos(a)*.255,y+.65+Math.sin(a)*.255,z+.43,.055,.055,.07,{rz:a,...iron});
	}
	B.tube( 'rope', [ new Vector3( x - 0.55, y + 0.74, z ), new Vector3( ...mastTop ), new Vector3( ...tip ) ], 0.012, { tint: C.iron, data: [ rand.next(), 0, 0, 0 ] } );
	B.rod('hard',[x-.62,y+.65,z+.48],[x-.62,y+.95,z+.48],.023,.023,{segs:6,...iron});
	B.rod('hard',[x-.62,y+.95,z+.48],[x-.62,y+.95,z+.66],.032,.032,{segs:8,...iron});

}

// ------------------------------------------------------------------ the tramways

// narrow-gauge rails (2 ft 6 in) on sleepers along a polyline, following the graded ground
function tramway( ctx, pts, { bufferEnd = true } = {} ) {

	const { B, rand, terrain } = ctx;
	const gauge = 0.762, step = 0.8;
	const samples = [];
	for ( let k = 0; k < pts.length - 1; k ++ ) {

		const [ ax, az ] = pts[ k ], [ bx, bz ] = pts[ k + 1 ], len = Math.hypot( bx - ax, bz - az );
		const n = Math.max( 1, Math.round( len / step ) );
		for ( let i = k ? 1 : 0; i <= n; i ++ ) samples.push( [ ax + ( bx - ax ) * i / n, az + ( bz - az ) * i / n ] );

	}

	const rails = [ [], [] ];
	for ( let i = 0; i < samples.length; i ++ ) {

		const [ x, z ] = samples[ i ];
		const [ ax, az ] = samples[ Math.max( 0, i - 1 ) ], [ bx, bz ] = samples[ Math.min( samples.length - 1, i + 1 ) ];
		const tx = bx - ax, tz = bz - az, tl = Math.hypot( tx, tz ) || 1, nx = - tz / tl, nz = tx / tl;
		const y = terrain.heightAt( x, z ) + 0.02;
		B.box( 'wood', x, y + 0.03, z, 1.25, 0.1, 0.18, { grain: 0, ry: Math.atan2( - nz, nx ), tint: P.sleeper, data: WOOD( rand.next(), 0.95 ) } );
		for ( const s of [ 0, 1 ] ) {

			const o = ( s - 0.5 ) * gauge;
			rails[ s ].push( [ x + nx * o, y + 0.115, z + nz * o ] );

		}

	}

	for ( const r of rails ) for ( let i = 1; i < r.length; i ++ ) {

		B.beam( 'hard', r[ i - 1 ], r[ i ], 0.05, 0.07, { extend: 0.02, tint: P.rail, data: HARD( rand.next(), 0.85, 0.7, 0.6 ) } );

	}

	// a timber buffer stop at the end of the line
	if ( bufferEnd ) {

		const [ x, z ] = samples[ samples.length - 1 ], [ px, pz ] = samples[ samples.length - 2 ];
		const y = terrain.heightAt( x, z );
		const ry = Math.atan2( - ( z - pz ), x - px );
		B.pushAt( x, y, z, ry );
		B.box( 'wood', 0.1, 0.45, 0, 0.25, 0.3, 1.3, { grain: 2, tint: P.sleeper, data: WOOD( rand.next(), 0.8 ) } );
		for ( const s of [ - 0.45, 0.45 ] ) B.box( 'wood', 0.25, 0.25, s, 0.2, 0.6, 0.2, { grain: 1, tint: P.sleeper, data: WOOD( rand.next(), 0.85 ) } );
		B.pop();

	}

}

// ------------------------------------------------------------------ the flagstaff, the chapel

function flagstaff( ctx, x, z ) {

	const { B, rand, colliders, terrain } = ctx;
	const gy = terrain.heightAt( x, z ), h = 9.5;
	wallBox( B, 'stationMasonry', x - 0.55, x + 0.55, gy - 0.4, gy + 0.45, z - 0.55, z + 0.55, { tint: P.white, data: PLASTER( 0.91, 0.1 ) } );
	B.cyl( 'wood', x, gy + 0.45, z, 0.07, 0.13, h, { segs: 10, tint: P.trim, data: WOOD( rand.next(), 0.5, 0.75 ) } );
	B.lathe( 'wood', x, gy + 0.45 + h, z, [ [ 0.07, 0 ], [ 0.11, 0.04 ], [ 0.11, 0.12 ], [ 0.001, 0.16 ] ], { segs: 10, tint: P.trim, data: WOOD( rand.next(), 0.5, 0.75 ) } );
	const yard = gy + 0.45 + h * 0.72;
	B.rod( 'wood', [ x - 1.1, yard, z ], [ x + 1.1, yard, z ], 0.04, 0.04, { segs: 6, tint: P.trim, data: WOOD( rand.next(), 0.5, 0.75 ) } );
	// halyards from the truck and the yardarms down to a cleat on the pole
	for ( const [ ax, ay ] of [ [ 0.1, gy + 0.45 + h ], [ 1.05, yard ], [ - 1.05, yard ] ] ) {

		B.tube( 'rope', [ new Vector3( x + ax, ay, z ), new Vector3( x + ax * 0.5 + 0.1, ( ay + gy + 1.6 ) / 2, z + 0.04 ), new Vector3( x + 0.13, gy + 1.6, z ) ], 0.007, { tint: C.rope, data: [ rand.next(), 0, 0, 0 ] } );

	}

	colliders.addBox( new Vector3( x, gy, z ), new Vector3( 0.55, 0.45, 0.55 ), 0, { tag: 'flagstaff' } );
	colliders.addCylinder( x, z, 0.14, gy, gy + h, { tag: 'flagstaff' } );

}

// Teampull Beannachadh: a drystone cell, 2.5 x 1.5 m inside, its long axis east-west, the doorway in the
// west wall offset to the south; a corbelled roof, 2.5 m high at the west gable and 2 m at the east
function chapel( ctx, village, cx, cz, gy ) {

	const { B, colliders } = ctx;
	const xw = -1.95, xi0 = -1.3, xi1 = 1.2, xe = 2, zn = -1.72, zi0 = -.75, zi1 = .75, zs = 1.55;
	const eaves = gy + 1.3, ridgeZ = ( zn + zs ) / 2;
	const ridge = x => gy + lerp( 2.5, 2, ( x-xw ) / ( xe-xw ) );
	const d0 = .02, d1 = .47, dh = gy + .95;
	B.pushAt( cx, 0, cz );
	let count = 0;
	// End walls own the corners. Side-wall stones end against them, avoiding
	// intersecting decorative skins and keeping the original external footprint.
	for ( const side of [
		{ a: [ xi0, zs ], b: [ xi1, zs ], depth: zs-zi1, seed: 1.23 },
		{ a: [ xi1, zn ], b: [ xi0, zn ], depth: zi0-zn, seed: 1.47 },
	] ) {
		const { L, ry } = wallFrame( side.a, side.b );
		B.pushAt( side.a[0], 0, side.a[1], ry );
		count += fittedStoneWall( B, { length: L, bottom: gy-.25, top: eaves, depth: side.depth, seed: side.seed, tint: P.gneiss, dry: true } );
		B.pop();
	}
	for ( const [ x, west ] of [ [ xw, true ], [ xe, false ] ] ) {
		const L = zs-zn, high = ridge(x);
		B.pushAt( x, 0, west ? zn : zs, west ? -Math.PI/2 : Math.PI/2 );
		const contour = [ [0,gy-.25], [L,gy-.25], [L,eaves], [L/2,high], [0,eaves] ];
		count += fittedStoneWall( B, { length: L, bottom: gy-.25, top: high, depth: west ? xi0-xw : xe-xi1,
			seed: west ? 2.71 : 3.19, tint: P.gneiss, dry: true, contour,
			openings: west ? [ { x0: d0-zn-.008, x1: d1-zn+.008, y0: gy-.3, y1: dh+.14 } ] : [] } );
		if ( west ) {
			stoneBlock( B, { x0: d0-zn-.19, x1: d1-zn+.19, y0: dh, y1: dh+.14,
				back: -(xi0-xw)-.025, front: .045, seed: 7.91, tint: P.gneiss, dry: true, relief: .7 } );
			count ++;
		}
		B.pop();
	}
	// A real hollow interior and an earth/grit floor replace the black doorway card.
	// The only opening remains the 0.45 x 0.95 m western doorway (2014 survey).
	B.box( 'stone', (xi0+xi1)/2, gy-.04, 0, xi1-xi0, .08, zi1-zi0, { tint: lin(0x625e51), data: RUBBLE(.72) } );
	B.box( 'stone', (xw+xi0)/2, gy-.025, (d0+d1)/2, xi0-xw, .05, d1-d0, { tint: lin(0x777365), data: RUBBLE(.41) } );
	// Thin horizontal overlapping slabs form the corbelled slopes themselves.
	// The roof envelope is retained as a reconstruction; modern rebuilding is
	// documented in the archaeological record and does not date its 1901 state.
	for ( const side of [-1,1] ) for ( let course = 0; course < 10; course ++ ) {
		const f = (course+.5)/10, z = lerp(side<0 ? zn : zs,ridgeZ,f);
		const random = mulberry32( 517 + course*41 + side*139 );
		for ( let x = xw-.04, i = 0; x < xe-.005; i ++ ) {
			const width = Math.min( .32+random()*.57, xe+.04-x );
			const y = lerp(eaves,ridge(x+width/2),f), thick = .075+random()*.055;
			B.pushAt( x+width/2, y+.04, z+(random()-.5)*.075, (random()-.5)*.08, -Math.PI/2+(random()-.5)*.07 );
			stoneBlock( B, { x0: -width/2, x1: width/2, y0: -.235, y1: .235,
				back: -thick/2, front: thick/2, seed: 12+course*.179+i*.791+side, tint: P.gneiss, dry: true } );
			B.pop();
			x += width-.006;
			count ++;
		}
	}
	B.pop();
	const block = (a,b,c,d,bottom=gy-.2,top=gy+2.5) => colliders.addBox(new Vector3(cx+(a+c)/2,(bottom+top)/2,cz+(b+d)/2),new Vector3((c-a)/2,(top-bottom)/2,(d-b)/2),0,{tag:'chapel-wall'});
	block(xi0,zn,xi1,zi0);block(xi0,zi1,xi1,zs);block(xi1,zn,xe,zs);
	block(xw,zn,xi0,d0);block(xw,d1,xi0,zs);block(xw,d0,xi0,d1,dh,gy+2.5);
	colliders.addBox(new Vector3(cx-.05,gy-.04,cz),new Vector3(1.25,.04,.75),0,{walkable:true,solid:false,tag:'chapel-floor'});
	village.footprints.push( { x: cx, z: cz, r: 3.2, kind: 'building' } );
	village.buildings.push( { name: 'chapel', x: cx, z: cz, floorY: gy, roofTop: gy+2.5, stilts: false } );
	return count;

}

// ------------------------------------------------------------------ the station

export function buildStation( ctx, village ) {

	if ( village.materials ) {

		village.textures.addStoneGrain();
		village.textures.addStationSurfaces();
		const T = village.textures.textures;
		Object.assign( village.materials, { stationTimber: createStationTimber( T ), stationFloor: createStationTimber( T, true ), stationFlags: createStationFlags( T ), stationMasonry: createStationMasonry( T ), landingConcrete: createLandingConcrete( T ), landingRock: createLandingRock( T ), hard: createStationIron( T ) } );
		village.materials.winterCover = winterCoverMaterial();

	}

	const T = ctx.terrain, E = T.landing( 'east' ), W = T.landing( 'west' );
	const { x0, x1, z0, z1 } = STATION.compound, eg = STATION.eastGate, sg = STATION.southGate;

	// ---- the ground: the yard levelled, the tramways graded, the chapel's platform
	padRect( T, x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, Y0, 8 );
	T.pads.push( { x: ( x0 + x1 ) / 2, z: ( z0 + z1 ) / 2, radius: 18, height: Y0 } );
	const eTop = E.steps.to, wTop = W.steps.to;
	const eastTrack = [ [ eTop.x, eTop.z ], [ 18.5, 7.4 ], [ eg.x + 1.5, eg.z ] ];
	const westTrack = [ [ wTop.x, wTop.z ], [ - 280, 80 ], [ - 240, 62 ], [ - 200, 46 ], [ - 160, 35 ], [ - 120, 29 ], [ - 80, 27 ], [ - 45, 27.5 ], [ - 22, 27 ], [ sg.x, sg.z + 2.5 ] ];
	T.addPath( eastTrack, { width: 2.4, grade: 6, mask: 0.85 } );
	T.addPath( westTrack, { width: 2.4, grade: 8, mask: 0.85 } );
	const shedY = T.heightAt( HAULING_SHED.x, HAULING_SHED.z );
	T.flatten( HAULING_SHED.x, HAULING_SHED.z, 3, shedY, 2 );
	T.addPath( [ [ -160, 35 ], [ -157, 39 ], [ -160, 42.5 ] ], { width: 1.2, mask: 0.75 } );
	const inEast = [ [ eg.x + 1.5, eg.z ], [ eg.x - 1.5, eg.z ], [ 4.4, eg.z ] ];
	const inSouth = [ [ sg.x, sg.z + 2.5 ], [ sg.x, sg.z - 2 ], [ sg.x, 11.5 ] ];
	T.addPath( inEast, { width: 1.8, mask: 0.9 } );
	T.addPath( inSouth, { width: 1.8, mask: 0.9 } );
	const ch = STATION.chapel, chY = mean( T, ch.x, ch.z, 2.5 );
	T.flatten( ch.x, ch.z, 3.2, chY, 3 );
	T.addPath( [ [ -45,27.5 ], [ ch.x - 4.8,38 ], [ ch.x - 3.6,46 ], [ ch.x - 2.9,ch.z + .25 ] ], { width: 0.9, mask: 0.6 } );
	const bothySites = gradeBothies(T);
	T.addPath( [ [ eg.x + 1.5, eg.z - 1.2 ], [ STATION.flagstaff.x - 0.8, STATION.flagstaff.z + 0.8 ] ], { width: 0.8, mask: 0.6 } );
	// the tracks' grading lifts the ground near the heads of the flights: keep it under the treads
	cutUnderFlight( T, E );
	cutUnderFlight( T, W );
	T.buildMinMax();

	// ---- the buildings (and their moving parts: the lens, the doors and gate, the lantern's glass, built
	// apart and assembled by assembleStation)
	const parts = { doors: [], glass: new Builder(), lens: null, crank: null, telescope: null, marks: {}, masonry: { compound: 0, piers: 0 } };
	ctx.marks = parts.marks;
	const light = tower( ctx, parts );
	const lit = keepersHouse( ctx, village, parts );
	oilStore( ctx, village, parts );
	if ( ctx.morningStudy ) parts.morning = morningServiceProps( ctx, Y0 + .15, TOWER.deck, light.focal, parts.servicePanel.angle );
	compound( ctx, village, parts );
	village.buildings.push( { name: 'tower', x: 0, z: 0, floorY: Y0, roofTop: light.focal + 2.8, stilts: false } );

	// ---- the landings, the tramways, the flagstaff, the chapel
	landing( ctx, 'east', E );
	parts.westLanding = new Builder();
	landing( { ...ctx, B: parts.westLanding }, 'west', W );
	parts.westLandingBroken = brokenWestLanding( W );
	tramway( ctx, [ ...eastTrack, ...inEast.slice( 1 ) ] );
	tramway( ctx, [ ...westTrack, ...inSouth.slice( 1 ) ] );
	flagstaff( ctx, STATION.flagstaff.x, STATION.flagstaff.z );
	parts.masonry.chapel = chapel( ctx, village, ch.x, ch.z, chY );
	parts.masonry.loose = islandStoneScatter( ctx.B, T, village.footprints, P.gneiss );
	parts.marks.chapel = new Vector3( ch.x - 2.1, chY + 0.9, ch.z + 0.25 );
	parts.history = { chapel: { x:ch.x,z:ch.z,floor:chY,interior:[2.5,1.5],door:[.45,.95],roof:'reconstructed, exact 1901 condition unknown' }, bothies:buildBothies(ctx,village,bothySites,P.gneiss) };
	parts.marks.bothyLarge = new Vector3(bothySites[0].x+4,bothySites[0].floor+.7,bothySites[0].z);
	parts.marks.bothySmall = new Vector3(bothySites[1].x,bothySites[1].floor+.7,bothySites[1].z-2.3);
	haulingShed( ctx, village, parts );
	parts.winterCover = buildWinterCover(ctx.B,T,village.footprints);

	// a few of the lit windows light the yard at night (those facing it first)
	lit.sort( ( a, b ) => b.dir.z - a.dir.z );
	for ( const w of lit.slice( 0, 3 ) ) ctx.lights.push( { position: w.position, dir: w.dir, color: new Color( 1.0, 0.7, 0.42 ), intensity: 3, kind: 'window' } );

	// Transparent room lamp surfaces are assembled separately from opaque village
	// windows. Keep all chimneys in one draw and all wicks in one draw.
	for(const key of ['roomLampGlass','roomLampFlame']) {
		parts[key]=ctx.B.batches[key]; delete ctx.B.batches[key];
	}
	village.station = { focal: light.focal, landings: { east: E, west: W }, tracks: { east: eastTrack, west: westTrack }, parts, room: ROOM, tower: TOWER };
	return village.station;

}

// ------------------------------------------------------------------ the moving parts

// A single stair joint defines the render, terrain and collision break. Keeping
// the cut on a joint avoids floating treads above a differently sized CPU hole.
export function westLandingBreak( L ) {
	const run = L.steps.pts.findIndex( p => p[1] >= 28 );
	const t = run < 0 ? L.steps.pts.length - 1 : run;
	return { run: t, y: L.steps.pts[t][1] };
}

function brokenWestLanding( L ) {
	const B = new Builder(), { run, y } = westLandingBreak( L );
	const fresh = { tint: lin( 0xc0bcb0 ), data: [ .37, 0, 0, 0 ] };
	const weathered = { tint: P.concrete, data: [ .53, 0, 0, 0 ] };
	const iron = { tint: lin( 0x353834 ), data: IRON( .43, .65 ) };
	B.pushAt( L.head.x, 0, L.head.z, Math.atan2( -L.dir[1], L.dir[0] ) );
	// Exposed aggregate and a chipped, unequal end to the surviving flight.
	// These remnants provide no new support or handholds over the missing route.
	const edge = [ [-1.19,.3,.48,2.75],[-.82,.57,.12,2.31],[-.18,.44,.32,2.96],[.35,.87,.61,2.48],[.8,.49,.16,2.85],[1.19,.28,.66,2.4] ];
	for ( let i = 1; i < edge.length; i ++ ) {
		const a=edge[i-1],b=edge[i],at=[-run+a[1],y-a[2],a[0]],bt=[-run+b[1],y-b[2],b[0]],ab=[at[0],y-a[3],a[0]],bb=[bt[0],y-b[3],b[0]];
		poly(B,'landingConcrete',[at,ab,bb,bt],p=>[p[2],p[1]],{...fresh,face:[1,0,0]});
		poly(B,'landingConcrete',[[-run-.12,y,a[0]],at,bt,[-run-.12,y,b[0]]],p=>[p[0],p[2]],{...weathered,face:[0,1,0]});
		for(const [q,r]of [[at,ab],[bt,bb]])poly(B,'landingConcrete',[[-run-.12,q[1],q[2]],q,r,[-run-.12,r[1],r[2]]],p=>[p[0],p[1]],{...fresh,face:[0,0,q[2]]});
	}
	// Rail lengths remain attached to the last intact stanchions, bent down
	// toward the void. The regular paired lines visibly end at the fracture.
	const lastPost = .3 + Math.ceil((run-.3)/1.6)*1.6;
	const postY = L.steps.pts[Math.round(lastPost)][1];
	for ( const side of [-1,1] ) for ( const h of [.5,1] ) {
		const z=side*.93,tip=[-run+1.35,y-1.12+(h-.5)*.45,z+side*.28];
		B.rod('hard',[-lastPost,postY+h,z],[-run+.03,y+h-.2,z],.023,.023,{segs:6,...iron});
		B.rod('hard',[-run+.03,y+h-.2,z],tip,.023,.017,{segs:6,...iron});
	}
	// Fallen cast slabs and part of the iron derrick lie among the tidal rubble,
	// below the former platform. Their broad shapes remain visible as sets drain.
	B.box('landingConcrete',-15,-.18,2.4,3.7,3.4,3.1,{ry:.21,rz:.13,...fresh});
	B.box('landingConcrete',-10,-.38,-1.1,3.1,2.7,2.2,{ry:-.31,rx:.2,...weathered});
	B.box('landingConcrete',2.4,-.55,2.1,3.2,2.8,2.4,{ry:.4,rz:-.14,...fresh});
	B.rod('hard',[-16,1.25,2.5],[-12.1,.85,5.3],.17,.12,{segs:12,...iron});
	B.beam('hard',[-16,1.2,2.5],[-11.6,.35,1.2],.24,.25,iron);
	B.pop();
	return B;
}

// Keep the west works' concrete and derrick wire in the moving assembly. The
// generic moving-parts list does not include landingConcrete, so using that
// list here would render the iron fittings above an entirely invisible stage.
export function assembleWestLanding( parts, L, mats, bake = () => {} ) {
	const west = { upper: new Group(), lower: new Group(), broken: new Group() };
	for(const key of Object.keys(west))west[key].name=`west-landing-${key}`;
	west.broken.visible=false;
	const {run}=westLandingBreak(L),[dx,dz]=L.dir;
	const build = B => {
		if(!B)return [];
		const out=[];
		for(const [key,batch]of Object.entries(B.batches)) {
			const material=mats[key==='rope'?'hard':key];
			if(!material||!batch.vcount)continue;
			const geometry=batch.build();
			if(key==='rope') {
				const data=geometry.attributes.vdata.array;
				for(let i=0;i<data.length;i+=4){data[i+3]=2+data[i+1];data[i+1]=0;data[i+2]=0;}
			}
			const mesh=new Mesh(geometry,material);mesh.name=`west-landing-${key}`;
			mesh.castShadow=mesh.receiveShadow=true;mesh.onBeforeRender=bake;out.push(mesh);
		}
		return out;
	};
	for(const mesh of build(parts.westLanding)) {
		const p=mesh.geometry.attributes.position.array,indices=mesh.geometry.index.array,upper=[],lower=[];
		for(let i=0;i<indices.length;i+=3) {
			let seaward=-Infinity;
			for(let j=0;j<3;j++){const k=indices[i+j]*3;seaward=Math.max(seaward,(p[k]-L.head.x)*dx+(p[k+2]-L.head.z)*dz);}
			const out=seaward>-run+.01?lower:upper;out.push(indices[i],indices[i+1],indices[i+2]);
		}
		for(const [indices,dest]of [[upper,west.upper],[lower,west.lower]]) {
			if(!indices.length)continue;
			const g=mesh.geometry.clone();g.setIndex(indices);g.computeBoundingSphere();
			const part=new Mesh(g,mesh.material);part.name=mesh.name;part.castShadow=part.receiveShadow=true;part.onBeforeRender=bake;dest.add(part);
		}
	}
	for(const mesh of build(parts.westLandingBroken))west.broken.add(mesh);
	return west;
}

// The station's moving parts as meshes, after the village is assembled (its materials and texture bake):
// the lantern's glass (blended), the lens (turning: src/station/Lamp.js), the machine's crank, the doors
// and the gate (each a group turned about its hinge; door.open 0..1). Returns { lens, crank, doors, glass,
// lensMaterial }; village.station.moving holds it.
export function assembleStation( village ) {

	const S = village.station, parts = S.parts, mats = village.materials;
	// Clear panes share the timber batch (pattern 9). Let sunlight through the
	// glass while the separate sash, reveals and furniture still cast shadows.
	mats.wood.shadow = 'return in.vs.vData.z < 8.5;';
	// The 1901 station was newly built. Keep rubble detail, soften plaster trowel relief and grime.
	mats.stone.uniforms.maintenance.value = 1;
	mats.hard.uniforms.maintenance.value = 1;
	const bake = () => village.textures.bake();
	const meshes = ( Bd, origin = null ) => {

		const out = [];
		const glass = Bd.batches.glass;
		if ( glass ) {

			delete Bd.batches.glass;
			Bd.batch( 'wood' ).append( glass, ( d ) => [ d[ 0 ], d[ 1 ], 9, d[ 2 ] ] );

		}

		for ( const key of [ 'wood', 'hard', 'stationMasonry', 'stationTimber' ] ) {

			const b = Bd.batches[ key ];
			if ( ! b || b.vcount === 0 ) continue;
			const geo = b.build();
			if ( origin ) geo.translate( - origin.x, - origin.y, - origin.z );
			geo.computeBoundingSphere();
			const mesh = new Mesh( geo, mats[ key ] );
			mesh.name = 'station_part_' + key;
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			mesh.onBeforeRender = bake;
			out.push( mesh );

		}

		return out;

	};

	const group = new Group();
	group.name = 'station_parts';
	const westLanding = assembleWestLanding( parts, S.landings.west, mats, bake );
	group.add(westLanding.upper,westLanding.lower,westLanding.broken);
	const yardFence = assembleYardFence( parts, createStationIron( village.textures.textures ), bake );
	if ( yardFence ) group.add( yardFence );
	const weightCover = new Group();
	weightCover.name = 'station-weightway-cover';
	if ( parts.weightCover ) for ( const mesh of meshes( parts.weightCover ) ) weightCover.add( mesh );
	group.add( weightCover );

	// the lantern's glazing
	const glassMaterial = createLanternGlass();
	for(const [key,material] of [['roomLampGlass',roomLampGlassMaterial()],['roomLampFlame',roomLampFlameMaterial()]]) {
		if(!parts[key]) { material.dispose(); continue; }
		const roomSurface = new Mesh(parts[key].build(),material);
		roomSurface.name=key; roomSurface.castShadow=false; roomSurface.receiveShadow=true;
		group.add(roomSurface);
	}
	const glass = new Mesh( parts.glass.batches.glass.build(), glassMaterial );
	glass.name = 'station-glass';
	glass.castShadow = false;
	group.add( glass );

	// the lens: brass frame (village hard) and the glass drum (the lens material), turning together
	const lensMaterial = createLensMaterial();
	const burnerMaterial = createBurnerFlameMaterial();
	const burnerFlame = new Mesh( parts.flame.batches.flame.build(), burnerMaterial );
	burnerFlame.name = 'fixed-paraffin-flame';
	group.add( burnerFlame );
	const lens = new Group();
	lens.name = 'station_lens';
	lens.position.copy( parts.lens.position );
	for ( const m of meshes( parts.lens.B ) ) lens.add( m );
	const drum = new Mesh( parts.lens.glass.batches.lens.build(), lensMaterial );
	drum.name = 'station_lens_glass';
	drum.castShadow = false;
	lens.add( drum );
	let servicePanel = null;
	if ( parts.servicePanel ) {
		servicePanel = new Group(); servicePanel.name = 'reconstructed-optic-service-panel';
		servicePanel.add( new Mesh( parts.servicePanel.glass.batches.lens.build(), lensMaterial ) );
		lens.add( servicePanel );
	}
	group.add( lens );

	// the machine's crank: turns about the winding square (its local z, out of the cabinet)
	const crankBase = new Group();
	crankBase.position.copy( parts.crank.position );
	crankBase.rotation.y = parts.crank.ry;
	const crank = new Group();
	for ( const m of meshes( parts.crank.B ) ) crank.add( m );
	crankBase.add( crank );
	group.add( crankBase );

	// the telescope on the lantern's sill
	const telescope = new Group();
	telescope.position.copy( parts.telescope.position );
	telescope.rotation.y = parts.telescope.ry;
	for ( const m of meshes( parts.telescope.B ) ) telescope.add( m );
	group.add( telescope );

	// doors and the gate
	const doors = parts.doors.map( ( d ) => {

		const g = new Group();
		g.name = 'station_door_' + d.name;
		g.position.copy( d.hinge );
		g.rotation.y = d.ry;
		for ( const m of meshes( d.B ) ) g.add( m );
		d.B = null;
		d.obj = g;
		group.add( g );
		return d;

	} );

	village.group.add( group );
	const smoke = new ChimneySmoke( KITCHEN.chimney );
	group.add( smoke.group );
	const haulingChains = {};
	for ( const [ name, chain ] of Object.entries( parts.haulingChains ) ) {
		const g = new Group(); for ( const mesh of meshes( chain ) ) g.add( mesh );
		g.visible = name === 'loose'; haulingChains[ name ] = g; group.add( g );
	}
	const unpacking = {};
	for ( const [ name, B ] of Object.entries( parts.unpacking.builders ) ) {
		const g = new Group(); g.name = 'personal-kit-' + name;
		for ( const mesh of meshes( B ) ) g.add( mesh );
		g.visible = name === 'closed'; unpacking[ name ] = g; group.add( g );
	}
	// the signal lamp's moving parts, each a group turned or slid about its pivot (SignalLampStudy works them)
	let signalLamp = null;
	if ( parts.signalLamp ) {

		const SL = parts.signalLamp, root = new Group();
		root.name = 'signal-lamp-moving';
		root.position.copy( SL.position );
		root.rotation.y = SL.ry;
		const flameMaterial = createBurnerFlameMaterial(), glowMaterial = createBurnerFlameMaterial(), lampGlass = createLanternGlass();
		const raw = ( g ) => {

			const geo = new BufferGeometry();
			geo.setAttribute( 'position', new BufferAttribute( new Float32Array( g.p ), 3 ) );
			geo.setAttribute( 'normal', new BufferAttribute( new Float32Array( g.n ), 3 ) );
			geo.setAttribute( 'uv', new BufferAttribute( new Float32Array( g.uv ), 2 ) );
			geo.setIndex( new BufferAttribute( new Uint16Array( g.idx ), 1 ) );
			geo.computeBoundingSphere();
			return geo;

		};
		const groups = {};
		for ( const [ name, part ] of Object.entries( SL.parts ) ) {

			const g = new Group();
			g.name = 'signal-lamp-' + name;
			g.position.copy( part.pivot );
			g.userData.rest = part.pivot.clone();
			for ( const m of meshes( part.B ) ) g.add( m );
			for ( const [ k, data ] of Object.entries( part.raw ) ) {

				const mat = k === 'flame' ? ( name === 'lensGlow' ? glowMaterial : flameMaterial ) : lampGlass;
				const m = new Mesh( raw( data ), mat );
				m.name = 'signal-lamp-' + name + '-' + k;
				m.castShadow = false;
				g.add( m );

			}

			part.B = null;
			groups[ name ] = g;
			root.add( g );

		}

		groups.flame.visible = false;
		groups.lensGlow.visible = false;
		group.add( root );
		signalLamp = { group: root, parts: groups, flameMaterial, glowMaterial };

	}

	const balconyRail = new Group();
	balconyRail.name = 'balcony-rail-study-cutaway';
	if ( parts.balconyRail ) for ( const mesh of meshes( parts.balconyRail ) ) balconyRail.add( mesh );
	group.add( balconyRail );
	if ( parts.domesticCraft ) group.add( parts.domesticCraft.group );
	S.moving = { domesticCraft: parts.domesticCraft, group, lens, crank, doors, glass, lensMaterial, burnerMaterial, telescope, smoke, haulingChains, weightCover, unpacking, servicePanel, signalLamp, balconyRail, westLanding };
	return S.moving;

}

// A door's swing toward its target (open 0..1). The gallery keeps a solid moving
// leaf; the other doors retain their opening blocker while mostly closed.
export function updateDoor( d, dt ) {

	const k = 1 - Math.exp( - dt * 3.5 );
	d.open += ( d.target - d.open ) * k;
	if ( Math.abs( d.target - d.open ) < 1e-3 ) d.open = d.target;
	if ( d.obj ) d.obj.rotation.y = d.ry + d.open * d.swing;
	if ( d.leafCollision ) {
		// Keep the same solid leaf throughout its swing. A vanished collider let
		// players pass through the visible door once it was only a third open.
		const angle = d.ry + d.open * d.swing;
		const c = Math.cos( angle ), s = Math.sin( angle );
		d.block.rotY = angle;
		d.block.cos = c; d.block.sin = s;
		d.block.center.set( d.hinge.x + c * d.width / 2, d.hinge.y + d.height / 2, d.hinge.z - s * d.width / 2 );
		d.block.solid = true;
	} else d.block.solid = d.open < 0.35;

}
