// Real gallery passage and collision throughout the visible door's swing.
import assert from 'node:assert/strict';
import { fixture, TOWER as T, E } from './helpers/morning-fixture.mjs';
import { updateDoor } from '../src/world/flannan/Station.js';
import { Colliders } from '../src/world/Colliders.js';

const f = await fixture(), { player, keys, place } = f;
const d = f.st.parts.doors.find( door => door.name === 'gallery' );
const at = ( r, a = T.galleryDoor ) => [ r * Math.cos( a ), r * Math.sin( a ) ];
const radius = () => Math.hypot( player.position.x, player.position.z );
const lane = ( T.gallery.ledgeOuter + T.gallery.rail - T.gallery.railTube ) / 2;
d.obj = new E.Group();
const originalCenter = d.center.clone();
assert( Math.hypot( d.hinge.x, d.hinge.z ) > T.gallery.wallOuter, 'hinge clears the current drum, rather than the old narrow drum' );

function walk( target, fps, blocked = false ) {
	keys.add( 'KeyW' );
	let reached = false;
	for ( let i = 0; i < fps * 4; i++ ) {
		const dx = target[ 0 ] - player.position.x, dz = target[ 1 ] - player.position.z;
		if ( Math.hypot( dx, dz ) < .055 ) { reached = true; break; }
		player.yaw = Math.atan2( -dx, -dz ); player.update( 1 / fps );
		assert( Math.abs( player.position.y - T.deck ) < .015, 'doorway retains continuous floor support' );
	}
	keys.clear();
	assert.equal( reached, ! blocked, 'door traversal matches the visible door state' );
}

for ( const fps of [ 30, 60, 120 ] ) {
	d.open = d.target = 1; updateDoor( d, 0 );
	assert.equal( d.block.solid, true, 'fully open leaf remains solid' );
	for ( const direction of [ 1, -1 ] ) {
		const start = at( direction === 1 ? 1.8 : lane );
		place( start[ 0 ], T.deck, start[ 1 ] );
		walk( at( direction === 1 ? lane : 1.8 ), fps );
	}
	// Both ways around the balcony clear a leaf folded back against the drum.
	for ( const direction of [ 1, -1 ] ) {
		const start = at( lane ); place( start[ 0 ], T.deck, start[ 1 ] );
		for ( let i = 1; i <= 180; i++ ) walk( at( lane, T.galleryDoor + direction * i / 180 * Math.PI * 2 ), fps );
	}
	d.open = d.target = 0; updateDoor( d, 0 );
	const inside = at( 1.8 ); place( inside[ 0 ], T.deck, inside[ 1 ] );
	walk( at( lane ), fps, true ); assert( radius() < T.gallery.wallOuter, 'closed leaf retains the player indoors' );
	const outside = at( lane ); place( outside[ 0 ], T.deck, outside[ 1 ] );
	walk( at( 1.8 ), fps, true ); assert( radius() > T.gallery.wallOuter, 'closed leaf retains the player outdoors' );
}

// Probe the actual generated leaf box on both faces. In particular, 35% open
// used to disable this collider even though most of the visible door remained.
const leafOnly = new Colliders(); leafOnly.boxes.push( d.block );
for ( const fraction of [ 0, .2, .35, .5, .75, 1 ] ) {
	d.open = d.target = fraction; updateDoor( d, 0 );
	assert.equal( d.obj.rotation.y, d.block.rotY, 'render and collision share the same hinge angle' );
	assert.equal( d.block.solid, true, 'leaf never disappears from collision' );
	assert( d.center.distanceTo( originalCenter ) < 1e-9, 'interaction and sound anchor stay at the doorway' );
	for ( const side of [ -1, 1 ] ) {
		const normal = new E.Vector3( d.block.sin, 0, d.block.cos ).multiplyScalar( side );
		const p = d.block.center.clone().addScaledVector( normal, .02 ); p.y = T.deck;
		assert.equal( leafOnly.resolveCapsule( p, .3, 1.75, .4 ), true, 'visible leaf prevents body clipping at every tested swing' );
		const delta = p.clone().sub( d.block.center );
		assert( delta.x * normal.x + delta.z * normal.z >= .3399, 'capsule clears the real leaf thickness' );
		const eye = d.block.center.clone().addScaledVector( normal, .5 );
		assert( Math.abs( leafOnly.raycast( eye, normal.clone().multiplyScalar( -1 ), 1 ) - .46 ) < 1e-6, 'camera occlusion also follows the moving leaf' );
	}
}
// With the door folded back, the whole balcony lane and the signal lamp stay usable:
// the leaf once stood out far enough to push the keeper off the lamp's stand.
d.open = d.target = 1; updateDoor( d, 0 );
const pushed = ( x, z ) => {
	const p = new E.Vector3( x, T.deck, z ); player.colliders.resolveCapsule( p, .3, 1.75, .4 );
	return Math.hypot( p.x - x, p.z - z );
};
assert( pushed( T.signalStand.x, T.signalStand.z ) < 1e-6, 'the open door leaves room to stand at the signal lamp' );
for ( const r of [ 3.1, 3.2, 3.3, 3.38 ] ) for ( let i = 0; i < 360; i ++ ) {
	const [ x, z ] = at( r, i / 180 * Math.PI ); assert( pushed( x, z ) < 1e-6, `balcony lane clear at r ${ r }, ${ i } degrees` );
}
// The parked leaf lies between the drum and the lane, and the cleaning ledge stops
// short of it: no ledge may pass through the visible door.
const ledge = player.colliders.rings.find( r => r.tag === 'lanternLedge' );
const [ gap ] = ledge.gaps, leafAngle = d.ry + d.swing;
for ( let i = 0; i <= 40; i ++ ) for ( const side of [ -1, 1 ] ) {
	const along = d.width * i / 40, off = side * .034;
	const x = d.hinge.x + Math.cos( leafAngle ) * along + Math.sin( leafAngle ) * off, z = d.hinge.z - Math.sin( leafAngle ) * along + Math.cos( leafAngle ) * off;
	const r = Math.hypot( x, z ), a = Math.atan2( z, x );
	assert( r > T.gallery.wallOuter, 'the folded leaf does not cut into the drum' );
	assert( r > T.gallery.ledgeOuter || a > gap[ 0 ] && a < gap[ 1 ], 'the folded leaf does not cut through the cleaning ledge' );
}
console.log( 'PASS gallery door: aligned drum/hinge, solid animated leaf, both-way passage and balcony loops at 30/60/120fps, closed obstruction, camera occlusion.' );
