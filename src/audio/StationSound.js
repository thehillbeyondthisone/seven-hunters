import { BANK } from './soundBank.js';
import { StationInterior } from './StationInterior.js';
import { lullLevel } from '../weather/Gust.js';

// The light station's own sounds, on the SoundScape's audio graph (docs/PLAN.md §7). The island's beds
// (wind, the sea, gulls, footsteps) are the SoundScape's recordings. Running gears
// and winding use CC0 mechanical recordings (public/audio/machinery-sources.json).
// StationInterior adds spatial recordings at the kitchen range and sashes.
// Fallbacks and mechanical details use filtered noise and struck partials:
//   the warning bell
//   the paraffin burner's soft roar while lit
//   the wind in the lantern's glazing (a whistle that wanders with the gusts), in the lantern and on the walkway
//   doors and the gate (a creak and a thud), the signal lamp's shutter, the burner catching
// and from the bank: the sea booming in the geos below the cliffs (the surf crashes, slowed and dulled).
//
//   const ss = new StationSound( soundScape ); ss.update( dt, { listener, lampGlow, lensTurning, indoor,
//     inLantern, onWalkway, windGust } )

const clamp = ( v, a, b ) => ( v < a ? a : v > b ? b : v );

export class StationSound {

	constructor( scape, { tower } ) {

		this.s = scape;
		this.tower = tower; // TOWER: crank, deck
		this.ready = false;
		this._roomTick = 0;
		this._roomTickSide = 0;
		this._boomT = 4;
		this._ratchet = false;
		this._bellT = - 1;
		this._bells = 0;

	}

	_build() {

		const s = this.s, c = s.ctx;
		this.c = c;
		// two seconds of white noise, shared
		const n = c.sampleRate * 2, buf = c.createBuffer( 1, n, c.sampleRate ), d = buf.getChannelData( 0 );
		for ( let i = 0; i < n; i ++ ) d[ i ] = Math.random() * 2 - 1;
		this.noise = buf;
		// Bounded early reflections on the dry station bus. Outside sound still
		// passes through SoundScape's shelter filters, while nearby clockwork is clear.
		const bus = () => {
			const input = c.createGain(), filter = c.createBiquadFilter(), gain = c.createGain();
			filter.type = 'lowpass'; filter.frequency.value = 6000;
			input.connect( filter ).connect( gain ).connect( s.aboveOut );
			const delay = c.createDelay( .3 ), echoFilter = c.createBiquadFilter(), echo = c.createGain();
			delay.delayTime.value = .085; echoFilter.type = 'lowpass'; echoFilter.frequency.value = 1500; echo.gain.value = 0;
			gain.connect( delay ).connect( echoFilter ).connect( echo ).connect( s.aboveOut );
			return { input, filter, gain, echo };
		};
		this.machineBus = bus(); this.clockBus = bus();
		const pan = ( ref = 1.5, roll = 1.2, dest = s.aboveOut ) => s._panner( dest, ref, roll );
		// the machine, at the pedestal
		this.machine = pan( 1, 1.15, this.machineBus.input );
		this.windingPan = pan( .8, 1.3, this.machineBus.input );
		this.gearGain = c.createGain(); this.gearGain.gain.value = 0; this.gearGain.connect( this.machine );
		this.windingGain = c.createGain(); this.windingGain.gain.value = 0; this.windingGain.connect( this.windingPan );
		this.recordedLoops = new Map();
		this.roomClock = pan( .8, 1.2, this.clockBus.input );
		// the burner: a looping roar, at the lens
		this.burnerPan = pan( 1.2, 1.3, this.machineBus.input );
		this.burnerGain = c.createGain();
		this.burnerGain.gain.value = 0;
		const roar = this._loop( this.burnerGain );
		const lp = c.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 380;
		roar.disconnect();
		roar.connect( lp ).connect( this.burnerGain );
		this.burnerGain.connect( this.burnerPan );
		// the wind in the glazing: band-passed noise, its centre wandering
		this.whistleGain = c.createGain();
		this.whistleGain.gain.value = 0;
		this.whistleBP = c.createBiquadFilter();
		this.whistleBP.type = 'bandpass';
		this.whistleBP.frequency.value = 900;
		// Broad, breathy wind. A Q of 8 made each gust sound like an
		// unexplained electronic hum instead of air around the glazing.
		this.whistleBP.Q.value = .85;
		const wsrc = this._loop( this.whistleBP );
		this.glazingPan = pan( 2, .8 );
		this.whistleBP.connect( this.whistleGain ).connect( this.glazingPan );
		this._wsrc = wsrc;
		// Rain on the surrounding stone/glazing, following the weather's current precipitation.
		this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
		const rain = c.createBiquadFilter(); rain.type = 'lowpass'; rain.frequency.value = 3800;
		this._loop( rain ); rain.connect( this.rainGain ).connect( s.aboveOut );
		this.interior = new StationInterior( this );
		this.ready = true;

	}

