// The lantern walking ring is cut by the hatch guard. Unwrap the angles
// there so even a short trip from the crank to the stair takes the open
// path around the pedestal. The outside balcony is a complete circle.
export function walkingArc( tower, radius, from, to, spacing ) {
	const turn = 2 * Math.PI;
	// The stair runs tangentially, so its outer guard reaches the walking
	// ring at its far corner, well beyond the start angle of the flight.
	const h = tower.hatch;
	const guard = h.angle + Math.atan2( h.run, h.r + h.half + .08 );
	const deckAngle = a => ( ( a - guard ) % turn + turn ) % turn;
	const delta = radius < tower.gallery.wallInner
		? deckAngle( to ) - deckAngle( from )
		: Math.atan2( Math.sin( to - from ), Math.cos( to - from ) );
	const count = Math.max( 1, Math.ceil( Math.abs( delta ) / spacing ) );
	return Array.from( { length: count }, ( _, i ) => {
		const a = from + delta * ( i + 1 ) / count;
		return [ radius * Math.cos( a ), radius * Math.sin( a ) ];
	} );
}
