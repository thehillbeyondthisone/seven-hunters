// Compare projected detail with a normal 60-degree vertical field of view.
// Magnification reduces the effective distance without changing the camera or
// the terrain's world-space position. Cap refinement for extreme debug zooms.
export function projectionDistanceScale( camera, referenceFov = 60 ) {
	const fov = camera.getEffectiveFOV?.() ?? camera.fov ?? referenceFov;
	const scale = Math.tan( fov * Math.PI / 360 ) / Math.tan( referenceFov * Math.PI / 360 );
	return Math.max( .05, Math.min( 1, scale ) );
}
