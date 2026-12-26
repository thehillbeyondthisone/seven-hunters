import { PlaneGeometry, Mesh, BufferAttribute } from '../engine/index.js';
import { ShaderModule, Material, LAYERS } from '../engine/webgpu.js';
import { ROOM_AIR_LAYOUT } from '../world/flannan/RoomAirLayout.js';

// The single-sided village glass faces the yard. Add a transparent inner
// surface at the sash, using the same aperture dimensions as RoomAir. Lantern
// panes are already transparent and can receive the film directly.
export function installStationWindows( app, weather ) {
	const module = new ShaderModule( {
		name: 'weatherGlass', deps: [ weather ], code: /* wgsl */`
fn paneHash( cell: vec2f ) -> vec3f {
	let p = fract( cell.xyx * vec3f( .1031, .1030, .0973 ) );
	let q = p + dot( p, p.yzx + 33.33 );
	return fract( ( q.xxy + q.yzz ) * q.zyx );
}
// The normal points out of the room, even when viewed from inside.
// Return horizontal/vertical slope, deposited water and misted edges.
fn paneFilm( P: vec3f, outward: vec2f, edgeM: f32 ) -> vec4f {
	let towards = -dot( outward, frame.windDir );
	let face = .18 + .82 * smoothstep( -.25, .93, towards );
	let right = vec2f( outward.y, -outward.x );
	let q = vec2f( dot( P.xz, right ), P.y );
	let aa = max( fwidth( q.x ), fwidth( q.y ) );
	let nearby = 1.0 - smoothstep( 7., 19., distance( frame.cameraPos, P ) );
	let rain = seaWeather.rain * face;
	let wet = seaWeather.wet * face;
	// A cold, irregular band of fog at the putty. The centre stays clear.
	let haze = .7 + .18 * sin( q.x * 47. + sin( P.y * 28. ) ) + .12 * sin( P.y * 17. + q.x * 31. );
	let fog = nearby * ( 1. - smoothstep( .0, .115 * haze, edgeM ) ) * haze;
	if ( nearby <= .0 || max( wet, rain ) < .002 ) { return vec4f( 0., 0., 0., fog ); }

	// Small stationary beads linger after a shower. Larger drops travel
	// down independent tracks and leave a narrow trail above the moving tip.
	let cells = vec2f( q.x + .003 * sin( q.y * 71. ), q.y + .002 * sin( q.x * 52. ) ) * 39.;
	let seed = paneHash( floor( cells ) );
	let bead = fract( cells ) - .5 - ( seed.xy - .5 ) * .56;
	let beadSize = .067 + .134 * seed.x * seed.x;
	let pin = ( 1. - smoothstep( beadSize * .35, beadSize, length( bead ) ) )
		* smoothstep( .93 - .84 * wet, 1., seed.z ) * ( 1. - smoothstep( .0015, .008, aa ) );
	let lane = q.x * 13. + dot( P.xz, outward ) * 2.31;
	let r = paneHash( vec2f( floor( lane ), 2.3 ) );
	let speed = .055 + .19 * r.y;
	let cycle = fract( P.y * 1.55 + r.x + frame.time * speed * 1.55 );
	let center = .5 + ( r.z - .5 ) * .58 + .052 * sin( P.y * 17. + 13. * r.x ) + .016 * sin( P.y * 61. );
	let offset = ( fract( lane ) - center ) / 13.;
	let dy = ( cycle - .12 ) / 1.55;
	let head = vec2f( offset, dy * .56 );
	let tip = 1. - smoothstep( .002, .006 + .001 * r.y, length( head ) );
	let trail = ( 1. - smoothstep( .0005, .0035, abs( offset ) ) ) * smoothstep( -.003, .006, dy )
		* ( 1. - smoothstep( .02, .39, dy ) );
	let run = smoothstep( .01, .24, rain ) * smoothstep( .82 - rain, .92, r.x )
		* ( 1. - smoothstep( .003, .016, aa ) );
	let slope = bead * ( pin * 4. ) + ( head * tip + vec2f( offset, 0. ) * trail * .53 ) * run * 99.;
	let cover = max( pin, max( tip, trail * .65 ) * run );
	return vec4f( slope * nearby, cover * nearby, fog );
}
`,
	} );
	const coating = /* wgsl */`
	let waterRight = vec3f( outward.y, 0., -outward.x );
	s.normal = normalize( s.normal + ( waterRight * film.x + vec3f( 0., film.y, 0. ) ) * dot( in.N.xz, outward ) );
	s.emissive += frame.skyIrradiance * ( film.z * max( 0., film.y ) * 1.4 );
	s.roughness = mix( s.roughness, .37, film.w );
	s.alpha = min( .72, s.alpha + .48 * film.z + .22 * film.w );
`;
	const lantern = app.village.station?.moving?.glass?.material;
	if ( lantern ) {
		lantern.modules.push( module );
		lantern.surface += /* wgsl */`
	let outward = select( -in.N.xz, in.N.xz, dot( in.N.xz, in.P.xz ) > 0. );
	let film = paneFilm( in.P, outward, min( min( u.x, 1. - u.x ) * .78, min( u.y, 1. - u.y ) * 2.8 ) );
` + coating;
		lantern.needsUpdate = true;
	}
	const windows = ROOM_AIR_LAYOUT.flatMap( room => room.windows );
	const geometry = new PlaneGeometry( 1, 1 );
	const perPane = ( name, values ) => {
		const attr = new BufferAttribute( new Float32Array( values ), 4 );
		attr.isInstancedBufferAttribute = true; attr.meshPerAttribute = 1;
		geometry.setAttribute( name, attr );
	};
	perPane( 'aFrame', windows.flatMap( w => [ w.center[ 0 ], w.center[ 2 ], w.normal[ 0 ], w.normal[ 2 ] ] ) );
	perPane( 'aShape', windows.flatMap( w => [ w.center[ 1 ], w.halfWidth, w.halfHeight, w.muntinHeight / 2 ] ) );
	geometry.instanceCount = windows.length;
	const material = new Material( {
		name: 'Sash glass', modules: [ module ], side: 'double', depthWrite: false, transparent: true,
		velocityWeight: 0, color: 0xbac6c6, roughness: .065, underwaterLighting: 'none',
		attributes: { aFrame: 'vec4f', aShape: 'vec4f' }, varyings: { vPane: 'vec4f', vRails: 'vec3f' },
		vertex: /* wgsl */`
	let local = ( v.uv * 2. - 1. ) * v.aShape.yz;
	let n = v.aFrame.zw;
	let xz = v.aFrame.xy + vec2f( n.y, -n.x ) * local.x - n * .001;
	v.useWorld = true; v.worldPos = vec3f( xz.x, v.aShape.x + local.y, xz.y );
	v.prevWorldPos = v.worldPos; v.worldNormal = vec3f( n.x, 0., n.y );
	o.vPane = vec4f( n, local ); o.vRails = v.aShape.yzw;
`,
		surface: /* wgsl */`
	let outward = in.vs.vPane.xy;
	let q = abs( in.vs.vPane.zw );
	let d = min( in.vs.vRails.xy - q, q - vec2f( .011, in.vs.vRails.z ) );
	let film = paneFilm( in.P, outward, min( d.x, d.y ) );
	s.alpha = .036 + .19 * pow( 1. - abs( dot( in.N, in.V ) ), 5. );
` + coating,
		output: 'r.velocity = vec4f( 0.0 );',
	} );
	const mesh = new Mesh( geometry, material );
	mesh.name = 'Station window film'; mesh.layers.set( LAYERS.TRANSPARENT );
	mesh.castShadow = false; mesh.frustumCulled = false;
	app.scene.add( mesh );
	return mesh;
}
