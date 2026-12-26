import assert from 'node:assert/strict';
import { Group, Mesh, PerspectiveCamera, Vector3 } from '../src/engine/index.js';
import { KeeperHands } from '../src/player/KeeperHands.js';
import { HandLamp } from '../src/station/HandLamp.js';
import { TOWER, updateDoor } from '../src/world/flannan/Station.js';
import { bedroomBelongings } from '../src/world/flannan/BedroomBelongings.js';
import { Builder } from '../src/world/village/GeoBuilder.js';
import { KEEPER_HAND_POSES } from '../src/world/flannan/KeeperHandPosesModel.js';

const camera = new PerspectiveCamera( 65, 16 / 9, .1, 150000 );
const scene = new Group(), lamp = new HandLamp(), telescope = new Group();
telescope.add( new Mesh() ); telescope.visible = false;
scene.add( camera, lamp.group, telescope );
const story = { ui: { open: false }, interact: {}, moving: { telescope }, hasTelescope: true };
const app = { camera, scene, story, handLamp: lamp, input: { down: () => false }, settings: {} };
const hands = new KeeperHands( app );
const frame = ( dt = 1 / 60 ) => { lamp.update( dt, camera ); hands.update( dt ); };

// Only a table pickup animates, while saves restore immediately.
camera.position.set( 0, 1.62, 0 );
lamp.setRest( new Vector3( .2, .75, -.74 ) );
lamp.carried = true; lamp.liftFromTable( camera.position ); frame( 0 );
assert.ok( lamp.group.position.distanceTo( lamp.rest.position ) < 1e-6 );
frame( .24 ); assert.ok( lamp.group.position.y > .85 );
frame( .24 ); assert.equal( lamp._pickup, null );
lamp.lit = true; lamp.adjustWick(); frame( .3 );
assert.equal( hands.mode, 'wick' );
assert.ok( hands.hands.every( h => h.group.visible ) );
assert.ok( lamp.lightPosition.distanceTo( lamp.group.localToWorld( new Vector3( 0, .13, 0 ) ) ) < 1e-6 );
lamp.load( { carried: true, lit: true } ); frame();
assert.equal( hands.mode, 'lantern' );

// The free hand remains on the moving hardware while the other carries the lamp.
const leaf = { name: 'house', obj: new Group(), width: 1, height: 2.08, open: 0, target: 1, ry: 0, swing: -.9, block: {} };
leaf.obj.position.set( -.975, 0, -.72 ); scene.add( leaf.obj );
hands.reachDoor( leaf );
for ( let i = 0; i < 12; i ++ ) { updateDoor( leaf, 1 / 60 ); frame(); }
assert.equal( hands.mode, 'door' ); assert.equal( hands.doorGrip, true );
assert.equal( hands.hands[ 1 ].pose, 'lanternBail' );
const knob = leaf.obj.localToWorld( new Vector3( .895, .98, .065 ) );
assert.ok( hands.hands[ 0 ].group.position.distanceTo( knob ) < 1e-6 );
assert.ok( Math.abs( hands.hands[ 0 ].sleeve.scale.y * .28 - .32 ) < 1e-6 );
frame( .3 ); assert.equal( hands.doorGrip, false );
camera.position.x = 5; hands.reachDoor( leaf ); frame( .15 );
assert.equal( hands.mode, 'lantern', 'a distant use never stretches the arm' );

lamp.carried = false;
camera.position.set( 3.24, TOWER.deck + 1.62, 0 );
camera.lookAt( new Vector3( 3.8, TOWER.deck + 1.06, 0 ) );
for ( let i = 0; i < 46; i ++ ) frame();
assert.equal( hands.braced, true );
const anchor = hands.hands[ 0 ].group.position.clone();
assert.ok( Math.abs( Math.hypot( anchor.x, anchor.z ) - TOWER.gallery.rail ) < 1e-6 );
camera.lookAt( new Vector3( 3.9, TOWER.deck + 1.1, .2 ) ); frame();
assert.ok( hands.hands[ 0 ].group.position.distanceTo( anchor ) < 1e-6 );
app.settings.cameraBob = false; frame();
assert.equal( hands.mode, 'hidden' ); assert.equal( hands.braced, false );
app.settings.cameraBob = true;

app.keeperSafety = { state: 'braced', brace: { intact: true, name: 'east' } };
app.terrainData = { landing: () => ( { head: { x: 0, z: 0 }, dir: [ 1, 0 ],
	steps: { pts: Array.from( { length: 15 }, ( _, i ) => [ -i, i * .25 ] ) } } ) };
camera.position.set( -5.83, 1.62 + 5.83 * .25, .34 );
camera.lookAt( new Vector3( -5.83, 1 + 5.83 * .25, .93 ) ); frame( .25 );
assert.ok( hands.braced );
assert.ok( hands.hands[ 0 ].group.position.distanceTo( new Vector3( -5.83, 1 + 5.83 * .25, .93 ) ) < 1e-6 );
app.keeperSafety.brace.intact = false; frame();
assert.equal( hands.braced, false, 'a damaged rail releases the hand' );
app.keeperSafety = null;

story.tel = story._scopeMask = .55; frame();
assert.equal( hands.mode, 'telescope' );
assert.ok( hands.hands.every( h => h.group.visible ) );
assert.equal( telescope.visible, false, 'the sill stays empty during a raise' );
assert.equal( hands.scope.children[ 0 ].geometry, telescope.children[ 0 ].geometry );
story.tel = story._scopeMask = .99; frame();
assert.equal( hands.mode, 'hidden', 'the optical view stays unobstructed' );
story.tel = story._scopeMask = .3; app.isVRPreview = true; frame();
assert.equal( hands.mode, 'hidden' );
app.isVRPreview = false; story.tel = story._scopeMask = 0;

story.photography = { equipped: true };
app.input.down = () => true;
story.interact.current = { id: 'filmWind', hold: 1.2 };
let last = 0;
for ( let i = 0; i <= 72; i ++ ) {
	story.interact.held = i / 60; frame();
	assert.ok( hands.key.rotation.x >= last, 'the key holds between strokes' );
	last = hands.key.rotation.x;
}
assert.ok( Math.abs( last - Math.PI ) < 1e-5 );
story.interact.current = { id: 'photo-view', hold: .7 };
story.interact.held = .1; frame();
const { shutter, shutterTravel } = KEEPER_HAND_POSES.attachments.camera;
assert.equal( hands.shutter.position.y, shutter[ 1 ] );
story.interact.held = .69; frame();
assert.equal( hands.shutter.position.y, shutter[ 1 ] - shutterTravel );
story.photography.capturing = true; frame();
assert.equal( hands.mode, 'hidden', 'no equipment in the negative' );

const rooms = [];
for ( const west of [ true, false ] ) {
	const B = new Builder();
	bedroomBelongings( B, 0, 0, west );
	const keys = Object.keys( B.batches ).sort();
	assert.deepEqual( keys, [ 'hard', 'stationTimber' ] );
	const keysGeometry = keys.map( k => B.batches[ k ].build() );
	for ( const g of keysGeometry ) assert.ok( g.attributes.position.array.every( Number.isFinite ) );
	rooms.push( keysGeometry[ 0 ].attributes.position.count );
}
assert.notEqual( rooms[ 0 ], rooms[ 1 ] );
console.log( 'Keeper gestures, equipment suppression, real contacts, one-way film advance and distinct bedroom batches passed.' );
