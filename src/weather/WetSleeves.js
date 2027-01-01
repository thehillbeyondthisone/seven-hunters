import { Mesh, SphereGeometry, Vector3 } from '../engine/index.js';
import { ShaderModule, UniformBlock, LAYERS } from '../engine/webgpu.js';
import { physical } from '../materials/Materials.js';

// The forearm shares its original cloth shader with the keeper's camera,
// hands and other props. Keep the water treatment private to the four sleeves.
export class WetSleeves {
	constructor( keeper ) {
		this.keeper = keeper;
		const cloth = keeper.hands[ 0 ].sleeve.material.clone();
		cloth.name = 'Keeper wet wool';
		// First-person equipment is hidden aboard. The crossing finishes
		// preparing these materials before control returns on the landing.
		cloth.userData = { ...cloth.userData, warmup: 'station' };
		this.params = new UniformBlock( 'CuffParams', { moisture: [ 'f32', 0 ] } );
		cloth.modules = [ ...cloth.modules, new ShaderModule( {
			name: 'cuffMoisture', uniforms: this.params, uniformName: 'cuff',
		} ) ];
		cloth.surface += /* wgsl */`
		// Water darkens wool and smooths compressed fibres. Keep the baked
		// detail attached to the moving arm, with a soft sheen on high spots.
		let soaked = cuff.moisture * mix( .72, 1., smoothstep( .24, .82, detail.a ) );
		s.albedo *= 1. - .48 * soaked;
		s.roughness = mix( s.roughness, .38 + detail.b * .12, soaked );
`;
		for ( const hand of keeper.hands ) hand.sleeve.material = hand.upperSleeve.material = cloth;
		this.drop = new Mesh( new SphereGeometry( 1, 7, 5 ), physical( {
			name: 'Cuff drip', color: 0xa1b7bb, roughness: .06, transparent: true, opacity: .56,
			depthWrite: false, velocityWeight: 0, underwaterLighting: 'none',
		} ) );
		this.drop.layers.set( LAYERS.TRANSPARENT );
		this.drop.material.userData.warmup = 'station';
		this.drop.castShadow = false;
		this.velocity = new Vector3();
		keeper.group.add( this.drop );
		this.reset();
	}
	reset() {
		this.params.fields.moisture.value = 0;
		this.drop.visible = false;
		this.returnTime = 30;
		this.outdoors = false;
		this.side = 0;
	}
	update( dt, player, rain, inside ) {
		if ( !( dt > 0 ) ) return;
		const wet = this.params.fields.moisture;
		const target = inside ? 0 : Math.sqrt( Math.max( 0, rain ) );
		wet.value += ( target - wet.value ) * ( 1 - Math.exp( -dt / ( target > wet.value ? 4 : 42 ) ) );
		if ( this.outdoors && inside ) { this.returnTime = 0; this.next = .42; }
		this.outdoors = !inside;
		this.returnTime += dt;
		const drop = this.drop;
		if ( !this.keeper.group.visible || !inside ) { drop.visible = false; return; }
		if ( drop.visible ) {
			drop.position.addScaledVector( this.velocity, dt );
			drop.position.y -= 4.905 * dt * dt;
			this.velocity.y -= 9.81 * dt;
			drop.scale.y = .004 + Math.min( .005, -this.velocity.y * .002 );
			if ( drop.position.y <= player.position.y || this.velocity.y < -5 ) drop.visible = false;
		}
		if ( wet.value < .2 || this.returnTime > 9 || this.returnTime < this.next || drop.visible ) return;
		const { hands } = this.keeper;
		const hand = hands[ this.side ].sleeve.visible ? hands[ this.side ] : hands[ 1 - this.side ];
		if ( !hand.sleeve.visible ) return;
		// Spawn at the last visible cuff in world space. Once free, a drop
		// retains some walking momentum and falls independently of the hand.
		drop.position.copy( hand.sleeve.position );
		drop.position.y -= .058;
		drop.scale.set( .0028, .004, .0028 );
		this.velocity.set( ( player.velocity?.x || 0 ) * .64, -.08, ( player.velocity?.z || 0 ) * .64 );
		drop.visible = true;
		this.side = 1 - this.side;
		this.next = this.returnTime + 1.25 + this.returnTime * .38;
	}
}
