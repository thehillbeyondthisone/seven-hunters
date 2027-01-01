import { GateWorkProps } from '../world/flannan/GateWorkProps.js';
import { touchInstruction } from '../mobile/MobileOptions.js';
import { Vector3, MathUtils } from '../engine/math/index.js';
import { Interact } from './Interact.js';
import { StoryUI } from './StoryUI.js';
import { ArrivalConversation } from './ArrivalConversation.js';
import { FirstWatchRevision } from './FirstWatchRevision.js';
import { upkeepHours } from './WatchPacing.js';
import { StoryAudioCues } from './StoryAudioCues.js';
import { installArchiveDocuments, ARCHIVE_DOCUMENTS } from './ArchiveDocuments.js';
import { BoatArrival, CROSSING_SECONDS, DEPARTURE_VISIBLE_SECONDS } from './BoatArrival.js';
import { IslandReveal } from './IslandReveal.js';
import { IntroLessons, INTRO_PAPERS } from './IntroLessons.js';
import { KeeperDuties, KEEPER_PAPER } from './KeeperDuties.js';
import { NextWatch } from './NextWatch.js';
import { RoomArrival } from './RoomArrival.js';
import { Unpacking, BROWNIE_PAPER } from './Unpacking.js';
import { SignalLampStudy, SIGNAL_LAMP_PAPER } from './SignalLampStudy.js';
import { WeatherObservations } from './WeatherObservations.js';
import { MorningServicing, MORNING_PAPER } from './MorningServicing.js';
import { TowerTravel } from './TowerTravel.js';
import { KeeperSafety } from '../player/KeeperSafety.js';
import { ReturningLight, isletLightPosition } from './ReturningLight.js';
import { StormReview } from './StormReview.js';
import { LaterWatch } from './LaterWatch.js';
import { Photography } from './Photography.js';
import { CutsceneReview } from './CutsceneReview.js';
import { storyGuidance } from './Guidance.js';
import { Watcher } from './Watcher.js';
import * as S from './Script.js';
import { WARN } from '../station/Lamp.js';
import { Beams, hazeTransmittance } from '../station/Beams.js';
import { hazeDensityForVisibility } from '../post/AirHaze.js';
import { STATION, TOWER, ROOM, updateDoor } from '../world/flannan/Station.js';

// The first night (docs/PLAN.md §3), continued by NextWatch: Thursday 3rd January 1901, from the landing at 13.40 to the
// journal written after sunrise. It keeps the game's clock, the weather (clear at dusk, the haar from the
// west at night), the beats and their objectives, the interactions, the Watcher, the eerie beats, the
// journal, and a save in the browser.
//
// The clock: h, hours since midnight at the start of the 3rd (the setting's day 19 after 15 December 1900).
// It runs 1 game minute in 2.5 s before the lamp is lit, a minute a second after; it stops while a page
// is open; "keep the watch" skips to what comes next.

const DAY0 = 19; // Setting.js dayOffset of 3 January 1901
const START = 13 + 40 / 60;
const RATE_DAY = 1 / 150; // game hours per real second
const RATE_NIGHT = 1 / 60;
const HER_APPEAR = 16.4, HER_CALL = 16.5;
const HAAR = 20.6; // the haar comes down (earlier if you said the island's name)
const DAWN_SKIP = 32.4; // 08.24 on the 4th
const SAVE_KEY = 'sevenhunters.night1.v1';
const HER_LAMP = 1.5e5; // the Watcher's lamp (Beams far light intensity)

const _v = new Vector3(), _w = new Vector3(), _eye = new Vector3();
const lc = ( t ) => t.charAt( 0 ).toLowerCase() + t.slice( 1 ); // ("Fresh breeze, SW" -> "fresh breeze, SW")

// "15.09" (the log's own way of writing the time), from hours since midnight on the 3rd
export function clockText( h ) {

	const m = Math.floor( ( ( h % 24 ) + 24 ) % 24 * 60 + 1e-6 );
	return `${ String( Math.floor( m / 60 ) ).padStart( 2, '0' ) }.${ String( m % 60 ).padStart( 2, '0' ) }`;

}

// visibility at sea level (km) and the cloud cover through the night
export function weatherAt( h, haar = HAAR ) {

	const clear = 60, fog = 1.3;
	let vis = clear;
	if ( h > haar ) vis = fog + ( clear - fog ) * Math.exp( - ( h - haar ) / 0.18 );
	// a little breathing in the haar
	if ( h > haar + 0.6 && h < 29.5 ) vis = fog * ( 1 + 0.35 * Math.sin( h * 5.1 ) * Math.sin( h * 2.3 + 1 ) );
	if ( h >= 29.5 ) vis = fog + ( 25 - fog ) * MathUtils.smoothstep( h, 29.5, 32.2 );
	const clouds = h < haar ? 0.58 : h < 29.5 ? 0.72 : 0.6;
	return { vis, clouds };

}

export class Story {

	constructor( app ) {

		this.app = app;
		this.saveKey = app.qs?.has( 'interiorPreview' ) ? 'sevenhunters.interior-preview.v1' : app.qs?.has( 'unpackingPreview' ) ? 'sevenhunters.unpacking-preview.v1' : app.qs?.has( 'firstWatchPreview' ) ? 'sevenhunters.first-watch-preview.v1' : app.isArrivalAtmosphere ? 'sevenhunters.arrival-atmosphere-preview.v1' : app.qs?.has( 'keeperPreview' ) ? 'sevenhunters.keeper-duty-preview.v1' : app.qs?.has( 'islandRevealPreview' ) ? 'sevenhunters.island-reveal-preview.v1' : app.qs?.has( 'chapterPreview' ) ? `sevenhunters.chapter-preview.${ app.qs.get( 'chapterPreview' ) || 'kitchen' }.v1` : app.qs?.has( 'arrivalPreview' ) ? 'sevenhunters.arrival-preview.v1' : SAVE_KEY;
		if ( app.qs?.has( 'weatherObservationsPreview' ) ) this.saveKey = `sevenhunters.weather-observations-preview.${ [ '21', '33' ].includes( app.qs.get( 'weatherObservationsPreview' ) ) ? app.qs.get( 'weatherObservationsPreview' ) : '18' }.v1`;
		if ( app.qs?.has( 'morningPreview' ) ) this.saveKey = `sevenhunters.morning-servicing-preview.${ app.qs.get( 'morningPreview' ) === 'familiar' ? 'familiar' : 'first' }.v1`;
		if ( app.qs?.has( 'signalLampPreview' ) ) this.saveKey = 'sevenhunters.signal-lamp-preview.v1';
		if ( app.qs?.has( 'returningLightPreview' ) ) this.saveKey = 'sevenhunters.returning-light-preview.v1';
		if ( app.qs?.has( 'stormPreview' ) ) this.saveKey = 'sevenhunters.storm-preview.v1';
		if ( app.qs?.has( 'coastPreview' ) ) this.saveKey = 'sevenhunters.coast-preview.v1';
		if ( app.qs?.has( 'laterWatchPreview' ) ) this.saveKey = `sevenhunters.later-watch-preview.${app.qs.get('laterWatchPreview')||'photography'}.v1`;
		const st = app.village.station;
		this.station = st;
		this.moving = st.moving;
		this.lamp = app.lamp;
		this.ui = new StoryUI( { input: app.input } );
		this.ui.onRestart = () => {

			this.clearSave();
			location.reload();

		};

		this.interact = new Interact( { camera: app.camera, input: app.input, player: app.player } );
		this.watcher = new Watcher();
		this.watcher.onSent = ( text, minutes ) => {

			this.h += minutes / 60;

		};

		this.h = START;
		this.beat = 'intro';
		this.flags = {};
		this.rows = []; // the journal: [ hours, text ]
		this.obs = {}; // the hour -> the chalked observation
		this.hasTelescope = false;
		this.signal = false; // at the signal lamp, talking
		this.tel = 0; // the telescope's raise 0..1
		this.paused = true;
		this.saidName = false;
		this.haar = HAAR;
		this.islet = null; // { t: seconds showing, seen }
		this.isletAt = isletLightPosition( app.terrainData );
		this.saveT = 0;
		this.safeCheckpoint = null;
		this.baseFov = app.camera.fov;
		this.arrival = app.arrival || new BoatArrival( { ...app, query: app.query || app.player.query } );
		this.islandReveal = new IslandReveal( this );
		app.player.canSprint = () => ! this.islandReveal.quietWalk;
		this.hand = app.handLamp; // the storm lantern: on the keepers' room table until taken
		this.hand.carried = false;
		this.hand.lit = false;
		this.hand.glow = 0;
		this.doors = {};
		for ( const d of this.moving.doors ) ( this.doors[ d.name ] = this.doors[ d.name ] || [] ).push( d );
		this.her = this._herPosition();
		this.lamp.onWarning = () => this._bell();
		this.lamp.onStopped = () => {

			if ( this.lamp.lit ) this.flags.stoppedAt = this.h;

		};

		// Fresh nights begin offshore. Existing saves wait for the continue/begin choice.
		if ( ! this.loadSave() ) {

			this.h = START - 10 / 60;
			this.arrival.begin();

		}
		this.signalLight = app.signalLight;
		this._keys = ( e ) => this._key( e );
		window.addEventListener( 'keydown', this._keys, true );
		document.addEventListener( 'visibilitychange', () => { if ( document.hidden ) this.islandReveal.music.stop(); } );
		this._items();
		installArchiveDocuments( this );
		this.next = new NextWatch( this );
		this.next.install();
		this.keeper = new KeeperDuties( this );
		this.keeper.install();
		this.intro = new IntroLessons( this );
		this.roomArrival = new RoomArrival( this );
		this.unpacking = new Unpacking( this );
		this.unpacking.install();
		this.weatherObservations = new WeatherObservations( this );
		this.weatherObservations.install();
		this.morning = new MorningServicing( this );
		this.morning.install();
		this.lampStudy = new SignalLampStudy( this );
		this.lampStudy.install();
		this.towerTravel = new TowerTravel( this );
		this.towerTravel.install();
		this.returningLight = new ReturningLight( this ); this.returningLight.install();
		this.storm = new StormReview( this ); this.storm.install();
		this.photography = new Photography( this ); this.photography.install();
		this.later = new LaterWatch( this ); this.later.install();
		this.cutsceneReview = new CutsceneReview( this );
		this.arrivalConversation = new ArrivalConversation( this );
		this.firstWatch = new FirstWatchRevision( this ); this.firstWatch.install();
		this.gateWork = new GateWorkProps( this );
		this.audioCues = new StoryAudioCues( this );
		this.ui.onPaper = () => this.audioCues.play( 'paper' );
		this.onStoryCue = name => name === 'morning-preparation-end' ? this.audioCues.stop() : this.audioCues.play( name );
		if ( app.coastal ) app.keeperSafety = new KeeperSafety( app, this );

	}

