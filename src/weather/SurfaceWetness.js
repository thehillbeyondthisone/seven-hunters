import { ShaderModule } from '../engine/gpu/Shader.js';
import { commonModule } from '../engine/render/wgsl/common.js';

// Rain response shared by all exposed station/landscape materials. The result
// is (albedo multiplier, roughness); geometry and normal detail stay untouched.
export const wetSurfaceModule = new ShaderModule( {
	name: 'rainSurfaceWetness', deps: [ commonModule ], code: /* wgsl */`
fn rainWetSurface( p: vec3f, N: vec3f, roughness: f32, metalness: f32, wetness: f32, velocity: vec3f ) -> vec2f {
	// Dry/reset and downward faces are exact identity, including polished metal.
	if ( wetness <= 0.0 || N.y <= -.08 ) { return vec2f( 1.0, roughness ); }
	let incoming = -velocity / max( length( velocity ), .0001 );
	let incidence = sat( dot( N, incoming ) ) * smoothstep( -.08, .06, N.y );
	if ( incidence <= 0.0 ) { return vec2f( 1.0, roughness ); }
	// Project world coordinates obliquely so upright walls and horizontal stone
	// share a stable, continuous wetting field. No screen noise or time shimmer.
	let q = p.xz + p.y * vec2f( .37, .61 );
	let broad = perlin2( q * .39 + vec2f( 7.3, 1.9 ) );
	let fine = perlin2( q * 1.7 + vec2f( 2.1, 8.4 ) );
	let coverage = sat( .5 + broad * .55 + fine * .18 );
	let wet = sat( wetness ) * incidence * ( .72 + coverage * .28 );
	// Absorption darkens porous stone/earth most. Metals retain their base
	// reflectance, and the original roughness still distinguishes the finishes.
	let metal = sat( metalness );
	let porous = ( 1.0 - metal ) * smoothstep( .35, .92, roughness );
	let darken = mix( .06 + porous * .22, .015, metal );
	let dampRough = max( .04, roughness * mix( .82, .92, metal ) );
	var rough = mix( roughness, dampRough, wet );
	// Only upward faces retain a thin broken film. Rough stone keeps its
	// microstructure; this is a restrained satin sheen rather than a mirror.
	let film = wet * smoothstep( .55, .95, N.y ) * smoothstep( .38, .69, coverage );
	rough = mix( rough, min( rough, .18 + roughness * .35 ), film * .35 );
	return vec2f( 1.0 - wet * darken, rough );
}
`,
} );