	_loop( dest ) {

		const src = this.c.createBufferSource();
		src.buffer = this.noise;
		src.loop = true;
		src.connect( dest );
		src.start( this.c.currentTime + 0.05, Math.random() * 2 );
		return src;

	}

	// a short filtered noise burst at time t into dest
	_burst( dest, t, dur, type, f, q, g, decay = dur / 3 ) {

		const c = this.c;
		const src = c.createBufferSource();
		src.buffer = this.noise;
		const bq = c.createBiquadFilter();
		bq.type = type;
		bq.frequency.value = f;
		bq.Q.value = q;
		const gn = c.createGain();
		gn.gain.setValueAtTime( 0, t );
		gn.gain.linearRampToValueAtTime( g, t + 0.002 );
		gn.gain.setTargetAtTime( 0, t + 0.002, decay );
		src.connect( bq ).connect( gn ).connect( dest );
		src.start( t, Math.random() * 1.5, dur + decay * 4 );
		src.onended = () => gn.disconnect();

	}

	// a struck metal partial
	_partial( dest, t, f, g, decay ) {

		const c = this.c;
		const o = c.createOscillator();
		o.frequency.value = f;
		const gn = c.createGain();
		gn.gain.setValueAtTime( 0, t );
		gn.gain.linearRampToValueAtTime( g, t + 0.004 );
		gn.gain.setTargetAtTime( 0, t + 0.004, decay );
		o.connect( gn ).connect( dest );
		o.start( t );
		o.stop( t + decay * 6 );
		o.onended = () => gn.disconnect();

	}

	_at( p, x, y, z ) {

		if ( p.positionX ) {

			p.positionX.value = x;
			p.positionY.value = y;
			p.positionZ.value = z;

		} else p.setPosition( x, y, z );

	}

	// ---- events

	bell( at ) {

		if ( ! this._ok() ) return;
		const p = this.s._panner( this.s.aboveOut, 2, 1.1 );
		this._at( p, at.x, at.y + 0.3, at.z );
		const t0 = this.c.currentTime + 0.02;
		for ( let k = 0; k < 4; k ++ ) {

			const t = t0 + k * 1.15;
			for ( const [ f, g, d ] of [ [ 1180, 0.16, 0.9 ], [ 2710, 0.07, 0.5 ], [ 4130, 0.04, 0.3 ], [ 590, 0.05, 1.2 ] ] ) this._partial( p, t, f * ( 1 + ( Math.random() - 0.5 ) * 0.004 ), g, d );

		}

	}

	ratchet( on ) {

		this._ratchet = on;

	}

	ignite() {

		if ( ! this._ok() ) return;
		const t = this.c.currentTime + 0.02;
		this._at( this.burnerPan, 0, this.tower.deck + 2.9, 0 );
		if ( ! this.s._shot?.( 'match_strike', 'match', this.burnerPan, -29, .96, t ) )
			this._burst( this.burnerPan, t, 0.03, 'highpass', 2500, 0.7, 0.25, 0.02 );
		this._burst( this.burnerPan, t + 0.5, 0.6, 'bandpass', 300, 0.8, 0.5, 0.35 ); // the paraffin taking

	}

	extinguish() {

		if ( ! this._ok() ) return;
		this._burst( this.burnerPan, this.c.currentTime + 0.02, 0.2, 'lowpass', 500, 0.7, 0.3, 0.15 );

	}

