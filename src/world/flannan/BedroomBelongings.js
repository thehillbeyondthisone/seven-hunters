import { HARD, lin, WOOD } from '../Props.js';
import { clothSurface } from './InteriorCraft.js';
import { roomCraft } from './RoomCraft.js';

// Fictional habits in the two reconstructed bedrooms. Nothing is signed,
// dated, or offered as evidence for the December disappearance.
const matte = ( color, roughness = .94 ) => ( { tint: lin( color ), data: HARD( .39, 0, 0, roughness ) } );
const cream = matte( 0xddd1ad ), graphite = matte( 0x52514a );
const oxblood = matte( 0x783f34, .68 ), indigo = matte( 0x394d59 );
const sole = matte( 0x28211b, .73 ), leather = matte( 0x523b2c, .48 );
const brass = { tint: lin( 0xb4995d ), data: HARD( .43, .02, .78, .42 ) };
const cedar = { tint: lin( 0xa37b50 ), data: WOOD( .46, .03 ) };

function boots( B, neat ) {
	for ( const side of [ -1, 1 ] ) {
		B.pushAt( side * .092, 0, 1.47 + ( neat ? 0 : side * .046 ), side * ( neat ? .03 : .28 ) );
		B.cyl( 'hard', 0, 0, -.083, .054, .05, .025, { sz: 1.25, ...sole } );
		B.lathe( 'hard', 0, .008, 0, [ [ .062, 0 ], [ .067, .01 ], [ .065, .029 ], [ 0, .029 ] ], { sz: 2.33, ...sole } );
		B.lathe( 'hard', 0, .034, .008, [ [ .064, 0 ], [ .061, .041 ], [ .05, .058 ], [ 0, .067 ] ], { sz: 2.22, ...leather } );
		B.lathe( 'hard', 0, .038, -.067, [ [ .058, 0 ], [ .056, .09 ], [ .063, .172 ], [ .057, .175 ], [ .053, .13 ], [ 0, .128 ] ], { sz: 1.24, ...leather } );
		B.cyl( 'hard', 0, .167, -.067, .054, .054, .003, { sz: 1.24, ...sole } );
		for ( let i = 0; i < 4; i ++ ) for ( const edge of [ -1, 1 ] ) {
			const y = .111 + .021 * i, z = .002 + i * .002;
			B.rod( 'hard', [ edge * .022, y, z ], [ -edge * .022, y + .021, z + .003 ], .0023, .0023, { segs: 4, ...sole } );
		}
		B.pop();
	}
}

function reader( B ) {
	// A worn clothbound book. A scrap of paper protrudes between the leaves,
	// visible from the chair and the door just as the belongings passage says.
	B.pushAt( .12, 0, -.054, -.19 );
	for ( const y of [ .0025, .041 ] ) B.box( 'hard', 0, y, 0, .173, .005, .243, oxblood );
	B.box( 'hard', .082, .022, 0, .013, .042, .243, oxblood );
	for ( const z of [ -.095, -.083, .083, .095 ] ) B.box( 'hard', .082, .022, z, .015, .045, .003, brass );
	B.box( 'hard', 0, .021, 0, .161, .034, .232, cream );
	B.box( 'hard', -.022, .024, -.131, .033, .0018, .1, { ...cream, ry: .07 } );
	B.box( 'hard', 0, .0439, .04, .085, .001, .047, brass );
	B.box( 'hard', 0, .0445, .04, .081, .001, .043, oxblood );
	B.pop();

	roomCraft( B, 'foldedCloth', -.219, .002, .021, { sy: 1.5, ry: .065 } );
	// A bobbin in the same red as the blanket and a few saved cuff buttons.
	B.lathe( 'stationTimber', .379, 0, .118, [ [ .026, 0 ], [ .026, .006 ], [ .014, .007 ], [ .014, .051 ], [ .026, .052 ], [ .026, .058 ], [ 0, .058 ] ], cedar );
	B.cyl( 'hard', .379, .007, .118, .021, .022, .044, { segs: 14, ...oxblood } );
	for ( const [ x, z ] of [ [ .354, .04 ], [ .388, .017 ], [ .416, .043 ] ] ) {
		B.cyl( 'hard', x, 0, z, .011, .012, .003, cream );
		for ( const dx of [ -.003, .003 ] ) B.cyl( 'hard', x + dx, .003, z, .0014, .0014, .001, sole );
	}
}

function reckoner( B ) {
	// Ruled sheets with grouped tally marks and a short, sharpened pencil.
	for ( let i = 0; i < 3; i ++ ) B.box( 'hard', .004 * i, .002 + i * .003, 0, .22, .003, .308, { ...cream, ry: .018 * ( i - 2 ) } );
	for ( const x of [ -.041, .025, .092 ] ) B.box( 'hard', x, .0098, 0, .001, .0006, .26, indigo );
	for ( let row = 0; row < 6; row ++ ) {
		const z = .105 - row * .036;
		B.box( 'hard', .008, .0098, z - .012, .19, .0006, .001, indigo );
		for ( let i = 0; i < 2 + row % 4; i ++ ) {
			B.box( 'hard', .043 + i * .009, .0102, z, .0018, .0008, .016, { ...graphite, ry: .15 + .03 * i } );
		}
	}
	B.rod( 'stationTimber', [ -.23, .005, -.12 ], [ -.14, .005, -.018 ], .005, .005, { ...cedar, segs: 6 } );
	B.rod( 'hard', [ -.14, .005, -.018 ], [ -.13, .005, -.006 ], .005, .001, { ...graphite, segs: 6 } );
	roomCraft( B, 'inkpot', -.362, 0, .162, { ry: Math.PI } );
	roomCraft( B, 'foldedCloth', .355, .002, .08, {}, { linen: indigo } );
}

// Keep every item in the station's existing static batches.
export function bedroomBelongings( B, x, floor, west ) {
	B.pushAt( x, floor, 0 );
	boots( B, west );
	const color = west ? oxblood : indigo;
	const spread = ( u, v ) => {
		const edge = Math.max( 0, Math.abs( u - .5 ) - .44 ) / .06;
		return [ ( u - .5 ) * 1.62, .594 + .008 * Math.cos( u * 27 + v * 6 ) - edge * .129,
			-.39 + v * 1.44 + ( west ? .009 : .055 ) * Math.sin( u * 6 ) ];
	};
	clothSurface( B, spread, color, 30, 14 );
	for ( const start of [ .845, .88 ] ) clothSurface( B, ( u, v ) => {
		const p = spread( u, start + .012 * v );
		p[ 1 ] += .004;
		return p;
	}, cream, 30, 1 );
	roomCraft( B, 'foldedCloth', 0, .58, -.632, { sx: 2.5, sy: 2.1, sz: 1.42, ry: west ? 0 : -.12 } );
	B.pushAt( -1.3, .75, 4.75 );
	if ( west ) reader( B ); else reckoner( B );
	B.pop();
	B.pop();
}
