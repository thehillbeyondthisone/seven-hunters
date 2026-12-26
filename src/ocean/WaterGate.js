import { GPU } from '../engine/gpu/GPU.js';
import { UniformBlock } from '../engine/gpu/Uniforms.js';
import { ComputeKernel } from '../engine/gpu/Compute.js';
import { StorageBuffer } from '../engine/gpu/Texture.js';

// Can this frame show any water? Decided on the GPU from the finished opaque depth, in the frame it is
// used in: an answer read back by the CPU would arrive a few frames late, and the sea coming into view
// would show the wrong bottom until then.
//
// With the camera above the highest possible water (WaterSurface.highest), a line of sight that ends
// above that height never meets the water. So the water can only show where the opaque point behind a
// pixel, or the end of the view for the sky, is lower. That is a plane in screen position and depth:
// one dot product per pixel.
//
// The answer is the sea level the refraction pass clips at: the real one, or HIDDEN, far below
// everything, which clips all of it away.
const HIDDEN = - 1e6; // m

export class WaterGate {

	// depth: () => the opaque depth texture (reversed-Z) at render resolution
	constructor( { depth } ) {

		this.enabled = true;
		this.params = new UniformBlock( 'WaterGateParams', {
			plane: 'vec4f', // . ( pixel x, pixel y, depth, 1 ) < 0: below the highest water
			seaLevel: [ 'f32', 0 ],
		}, { label: 'waterGate' } );
		this.level = new StorageBuffer( { label: 'waterGateLevel', count: 1, type: 'atomic<u32>' } );
		this._hidden = new StorageBuffer( { label: 'waterGateHidden', count: 1, type: 'f32', data: new Float32Array( [ HIDDEN ] ) } );
		this.kernel = new ComputeKernel( {
			label: 'water in view',
			bindings: {
				gate: { uniform: this.params },
				gateDepth: { texture: depth, sampleType: 'unfilterable-float' },
				gateLevel: { storage: this.level, access: 'read_write' },
			},
			workgroupSize: [ 16, 16, 1 ],
			code: /* wgsl */`
// One pixel per thread, and one write per tile: with the sea filling the screen, every pixel going to the
// shared answer took 1.9 ms at 1440p instead of 0.13.
var<workgroup> found: atomic<u32>;
@compute @workgroup_size( WG_X, WG_Y )
fn main( @builtin( global_invocation_id ) id: vec3u, @builtin( local_invocation_index ) thread: u32 ) {
	if ( all( id.xy < textureDimensions( gateDepth ) ) ) {
		let d = textureLoad( gateDepth, id.xy, 0 ).x;
		if ( dot( gate.plane, vec4f( vec2f( id.xy ) + 0.5, d, 1.0 ) ) < 0.0 ) { atomicStore( &found, 1u ); }
	}
	workgroupBarrier();
	if ( thread == 0u && atomicLoad( &found ) == 1u ) { atomicStore( &gateLevel[ 0 ], bitcast<u32>( gate.seaLevel ) ); }
}
`,
		} );

	}

	// frame: the main camera's uniform fields (its jitter included); top: the highest the water can reach.
	// Returns false when the water has to be assumed in view, without asking the GPU.
	run( frame, width, height, seaLevel, top ) {

		if ( ! this.enabled || ! ( frame.cameraPos.value.y > top ) ) return false;
		// world y and w of a clip-space point are linear in it: y - top * w < 0 is "below the top"
		// (w > 0 in front of the camera; for the sky, at depth 0, this is where the ray is heading)
		const m = frame.invViewProj.value.elements, row = [ 0, 4, 8, 12 ].map( ( o ) => m[ o + 1 ] - top * m[ o + 3 ] );
		const p = this.params.fields;
		// ndc = ( 2 x / width - 1, 1 - 2 y / height, depth )
		p.plane.value = [ 2 * row[ 0 ] / width, - 2 * row[ 1 ] / height, row[ 2 ], row[ 3 ] - row[ 0 ] + row[ 1 ] ];
		p.seaLevel.value = seaLevel;
		GPU.getEncoder().copyBufferToBuffer( this._hidden.getGPU(), 0, this.level.getGPU(), 0, 4 );
		this.kernel.dispatch( this.kernel.groups( width, height ) );
		return true;

	}

	// put the answer in place of a frame block's sea level, for the passes recorded after this
	apply( block ) {

		block.upload();
		GPU.getEncoder().copyBufferToBuffer( this.level.getGPU(), 0, block.getBuffer(), block.layout.seaLevel.offset, 4 );
		block.invalidate(); // the buffer no longer holds what the CPU last wrote

	}

}