	// Gallan Head: the Watcher's lamp on the headland, a few metres above the ground
	_herPosition() {

		const F = this.app.flannan, g = F.places.gallanHead;
		const ground = Math.max( F.grids.uig.at( g.x, g.z ), F.grids.hebrides.at( g.x, g.z ), 0 );
		return new Vector3( g.x, ground + 4, g.z );

	}

	// ---------------------------------------------------------------- the clock

	get cinematic() { return !! ( this.keeper?.cinematic || this.firstWatch?.cutscene.active || this.storm?.cutscene?.active || this.next?.cinematic ); }

	get signalCanLeave() { return !! this.signal && ! [ 'sending', 'replying' ].includes( this.watcher.state ) && ! this.ui.open; }

	get hour() {

		return this.h;

	}

	get clockRate() { return this.lamp.lit || this.h > 24 ? RATE_NIGHT : RATE_DAY; }

	_applyClock() {

		const app = this.app;
		app.settings.timeSpeed = 0;
		app.settings.timeOfDay = ( ( this.h % 24 ) + 24 ) % 24;
		app.setting.dayOffset = DAY0 + Math.floor( this.h / 24 );

	}

	dayText( h = this.h ) {

		const date = new Date( Date.UTC( 1901, 0, 3 + Math.floor( h / 24 ) ) );
		const day = date.getUTCDate(), suffix = day === 1 || day === 21 || day === 31 ? 'st' : day === 2 || day === 22 ? 'nd' : day === 3 || day === 23 ? 'rd' : 'th';
		const month=['January','February','March','April','May','June','July','August','September','October','November','December'][date.getUTCMonth()];
		return `${ [ 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday' ][ date.getUTCDay() ] } ${ day }${ suffix } ${month} ${date.getUTCFullYear()}`;

	}

	// ---------------------------------------------------------------- start

	// A consistent establishing shot, including when a saved watch is waiting.
	// This never changes the player's saved position or the watch's clock.
	setTitleView( active ) {
		this.titleView = active;
		this.ui.setHUD( ! active );
		if ( active ) {
			this.app.player.busy = true;
			this._titleCamera();
		} else {
			this.app.player.busy = false;
			this.app.camera.fov = this.baseFov;
			this.app.camera.updateProjectionMatrix();
		}
		this.app.cameraCut?.();
	}

	// What the main menu and the saved-watch page say about the watch that is waiting (null: none).
	savedSummary( saved = this.app.qs?.has( 'signalLampPreview' ) ? null : this.loadSave() ) {

		return saved && {
			date: this.dayText( saved.h ), time: clockText( saved.h ),
			objective: saved.objective || S.GOALS[ saved.beat ] || '',
			entry: saved.rows?.at( -1 )?.[ 1 ] || '',
		};

	}

	get timeText() { return clockText( this.h ); }
	dutyText( text ) { return this.app.isMobile ? touchInstruction( text ) : text; }

	_titleCamera() {
		const cam = this.app.camera;
		cam.position.set( -46, 76.5, 48 );
		cam.lookAt( _v.set( -15, 88, 5 ) );
		cam.fov = 62;
		cam.updateProjectionMatrix();
	}

	// choice: 'continue' or 'new' when the main menu has already asked; otherwise a saved watch asks here.
	async start( choice = null ) {
		if ( this.titleView ) this.setTitleView( false );

		// This direct study route always offers a fresh lamp, in its own save namespace.
		const saved = this.app.qs?.has( 'signalLampPreview' ) ? null : this.loadSave();
		if ( saved ) {

			const v = choice ?? await this.ui.savedWatch( this.savedSummary( saved ) );
			if ( v !== 'new' ) {

				if ( saved.beat !== 'crossing' ) await this.app.ensureSceneReady?.();
				this._restore( saved );
				this.paused = false;
				return;

			}

			this.clearSave();

		}

		if ( this.app.qs?.has( 'signalLampPreview' ) ) {
			this.h = 13.5;
			this.arrival.group.visible = false;
			this.flags.landed = this.flags.islandRevealSeen = true;
			const p = this.app.player;
			p.position.set( TOWER.signalStand.x, TOWER.deck, TOWER.signalStand.z );
			p.yaw = Math.atan2( p.position.x - TOWER.signal.x, p.position.z - TOWER.signal.z );
			p.pitch = -0.3; p.mode = 'walk'; p.grounded = true;
			p.velocity.set( 0, 0, 0 ); p._camY = null; p.update( 0 );
			this.setBeat( 'evening' );
			this._applyClock();
			this.paused = false;
			this.lampStudy.enter();
			return;
		}
		if ( this.app.qs?.has( 'returningLightPreview' ) ) { await this.returningLight.begin( true ); return; }
		if ( this.app.qs?.has( 'laterWatchPreview' ) ) { await this.later.begin( this.app.qs.get('laterWatchPreview') || 'photography' ); return; }
		if ( this.app.qs?.has( 'stormPreview' ) || this.app.qs?.has( 'coastPreview' ) ) { await this.storm.begin( !! this.app.qs?.has( 'coastPreview' ) ); return; }
		if ( this.morning.enabled ) { await this.morning.start(); return; }
		if ( this.app.qs?.has( 'keeperPreview' ) ) { await this._previewKeeper(); return; }
		if ( this.app.qs?.has( 'islandRevealPreview' ) ) { await this._previewIslandReveal(); return; }
		if ( this.app.qs?.has( 'chapterPreview' ) ) { await this.next.preview( this.app.qs.get( 'chapterPreview' ) || 'kitchen' ); return; }
		this.flags.keeperRoutine = true;
		this.flags.roomArrival = { elapsed: 0, done: false };
		this.flags.unpacking = { stage: 0 };
		this.unpacking.sync();
		this.keeper.sync();
		if ( this.app.qs?.has( 'unpackingPreview' ) ) { await this._previewUnpacking(); return; }
		if ( this.app.qs?.has( 'weatherObservationsPreview' ) ) { await this._previewWeatherObservations(); return; }
		if ( this.app.qs?.has( 'firstWatchPreview' ) && this.app.qs.get( 'firstWatchPreview' ) !== 'crossing' ) { await this._previewFirstWatch(); return; }
		this.h = START - 10 / 60;
		this.arrival.begin();
		this._applyClock();
		await this.ui.card( [ S.DAY.place, 'Aboard the Hesperus’s landing boat' ], { kicker: S.TITLE, title: S.DAY.date } );
		this.setBeat( 'crossing' );
		this.paused = false;

	}

	get aboard() {

		return this.beat === 'crossing' || ( this.beat === 'intro' && this.arrival.group.visible && this.arrival.departure === null );

	}

	async _previewKeeper() {
		const app = this.app, p = app.player, T = TOWER;
		this.h = S.SUNSET - .5;
		this.flags.landed = this.flags.islandRevealSeen = true;
		this.flags.introLessons = { seen: [], pending: [], active: null, gap: 0, yard: true, done: true };
		this.arrival.group.visible = false;
		this.lamp.extinguish(); this.lamp.stop(); this.lamp.wind = this.lamp.glow = this.lamp.speed = 0;
		p.position.set( Math.cos( T.crankView ) * 1.95, T.deck, Math.sin( T.crankView ) * 1.95 );
		p.mode = 'walk'; p.grounded = true; p.velocity.set( 0, 0, 0 ); p.bob = 0;
		p.yaw = Math.atan2( p.position.x, p.position.z ); p.pitch = .15; p._camY = null; p.update( 0 );
		this.hand.carried = this.hand.lit = true;
		this._applyClock(); app.cameraCut?.();
		await this.ui.card( [ 'The previous watch has prepared the apparatus.', 'Examine it, raise the driving weight, and show the evening light.' ], { kicker: 'Keeper’s duties · first-lighting study', title: 'The evening light' } );
		this.setBeat( 'light' ); this.paused = false;
	}

	async _previewFirstWatch() {
		const app = this.app, p = app.player, T = TOWER;
		this.h = START + .25;
		this.flags.landed = this.flags.islandRevealSeen = true;
		this.flags.introLessons = { seen: [], pending: [], active: null, gap: 0, yard: true, done: true };
		this.arrival.group.visible = false;
		p.position.set( 3.4, STATION.yard, ROOM.door.z );
		p.mode = 'walk'; p.grounded = true; p.velocity.set( 0, 0, 0 ); p.bob = 0;
		p.yaw = Math.PI / 2; p.pitch = 0; p._camY = null; p.update( 0 );
		this._applyClock(); app.cameraCut?.();
		await this.ui.card( [ 'The boat has turned back. The evening light is waiting.', 'Your watch begins at the door of the keepers’ room.' ], { kicker: S.TITLE, title: 'A room to keep watch in' } );
		this.setBeat( 'room' ); this.paused = false;
	}

