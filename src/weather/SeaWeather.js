import { PlaneGeometry, Mesh, Vector2, Vector4 } from '../engine/index.js';
import { UniformBlock, ShaderModule, Material, commonModule, LAYERS } from '../engine/webgpu.js';
import { G } from '../core/Globals.js';
import { hazeDensityForVisibility } from '../post/AirHaze.js';
import { TOWER, ROOM } from '../world/flannan/Station.js';
import { SeaWeatherState } from './SeaWeatherState.js';
import { gustAt } from './Gust.js';
import { wetSurfaceModule } from './SurfaceWetness.js';
import { installStationWindows } from './StationWindows.js';
import { WetBoots } from './WetBoots.js';
import { WetSleeves } from './WetSleeves.js';
import { beamReceiverModule } from '../station/Beams.js';

const RAIN_SPAN = 24; // metres: the repeating box of drops around the lens
const wrapRain = x => ( x % RAIN_SPAN + RAIN_SPAN ) % RAIN_SPAN;

export function stationShelter( p ) {
	return ( Math.hypot( p.x, p.z ) < TOWER.rIn && p.y < TOWER.deck + 4.3 && p.y >= TOWER.floor - 0.15 ) ||
		( p.x > -21.4 && p.x < ROOM.x1 && p.z > ROOM.z0 && p.z < ROOM.z1 && p.y < ROOM.ceiling && p.y >= TOWER.floor - 0.15 ) ||
		( p.x > -5.4 && p.x < 1.2 && p.z > 5.4 && p.z < 14.4 && p.y < ROOM.ceiling && p.y >= TOWER.floor-.15 ) ||
		( p.x > 7.25 && p.x < 11.35 && p.z > -4.35 && p.z < -.85 && p.y < TOWER.floor+2.9 && p.y >= TOWER.floor-.15 );
}

