import { Vector4 } from '../engine/index.js';
import { ShaderModule, UniformBlock } from '../engine/webgpu.js';
import { ROOM, TOWER } from '../world/flannan/Station.js';

const CAPACITY = 10;
const vectors = () => Array.from( { length: CAPACITY }, () => new Vector4( 0, 0, 0, 0 ) );

// Read the walker's real step resets, including when sound and bob are off.
// The xy pair is a position, zw the stride direction times remaining moisture.
export class WetBoots {
	constructor( material, weather ) {
		this.marks = vectors();
		this.params = new UniformBlock( 'BootParams', {
			marks: [ `vec4f[${ CAPACITY }]`, this.marks ],
			activeCount: [ 'u32', 0 ], threshold: [ 'f32', 0 ],
		} );
		this.reset();
		const module = new ShaderModule( {
			name: 'wetBoots', deps: [ weather ], uniforms: this.params, uniformName: 'boots',
			code: /* wgsl */`
fn trackedWater( p: vec2f ) -> f32 {
	let door = p - vec2f( ${ ROOM.door.x }, ${ ROOM.door.z } );
	// Uneven wet edges behind the sill, where the keeper steps in.
	var water = boots.threshold * ( 1. - smoothstep( .05, .52,
		length( door * vec2f( 1., .74 ) ) + .04 * sin( door.y * 22. ) ) );
	for ( var i = 0u; i < boots.activeCount; i++ ) {
		let mark = boots.marks[ i ];
		let d = p - mark.xy;
		if ( dot( d, d ) > .032 ) { continue; }
		let strength = length( mark.zw );
		let dir = mark.zw / max( .001, strength );
		let foot = vec2f( dot( d, vec2f( dir.y, -dir.x ) ), dot( d, dir ) );
		let sole = length( ( foot - vec2f( 0., .054 ) ) / vec2f( .052, .093 ) );
		let heel = length( ( foot + vec2f( 0., .093 ) ) / vec2f( .044, .043 ) );
		let contact = 1. - smoothstep( .58, 1.12, min( sole, heel ) );
		water = max( water, strength * contact );
	}
	return water;
}
`,
		} );
		material.modules.push( module );
		material.surface += /* wgsl */`
	if ( ( boots.activeCount > 0u || boots.threshold > .001 ) && abs( in.P.y - ${ TOWER.floor.toFixed( 4 ) } ) < .012 && in.N.y > .95 ) {
		let moisture = trackedWater( in.P.xz ) * s.ao;
		s.albedo *= 1. - .36 * moisture;
		s.roughness = mix( s.roughness, .21, moisture );
	}
`;
		material.needsUpdate = true;
	}
	reset() {
		this.next = 0; this.wet = 0; this.stride = 0;
		this.params.fields.activeCount.value = 0;
		this.params.fields.threshold.value = 0;
		for ( const mark of this.marks ) mark.set( 0, 0, 0, 0 );
	}
	update( dt, walker, wet, sheltered, door ) {
		if ( !( dt > 0 ) ) return;
		const fields = this.params.fields;
		const target = wet * ( .19 + .59 * door );
		fields.threshold.value += ( target - fields.threshold.value ) * ( 1 - Math.exp( -dt / ( target > fields.threshold.value ? 2 : 32 ) ) );
		const dry = Math.exp( -dt / 24 );
		let last = 0;
		for ( let i = 0; i < fields.activeCount.value; i++ ) {
			const m = this.marks[ i ];
			m.z *= dry; m.w *= dry;
			if ( m.z * m.z + m.w * m.w > .0004 ) last = i + 1;
		}
		fields.activeCount.value = last;
		if ( !last ) this.next = 0;
		if ( !walker || walker.mode !== 'walk' ) { this.stride = 0; this.wet = 0; return; }
		const { x, y, z } = walker.position;
		const dx = x - this.x, dz = z - this.z, d = Math.hypot( dx, dz );
		const step = walker.stepDist < this.stride;
		this.x = x; this.z = z; this.stride = walker.stepDist;
		if ( d > 1.8 ) this.wet = 0; // chapter change or teleport
		if ( !walker.grounded ) return;
		if ( !sheltered ) { this.wet = wet; return; }
		this.wet *= Math.exp( -dt / 36 );
		if ( !step || this.wet < .07 || !( d > .0001 ) || d > 1.8 ) return;
		if ( Math.abs( y - TOWER.floor ) < .045 && x < ROOM.x1 && Math.hypot( x, z ) > 3.3 ) {
			const side = this.next % 2 ? .089 : -.089;
			this.marks[ this.next ].set( x + side * dz / d, z - side * dx / d, dx / d * this.wet, dz / d * this.wet );
			fields.activeCount.value = Math.max( fields.activeCount.value, this.next + 1 );
			this.next = ( this.next + 1 ) % CAPACITY;
		}
		this.wet *= .79;
	}
}