	async _previewWeatherObservations() {
		const app = this.app, p = app.player, at = [ '21', '33' ].includes( app.qs.get( 'weatherObservationsPreview' ) ) ? Number( app.qs.get( 'weatherObservationsPreview' ) ) : 18;
		this.h = at; this.arrival.group.visible = false;
		this.flags.landed = this.flags.islandRevealSeen = this.flags.boardRead = true;
		this.flags.roomArrival.done = true; this.flags.unpacking.stage = 5;
		this.flags.introLessons = { seen: [], pending: [], active: null, gap: 0, yard: true, done: true };
		this.flags.keeperDuty = { inspected: true, verified: true, descentSeen: true, rewound: true };
		this.flags.litAt = S.SUNSET;
		if ( at === 21 ) this.obs[ 18 ] = { wind: 'Fresh breeze, SW', sea: 'Moderate', visibility: 'Earlier round already entered for this preview' };
		this.keeper.sync(); this.unpacking.sync();
		this.lamp.wind = .95;
		if ( at === 33 ) {
			this.lamp.extinguish(); this.lamp.stop();
			this.flags.firstNightComplete = 32.9;
			Object.assign( this.next.state, { started: true, crate: true, fireLit: true, weatherIntroduced: true } );
		} else { this.lamp.ignite(); this.lamp.start(); this.lamp.glow = this.lamp.speed = 1; }
		this.hand.carried = this.hand.lit = true; this.hasTelescope = true; this.moving.telescope.visible = false;
		this.watcher.state = 'done';
		for ( const d of this.doors.house ) d.target = d.open = 1;
		p.position.set( ROOM.barometer.x, TOWER.floor, ROOM.barometer.z + 1.1 );
		p.mode = 'walk'; p.grounded = true; p.velocity.set( 0, 0, 0 ); p.bob = 0;
		p.yaw = 0; p.pitch = Math.atan2( ROOM.barometer.y - p.position.y - 1.62, 1.1 );
		// Optional entry poses for isolated render/interaction review. The normal
		// round still starts in the room and is completed on foot.
		const location = app.qs.get( 'weatherLocation' );
		let target;
		if ( location === 'thermometer' ) { p.position.set( ROOM.thermometer.x, STATION.yard, ROOM.thermometer.z-1 ); target = ROOM.thermometer; }
		if ( location === 'vane' ) { p.position.set( this.weatherObservations.windStand.x, STATION.yard, this.weatherObservations.windStand.z ); target = this.station.parts.windVane; }
		if ( location === 'sea' || location === 'landmarks' || location === 'island' ) { p.position.set( Math.cos(TOWER.galleryDoor)*3.1, TOWER.deck, Math.sin(TOWER.galleryDoor)*3.1 ); target = location === 'sea' ? new Vector3(500,0,100) : location === 'island' ? this.weatherObservations.landmarkPosition( 'near' ) : this.her; }
		if ( location === 'slate' ) { p.position.set( ROOM.slate.x, TOWER.floor, ROOM.slate.z+.9 ); target = ROOM.slate; }
		if ( target ) { const dx = target.x-p.position.x, dz = target.z-p.position.z; p.yaw = Math.atan2(-dx,-dz); p.pitch = Math.atan2(target.y-p.position.y-1.62,Math.hypot(dx,dz)); }
		p._camY = null; p.update( 0 ); this._applyClock(); app.cameraCut?.();
		this.setBeat( at === 33 ? 'd2weather' : 'evening' );
		await this.ui.card( [ 'Read the barometer in the room and the shaded thermometer outside the north wall.', 'Observe the roof vane from the yard. Then step onto the balcony, observe the sea and identify Gallan Head and Eilean Tighe. Return to chalk the slate.', 'This study has a separate save. Instrument designs, placement and game weather are reconstructions.' ], { kicker: S.TITLE, title: at === 33 ? 'Day two · Morning weather and the lookout' : `${ at === 18 ? 'Six' : 'Nine' } o’clock observations` } );
		this.paused = false;
	}

	async _previewUnpacking() {
		const app = this.app, p = app.player;
		this.h = 15.65;
		this.flags.landed = this.flags.islandRevealSeen = true;
		this.flags.roomArrival.done = true;
		this.flags.introLessons = { seen: [], pending: [], active: null, gap: 0, yard: true, done: true };
		this.flags.litAt = S.SUNSET;
		this.flags.keeperDuty = { inspected: true, verified: true, descentSeen: true, rewound: true };
		this.arrival.group.visible = false;
		this.lamp.wind = .95; this.lamp.ignite(); this.lamp.start(); this.lamp.glow = this.lamp.speed = 1;
		this.keeper.sync();
		this.hand.carried = this.hand.lit = true;
		for ( const d of this.doors.house ) d.target = d.open = 0;
		p.position.set( -1.25, TOWER.floor, 4.0 );
		p.mode = 'walk'; p.grounded = true; p.velocity.set( 0, 0, 0 ); p.bob = 0;
		p.yaw = Math.atan2( p.position.x - ROOM.bag.x, p.position.z - ROOM.bag.z );
		p.pitch = Math.atan2( ROOM.bag.y - p.position.y - 1.62, Math.hypot( p.position.x - ROOM.bag.x, p.position.z - ROOM.bag.z ) );
		p._camY = null; p.update( 0 ); this._applyClock(); app.cameraCut?.();
		await this.ui.card( [ 'The evening light is burning. The machine is wound.', 'For a moment, there is time for your own things.' ], { kicker: S.TITLE, title: 'One roll. Six pictures.' } );
		this.setBeat( 'watch' ); this.paused = false;
	}

	_placeAtRevealCrest() {
		const app = this.app, p = app.player, L = this.station.landings.east, top = L.top;
		this.h = START; this.flags.landed = true;
		this.arrival.elapsed = CROSSING_SECONDS; this.arrival.departure = 45; this.arrival.group.visible = true;
		this.arrival.pose( 0 );
		p.position.set( top.x - L.dir[ 0 ] * 0.1, L.steps.to.y, top.z - L.dir[ 1 ] * 0.1 );
		p.position.y = Math.max( app.terrainData.heightAt( p.position.x, p.position.z ), app.colliders.groundHeightAt( p.position.x, p.position.z, L.steps.to.y + 1 ) );
		p.mode = 'walk'; p.grounded = true; p.velocity.set( 0, 0, 0 ); p.bob = 0;
		p.yaw = Math.atan2( p.position.x, p.position.z );
		p.pitch = Math.atan2( this.station.focal - p.position.y - 1.62, Math.hypot( p.position.x, p.position.z ) );
		p._camY = null; p.update( 0 );
		this._applyClock(); app.cameraCut?.();
	}

	async _previewIslandReveal() {
		this._placeAtRevealCrest();
		await this.ui.card( [ 'At the head of the east steps', 'The island opens out before you.' ], { kicker: S.TITLE, title: 'The first look back' } );
		this.setBeat( 'climb' ); this.paused = false;
	}

	async _readPapers() {

		if ( this.ui.open || this.paused ) return;
		const read = this.flags.papersRead || ( this.flags.papersRead = [] );
		await this.ui.packet( [ ...S.CROSSING_PAPERS, ...INTRO_PAPERS, ...( this.keeper.enabled ? [ KEEPER_PAPER ] : [] ), ...( this.morning.enabled ? [ MORNING_PAPER ] : [] ), ...( this.unpacking.stage >= 3 ? [ BROWNIE_PAPER ] : [] ), ...( this.flags.signalLamp?.examined ? [ SIGNAL_LAMP_PAPER ] : [] ) ], read, ( id ) => {

			if ( ! read.includes( id ) ) read.push( id );
			if ( id === 'brownie' && this.unpacking.stage === 4 ) this.flags.unpacking.examined = true;
			this.save();

		}, { time: clockText( this.h ), date: this.dayText(), duty: this.goal(), chart: ARCHIVE_DOCUMENTS.islandMap,
			entries: this._journalRows() } );

	}

	async _disembark() {

		if ( this.beat !== 'crossing' || ! this.arrival.ready || this.paused || this.ui.open ) return;
		if ( this.arrivalConversation.advance() ) return;
		this.paused = true;
		try {

			await this.ui.fade( 'A hand on the stone. Your bag follows you up.', 1600, () => this.app.ensureSceneReady?.() );

		} catch ( error ) {

			console.error( 'Station warmup failed:', error );
			await this.ui.card( [ 'The station could not be prepared. Reload the page to try again; your watch is still aboard the boat.' ], { title: 'Waiting at the landing' } );
			this.paused = false;
			return;

		}
		this.h = START;
		this._placeAtLanding();
		this.arrival.departure = 0;
		this.arrivalConversation.depart();
		this.row( this.h, 'Landed at the east landing from Hesperus. The boat went back. Instructions await at the station.' );
		this.flags.landed = true;
		this.setBeat( 'climb' );
		this.paused = false;
		this.toast( this.app.isMobile ? '“Keep her lit. We’ll be back within the fortnight.”  ·  Your papers are in Tools.' : '“Keep her lit. We’ll be back within the fortnight.”  ·  B reads your papers.', 7000 );

	}

	_placeAtLanding() {

		const p = this.app.player, L = this.station.landings.east;
		p.position.set( L.stage.x - L.dir[ 0 ] * 1.5, L.stage.y, L.stage.z - L.dir[ 1 ] * 1.5 );
		p.position.y = Math.max( this.app.terrainData.heightAt( p.position.x, p.position.z ), this.app.colliders.groundHeightAt( p.position.x, p.position.z, L.stage.y + 1 ) );
		// facing up the flight
		p.yaw = Math.atan2( L.dir[ 0 ], L.dir[ 1 ] );
		p.pitch = 0.32;
		p.velocity.set( 0, 0, 0 );
		p.mode = 'walk';
		p.grounded = true; p.bob = 0; p._camY = null;
		p.update( 0 );
		if ( this.app.cameraCut ) this.app.cameraCut();

	}

	// ---------------------------------------------------------------- beats and the journal

	setBeat( b ) {

		if ( b === this.beat ) return;
		this.beat = b;
		this.save();

	}

	row( h, text ) {

		this.rows.push( [ h, text ] );

	}

	// the most pressing thing to do now
	goal() {
		if ( this.later?.active ) return this.later.goal();
		if ( this.storm?.active ) return this.storm.goal();
		if ( this.returningLight?.active ) return this.returningLight.goal();
		if ( this.morning?.enabled ) return this.morning.goal();
		const firstWatchGoal = this.firstWatch?.goal();
		if ( firstWatchGoal ) return firstWatchGoal;
		const keeperGoal = this.keeper?.goal();
		if ( keeperGoal ) return keeperGoal;

		if ( this.next?.active ) return this.next.goal();
		const b = this.beat;
		if ( b === 'intro' || b === 'end' ) return '';
		if ( b === 'crossing' && this.arrivalConversation?.active ) return this.app.isMobile ? 'Listen to the boatman. Read papers opens the packet; Next remark continues.' : 'Listen to the boatman. Press any key to continue; B opens the papers.';
		if ( b === 'crossing' && this.app.isMobile ) return this.arrival.ready ? 'Tap Step ashore to leave the boat.' : 'Read your papers, or tap Go to landing.';
		if ( b === 'crossing' ) return this.arrival.ready ? 'Enter · Step ashore. B · Read your papers.' : S.GOALS.crossing;
		if ( this.lamp.lit && this.lamp.wind < WARN && this.lamp.running ) return S.GOALS.bell;
		if ( this.lamp.lit && this.lamp.wind <= 0 ) return S.GOALS.bell;
		if ( b === 'gate' ) return S.GOALS.gate;
		const due = this._obsDue();
		if ( due && b !== 'dawn' && b !== 'journal' ) return this.weatherObservations.goal();
		if ( this.watcher.state === 'calling' || this.watcher.state === 'waiting' || ( this.watcher.state === 'steady' && this.lamp.lit ) ) return this.hasTelescope ? S.GOALS.answer : S.GOALS.gallan;
		if ( this.watcher.talking && ! this.signal ) return 'Return to the balcony signal lamp to continue the exchange. Your place is kept.';
		const unpackingGoal = this.unpacking?.goal();
		if ( unpackingGoal ) return unpackingGoal;
		if ( b === 'haar' ) return 'The far shore is lost in fog. Examine the sea from the east balcony rail.';
		if ( b === 'light' && this._inLantern() ) return this.h < S.SUNSET - 0.25 ? S.GOALS.lightWait : S.GOALS.lightHere;
		if ( b === 'machine' && this._inLantern() ) return S.GOALS.machineHere;
		return S.GOALS[ b ] || '';

	}

