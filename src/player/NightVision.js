// A short, deliberately playable version of dark adaptation. This changes
// perception only; it never changes the dated sky, weather or light sources.
export class NightVision {

	constructor() { this.amount = 0; this.dazzle = 0; }

	// Looking into the optic from the deck/gallery briefly costs sensitivity.
	lensGlare( camera, lamp ) {
		if ( ! lamp?.glow ) return 0;
		const p = camera.position, o = lamp.origin;
		const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z;
		const distance = Math.hypot( x, y, z );
		if ( distance < .5 || distance > 5 || y < -1.5 || y > 1.4 ) return 0;
		const q = camera.quaternion;
		const aim = ( x * 2 * ( q.x * q.z + q.w * q.y ) + y * 2 * ( q.y * q.z - q.w * q.x ) +
			z * ( 1 - 2 * ( q.x * q.x + q.y * q.y ) ) ) / distance;
		const focus = Math.min( 1, Math.max( 0, ( aim - .78 ) / .2 ) );
		return focus * focus * ( .36 * lamp.glow + .64 * lamp.flashToward( { x, z } ) );
	}

	update( dt, { night = 0, outside = false, lit = false, glow = 0, glare = 0, underwater = false, paused = false } = {} ) {

		const target = outside && ! underwater && ! lit ? night * ( 1 - Math.min( 1, glow ) ) : 0;
		if ( ! paused ) this.amount += ( target - this.amount ) * ( 1 - Math.exp( - Math.max( 0, dt ) / ( target > this.amount ? 1.7 : .35 ) ) );
		// Suppress the lift indoors, in daylight and in water, even while the
		// eyes are still recovering from the change in surroundings.
		this.strength = outside && ! underwater ? this.amount * night : 0;
		const light = underwater ? 0 : Math.min( 1, Math.max( 0, glare ) ) * night;
		if ( ! paused ) this.dazzle += ( light - this.dazzle ) * ( 1 - Math.exp( -Math.max( 0, dt ) / ( light > this.dazzle ? .25 : 1.65 ) ) );
		const recovery = underwater ? 0 : night * this.dazzle;
		this.strength *= 1 - recovery;
		this.exposure = ( 1 + this.strength * 1.5 ) * ( 1 - .21 * recovery );
		return this.strength;

	}

}
