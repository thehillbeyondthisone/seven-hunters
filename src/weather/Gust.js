import { ShaderModule } from '../engine/gpu/Shader.js';

// The gust everything on the island shares: turf, rain, spray and sound read this one field, so a
// gust seen crossing the grass is the one that then leans the rain and is heard. 0 is a lull, 1 the
// top of a gust, about .5 on average, a gust every 20 s or so.
//
// It is a pure function of place and time: a front travelling downwind at a fixed speed. The wind
// speed must stay out of it. Speed times the clock would move the whole pattern whenever the
// weather changed, and further the longer you play. G.windSpeed is the mean wind; scale by both.
export const GUST_SPEED = 12; // m/s
const LOW = .05;
const smooth = x => { const t = Math.max( 0, Math.min( 1, x ) ); return t * t * ( 3 - 2 * t ); };

export function gustAt( x, z, time, windDir ) {
	const s = time - ( x * windDir.x + z * windDir.y ) / GUST_SPEED;
	return LOW + ( 1 - LOW ) * smooth( .48 + .32 * Math.sin( s * .3 + 1.3 * Math.sin( s * .07 ) )
		+ .2 * Math.sin( s * .13 + .9 ) + .13 * Math.sin( s * .53 + 2.1 + .8 * Math.sin( s * .17 ) ) );
}

// How much of the gust's range is left in the sound of a lull: a light wind drops to nearly
// nothing, a gale never does. The top of a gust is unchanged.
export function lullLevel( gust, windSpeed ) {
	const floor = .65 * smooth( ( windSpeed - 8 ) / 16 );
	return floor + ( 1 - floor ) * gust;
}

// The same field in the shaders. Keep the numbers equal to gustAt() above (test/shared-gust.mjs).
export const gustModule = new ShaderModule( { name: 'sharedGust', code: /* wgsl */`
fn gustAt( xz: vec2f, time: f32 ) -> f32 {
	let s = time - dot( xz, frame.windDir ) / ${ GUST_SPEED.toFixed( 1 ) };
	return ${ LOW } + ${ 1 - LOW } * smoothstep( 0.0, 1.0, .48 + .32 * sin( s * .3 + 1.3 * sin( s * .07 ) )
		+ .2 * sin( s * .13 + .9 ) + .13 * sin( s * .53 + 2.1 + .8 * sin( s * .17 ) ) );
}
` } );