	// the storm lantern in your hand: a match and the wick taking, or the wick turned down and a breath
	handLamp( on, at ) {

		if ( ! this._ok() || ! at ) return;
		const p = this.s._panner( this.interior.contacts, 0.5, 1.2 );
		this._at( p, at.x, at.y, at.z );
		const t = this.c.currentTime + 0.02;
		if ( on ) {

			if ( ! this.s._shot?.( 'match_strike', 'match', p, -33, 1.03, t ) )
				this._burst( p, t, 0.025, 'highpass', 2800, 0.7, 0.18, 0.02 );
			this._burst( p, t + 0.35, 0.3, 'bandpass', 420, 0.8, 0.22, 0.2 ); // the wick
			this._partial( p, t + 0.75, 1650, 0.03, 0.12 ); // the globe set down on its seat

		} else {

			this._partial( p, t, 1650, 0.03, 0.12 ); // the globe lifted
			this._burst( p, t + 0.2, 0.18, 'lowpass', 600, 0.7, 0.2, 0.12 ); // blown out

		}

	}

	// Completed operations only. A cancelled exposure has no release click.
	brownie( action ) {
		if ( ! this._ok() ) return;
		const wind = action === 'wind';
		this.s._shot( 'camera_action', 'camera', this.interior.contacts, wind ? -39 : -32, wind ? 1.08 : 1, 0, wind ? 1 : 0 );
	}

	shutter() {

		if ( ! this._ok() ) return;
		const p = this.s._panner( this.s.aboveOut, 1, 1.2 );
		const T = this.tower.signal;
		this._at( p, T.x, T.y, T.z );
		const t = this.c.currentTime + 0.01;
		for ( let k = 0; k < 6; k ++ ) {
			const at = t + k * .22 + Math.random() * .06;
			if ( ! this.s._shot?.( 'bail_click', 'shutter', p, k % 2 ? -36 : -33, k % 2 ? 1.06 : .91, at ) )
				this._burst( p, at, .012, 'bandpass', 3200, 2, .35, .01 );
		}

	}

	// the Begbie lamp's shutter: one clack as the vanes open on the key, a lighter one as the spring shuts them
	signalShutter( open ) {

		if ( ! this._ok() ) return;
		const p = this.s._panner( this.s.aboveOut, 1, 1.2 );
		const T = this.tower.signal;
		this._at( p, T.x, T.y, T.z );
		const t = this.c.currentTime + 0.005;
		if ( this.s._shot?.( 'bail_click', 'shutter', p, open ? -31 : -35, open ? .88 : 1.13, t ) ) return;
		this._burst( p, t, 0.01, 'bandpass', open ? 2600 : 3400, 2.2, open ? 0.42 : 0.3, 0.012 );
		this._partial( p, t, open ? 1840 : 2210, open ? 0.05 : 0.035, 0.05 );

	}

	// a door or the gate: a creak, then a thud as it comes to; hard: the gate slammed by the wind
	door( name, open, at, hard = false ) {

		if ( ! this._ok() || ! at ) return;
		const p = this.s._panner( this.interior.contacts, name === 'gate' ? 4 : 2, name === 'gate' ? 0.8 : 1.2 );
		this._at( p, at.x, at.y, at.z );
		const c = this.c, t = c.currentTime + 0.02;
		if ( name !== 'gate' && ! hard ) {
			this.interior.cloth( -44 );
			const catchSound = this.s._shot?.( 'door_catch', 'door', p, open ? -29 : -28,
				( name === 'gallery' ? 1.08 : .94 ) + Math.random() * .04, t + ( open ? 0 : .36 ), open ? 0 : 1 );
			if ( catchSound ) return;
		}
		// the creak: a narrow band sweeping
		const src = c.createBufferSource();
		src.buffer = this.noise;
		const bq = c.createBiquadFilter();
		bq.type = 'bandpass';
		bq.Q.value = 30;
		bq.frequency.setValueAtTime( open ? 420 : 700, t );
		bq.frequency.linearRampToValueAtTime( open ? 760 : 380, t + 0.7 );
		const gn = c.createGain();
		gn.gain.setValueAtTime( 0, t );
		gn.gain.linearRampToValueAtTime( hard ? 0.5 : 0.9, t + 0.1 );
		gn.gain.linearRampToValueAtTime( 0, t + 0.75 );
		src.connect( bq ).connect( gn ).connect( p );
		src.start( t, Math.random(), 0.8 );
		// the thud
		const td = t + ( hard ? 0.35 : 0.8 );
		this._burst( p, td, 0.05, 'lowpass', name === 'gate' ? 220 : 160, 0.9, hard ? 1.4 : 0.7, 0.08 );
		if ( name === 'gate' && hard ) this._partial( p, td, 310, 0.12, 0.25 );

	}

