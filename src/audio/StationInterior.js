import { ROOM_AIR_LAYOUT } from '../world/flannan/RoomAirLayout.js';
import { KITCHEN } from '../world/flannan/NextRooms.js';

const saturate = x => Math.max( 0, Math.min( 1, x ) );
const between = ( min, max ) => min + Math.random() * ( max - min );

// Use the same sashes and occupied volumes as the window light. A single
// windward pane carries most of the rain. Distance breaks ties in the berth.
export function occupiedRoom( p ) {
	for ( const room of ROOM_AIR_LAYOUT ) {
		const { min, max, excludeCylinder } = room;
		if ( p.x < min[ 0 ] || p.y < min[ 1 ] || p.z < min[ 2 ] ||
			p.x > max[ 0 ] || p.y > max[ 1 ] || p.z > max[ 2 ] ) continue;
		if ( excludeCylinder && Math.hypot( p.x - excludeCylinder.center[ 0 ], p.z - excludeCylinder.center[ 1 ] ) < excludeCylinder.radius ) continue;
		return room;
	}
	return null;
}

function incidence( pane, windDir ) {
	return windDir ? saturate( -pane.normal[ 0 ] * windDir.x - pane.normal[ 2 ] * windDir.y ) : 0;
}

export function weatherPane( room, p, windDir, existing ) {
	let best = null, max = 0;
	for ( const pane of room.windows ) {
		const d = Math.hypot( pane.center[ 0 ] - p.x, pane.center[ 2 ] - p.z );
		const score = ( .28 + incidence( pane, windDir ) ) * ( existing === pane ? 1.25 : 1 ) / ( 2 + d );
		if ( score > max ) { best = pane; max = score; }
	}
	return best;
}

// No feedback paths. The short return is strongest in the kitchen and
// lantern. Two softer, later stone reflections trail the keeper on the stair.
export class StationInterior {
	constructor( station ) {
		const s = station.s, c = station.c;
		this.station = station;
		this.s = s;
		this.contacts = c.createGain();
		this.contacts.connect( s.aboveOut );
		this.returns = [ .032, .083, .147 ].map( ( seconds, i ) => {
			const delay = c.createDelay( .2 ), filter = c.createBiquadFilter(), gain = c.createGain();
			delay.delayTime.value = seconds;
			filter.type = 'lowpass';
			filter.frequency.value = [ 3900, 2100, 1250 ][ i ];
			gain.gain.value = 0;
			this.contacts.connect( delay );
			s.foot?.connect( delay );
			delay.connect( filter ).connect( gain ).connect( s.aboveOut );
			return gain.gain;
		} );
		this.rainPan = s._panner( s.aboveOut, 2, .7 );
		this.paneGain = c.createGain();
		this.paneGain.gain.value = 0;
		this.paneGain.connect( this.rainPan );
		this.stovePan = s._panner( s.aboveOut, 1.5, .9 );
		this.fireGain = c.createGain();
		this.fireGain.gain.value = 0;
		this.fireGain.connect( this.stovePan );
		this.woodTimer = between( 12, 33 );
		this.rattleTimer = between( 3, 10 );
		this.wetBoots = 0;
		this.clothAt = 0;
		s.onKeeperStep = surface => this.step( surface );
	}

	cloth( level ) {
		const s = this.s, now = s.ctx.currentTime;
		if ( now < this.clothAt || s.debugMutedLayers?.has( 'foley' ) ) return;
		s._shot?.( 'coat', 'sleeve', s.near, level, between( .83, 1.1 ) );
		this.clothAt = now + between( .48, .85 );
	}

	step( surface ) {
		const s = this.s;
		if ( ! s.enabled || s.debugMutedLayers?.has( 'foley' ) ) return;
		if ( surface === 'water' ) this.wetBoots = 1;
		if ( this.wetBoots > .1 && ( surface === 'wood' || surface === 'rock' ) ) {
			s._shot( 'step_wetsand', 'wetStep', s.foot, -61 + 12 * this.wetBoots, between( 1, 1.24 ), s.ctx.currentTime + .055 );
			this.wetBoots *= .68;
		}
		if ( Math.random() < .42 ) this.cloth( between( -58, -54 ) );
	}