export class SeaWeather {
	constructor( app, { preset } = {} ) {
		this.app = app;
		this.active = true;
		this.original = {
			local: { ...app.fft.local }, swell: { ...app.fft.swell }, period: app.shore.period.value,
			wind: G.windSpeed.value, direction: G.windDir.value.clone(), clouds: app.clouds?.coverage.value,
			cloudWind: app.clouds?.weatherWindSpeed, cloudContinuous: app.clouds?.weatherContinuous,
			haze: app.haze?.density.value, sun: app.sky.sunDiskIntensity.value,
			sea: app.surface.amplitude.value, foam: app.surface.foamCoverage.value, surf: app.shore.amplitude.value,
		};
		this.model = new SeaWeatherState( preset || app.qs.get( 'seaWeather' ) || 'gale' );
		this.uniforms = new UniformBlock( 'SeaWeatherParams', { rain: [ 'f32', 0 ], wet: [ 'f32', 0 ], rainOffset: [ 'vec4f', new Vector4( 0, 0, 0, 0 ) ], rainWind: [ 'vec2f', new Vector2() ] }, { label: 'seaWeather' } );
		const f = ( x ) => Number( x ).toFixed( 4 );
		this.module = new ShaderModule( { name: 'seaWeather', deps: [ commonModule, wetSurfaceModule ], uniforms: this.uniforms, uniformName: 'seaWeather', code: /* wgsl */`
// the mean direction of the rain, for wetting surfaces all over the island
fn seaRainVelocity() -> vec3f {
	return vec3f( frame.windDir.x * frame.windSpeed * .45, -19.0, frame.windDir.y * frame.windSpeed * .45 );
}
fn seaWeatherShelter( p: vec3f ) -> bool {
	let tower = length( p.xz ) < ${ f( TOWER.rIn ) } && p.y < ${ f( TOWER.deck + 4.3 ) } && p.y >= ${ f( TOWER.floor - 0.15 ) };
	let room = p.x > -21.4 && p.x < ${ f( ROOM.x1 ) } && p.z > ${ f( ROOM.z0 ) } && p.z < ${ f( ROOM.z1 ) } && p.y < ${ f( ROOM.ceiling ) } && p.y >= ${ f( TOWER.floor - 0.15 ) };
	let wing = p.x > -5.4 && p.x < 1.2 && p.z > 5.4 && p.z < 14.4 && p.y < ${ f( ROOM.ceiling ) } && p.y >= ${ f( TOWER.floor-.15 ) };
	let store = p.x > 7.25 && p.x < 11.35 && p.z > -4.35 && p.z < -.85 && p.y < ${ f( TOWER.floor+2.9 ) } && p.y >= ${ f( TOWER.floor-.15 ) };
	return tower || room || wing || store;
}
` } );
		// Fixed storm-capable spectrum; smooth displacement scaling avoids rebuilding FFT phases
		// when a preset changes. The old desktop night and the VR quality profile keep their spectra.
		Object.assign( app.fft.local, { windSpeed: 18, fetch: 700, windDirection: - 35 } );
		Object.assign( app.fft.swell, { scale: 0.9, windSpeed: 10, fetch: 2400, windDirection: - 20 } );
		app.fft.updateSpectrumUniforms();
		app.shore.period.value = 14;
		this.installWetSurfaces();
		this.windows = installStationWindows( app, this.module );
		if ( app.keeperHands ) this.sleeves = new WetSleeves( app.keeperHands );
		const boards = app.village.materials?.stationFloor;
		if ( boards ) {
			this.boots = new WetBoots( boards, this.module );
			this.houseDoor = app.village.station?.moving?.doors.find( door => door.name === 'house' );
		}
		this.makeRain();
		this.update( 0 );
	}
	installWetSurfaces() {
		const seen = new Set();
		for ( const root of [ this.app.terrain.mesh, this.app.rocks.group, this.app.village.group ] ) root.traverse( ( o ) => {
			for ( const m of ( o.material ? ( Array.isArray( o.material ) ? o.material : [ o.material ] ) : [] ) ) {
				if ( seen.has( m ) || m.transparent || m.name === 'Cliff run-up' ) continue;
				seen.add( m ); m.modules.push( this.module );
				m.surface += /* wgsl */`
	// Geometric rain incidence leaves undersides and lee faces dry. The existing
	// slow wetness state retains the sheen after the shower has passed.
	if ( seaWeather.wet > 0.0 && ! seaWeatherShelter( in.P ) ) {
		let rainWet = rainWetSurface( in.P, s.geometricNormal, s.roughness, s.metalness, seaWeather.wet, seaRainVelocity() );
		s.albedo *= rainWet.x;
		s.roughness = rainWet.y;
	}
`;
				m.needsUpdate = true;
			}
		} );
	}
	makeRain() {
		const f = ( x ) => Number( x ).toFixed( 4 );
		const material = new Material( {
			name: 'Wind-driven rain', modules: [ this.module, this.app.terrainGPU.module, beamReceiverModule ],
			lit: false, transparent: true, blending: 'premultiplied', depthWrite: false, side: 'double',
			underwaterLighting: 'none', varyings: { vRain: 'vec3f' },
			vertex: /* wgsl */`
	let id = f32( v.instance );
	let h = fract( sin( vec3f( id + 0.13, id * 1.37 + 4.2, id * 2.71 + 7.3 ) ) * 43758.5453 );
	let vel = vec3f( seaWeather.rainWind.x, -19.0, seaWeather.rainWind.y );
	let span = ${ f( RAIN_SPAN ) };
	let cam = frame.cameraPos;
	let home = h * span + seaWeather.rainOffset.xyz;
	let q = home - floor( ( home - cam + span * 0.5 ) / span ) * span;
	let axis = normalize( vel );
	let toEye = normalize( cam - q + vec3f( 0.001 ) );
	let side = normalize( cross( axis, toEye ) + vec3f( 0.00001 ) );
	let uv = v.uv * 2.0 - 1.0;
	let world = q + side * uv.x * 0.014 + axis * uv.y * 0.6;
	// A drop at the eye would be a broad smear across the view. Fade the whole streak by how
	// close any part of it comes.
	let nearest = q + axis * clamp( dot( cam - q, axis ), -0.6, 0.6 );
	let clear = smoothstep( 0.4, 1.2, distance( nearest, cam ) );
	// Roofs shelter each drop, so the rain outside stays visible from a dry room.
	let inside = seaWeatherShelter( world );
	let live = ! inside && clear > 0.0 && world.y > max( terrainHeightAt( world.xz ) + 0.1, frame.seaLevel ) && frame.cameraUnderwater < 0.5;
	v.useWorld = true; v.worldPos = select( vec3f( 0.0, -1e5, 0.0 ), world, live );
	v.worldNormal = toEye; v.prevWorldPos = v.worldPos - vel * frame.dt;
	o.vRain = vec3f( uv, select( 0.0, seaWeather.rain * clear, live ) );
`,
			surface: /* wgsl */`
	let q = in.vs.vRain;
	let alpha = q.z * ( 1.0 - abs( q.x ) ) * ( 1.0 - abs( q.y ) ) * 0.12;
	if ( alpha < 0.002 ) { discard; }
	s.alpha = alpha;
	s.albedo = ( frame.skyIrradiance * 0.65 + frame.sunColor * 0.015 + beaconIrradiance( in.P ) * 2.0 ) * alpha;
`, output: 'r.color = vec4f( s.albedo, s.alpha );',
		} );
		const geometry = new PlaneGeometry( 1, 1 ); geometry.instanceCount = 6000;
		this.rain = new Mesh( geometry, material ); this.rain.frustumCulled = false;
		this.rain.castShadow = false; this.rain.layers.set( LAYERS.TRANSPARENT );
		this.rain.renderOrder = 23; this.app.scene.add( this.rain );
	}
	update( dt ) {
		// Cold sash edges remain in settled weather. Cull the one extra
		// transparent batch outside the buildings, even during a storm.
		const camera = this.app.camera.position;
		this.windows.visible = Math.hypot( camera.x + 10, camera.z - 6, camera.y - TOWER.floor ) < 34;
		if ( ! this.active ) return;
		const s = this.model.update( dt ), a = this.app;
		this.state = s;
		G.windSpeed.value = s.wind; // the mean; gusts come from Gust.js
		G.windDir.value.set( Math.cos( - 35 * Math.PI / 180 ), Math.sin( - 35 * Math.PI / 180 ) );
		// The rain around the player leans over with the gust that is passing them.
		const lean = s.wind * .45 * ( .8 + .4 * gustAt( camera.x, camera.z, G.time.value, G.windDir.value ) );
		this.uniforms.fields.rainWind.value.copy( G.windDir.value ).multiplyScalar( lean );
		this.advanceRain( dt );
		if ( a.clouds ) { a.clouds.coverage.value = s.clouds; a.clouds.weatherWindSpeed = s.wind; a.clouds.weatherContinuous = true; }
		if ( a.haze ) a.haze.density.value = hazeDensityForVisibility( s.vis );
		// A squall closes the broken cumulus into one grey deck: sky, fog, sea and light together.
		if ( a.atmosphere?.overcast ) a.atmosphere.overcast.value = Math.min( 1, s.rain / 0.85 );
		a.sky.sunDiskIntensity.value = 1 - Math.min( 1, s.rain / 0.85 ) * 0.99;
		a.surface.amplitude.value = s.sea;
		a.surface.foamCoverage.value = 0.55 + s.surf * 0.75;
		a.shore.amplitude.value = 0.22 + s.surf * 1.8;
		this.uniforms.fields.rain.value = s.rain; this.uniforms.fields.wet.value = s.wet;
		if ( a.player && !a.freeCam && !a.story?.paused && !a.mobile?.paused && !a.xr?.active ) {
			this.boots?.update( dt, a.player, s.wet, stationShelter( a.player.position ), this.houseDoor?.open || 0 );
			this.sleeves?.update( dt, a.player, s.rain, stationShelter( camera ) );
		}
		if ( this.onUpdate ) this.onUpdate( s );
	}
	// Add up the distance the drops travel. Velocity times the session clock would
	// re-place every drop whenever a gust changes the wind, faster the longer you play.
	// The same rainWind gives the streaks their direction and blur.
	advanceRain( dt ) {
		if ( ! ( dt > 0 ) || ! Number.isFinite( dt ) ) return;
		const o = this.uniforms.fields.rainOffset.value, wind = this.uniforms.fields.rainWind.value;
		o.set( wrapRain( o.x + wind.x * dt ), wrapRain( o.y - 19 * dt ), wrapRain( o.z + wind.y * dt ), 0 );
	}
	select( preset ) {
		if ( ! this.model.select( preset ) ) return false;
		if ( ! this.active ) {
			Object.assign( this.app.fft.local, { windSpeed: 18, fetch: 700, windDirection: - 35 } );
			Object.assign( this.app.fft.swell, { scale: 0.9, windSpeed: 10, fetch: 2400, windDirection: - 20 } );
			this.app.fft.updateSpectrumUniforms(); this.app.shore.period.value = 14;
		}
		this.active = true; this.rain.visible = true; return true;
	}
	reset() {
		if ( ! this.active ) return;
		const a = this.app, o = this.original;
		this.active = false; this.model.cycling = false; this.rain.visible = false;
		this.boots?.reset();
		this.sleeves?.reset();
		this.uniforms.fields.rain.value = 0; this.uniforms.fields.wet.value = 0;
		Object.assign( a.fft.local, o.local ); Object.assign( a.fft.swell, o.swell ); a.fft.updateSpectrumUniforms();
		a.shore.period.value = o.period; G.windSpeed.value = o.wind; G.windDir.value.copy( o.direction );
		if ( a.clouds ) { a.clouds.coverage.value = o.clouds; a.clouds.weatherWindSpeed = o.cloudWind; a.clouds.weatherContinuous = o.cloudContinuous; }
		if ( a.haze ) a.haze.density.value = o.haze;
		if ( a.atmosphere?.overcast ) a.atmosphere.overcast.value = 0;
		a.sky.sunDiskIntensity.value = o.sun; a.surface.amplitude.value = o.sea; a.surface.foamCoverage.value = o.foam; a.shore.amplitude.value = o.surf;
	}
}