	_ok() {

		if ( ! this.s.enabled ) return false;
		if ( ! this.ready ) this._build();
		return true;

	}

	// The same rising impact that emits the visible spray. Heard from its actual cliff position.
	cliffImpact( site, strength ) {
		if ( strength < 0.025 || ! this._ok() ) return;
		const e = this.s.env, y = site.y ?? 1, d = Math.hypot( site.x - e.lx, e.ly-y, site.z - e.lz );
		const v = this.s._shotAt( 'surf_crash', 'crash', site.x, y, site.z,
			- 23 + 10 * strength - 6 * ( e.indoor || 0 ), 0.65 + 0.1 * ( 1 - strength ),
			this.c.currentTime + Math.min( 1, d / 343 ), 24, 0.9 );
		if ( v?.extra?.[ 0 ] ) v.extra[ 0 ].frequency.value = 900 + 2000 * strength;
	}

	// ---- per frame
	_recordedLoop( name, gain, level, rate = 1 ) {
		let source = this.recordedLoops.get( name );
		if ( ! source && level > 0 ) {
			const buffer = this.s._want?.( name );
			if ( buffer ) {
				source = this.c.createBufferSource(); source.buffer = buffer; source.loop = true;
				source.connect( gain ); source.start( this.c.currentTime + .01 );
				this.recordedLoops.set( name, source );
			}
		}
		this.s._ramp( gain.gain, level, .12 );
		if ( source ) this.s._ramp( source.playbackRate, rate, .25 );
	}

	breathing( effort, struggling = false ) {
		if ( ! this._ok() ) return;
		const now = this.c.currentTime;
		if ( now < ( this._breathAt || 0 ) ) return;
		this._breathAt = now + ( struggling ? 1.15 : 1.8 );
		this._burst( this.s.near, now + .01, .3, 'bandpass', 650, .7, .035 + effort * .07, .16 );
		this._burst( this.s.near, now + .4, .45, 'lowpass', 1100, .6, .025 + effort * .05, .2 );
	}
	fittingRattle( site, strength ) {
		if ( strength < .75 || this.s.debugMutedLayers?.has( 'rattles' ) || ! this._ok() ) return;
		const e=this.s.env,d=Math.hypot(site.x-e.lx,site.z-e.lz,e.ly);
		if(d>180 || this.c.currentTime<(this._rattleAt||0))return;
		this._rattleAt=this.c.currentTime+8;
		const gain=Math.min(.08,strength*3/(20+d))*(.3+.7*(e.indoor||0));
		// Loose fittings chatter briefly; the old sustained 310 Hz sine
		// sounded like a periodic electrical buzz with no visible source.
		this._burst(this.s.aboveOut,this.c.currentTime+.1,.055,'bandpass',1050,.8,gain,.035);
		this._burst(this.s.aboveOut,this.c.currentTime+.14,.15,'bandpass',1700,2,gain,.08);
	}