	update( dt, st ) {
		const s = this.s, station = this.station, p = st.listener, muted = s.debugMutedLayers;
		const room = occupiedRoom( p ), shaft = st.shaft || 0, lantern = st.lantern || 0;
		const rain = muted?.has( 'rain' ) ? 0 : saturate( st.rain || 0 );
		const wind = st.windDir, gust = saturate( ( st.wind || 0 ) / 16 * ( .35 + ( st.windGust || 0 ) ) );
		const quiet = !!st.signalling, focus = quiet ? .68 : 1;
		// Leave the shutter and clockwork clear during correspondence. No
		// added score, and no interruption of the ongoing sea and wind loops.
		if ( s.above ) s._ramp( s.above.gain, focus, quiet ? .4 : 1 );
		const early = room?.id === 'kitchen' ? .18 : room?.id === 'keepersRoom' ? .12 : room ? .065 : 0;
		s._ramp( this.returns[ 0 ], early + .22 * shaft + .16 * lantern, .18 );
		s._ramp( this.returns[ 1 ], .21 * shaft + .04 * lantern, .18 );
		s._ramp( this.returns[ 2 ], .12 * shaft, .18 );

		this.wetBoots = saturate( this.wetBoots + dt * ( ( st.rain || 0 ) * ( 1 - ( st.shelter || 0 ) ) * .5 - .025 ) );
		const raised = ( st.telescope || 0 ) > .24;
		if ( this.last ) {
			const pickup = st.carrying !== this.last.carrying;
			const brace = st.braced && ! this.last.braced;
			if ( pickup || brace || raised !== this.raised ) {
				this.cloth( -40 );
				if ( pickup && ! muted?.has( 'foley' ) ) s._shot?.( 'bail_click', 'handle', s.near, -44, .67, s.ctx.currentTime + .13 );
			}
		}
		this.last = st;
		this.raised = raised;

		// The small stove in the keepers' room is explicitly cold. Only the
		// kitchen range follows the player's lighting and banking decisions.
		const stove = KITCHEN.stove;
		const fire = stove && st.fireLit && ! muted?.has( 'interior' ) ?
			( room?.id === 'kitchen' ? .19 : room?.id === 'berth' || st.inRoom ? .028 : 0 ) * ( st.banked ? .17 : 1 ) : 0;
		if ( fire ) station._at( this.stovePan, stove.x, stove.y, stove.z );
		station._recordedLoop( 'stove_coals', this.fireGain, fire );

		const pane = room && weatherPane( room, p, wind, this.pane );
		this.pane = pane;
		const face = pane ? incidence( pane, wind ) : lantern;
		if ( pane ) station._at( this.rainPan, ...pane.center );
		else if ( lantern ) station._at( this.rainPan, -2.2 * ( wind?.x ?? 1 ), station.tower.deck + 1.7, -2.2 * ( wind?.y ?? 0 ) );
		const paneLevel = rain * ( .08 + .24 * face ) * ( .75 + .55 * gust ) * ( pane ? 1 : lantern );
		station._recordedLoop( 'window_rain', this.paneGain, paneLevel * focus );
		// Keep enough of the diffuse bed to bridge each doorway.
		const outside = 1 - ( st.shelter ?? st.indoor ?? 0 );
		s._ramp( station.rainGain.gain, rain * ( .012 + .075 * outside ) * focus, .4 );
		if ( quiet || ! ( dt > 0 ) ) return;

		// Event timers run only while the source is audible. No backlog
		// of snaps and creaks on returning after a long walk.
		if ( pane && ! muted?.has( 'interior' ) && ( this.woodTimer -= dt ) <= 0 ) {
			this.woodTimer = between( 27, 74 );
			s._shot?.( 'arrival_creak', 'timber', this.rainPan, between( -48, -43 ), between( .73, .93 ) );
		}
		if ( ( pane || lantern > .85 ) && ! muted?.has( 'rattles' ) && ( this.rattleTimer -= dt ) <= 0 && gust * ( .5 + .5 * face ) > .64 ) {
			this.rattleTimer = between( 9, 26 );
			const t = s.ctx.currentTime + .01;
			s._shot?.( 'bail_click', 'sash', this.rainPan, -42, .61, t );
			s._shot?.( 'bail_click', 'sash', this.rainPan, -47, .67, t + between( .08, .18 ) );
		}
	}
}