	_inLantern() {

		const p = this.app.player.position;
		return Math.hypot( p.x, p.z ) < 2.2 && p.y > TOWER.deck - 0.3 && p.y < TOWER.deck + 4.5;

	}

	_obsDue() {
		if ( this.later?.active ) return 0;
		if ( this.returningLight?.active || this.storm?.active ) return 0;

		if ( this.next?.active ) return this.next.observationDue();
		// The opening watch teaches the light and contact with Cate. The full
		// observation routine starts in daylight on day two; old preview URLs
		// retain their own isolated six/nine o'clock rounds.
		if ( ! this.app.qs?.has( 'weatherObservationsPreview' ) ) return 0;
		for ( const at of [ 18, 21 ] ) if ( this.h >= at - 0.1 && ! this.obs[ at ] && this.h < at + 2.5 && this.lamp.lit ) return at;
		return 0;

	}

	// ---------------------------------------------------------------- the interactions

	_items() {

		const I = this.interact, R = ROOM, T = TOWER, st = this.station, m = st.parts.marks;
		const read = ( note ) => () => this.ui.read( note );
		const door = ( name, verb = 'door' ) => ( {
			text: () => ( this.doors[ name ][ 0 ].target > 0.5 ? `Shut the ${ verb }` : `Open the ${ verb }` ),
			use: () => this._toggle( name ),
		} );

		// the gate and the doors
		I.add( { id: 'gate', at: new Vector3( STATION.eastGate.x - 0.25, STATION.yard + 0.8, STATION.eastGate.z ), reach: 2.4, size: 1.3, ...door( 'gate', 'gate' ) } );
		const southGate = I.add( { id: 'southGate', at: new Vector3( STATION.southGate.x, STATION.yard+.8, STATION.southGate.z-.25 ), reach:2.4,size:1.1,
			when:()=>this.beat!=='storm-prepare'||!!this.storm?.state.secured,
			text:()=>this.doors.southGate[0].target>.5?'Close the south gate and wrap the rope':this.flags.gateRopes?.[1]?.secured?'Unwrap the rope and open the south gate':'Open the south gate',
			use:()=>{const ds=this.doors.southGate;if(ds[0].target>.5){this.firstWatch.secureGate(1,{reason:'routine'});this.toast('The south gate is shut. I have drawn the rope tight.',4200);return;}for(const d of ds)d.target=1;this.firstWatch.openGate(1);this.sound?.door('gate',1,ds[0].center);this.save();} } );
		Object.defineProperty( southGate, 'hold', { configurable: true, get: () => this.doors.southGate[0].target > .5 ? 1.2 : 0 } );
		I.add( { id: 'houseDoor', at: new Vector3( R.door.x - 0.1, T.floor + 1.1, R.door.z ), reach: 2.0, size: 0.6, ...door( 'house' ) } );
		I.add( { id: 'galleryDoor', at: () => _v.set( Math.cos( T.galleryDoor ) * 2.28, T.deck + 1.0, Math.sin( T.galleryDoor ) * 2.28 ), reach: 1.8, size: 0.45, ...door( 'gallery' ) } );

		// the keepers' room
		I.add( { id: 'letter', at: R.letter, size: 0.2, text: 'Read the Board\'s letter', use: async () => {

			await this.ui.read( S.LETTER );
			if ( this.beat === 'letter' || this.beat === 'room' ) {

				this.setBeat( 'light' );
				this.intro.afterBoardLetter();
				this.toast( `Sunset at ${ clockText( S.SUNSET ) }` );

			}

		} } );
		I.add( { id: 'journal', at: R.journal, size: 0.22, text: () => ( this.beat === 'journal' ? 'Write up the journal' : 'Look at the journal' ), use: () => ( this.beat === 'journal' ? this._writeJournal() : this.ui.read( S.NOTES.journal ) ) } );
		I.add( { id: 'slate', at: R.slate, size: 0.2, text: () => ( this._obsDue() ? 'Chalk the observations on the slate' : 'Look at the slate' ), use: () => ( this._obsDue() ? this._observe( this._obsDue() ) : this._readSlate() ) } );
		I.add( { id: 'barometer', at: R.barometer, size: 0.2, text: 'Read the barometer', use: () => this.toast( 'The barometer: ' + S.barometer( this.h ) ) } );
		I.add( { id: 'clock', at: R.clock, size: 0.2, text: 'The clock', use: () => this.toast( `The clock says ${ clockText( this.h ) }.` ) } );
		I.add( { id: 'oilskins', at: R.oilskins, size: 0.45, text: 'The oilskins', use: read( S.NOTES.oilskins ) } );
		I.add( { id: 'stove', at: R.stove, size: 0.4, text: 'The stove', use: read( S.NOTES.stove ) } );
		if ( R.bag ) I.add( { id: 'bag', at: R.bag, size: .5, halfSize: new Vector3( .49, .23, .25 ), reach: 2.1,
			text: 'Your bag', use: read( S.NOTES.bag ) } );
		I.add( { id: 'westDoor', at: R.westDoor, size: 0.5, when:()=>!this.later?.active, text: 'The bedrooms', use: read( S.NOTES.westDoor ) } );
		I.add( { id: 'kitchenDoor', at: R.kitchenDoor, size: 0.5, text: 'The kitchen', use: read( S.NOTES.kitchenDoor ) } );
		I.add( { id: 'handLamp', at: () => _v.copy( this.hand.rest.position ).setY( this.hand.rest.position.y + 0.15 ), size: 0.32, reach: 2.2, when: () => ! this.hand.carried, text: 'Take the storm lantern', use: () => {

			this.hand.carried = true;
			if ( ! this.app.isVRPreview ) this.hand.liftFromTable?.( this.app.camera.position );
			this.toast( this.app.isMobile ? 'Open Tools and tap Lantern to light it or put it out.' : 'L lights the lantern and puts it out.', 5000 );
			this.save();

		} } );
		I.add( { id: 'chair', at: () => _v.set( R.letter.x + 0.3, T.floor + 0.6, R.letter.z + 0.5 ), size: 0.35, text: () => this._watchText(), when: () => !! this._watchText(), use: () => this._keepWatch() } );

		// the lantern
		// (the target: the lens from its table to its crown; the focal plane is above your head)
		I.add( { id: 'lens', at: () => _v.set( 0, TOWER.deck + 2.1, 0 ), reach: 2.4, size: 1.0, hold: 2.2,
			text: () => this._lensText(),
			when: () => !! this._lensText(),
			use: () => this._useLens(),
		} );
		I.add( { id: 'crank', at: T.crank, reach: 1.5, size: 0.3, hold: 1e9,
			when: () => ! this.keeper?.linear || this.keeper.allows( 'crank' ),
			text: () => ( this.lamp.wind >= 0.999 ? 'The machine is fully wound' : 'Wind the machine' ),
			progress: () => this.lamp.wind,
			// keeper duties and the morning study wind at half the story's pace (KeeperDuties.wind)
			rate: () => ( this.keeper?.active || this.morning?.enabled ) && ! this.storm?.active && ! this.returningLight?.active ? 0.1 : 0.2,
			detail: () => ( this.lamp.wind >= 0.999 ? 'Fully raised. Release E.' : 'Raises the weight whose slow fall turns the lens' ),
			onHold: ( dt ) => this._wind( dt ),
			onRelease: () => this.sound && this.sound.ratchet( false ),
		} );
		// Approach the instrument on its sill; the stair arrival is a place to
		// take in the lantern before choosing something to use.
		I.add( { id: 'telescope', at: T.telescope, reach: 1.0, size: 0.2, when: () => ! this.hasTelescope, text: 'Take the telescope', use: () => {

			this.hasTelescope = true;
			this.moving.telescope.visible = false;
			this.toast( this.app.isMobile ? 'Open Tools and tap Telescope to look through it. Tap Telescope again to lower it.' : 'Hold the right mouse button to look through the telescope.', 5000 );
			this.save();

		} } );
		I.add( { id: 'stool', at: T.stool, size: 0.35, text: () => this._watchText(), when: () => !! this._watchText(), use: () => this._keepWatch() } );
		I.add( { id: 'signal', at: T.signal, reach: 2.0, size: 0.35,
			when: () => this.watcher.state !== 'away' && this.watcher.state !== 'done',
			text: () => ( this.hasTelescope ? 'Signal Gallan Head' : 'The signal lamp (you will want the telescope)' ),
			use: () => ( this.hasTelescope ? this._enterSignal() : this.toast( 'The telescope is on the lantern\'s sill, inside.' ) ),
		} );
		if ( T.daySignals ) I.add( { id: 'daySignals', at: T.daySignals.at, reach: 2.1, size: .28,
			text: 'Examine the daylight signals',
			when: () => ! [ 'intro', 'crossing', 'end' ].includes( this.beat )
				&& Math.abs( this.app.player.position.y - T.deck ) < .35
				&& Math.hypot( this.app.player.position.x, this.app.player.position.z ) > T.gallery.ledgeOuter,
			use: () => this.ui.read( {
				title: 'A request across the water',
				body: [
					'The dark discs are lashed beneath the rail, their lines made fast. Shown on the poles projecting from the balcony, their number and position ask the watchers on Lewis for assistance.',
					'They stay stowed until they are needed. There is no daily all-well signal; haze can hide the island from the shore for days at a time.',
				],
			} ),
		} );

		// out on the island
		if ( m.chapel ) I.add( { id: 'chapel', at: m.chapel, reach: 2.2, size: 0.6, text: 'Look inside Teampull Beannachadh', use: () => this._inspectRuin('chapel',S.NOTES.chapel) } );
		for(const id of ['bothyLarge','bothySmall'])if(m[id])I.add({id,at:m[id],reach:2.5,size:.7,text:'Look inside the old bothy',use:()=>this._inspectRuin(id,S.NOTES.bothies)});
		if ( m.ropeBox ) I.add( { id: 'ropeBox', at: m.ropeBox, reach: 2.4, size: 0.8, text: 'The rope box', use: read( S.NOTES.ropeBox ) } );

	}