	update( dt, st ) {

		if ( ! this._ok() ) return;
		const c = this.c, now = c.currentTime, T = this.tower, L = st.listener;
		const toLens = Math.hypot( L.x, L.z ), above = L.y - T.deck;
		const nearLens = toLens < 5 && above > - 3 && above < 6 ? 1 : 0;
		const shaft = st.shaft || 0, lantern = st.lantern ?? Number( st.inLantern ), walkway = st.walkway ?? Number( st.onWalkway );
		const machineAudibility = st.machineAudibility ?? nearLens, clockAudibility = st.clockAudibility ?? Number( st.inRoom );
		this.s._ramp( this.machineBus.gain.gain, this.s.debugMutedLayers?.has( 'machinery' ) ? 0 : machineAudibility, .22 );
		this.s._ramp( this.machineBus.filter.frequency, st.machineCutoff ?? 6000 - 4300 * shaft, .25 );
		this.s._ramp( this.machineBus.echo.gain, .14 * shaft + .035 * lantern, .3 );
		this.s._ramp( this.clockBus.gain.gain, clockAudibility, .22 );
		this.s._ramp( this.clockBus.filter.frequency, 5200 - 3700 * shaft, .25 );
		this.s._ramp( this.clockBus.echo.gain, .025 * Number( st.inRoom ) + .09 * shaft, .3 );
		// A quiet wall clock is the first human-scale sound inside the house.
		// It is on the dry station bus, so shutting the door muffles the sea,
		// rather than muffling the room's own clock and the player's footsteps.
		if ( clockAudibility > .004 && st.roomClock ) {
			this._at( this.roomClock, st.roomClock.x, st.roomClock.y, st.roomClock.z );
			this._roomTick -= dt;
			if ( this._roomTick <= 0 ) {
				this._roomTick = .8;
				this._roomTickSide ^= 1;
				this._burst( this.roomClock, now + .01, .005, 'bandpass', this._roomTickSide ? 1700 : 1250, 3, .065, .025 );
			}
		} else this._roomTick = 0;

		// Governed gears whirr continuously; they are not a pendulum's tick-tock.
		this._at( this.machine, T.crank.x, T.crank.y, T.crank.z );
		this._at( this.windingPan, T.crank.x, T.crank.y, T.crank.z );
		const speed = clamp( st.lensSpeed ?? Number( st.lensTurning ), 0, 1 );
		const audible = machineAudibility > .004 && ! this.s.debugMutedLayers?.has( 'machinery' );
		this._recordedLoop( 'machine_gears', this.gearGain, audible ? .55 * Math.sqrt( speed ) : 0, .65 + .35 * speed );
		this._recordedLoop( 'machine_wind', this.windingGain, audible && this._ratchet ? .9 : 0 );

		// the burner
		this._at( this.burnerPan, 0, T.deck + 2.9, 0 );
		this.s._ramp( this.burnerGain.gain, .32 * st.lampGlow, .3 );

		// the wind in the glazing (the lantern and the walkway), with the gusts
		const g = clamp( st.windGust ?? 0.5, 0, 1 );
		this.interior.update( dt, st );
		this._at( this.glazingPan, Math.cos( T.galleryDoor ) * 2.2, T.deck + 2.2, Math.sin( T.galleryDoor ) * 2.2 );
		const exposed = .48 * lantern + walkway + .035 * shaft;
		this.s._ramp( this.whistleGain.gain, this.s.debugMutedLayers?.has( 'glazing' ) ? 0 : 0.05 * exposed * ( 0.2 + lullLevel( g, st.wind ?? 9 ) ) * clamp( ( st.wind ?? 9 ) / 9, 0.3, 2 ) * ( st.signalling ? .68 : 1 ), 0.6 );
		this.s._ramp( this.whistleBP.frequency, 700 + 500 * g + 120 * Math.sin( now * 0.7 ), 0.8 );

		// the sea booming in the geos below the cliffs: slowed, dulled surf crashes, out toward the coast
		this._boomT -= dt;
		if ( ! st.cliffSynced && this._boomT <= 0 && BANK.surf_crash ) {

			this._boomT = 4 + Math.random() * 7;
			const ox = L.x + 155, oz = L.z - 59, ol = Math.hypot( ox, oz ) || 1;
			const a = Math.atan2( oz / ol, ox / ol ) + ( Math.random() - 0.5 ) * 1.6, d = 90 + Math.random() * 120;
			const v = this.s._shotAt( 'surf_crash', 'crash', L.x + Math.cos( a ) * d, 1, L.z + Math.sin( a ) * d, - 15 + ( Math.random() - 0.5 ) * 5 - 6 * ( st.indoor || 0 ), 0.55 + Math.random() * 0.18, 0, 30, 0.6 );
			if ( v && v.extra && v.extra[ 0 ] ) v.extra[ 0 ].frequency.value = 650;

		}

	}

}
