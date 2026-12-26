import { MathUtils, Quaternion, Vector3 } from '../engine/index.js';
import { TOWER } from '../world/flannan/Station.js';

const Y = new Vector3( 0, 1, 0 ), Z = new Vector3( 0, 0, 1 );
const q = new Quaternion(), to = new Vector3(), pos = new Vector3();
const ease = MathUtils.smoothstep;

// KeeperSafety uses broad anchors so the controls are forgiving in the surf.
// Project onto the real sloping top bar between the two nearest stanchions,
// rather than snapping the hand to the centre of that gameplay volume.
function landingHold( app, name ) {
	const route = app.terrainData?.landing( name );
	if ( ! route ) return null;
	const { dir: [ dx, dz ], head, steps: { pts } } = route, eye = app.camera.position;
	const along = ( head.x - eye.x ) * dx + ( head.z - eye.z ) * dz;
	const start = .3 + 1.6 * Math.floor( ( along - .3 ) / 1.6 );
	if ( start < .299 || start + 1.6 > pts.length - 1 ) return null;
	const point = t => {
		const i = Math.floor( t ), y = pts[ i ][ 1 ] + ( pts[ i + 1 ][ 1 ] - pts[ i ][ 1 ] ) * ( t - i );
		return new Vector3( head.x - t * dx - .93 * dz, y + 1, head.z - t * dz + .93 * dx );
	};
	const at = point( start ), end = point( start + 1.6 );
	const axis = end.clone().sub( at ).normalize();
	at.lerp( end, MathUtils.clamp( ( along - start ) / 1.6, .08, .92 ) );
	if ( eye.distanceTo( at ) > 1.23 ) return null;
	return { at, rotation: new Quaternion().setFromUnitVectors( Z, axis ), t: 0, landing: true };
}

// Single free-hand gestures. The right hand can keep carrying the lantern.
// All targets live in world space so the hand stays on the hardware when
// looking around. Neither the camera nor the gameplay colliders are driven here.
export class KeeperReach {
	constructor( hands ) {
		this.hands = hands;
		this.app = hands.app;
		this.reset();
	}

	reset() {
		this.door = null;
		this.rail = null;
		this.dwell = 0;
		this.hands.braced = this.hands.doorGrip = false;
	}

	doorUse( door ) {
		if ( ! door?.obj || door.name === 'gate' || door.name === 'southGate' ) return;
		const eye = this.app.camera.position, leaf = door.obj;
		leaf.updateWorldMatrix( true, false );
		const face = leaf.worldToLocal( to.copy( eye ) ).z >= 0 ? 1 : -1;
		// Both hardware families use StationCraft's 105 mm setback. Latch
		// heights are measured from the foot of the leaf.
		const knob = new Vector3( door.width - .105, door.name === 'gallery' ? door.height * .5 : .98, face * .065 );
		if ( leaf.localToWorld( pos.copy( knob ) ).distanceTo( eye ) > 1.28 ) return;
		this.door = { leaf, face, knob, t: 0 };
	}

	reach( k, rotation, elbowGuide = null ) {
		const cam = this.app.camera;
		if ( k <= 0 || pos.distanceTo( cam.position ) > 1.32 ) return false;
		to.set( -.22, -.56, -.18 ).applyQuaternion( cam.quaternion ).add( cam.position );
		if ( elbowGuide ) elbowGuide.lerp( to, 1 - k ).lerp( cam.position, .32 * ( 1 - k ) );
		pos.lerp( to, 1 - k );
		this.hands.grip( 0, pos, rotation, elbowGuide );
		return this.hands.hands[ 0 ].group.visible;
	}