	async _inspectRuin(id,note) {
		const history=this.station.parts.history;
		if(!history)return this.ui.read(note);
		const ch=history.chapel,s=id==='chapel'?ch:history.bothies.sites[id==='bothyLarge'?0:1];
		const camera=this.app.camera,saved={position:camera.position.clone(),quaternion:camera.quaternion.clone()},moveCamera=!this.app.xr?.active;
		// A reversible low inspection view; physical XR head position is never overridden.
		if(moveCamera)this.ruinInspect={position:new Vector3(s.x+(id==='chapel'?-2.25:id==='bothyLarge'?2.9:0),s.floor+.62,s.z+(id==='chapel'?.245:id==='bothySmall'?-1.9:0)),target:new Vector3(s.x+.5,s.floor+.55,s.z)};
		try{await this.ui.ruinInspection(note);}finally{this.ruinInspect=null;if(moveCamera){camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);this.app.cameraCut?.();}}
	}

	_toggle( name ) {

		const ds = this.doors[ name ];
		const open = ds[ 0 ].target > 0.5 ? 0 : 1;
		for ( const d of ds ) d.target = open;
		this.app.keeperHands?.reachDoor?.( ds[ 0 ] );
		if ( this.sound ) this.sound.door( name, open, ds[ 0 ].center );
		if ( name === 'gate' && open ) this.firstWatch?.openGate( 0 );

		this.save();

	}

	_lensText() {
		if ( this.later?.active ) return this.later.lensText();
		if ( this.storm?.active ) return this.storm.lensText();
		if ( this.returningLight?.active ) return this.returningLight.lensText();
		if ( this.morning?.enabled ) return this.lamp.lit ? 'Extinguish the lamp and stop the machine' : '';
		if ( this.keeper?.linear ) return this.keeper.active ? this.keeper.lensText() : '';
		if ( this.keeper?.active ) {
			const text = this.keeper.lensText();
			if ( text ) return text;
		}

		if ( this.next?.active ) return this.next.lensText();
		const L = this.lamp, h = this.h;
		if ( this.beat === 'end' ) return '';
		if ( ! L.lit && h < 24 ) {

			if ( this.beat === 'climb' || this.beat === 'room' || this.beat === 'letter' ) return h < S.SUNSET - 0.25 ? 'Wait for sunset' : 'Light the lamp';
			return h < S.SUNSET - 0.25 ? 'Wait for sunset' : 'Light the lamp';

		}

		if ( L.lit && h >= S.SUNRISE + 24 - 0.25 ) return 'Put out the lamp';
		if ( L.lit && this.beat === 'dawn' ) return 'Keep the watch until sunrise';
		return '';

	}

	async _useLens() {
		if ( this.later?.active ) return this.later.useLens();
		if ( this.storm?.active ) return this.storm.useLens();
		if ( this.returningLight?.active ) return this.returningLight.useLens();
		if ( this.morning?.enabled ) return this.morning.act( 'extinguish' );
		if ( this.keeper?.linear && ! this.keeper.allows( 'lens' ) ) return;
		if ( this.keeper?.active && await this.keeper.useLens() ) return;

		if ( this.next?.active ) return this.next.useLens();
		const L = this.lamp, h = this.h;
		if ( ! L.lit && h < 24 ) {

			if ( h < S.SUNSET - 0.25 ) {

				await this._skipTo( S.SUNSET - 0.03, 'You wait for the sun to go down.' );
				return;

			}

			L.ignite();
			if ( this.sound ) this.sound.ignite();
			this.flags.litAt = h;
			const late = h > S.SUNSET + 0.25;
			this.row( h, late ? 'Lamp lit (late).' : 'Lamp lit.' );
			if ( late ) this.flags.late = true;
			if ( L.wind > 0.5 ) {

				// (wound before it was lit: the machine is going already)
				this.row( h, 'Machine set going.' );
				this.setBeat( 'watch' );
				this.toast( 'The burner takes, and the lens is turning.' );

			} else {

				this.setBeat( 'machine' );
				this.toast( 'The burner takes. Now wind the machine: the crank on the pedestal.' );

			}

			return;

		}

		if ( L.lit && h >= S.SUNRISE + 24 - 0.25 ) {

			L.extinguish();
			L.stop();
			if ( this.sound ) this.sound.extinguish();
			this.row( h, 'Lamp extinguished. Machine stopped.' );
			this.setBeat( 'journal' );
			return;

		}

		if ( this.beat === 'dawn' ) await this._skipTo( S.SUNRISE + 24 - 0.2, 'The haar thins to the east.' );

	}

	_wind( dt ) {
		const later = this.storm?.active ? this.storm : this.returningLight?.active ? this.returningLight : this.later?.active ? this.later : null;
		if ( later ) { this.lamp.addWind( dt / 5 ); this.sound?.ratchet( this.lamp.wind < .999 ); later.onWind(); return; }
		if ( this.morning?.enabled ) { this.morning.wind( dt ); return; }
		if ( this.keeper?.linear && ! this.keeper.allows( 'crank' ) ) return;
		if ( this.keeper?.active ) { this.keeper.wind( dt ); return; }

		const L = this.lamp;
		if ( L.wind >= 0.999 ) {

			if ( this.sound ) this.sound.ratchet( false );
			return;

		}

		const was = L.wind;
		L.addWind( dt / 5 );
		if ( this.sound ) this.sound.ratchet( true );
		if ( this.next?.active ) { this.next.onWind(); return; }
		if ( was < WARN && L.wind >= WARN && this.beat !== 'machine' ) this.row( this.h, this.flags.stoppedAt ? `Machine going again: the light shown fixed from ${ clockText( this.flags.stoppedAt ) }.` : 'Machine wound.' );
		if ( was < WARN ) this.flags.stoppedAt = 0;
		if ( this.beat === 'machine' && L.wind > 0.5 ) {

			this.row( this.h, 'Machine set going.' );
			this.setBeat( 'watch' );

		}

	}

	_bell() {

		if ( ! this.lamp.lit ) return;
		this.toast( 'The machine\'s bell: the weight is near the foot of the tube.', 4500 );
		if ( this.sound ) this.sound.bell( TOWER.crank );

	}

	// ---- observations

	async _observe( at ) {
		return this.weatherObservations.slate();
	}

	_readSlate() {

		const label = at => Number( at ) === 33 ? '4 Jan · morning lesson' : `${ 3 + Math.floor( Number( at ) / 24 ) } Jan · ${ clockText( Number( at ) ) }`;
		const lines = Object.keys( this.obs ).sort( ( a, b ) => Number( a ) - Number( b ) ).filter( k => this.obs[ k ] && typeof this.obs[ k ] === 'object' ).map( ( k ) => `${ label( k ) }: ${ this.obs[ k ].wind }; sea ${ this.obs[ k ].sea.toLowerCase() }; ${ this.obs[ k ].visibility }.` );
		if ( this.obs[ 27 ] === 'auto' ) lines.push( '3 a.m.: entered during the small-hours watch.' );
		for ( const [ at, draft ] of Object.entries( this.flags.weatherObservations || {} ) ) if ( ! this.obs[ at ] && ( Number( at ) >= 33 || this.app.qs?.has( 'weatherObservationsPreview' ) ) ) lines.push( `${ label( at ) } round unfinished (${ Object.keys( draft.readings || {} ).length } readings); not chalked.` );
		return this.ui.read( { title: 'The slate', body: lines.length ? lines : S.NOTES.slate.body } );

	}

	// ---- keeping the watch (the clock skips to what comes next)

	_nextEvent() {

		const h = this.h, L = this.lamp, out = [];
		if ( this.watcher.state === 'away' ) out.push( HER_APPEAR + 0.02 );
		if ( L.lit && L.running ) out.push( h + Math.max( 0, L.wind - WARN ) * 3 - 0.03 );
		if ( this.app.qs?.has( 'weatherObservationsPreview' ) ) for ( const at of [ 18, 21 ] ) if ( ! this.obs[ at ] ) out.push( at - 0.05 );
		out.push( this.haar + 0.05 );
		return Math.min( ...out.filter( ( t ) => t > h + 0.05 ) );

	}

	_watchText() {
		if ( this.later?.active ) return this.later.watchText();
		if ( this.storm?.active ) return this.storm.watchText();
		if ( this.returningLight?.active ) return this.returningLight.watchText();

		if ( this.watcher.talking || this.signal ) return '';
		if ( this.next?.active ) return this.next.watchText();
		if ( this.keeper?.linear && ! this.keeper.allows( 'watch' ) ) return '';
		if ( this.unpacking?.pending ) return '';
		const b = this.beat;
		if ( b === 'night' ) return 'Keep the watch until dawn';
		if ( b === 'dawn' && this.h < S.SUNRISE + 24 - 0.25 ) return 'Keep the watch until sunrise';
		if ( ( b === 'watch' || b === 'evening' || b === 'gallan' ) && this.lamp.lit && this.lamp.wind >= WARN && ! this._obsDue() ) {

			const t = this._nextEvent();
			return Number.isFinite( t ) && t < this.haar + 0.1 ? `Keep the watch (until ${ clockText( t ) })` : '';

		}

		return '';

	}

	async _keepWatch() {
		if ( this.later?.active ) return this.later.keepWatch();
		if ( this.storm?.active ) return this.storm.keepWatch();
		if ( this.returningLight?.active ) return this.returningLight.keepWatch();

		if ( this.next?.active ) return this.next.keepWatch();
		if ( this.keeper?.linear && ! this.keeper.allows( 'watch' ) ) return;
		if ( this.unpacking?.pending ) return;
		const b = this.beat;
		if ( b === 'night' ) {

			await this.ui.card( [
				'You wind the machine at midnight, and again at three, and chalk the hours on the slate.',
				'The haar lies on the island all night. The beams go round in it like the spokes of a wheel.',
			], { kicker: 'The small hours' } );
			this.row( 24, 'Machine wound.' );
			this.row( 27, 'Machine wound.' );
			this.obs[ 27 ] = 'auto';
			this.lamp.wind = 0.62;
			this.lamp.warned = false;
			this.h = DAWN_SKIP;
			this.setBeat( 'dawn' );
			return;

		}

		if ( b === 'dawn' ) {

			await this._skipTo( S.SUNRISE + 24 - 0.2, 'The haar thins to the east.' );
			return;

		}

		const t = this._nextEvent();
		if ( Number.isFinite( t ) ) await this._skipTo( t, 'You keep the watch.' );

	}

	async _skipTo( t, text ) {

		await this.ui.fade( text );
		const dh = Math.max( 0, t - this.h );
		this.lamp.update( 0, dh );
		this.h = t;
		this.save();

	}

	// ---- the Watcher: telescope and signal lamp

	_updateOptics( dt, canUse = true ) {
		const app = this.app;
		const scope = ! this.signal && this.hasTelescope && app.input.rightDown && app.input.enabled && canUse;
		const want = this.signal || scope, blend = 1 - Math.exp( - dt / 0.12 );
		this.tel += ( Number( !! want ) - this.tel ) * blend;
		this._scopeMask = ( this._scopeMask || 0 ) + ( Number( !! scope ) - ( this._scopeMask || 0 ) ) * blend;
		// Keep the headland and sea visible during conversation. The close,
		// circular telescope remains available for freely examining distant things.
		const fov = MathUtils.lerp( app.camera.fov, this.signal ? 16 : scope ? 3.5 : this.baseFov, blend );
		if ( Math.abs( app.camera.fov - fov ) > 1e-3 ) {
			app.camera.fov = fov;
			app.camera.updateProjectionMatrix();
		}
		app.player.lookScale = fov / this.baseFov;
		this.ui.telescope( this.signal ? 0 : MathUtils.smoothstep( this._scopeMask, 0.4, 0.95 ) );
		Beams.uniforms.gain.value = 1 + 6 * this.tel;
	}

	_frameSignal() {
		const cam = this.app.camera;
		cam.position.set( TOWER.signalStand.x, TOWER.deck + 1.62, TOWER.signalStand.z );
		const at = this._herRender( _w );
		// Put the far lamp just above centre, leaving water below the horizon.
		at.y -= at.distanceTo( cam.position ) * Math.tan( MathUtils.degToRad( cam.fov * 0.1 ) );
		cam.lookAt( at );
	}

	_enterSignal() {

		this.signal = true;
		this._scopeMask = 0;
		this.ui.telescope( 0 );
		this.app.player.busy = true;
		this.app.input.enabled = false;
		// stand at the lamp
		const p = this.app.player;
		p.position.set( TOWER.signalStand.x, TOWER.deck, TOWER.signalStand.z );
		// Older watches may be paused partway through the former shutter lesson.
		// Keep their selected words and branch, then let the keeper send them.
		this.watcher.resumeAutomaticReply();
		const lesson = this.flags.signalLesson;
		if ( lesson?.pendingChoice !== undefined ) {
			if ( this.watcher.state === 'waiting' ) this.watcher.reply( lesson.pendingChoice );
			delete lesson.pendingChoice;
		}
		if ( this.watcher.state === 'calling' || this.watcher.state === 'steady' ) this.watcher.answer();
		this.ui.signalView( true );
		this.ui.setHUD( false );

	}

	_leaveSignal() {

		this.signal = false;
		this._leaveIn = 0;
		this._scopeMask = 0;
		this.ui.telescope( 0 );
		this.ui.signalView( false );
		this._signalEpoch = ( this._signalEpoch || 0 ) + 1;
		this._hurry = false;
		this.app.player.busy = false;
		this.app.input.enabled = true;
		this.ui.strip( null );
		this.ui.setHUD( true );
		// look where the telescope looked
		const p = this.app.player;
		_v.subVectors( this._herRender( _w ), _eye.setFromMatrixPosition( this.app.camera.matrixWorld ) ).normalize();
		p.yaw = Math.atan2( - _v.x, - _v.z );
		p.pitch = Math.asin( MathUtils.clamp( _v.y, - 1, 1 ) );

	}

	// her lamp as drawn (the Earth's curvature drops it below the camera's plane)
	_herRender( out ) {

		const c = this.app.camera.position, dx = this.her.x - c.x, dz = this.her.z - c.z;
		return out.set( this.her.x, this.her.y - ( dx * dx + dz * dz ) * ( this.app.curvature || 0 ), this.her.z );

	}

	_key( e ) {
		if ( this.cutsceneReview?.active ) return;
		if ( this.app.devMenu?.open ) return;
		if ( this.cinematic ) return;
		if ( this.lampStudy?.active ) return;

		if ( this.islandReveal.active ) {
			if ( e.code === 'Escape' && ! e.repeat ) { e.preventDefault(); this.islandReveal.skip(); }
			return;
		}

		if ( e.code === 'KeyB' && ! e.repeat && ! e.ctrlKey && ! e.metaKey && ! e.altKey && this.beat !== 'intro' && this.beat !== 'end' && ! this.signal && ! this.ui.open ) {

			e.preventDefault();
			this._readPapers();
			return;

		}
		// The handover owns ordinary key presses while a remark is visible.
		// Keep paper, pause/debug, browser shortcuts and focused controls usable.
		if ( this.arrivalConversation?.active && ! this.paused && ! this.ui.open && ! this.app.mobile?.paused
			&& ! this.app.freeCam && ! this.app.ui?.ui?.photoMode && ! this.app.ui?.ui?.panelOpen && this.app.input?.enabled !== false
			&& ! globalThis.document?.hidden && ! e.repeat && ! e.ctrlKey && ! e.metaKey && ! e.altKey
			&& ! /^(Escape|Backquote|Tab|KeyH|Shift|Control|Alt|Meta|CapsLock|F\d)/.test( e.code )
			&& ! e.target?.closest?.( 'input, select, textarea, button, [contenteditable=true]' ) ) {
			e.preventDefault(); e.stopImmediatePropagation?.();
			this._advanceArrival();
			return;
		}

		if ( ! this.signal || this.ui.open || this.paused || this.app.mobile?.paused ) return;
		if ( e.code === 'Space' ) {

			if ( ! e.repeat && [ 'sending', 'replying' ].includes( this.watcher.state ) ) this._hurry = true;
			e.preventDefault();

		}

		if ( ! e.repeat && ( e.code === 'Escape' || e.code === 'KeyE' && this.signalCanLeave ) ) {

			e.preventDefault();
			this._leaveSignal();

		}

	}

	mobileCommand( command ) {
		if ( this.cutsceneReview?.active ) return;
		if ( this.cinematic ) return;
		if ( this.islandReveal?.active ) return;
		if ( this.ui.open || this.paused || this.app.mobile?.paused || this.beat === 'intro' || this.beat === 'end' ) return;
		if ( command === 'leave' && this.lampStudy?.active ) return this.lampStudy.leave();
		if ( command === 'papers' && ! this.signal ) return this._readPapers();
		if ( command === 'landing' && this.beat === 'crossing' ) return this._advanceArrival();
		if ( command === 'leave' && this.signalCanLeave ) this._leaveSignal();
		if ( command === 'read' && this.signal && [ 'sending', 'replying' ].includes( this.watcher.state ) ) this._hurry = true;
	}

	_advanceArrival() {
		if ( this.beat !== 'crossing' || this.paused || this.ui.open || this.app.mobile?.paused || this.app.freeCam || this.app.ui?.ui?.photoMode ) return;
		if ( this.arrivalConversation.advance() ) return;
		if ( this.arrival.ready ) return this._disembark();
		this.arrival.elapsed = CROSSING_SECONDS;
		this.arrival.pose( 0 );
		this.arrival.camera();
		this.app.cameraCut?.();
		this.save();
	}

	async _choose() {

		const w = this.watcher, epoch = this._signalEpoch || 0;
		this._choosing = true;
		const v = await this.ui.choose( {
			title: S.SIGNAL_UI.title,
			intro: w.node.her.replace( / K$/, '' ),
			translation: w.translation,
			language: w.node.language,
			cls: 'is-signal-reply',
			options: w.options.map( ( o, i ) => ( {
				label: o.text,
				value: i,
			} ) ),
			cancel: 'Step away from the lamp',
		} );
		this._choosing = false;
		if ( epoch !== ( this._signalEpoch || 0 ) || w !== this.watcher || ! this.signal ) return;
		if ( v === null || v === undefined ) {

			this._leaveSignal();
			return;

		}

		w.reply( v );
		if ( this.sound ) this.sound.shutter();

	}

	_updateWatcher( dt, density ) {

		const w = this.watcher, cam = this.app.camera;
		if ( w.state === 'away' && this.h >= HER_APPEAR ) {

			w.appear();
			this.row( HER_APPEAR, 'Gallan Head showing a light.' );
			if ( this.lamp.lit && ! this.flags.lateNode && this.flags.late ) this.flags.lateNode = true;

		}

		if ( w.state === 'steady' && this.h >= HER_CALL && this.lamp.lit ) w.call();
		if ( ! this.next?.active && this.flags.late && w.script.nodes.hello && ! this._lateSet ) {

			this._lateSet = true;
			w.script = { ...w.script, nodes: { ...w.script.nodes, hello: { ...w.script.nodes.hello, her: 'GALLAN HEAD TO FLANNAN. YOUR LIGHT WAS LATE. K' } } };

		}

		// can she be seen, and is she being watched
		_eye.setFromMatrixPosition( cam.matrixWorld );
		const herR = this._herRender( _w );
		const T = hazeTransmittance( _eye, herR, density );
		const visible = T > 0.012;
		_v.subVectors( herR, _eye ).normalize();
		const fwd = new Vector3( 0, 0, - 1 ).applyQuaternion( cam.quaternion );
		const inView = fwd.dot( _v ) > Math.cos( MathUtils.degToRad( Math.max( 1.2, cam.fov * 0.35 ) ) );
		const watched = visible && ( this.signal || ( this.tel > 0.6 && inView ) );
		// the haar takes her: mid-message, or before she was ever answered
		if ( ! w.talking && ( w.state === 'calling' || w.state === 'steady' ) && ! visible && this.h > this.haar ) {

			w.lose();
			this.row( this.h, 'Gallan Head lost in the haze.' );

		}

		if ( w.talking && ! visible && this.h > HER_CALL ) {

			w.lose();
			this.toast( 'Her light dims in the haze, and is gone.', 4500 );
			this.row( this.h, 'Gallan Head lost in the haze.' );
			if ( this.signal ) this._leaveSignal();

		}

		const wasDone = w.state === 'done';
		w.update( dt, { watched, hurry: this._hurry, conversation: this.signal } );
		this._hurry = false;
		if ( ! wasDone && w.state === 'done' ) {

			this.flags.talked = true;
			this.flags.talkedAt = this.h;
			if ( w.flags.saidName && ! this.next?.active ) {

				this.saidName = true;
				this.haar = Math.min( this.haar, this.h + 0.5 );

			}

			if ( ! w.lost ) this.row( this.h, 'Signals exchanged with Gallan Head.' );
			this.firstWatch?.afterContact();
			// A revealed final line still needs reading time. E/Esc or the
			// touch leave action can return to the watch sooner.
			this._leaveIn = ! w.lost ? Math.max( 4, ( w.node?.her || '' ).split( /\s+/ ).length / 2.5 ) : 1.8;
			this.save();

		}

		// the far light, and your signal lamp
		const f = Beams.uniforms.far.value[ 0 ];
		f.set( this.her.x, this.her.y, this.her.z, HER_LAMP * w.lamp );
		if ( this.signalLight ) this.signalLight.scale = w.yourLamp;
		this.ui.signalView( this.signal, w.lamp, w.yourLamp );

		// the strip
		if ( this.signal ) {

			if ( w.state === 'sending' ) this.ui.strip( { from: 'Gallan Head', text: w.text.replace( / K$/, '' ), hint: visible ? ( this.app.isMobile ? 'Finish message' : 'Space · Read now' ) : 'Her light is lost in the haze', translation: w.translation, language: w.node.language } );
			else if ( w.state === 'replying' ) this.ui.strip( { from: 'You · Sending', text: w.log[ w.log.length - 1 ].text, hint: this.app.isMobile ? 'Finish message' : 'Space · Finish sending' } );
			else if ( w.state === 'waiting' ) {

				this.ui.strip( { from: 'Gallan Head', text: w.node.her.replace( / K$/, '' ), translation: w.translation, language: w.node.language } );
				if ( ! this._choosing ) this._choose();

			} else if ( w.state === 'done' ) this.ui.strip( { from: 'Gallan Head', text: w.node?.her.replace( / K$/, '' ) || 'GOOD NIGHT', hint: this.app.isMobile ? 'Leave signal when you are ready' : 'E / Esc · Step away', translation: w.translation, language: w.node?.language } );

		} else if ( watched && w.state === 'sending' ) {

			this.ui.strip( { from: 'Gallan Head, through the telescope', text: w.text, hint: S.SIGNAL_UI.readingHint, translation: w.translation, language: w.node.language } );

		} else if ( watched && w.state === 'calling' ) {

			this.ui.strip( { from: 'Gallan Head, through the telescope', text: S.CALL, hint: S.SIGNAL_UI.callHint } );

		} else this.ui.strip( null );

	}

	// ---- the haar's beats: the light on Eilean Tighe, the gate

	_updateEerie() {
		// Removed first-night islet event. The rail examination owns the gate reveal.
		Beams.uniforms.far.value[ 1 ].w = 0;
		this.islet = null;
	}

	// ---- the journal at dawn

	async _writeJournal() {

		const rows = this._journalRows();
		const remarks = [];
		if ( this.flags.gateMoved ) remarks.push( { key: 'gate', ask: S.REMARKS.gate.ask } );
		const chosen = await this.ui.journal( { heading: 'Thursday 3rd to Friday 4th January 1901', rows, remarks, footer: 'W. Innes, Assistant Keeper' } );
		if ( ! chosen ) return;
		if ( chosen.gate ) this.row( this.flags.gateMoved, S.REMARKS.gate.yes.replace( '{t}', clockText( this.flags.gateMoved ) ).replace( 'standing open', this.flags.gateWas === 'open' ? 'standing open' : 'shut' ) );
		if ( ! this.flags.talked ) this.row( 23.9, S.REMARKS.gallan.no );
		this.flags.firstNightComplete = this.h;
		await this.next.begin();

	}

	// the watch so far, as [ time, entry ]
	logLines() {

		return this.rows.filter( ( [ , text ] ) => ! /light seen on Eilean Tighe/i.test( text ) ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( [ h, t ] ) => [ clockText( h ), t ] );

	}

	_journalRows() {

		const rows = this.logLines();
		// the three o'clock line on the slate, chalked in the small hours: copied fair with the rest
		if ( this.obs[ 27 ] ) {

			const i = rows.findIndex( ( r ) => r[ 0 ] === '03.00' );
			rows.splice( i + 1, 0, [ '03.00', this.saidName ? 'The country is quiet.' : 'Bar. 29.80. Wind SW, fresh. Haar. Sea rising at the west landing.' ] );

		}

		return rows;

	}

	// ---------------------------------------------------------------- the frame

	toast( text, ms = 3200 ) {

		if ( this.app.isMobile ) text = text.replace( 'B reads your papers.', 'Tools holds your papers.' ).replace( 'L lights your lantern.', 'Tools · Lamp lights your lantern.' );
		if ( this.app.ui ) this.app.ui.ui.toast( text, ms );

	}

	update( dt ) {
		this.gateWork?.update();
		this.audioCues?.update( dt, this.paused || this.ui.open || !! this.app.mobile?.paused || !! globalThis.document?.hidden );
		if ( this.firstWatch?.updateReveal( dt, this.paused || !! this.app.mobile?.paused || !! this.app.devMenu?.open || !! globalThis.document?.hidden ) ) { this.lamp.update( dt, 0 ); return; }
		if ( this.cutsceneReview?.update( dt ) ) return;
		if ( this.titleView ) { this._titleCamera(); return; }
		if(this.ruinInspect){this.app.camera.position.copy(this.ruinInspect.position);this.app.camera.lookAt(this.ruinInspect.target);this.lamp.update(dt,0);return;}
		if ( this.towerTravel.update() ) return;
		if ( this.morning?.enabled ) { this.morning.update( dt ); return; }
		this.keeper?.sync();
		this.photography?.update();

		const app = this.app;
		const modal = this.ui.open || !! this.app.mobile?.paused || !! app.devMenu?.open;
		if ( this.keeper?.updateCutscene( dt, this.paused || !! app.mobile?.paused || !! app.devMenu?.open || app.freeCam || !! app.ui?.ui?.photoMode || !! globalThis.document?.hidden ) ) {
			this.keeper.sync();
			return;
		}
		if ( app.mobile?.paused ) { this.weatherObservations.updateLabels(); this.islandReveal?.update( 0 ); return; }
		this.arrival.update( dt, { aboard: this.aboard, paused: this.paused || modal || app.freeCam || !! app.ui?.ui?.photoMode || !! globalThis.document?.hidden } );
		if ( this.beat === 'crossing' ) {

			// Only the approach owns time here; reading and waiting to step ashore cost no daylight.
			this.h = START - ( 10 / 60 ) * ( 1 - this.arrival.elapsed / CROSSING_SECONDS );
			this._applyClock();
			const w = weatherAt( this.h );
			if ( app.haze ) app.haze.density.value = hazeDensityForVisibility( w.vis );
			if ( app.clouds?.coverage ) app.clouds.coverage.value = w.clouds;
			const hide = modal || this.paused || app.freeCam || app.ui?.ui?.photoMode || globalThis.document?.hidden;
			const line = this.arrivalConversation.update( dt, { blocked: hide } );
			const hint = this.arrivalConversation.active ? this.arrivalConversation.hint : app.isMobile ? 'Read papers · Go to landing · Step ashore' : this.arrival.ready ? 'B · Papers     Enter · Step ashore' : 'B · Papers     Enter · Bring the landing closer';
			this.ui.arrival( hide ? null : line, hide ? '' : hint );
			this.ui.setClock( `${ clockText( this.h ) } · ${ this.dayText() }` );
			this.ui.setObjective( this.goal() );
			this.ui.guidance( null, app.camera );
			this.ui.guidance( null, app.camera, false, this.ui.pickupGuide );
			if ( ! modal && ! this.paused && ! app.freeCam && ! app.ui?.ui?.photoMode ) {

				if ( app.input.hit( 'Enter' ) ) this._advanceArrival();

			}
			this.saveT += dt;
			if ( this.saveT > 20 && ! modal ) this.save();
			return;

		}
		if ( this.islandReveal.update( app.devMenu?.open ? 0 : dt ) ) {
			this.ui.arrival( null );
			// Hold story time and prompts while the sea, clouds, birds and boat carry on.
			this.lamp.update( dt, 0 );
			this.saveT += dt;
			if ( this.saveT > 5 && ! modal ) this.save();
			return;
		}
		if ( this.next.active ) { this.ui.arrival( null ); this.next.update( dt, modal ); this.lampStudy.update( dt ); return; }
		if ( this.next.air ) this.next.releaseFogLighting(); // left by a chapter jump: its fog light must not follow
		if ( this.storm?.active ) { this.storm.update( dt ); this.weatherObservations.updateLabels(); return; }
		if ( this.later?.active ) { this.later.update( dt ); this.weatherObservations.updateLabels(); return; }
		if ( this.returningLight.active ) { this.returningLight.update( dt ); this.weatherObservations.updateLabels(); return; }
		if ( ! this.paused && ! modal && this.beat !== 'end' ) {

			// (her messages come slowly by lamp; the night's clock slows with them)
			const rate = this.clockRate * ( this.watcher.state === 'sending' ? 0.25 : 1 );
			const dh = this.unpacking.holdsClock ? 0 : this.firstWatch.clockAdvance( dt * rate * this.weatherObservations.clockScale );
			this.h += dh;
			this.lamp.update( dt, upkeepHours( this, dh ) );

		} else this.lamp.update( dt, 0 );

		this._applyClock();

		// the weather
		const w = weatherAt( this.h, this.haar );
		const density = hazeDensityForVisibility( w.vis );
		if ( app.haze ) app.haze.density.value = density;
		if ( app.clouds && app.clouds.coverage ) app.clouds.coverage.value = w.clouds;
		if ( this.h > this.haar && ! this.flags.haarAt ) {

			this.flags.haarAt = this.h;
			this.row( this.haar, 'Haar came down from the west.' );
			if ( this.beat === 'watch' || this.beat === 'gallan' || this.beat === 'evening' ) this.setBeat( 'haar' );

		}

		// the lantern, when it gets dark
		if ( ! this.flags.lanternHint && this.beat !== 'intro' && this.h > S.SUNSET + 0.25 && ! this.hand.lit && ! modal ) {

			this.flags.lanternHint = true;
			this.toast( this.hand.carried ? this.app.isMobile ? 'It is getting dark. Open Tools and tap Lantern.' : 'It is getting dark. L lights your lantern.' : 'It is getting dark. There is a storm lantern on the table in the keepers\' room.', 5000 );

		}

		// beats that move on by themselves
		const p = app.player.position, c = STATION.compound;
		if ( this.beat === 'climb' && p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 ) this.setBeat( 'room' );
		if ( ( this.beat === 'room' || this.beat === 'climb' ) && p.x > ROOM.x0 && p.x < ROOM.x1 && p.z > ROOM.z0 && p.z < ROOM.z1 ) this.setBeat( 'letter' );
		if ( this.beat === 'watch' && this.watcher.state !== 'away' ) this.setBeat( 'gallan' );
		if ( this.beat === 'gallan' && this.watcher.state === 'done' ) this.firstWatch.afterContact();

		// doors swing
		for ( const name in this.doors ) for ( const d of this.doors[ name ] ) updateDoor( d, dt );

		// the telescope: hold the right mouse button
		this._updateOptics( dt, ! modal && ! app.freeCam );

		if ( ! this.paused && ! modal && ! app.freeCam && ! app.ui?.ui?.photoMode && ! globalThis.document?.hidden ) this._updateWatcher( dt, density );
		this._updateEerie( dt );
		if ( ! this.paused && ! modal && ! app.freeCam && ! app.ui?.ui?.photoMode && ! app.mobile?.paused && ! app.devMenu?.open && ! globalThis.document?.hidden
			&& this._leaveIn > 0 && ( this._leaveIn -= dt ) <= 0 && this.signal ) this._leaveSignal();

		// at the signal lamp the view is held on Gallan Head
		if ( this.signal ) {

			// (a page closing gives the walker its keys back: not while at the lamp)
			app.input.enabled = false;
			this._frameSignal();
			app.player.prompt = null;

		} else if ( ! modal && this.beat !== 'intro' ) {

			this.interact.update( dt );

		}

		this.weatherObservations.update();
		if ( this.cinematic ) return;
		// the HUD
		this.ui.setClock( `${ clockText( this.h ) } · ${ this.dayText() }` );
		this.ui.setObjective( this.beat === 'intro' ? '' : this.goal() );
		this.ui.guidance( storyGuidance( this ), app.camera, !! app.player.prompt );
		this.ui.guidance( null, app.camera, false, this.ui.pickupGuide );
		const blockedReading = this.paused || modal || app.freeCam || app.ui?.ui?.photoMode || !! globalThis.document?.hidden;
		const keeperLine = this.keeper?.update( dt, { blocked: blockedReading } );
		const unpackingLine = this.unpacking.update( dt, { blocked: blockedReading || !! keeperLine } );
		const roomLine = this.roomArrival?.update( dt, { blocked: blockedReading || !! keeperLine || !! unpackingLine } );
		const introLine = this.intro.update( dt, { blocked: blockedReading || !! roomLine || !! keeperLine || !! unpackingLine } );
		this.ui.arrival( keeperLine || unpackingLine || roomLine || introLine );
		// the signal lamp burns on the clock; while examined it holds the view (after the telescope's fov)
		this.lampStudy.update( dt );

		this.saveT += dt;
		if ( this.saveT > 20 && ! modal && this.beat !== 'intro' && this.beat !== 'end' ) this.save();

	}

	// ---------------------------------------------------------------- save

	_snapshot() {
		const p = this.app.player;
		const data = {
			v: 1, h: this.h, beat: this.beat, flags: this.flags, rows: this.rows, obs: this.obs, tel: this.hasTelescope, haar: this.haar, saidName: this.saidName,
			objective: this.goal(),
			lamp: this.lamp.save(), watcher: this.watcher.save(), hand: this.hand.save(),
			doors: this.moving.doors.map( ( d ) => d.target ),
			doorStates: Object.fromEntries( Object.entries( this.doors ).map( ( [ name, ds ] ) => [ name, ds.map( d => d.target ) ] ) ),
			pos: [ p.position.x, p.position.y, p.position.z ], yaw: p.yaw,
			islet: this.islet,
			voyage: { elapsed: this.arrival.elapsed, departure: this.arrival.departure }, pitch: p.pitch,
			islandReveal: this.islandReveal.save(),
			coast: this.app.coastal?.save(),
		};
		return data;
	}

	// true once the watch is written down
	save() {
		if ( this.cutsceneReview?.active ) return false;
		this.morning?.beforeSave(); this.saveT = 0;
		if ( this.beat === 'intro' || this.beat === 'end' ) return false;
		const safety = this.app.keeperSafety;
		if ( safety?.active && ! safety.canCheckpoint ) return false;
		const data = this._snapshot();
		if ( safety?.active ) this.safeCheckpoint = JSON.parse( JSON.stringify( data ) );
		if ( this.safeCheckpoint ) data.safeCheckpoint = this.safeCheckpoint;
		try {

			localStorage.setItem( this.saveKey, JSON.stringify( data ) );
			return true;

		} catch ( e ) { return false; /* private mode: no save */ }

	}

	retryFromSafety() {
		if ( ! this.safeCheckpoint ) return;
		const saved = JSON.parse( JSON.stringify( this.safeCheckpoint ) );
		this._restore( saved ); this.paused = false; this.app.input?.reset?.();
		this.app.keeperSafety?.reset(); this.app.player.update( 0 ); this.app.cameraCut?.(); this.save();
	}

	loadSave() {

		try {

			const s = JSON.parse( localStorage.getItem( this.saveKey ) || 'null' );
			return s && s.v === 1 ? s : null;

		} catch ( e ) {

			return null;

		}

	}

	clearSave() {

		try {

			localStorage.removeItem( this.saveKey );

		} catch ( e ) { /* nothing */ }

	}

	_restore( s ) {
		this.next?.smoke?.release?.(); this.next?.releaseFogLighting?.(); this.firstWatch?.closeReveal(); this.storm?.cutscene?.close(); this.next?.smoke?.close?.(); this.audioCues?.stop();
		this.signal = false; this._signalEpoch = ( this._signalEpoch || 0 ) + 1; this._choosing = false; this._hurry = false;
		this.ui.signalView( false );
		this.keeper?.cutscene.close(); this.keeper?.firstLight.close(); this.keeper?.firstLight.stopMusic();
		this.safeCheckpoint = s.safeCheckpoint || JSON.parse( JSON.stringify( { ...s, safeCheckpoint: undefined } ) );
		this.app.coastal?.load( s.coast );
		this.app.keeperSafety?.reset();

		Object.assign( this, { h: s.h, beat: s.beat, flags: s.flags || {}, rows: s.rows || [], obs: s.obs || {}, hasTelescope: !! s.tel, haar: s.haar || HAAR, saidName: !! s.saidName, islet: s.islet || null } );
		// A saved arrival can take up the new work without repeating the crossing
		// or losing its position, clock or apparatus state. An established watch
		// retains its original routine, including saves where the light is out.
		if ( ! this.flags.keeperRoutine && ! s.lamp?.lit && ! this.flags.litAt && [ 'crossing', 'climb', 'room', 'letter', 'light' ].includes( s.beat ) ) {
			this.flags.keeperRoutine = true;
			this.flags.unpacking ||= { stage: 0 };
			if ( [ 'crossing', 'climb', 'room', 'letter' ].includes( s.beat ) ) this.flags.roomArrival ||= { elapsed: 0, done: false };
		}
		if ( ! s.lamp?.lit && ! this.flags.litAt && [ 'crossing', 'climb', 'room', 'letter', 'light' ].includes( s.beat ) ) this.flags.unpacking ||= { stage: 0 };
		this.lamp.load( s.lamp );
		this.keeper.note = null;
		this.keeper.sync();
		this.unpacking.sync();
		this.photography?.restore();
		if ( this.later?.active ) this.later.restore( s.watcher );
		else if ( this.storm?.active ) this.storm.restore( s.watcher );
		else if ( this.returningLight.active ) this.returningLight.restore( s.watcher );
		else if ( this.next.active ) this.next.restore( s.watcher ); else this.watcher.load( s.watcher );
		// (a night saved before the lantern: it is in your hand)
		this.hand.load( s.hand || { carried: true } );
		// Recover older wake saves which stranded the keeper without a light.
		if ( this.beat === 'd2wake' && ! this.hand.carried ) this.next.wakeLantern();
		// Positional version-one saves predate the west rooms. Match their original
		// door order explicitly; new doors start shut instead of borrowing a gate state.
		const oldNames = s.doors?.length===4 ? ['gallery','house','gate','gate'] : s.doors?.length===6 ? ['gallery','house','kitchen','berth','gate','gate'] : ['gallery','house','kitchen','berth','oilStore','gate','gate'];
		this.moving.doors.forEach( ( d, i ) => {

			const named = s.doorStates?.[ d.name ]?.[ this.doors[ d.name ].indexOf( d ) ];
			const first=oldNames.indexOf(d.name);
			const index = s.doors?.length === this.moving.doors.length ? i : first<0?-1:first+this.doors[d.name].indexOf(d);
			d.target = d.open = named ?? ( index >= 0 ? s.doors?.[ index ] || 0 : 0 );

		} );
		this.firstWatch?.restore();
		if ( this.hasTelescope ) this.moving.telescope.visible = false;
		const p = this.app.player;
		p.position.set( ...s.pos );
		this.towerTravel.restorePosition();
		p.yaw = s.yaw;
		p.pitch = Number.isFinite( s.pitch ) ? s.pitch : 0.12;
		p.mode = 'walk';
		p.velocity.set( 0, 0, 0 );
		if ( this.app.keeperSafety && s.beat !== 'crossing' && ! s.safeCheckpoint ) {
			const migrated = { ...s, pos: p.position.toArray() };
			if ( ! this.app.keeperSafety.checkpointIsSafe( migrated ) ) {
				p.position.set( -1, TOWER.floor, 4 ); p.grounded = true; p._camY = null;
				this.safeCheckpoint = JSON.parse( JSON.stringify( { ...s, pos: p.position.toArray(), safeCheckpoint: undefined } ) );
			}
		}
		if ( s.beat === 'crossing' ) {

			this.arrival.begin( s.voyage?.elapsed || 0 );
			p.yaw = s.yaw;
			p.pitch = Number.isFinite( s.pitch ) ? s.pitch : 0.12;
			this.arrival.camera();

		} else {

			this.arrival.group.visible = false;
			if ( Number.isFinite( s.voyage?.departure ) && s.voyage.departure <= DEPARTURE_VISIBLE_SECONDS ) {

				this.arrival.elapsed = CROSSING_SECONDS;
				this.arrival.departure = s.voyage.departure;
				this.arrival.group.visible = true;
				this.arrival.pose( 0 );

			}

		}
		this.islandReveal.restore( s.islandReveal );
		this.morning?.restore();
		this._applyClock();
		if ( this.app.cameraCut ) this.app.cameraCut();

	}

}