	update( dt ) {
		const hands = this.hands, cam = this.app.camera, lamp = this.app.handLamp;
		hands.doorGrip = hands.braced = false;
		if ( this.door ) {
			const d = this.door;
			d.t += dt;
			this.rail = null;
			this.dwell = 0;
			d.leaf.localToWorld( pos.copy( d.knob ) );
			const k = ease( d.t, 0, .115 ) * ( 1 - ease( d.t, .215, .425 ) );
			d.leaf.getWorldQuaternion( q );
			if ( d.face < 0 ) q.multiply( new Quaternion().setFromAxisAngle( Y, Math.PI ) );
			q.multiply( new Quaternion().setFromAxisAngle( Z, d.face < 0 ? .44 + .42 * k : -.42 * k ) );
			// Release if the leaf swings out of reach or past the camera.
			if ( d.t >= .425 || to.copy( cam.position ).sub( pos ).dot( Z.clone().applyQuaternion( q ) ) < -.02 ) {
				this.door = null;
				return;
			}
			const guide = d.leaf.localToWorld( new Vector3( d.knob.x - .115, d.knob.y - .193, d.face * .37 ) );
			if ( this.reach( k, q, guide ) ) {
				hands.mode = 'door';
				hands.doorGrip = k > .95;
			}
			return;
		}
		if ( lamp?.wickLift > .08 && lamp.group.visible ) {
			this.rail = null;
			this.dwell = 0;
			const k = ease( lamp.wickLift, .08, 1 );
			// Cup the base from the free side as the wick is adjusted.
			lamp.group.localToWorld( pos.set( -.075, .081, .045 ) );
			to.set( -.24, -.6, -.22 ).applyQuaternion( cam.quaternion ).add( cam.position );
			pos.lerp( to, 1 - k );
			lamp.group.getWorldQuaternion( q );
			q.multiply( new Quaternion().setFromAxisAngle( Y, -1.26 ) );
			hands.place( 0, pos, q, 'pinch' );
			hands.windingArm( 0 );
			hands.mode = 'wick';
			return;
		}
		const eye = cam.position, r = Math.hypot( eye.x, eye.z ), rail = TOWER.gallery.rail;
		const v = this.app.player?.velocity;
		const brace = this.app.keeperSafety?.state === 'braced' && this.app.keeperSafety.brace;
		if ( brace?.intact && ! this.rail ) this.rail = landingHold( this.app, brace.name );
		if ( this.rail?.landing ) {
			const hold = this.rail;
			if ( ! brace?.intact || eye.distanceTo( hold.at ) > 1.3 ) { this.rail = null; return; }
			hold.t = Math.min( 1, hold.t + dt / .21 );
			pos.copy( hold.at );
			if ( this.reach( ease( hold.t, 0, 1 ), hold.rotation ) ) {
				hands.mode = 'rail';
				hands.braced = hold.t >= .95;
			}
			return;
		}
		if ( r < rail - .68 || r > rail || Math.abs( eye.y - TOWER.deck - 1.62 ) > .23 ) {
			this.rail = null;
			this.dwell = 0;
			return;
		}
		to.set( 0, 0, -1 ).applyQuaternion( cam.quaternion );
		const outward = ( to.x * eye.x + to.z * eye.z ) / r;
		const settled = ( ! v || Math.hypot( v.x, v.z ) < .16 ) && outward > .52;
		this.dwell = settled ? this.dwell + dt : 0;
		if ( ! this.rail && this.dwell > .35 ) {
			// Plant the hand once, slightly left of the body. It must not slide
			// along the rail as the player turns their head.
			const a = Math.atan2( eye.z, eye.x ) - .22 / rail;
			this.rail = { at: new Vector3( Math.cos( a ) * rail, TOWER.deck + 1.06, Math.sin( a ) * rail ),
				rotation: new Quaternion().setFromAxisAngle( Y, -a ), t: 0 };
		}
		if ( ! this.rail ) return;
		const hold = this.rail;
		hold.t = MathUtils.clamp( hold.t + dt * ( settled ? 3.3 : -5 ), 0, 1 );
		if ( ! hold.t ) { this.rail = null; return; }
		pos.copy( hold.at );
		if ( this.reach( ease( hold.t, 0, 1 ), hold.rotation ) ) {
			hands.mode = 'rail';
			hands.braced = hold.t >= .95;
		}
	}
}

// The held scope shares the sill instrument's meshes and finishes. Let the
// existing optics control the raise, magnification and mask on both inputs.
export function moveTelescope( hands, instrument, mask ) {
	const cam = hands.app.camera;
	if ( ! hands.scope ) {
		hands.scope = instrument.clone();
		hands.scope.name = 'held-telescope';
		hands.scope.traverse( m => { m.castShadow = false; } );
		hands.group.add( hands.scope );
	}
	const scope = hands.scope, k = ease( mask, 0, .87 );
	scope.visible = true;
	scope.position.set( .22 * ( 1 - k ), -.047 - .5 * ( 1 - k ) ** 2, -.7 + .15 * k )
		.applyQuaternion( cam.quaternion ).add( cam.position );
	scope.quaternion.copy( cam.quaternion ).multiply( q.setFromAxisAngle( Y, -Math.PI / 2 + .58 * ( 1 - k ) ) );
	for ( const side of [ 0, 1 ] ) {
		scope.localToWorld( pos.set( side ? .204 : -.092, 0, 0 ) );
		// The telescope's long axis is X. The existing hand closes around Z.
		q.copy( scope.quaternion ).multiply( new Quaternion().setFromAxisAngle( Y, Math.PI / 2 ) );
		hands.grip( side, pos, q );
	}
}
