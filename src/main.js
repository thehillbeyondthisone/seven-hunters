import './core/BenchSeed.js';
import { UI } from './ui/UI.js';
import { AppUI } from './ui/AppUI.js';
import './mobile/mobile.css';
import { configureXRLaunch } from './xr/Startup.js';

const launchOptions = new URLSearchParams( location.search );
if ( await configureXRLaunch( launchOptions ) ) {
	const url = new URL( location.href );
	url.search = launchOptions.toString();
	history.replaceState( history.state, '', url );
}

// ?bench runs in background tabs too (automation): rAF does not fire in a hidden page
if ( /[?&]bench\b/.test( location.search ) ) {

	const raf = window.requestAnimationFrame.bind( window ), caf = window.cancelAnimationFrame.bind( window );
	window.requestAnimationFrame = ( cb ) => document.visibilityState === 'hidden' ? setTimeout( () => cb( performance.now() ), 16 ) : raf( cb );
	window.cancelAnimationFrame = ( id ) => ( clearTimeout( id ), caf( id ) );

}

// Packed model downloads can fail before App.init; keep the loader actionable in that case.
const { App } = await import( './App.js' ).catch( error => {

	new UI().setLoadingError( 'The island could not be loaded. Please reload the page to try again.' );
	throw error;

} );
const app = new App();
if ( app.qs.has( 'firstWatchPreview' ) ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Your first watch';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'A room against the wind. A light to keep. Someone watching across the water.';
}
if ( app.isArrivalAtmosphere ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Arrival study';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'A wooden boat, a narrow landing, and the sound of company receding across the water.';
}
if ( app.isMobile ) {
	document.documentElement.classList.add( 'is-mobile' );
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = `
		<p>Drag on the left to walk and on the right to look. Landscape gives you the clearest view.</p>
		<p>Tools holds your papers, lantern and telescope. The action button names what you can do nearby.</p>
		<p>Use the action button to attend to the lamp. Hold it at the crank to wind the machine.</p>
		<p>On the boat, tap Read papers for your packet. Tap Go to landing to finish the crossing, then Step ashore to leave the boat.</p>
		<p>The watch saves in this browser. Pause before putting your phone away.</p>`;
}
const ui = new UI();
window.__ui = ui;

// Seven Hunters opens on the keeper's log book: its main menu, settings, controls and pause. The other
// places (Tidewater, the explorations, VR, the benchmark) keep the plain start screen and panel.
const hasBook = app.setting.key === 'flannan' && ! app.isVRPreview && ! app.isWeatherPreview && ! [ 'bench', 'nostory', 'vr' ].some( ( k ) => app.qs.has( k ) );
if ( ! hasBook ) document.documentElement.classList.remove( 'is-chart' ); // (a headset can turn the address into the VR one)
const GameBook = hasBook && ( await import( './ui/logbook/GameBook.js' ).catch( ( error ) => {

	ui.setLoadingError( 'The menu could not be loaded. Please reload the page to try again.' );
	throw error;

} ) ).GameBook;
const bookView = GameBook && GameBook.open( app );

if ( app.qs.has( 'unpackingPreview' ) ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Unpacking';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'The light is burning. Your own things can come out of the bag.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = app.isMobile ?
		'<p>Look down at the bag and tap the named action button to unpack.</p><p>Lay out your clothes, unwrap the small parcel, then set the Brownie on the desk.</p><p>Walk to the desk and examine the camera and Mary’s note.</p><p>This scene has its own save. Tools holds your papers, lantern and telescope.</p>' :
		'<p>Look down at your bag. E unbuckles it and unpacks one thing at a time.</p><p>Lay out your clothes, unwrap the small parcel, then set the Brownie on the desk.</p><p>WASD walks. Follow the marker to the desk and use E to examine the camera and Mary’s note.</p><p>B opens Papers. This scene has its own save.</p>';
}

if ( app.qs.has( 'weatherObservationsPreview' ) ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Weather observations';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Read the instruments. Go out and look. Chalk what you observed.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p>Day two begins with the room barometer and the shaded thermometer outside the north wall.</p><p>Look up at the roof vane from the yard. Then step onto the balcony, observe the sea and identify Gallan Head and Eilean Tighe.</p><p>The pale timber rail marks a roomy lookout. Look broadly toward open water; each identified landmark keeps its name.</p><p>Return to the slate to chalk the captured readings. E interacts on desktop; touch uses the named action button. This study has a separate save.</p>';
}

if ( app.qs.has( 'morningPreview' ) ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Morning servicing study';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Put out the light. Attend to the apparatus. Prepare the next evening.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p>Extinguish and inspect. Fetch the can and service kit from the oil store.</p><p>Fill and cap the can, then carry it and the kit to the lantern shelf. Use the open service section to clean and prepare the apparatus.</p><p>Return the supplies, separate used cloths and sign the morning journal.</p><p>E uses an object on desktop; touch uses the named action button. Keep pressed for hand work. Papers explains the reconstructions. This study has its own save.</p>';
}

if ( app.qs.has( 'keeperPreview' ) ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Keeper’s duties study';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'A prepared lamp, the revolving optic, and the weight that drives it. Keep the evening light.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = app.isMobile ? `
		<p>Drag on the left to walk and on the right to look. Landscape gives you the clearest view.</p>
		<p>Tap the action button to examine the lamp, light the burner and release the clockwork stop. Hold it at the crank to wind.</p>
		<p>Winding raises the driving weight. The brass stop beside the crank starts the optic. The burner supplies the light.</p>
		<p>Listen to the ratchet and watch the apparatus. The prompt's dial shows how far each held task has got and how long is left. Tools holds the teaching notes in Papers.</p>` : `
		<p>Use WASD to walk and the mouse to look. E examines the lamp, lights the burner and releases the clockwork stop.</p>
		<p>Hold E at the crank to raise the driving weight. Listen to the ratchet and watch the weight rise; the prompt's dial shows how far it has risen and how long is left.</p>
		<p>The flame and the revolving optic do different jobs. Attend to both before leaving the lantern.</p>
		<p>B opens Papers, including teaching notes and the reconstruction boundaries. This study has its own save.</p>`;
}
if ( app.isWeatherPreview ) {

	document.title = 'The Atlantic Watch · Seven Hunters';
	document.querySelector( '.loader-title.sh-only' ).textContent = 'The Atlantic Watch';
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Sea and weather';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Keep watch above the west landing as the Atlantic rises, breaks against the cliffs and eases again.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = `
		<p class="loader-tip">Choose settled weather, rising seas, the gale or the easing squall.</p>
		<p class="loader-tip">Swell takes longer to ease than the wind; wet stone dries slowly after rain.</p>
		<p class="loader-tip">Click the scene to look. Use <kbd>WASD</kbd> to walk and <kbd>Esc</kbd> to release the mouse.</p>
		<p class="loader-tip">Use the location buttons to visit the west landing, the station yard and the sheltered workroom.</p>
		<p class="loader-tip">Press <kbd>E</kbd> to open doors and <kbd>M</kbd> to mute sound.</p>
		<p class="loader-tip">The weather cycle rises from settled conditions to a gale, then eases over four minutes and twenty seconds.</p>`;

}

if ( app.qs.has( 'seaDread' ) && app.isWeatherPreview ) {
	document.title = 'The Black Atlantic · Seven Hunters';
	document.querySelector( '.loader-title.sh-only' ).textContent = 'The Black Atlantic';
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · Above the deep';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'A small island. A narrow landing. Water to the horizon, and darkness beneath it.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p>Face the Atlantic from the landing, or retreat into the workroom.</p><p>Low sea mist, distant lightning and delayed thunder follow the storm. Nearby cliff impacts briefly shake the view.</p><p>Reduced effects turns off camera shake and lightning flashes. Press M to mute sound.</p><p>Click the scene to look · WASD walks · E opens doors · Esc releases the mouse.</p>';
}

if ( app.qs.has( 'simulation' ) ) {
	document.title = 'Simulation room · Seven Hunters';
	document.querySelector( '.loader-title.sh-only' ).textContent = 'Simulation room';
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · The Atlantic unleashed';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Storms, tsunami surges and underwater explosions in a separate island sandbox.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p class="loader-tip">Press <kbd>`</kbd> for the debug menu. Equip the minigun, choose weather or launch an extreme event.</p><p class="loader-tip">WASD walks · F flies · E opens doors. Reset weather & events restores the session’s starting conditions.</p><p class="loader-tip">This exploration lab does not open or save a keeper’s watch.</p>';
}

if ( app.qs.has( 'playground' ) ) {
	document.title = 'Keeper’s Playground · Seven Hunters';
	document.querySelector( '.loader-title.sh-only' ).textContent = 'Keeper’s Playground';
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Admiralty Experimental Equipment';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Gravity has been temporarily reassigned. The lighthouse has acquired a dance floor.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p>Click a buoy or supply crate to grab it. Click again to place; Q drops it.</p><p>Hold right click, then release to throw. The wheel changes distance; R turns a held prop.</p><p>G resets the toys. J starts the lighthouse disco. Backtick opens palettes, mist, tempo and the optional synth beat.</p><p>This playground opens no story or watch save. Desktop keyboard and mouse.</p>';
}

if ( app.isVRPreview ) {
	document.querySelector( '.loader-kicker.sh-only' ).textContent = 'Eilean Mòr · VR exploration';
	document.querySelector( '.loader-tagline.sh-only' ).textContent = 'Explore the island and light station at your own scale. This mode opens no watch save.';
	document.querySelector( '.loader-tip-list.sh-only' ).innerHTML = '<p>Choose a location and resolution when loading finishes. Start with Balanced resolution on Quest 3.</p><p>Left stick walks. Right stick turns 30°. Point the right controller at a nearby door and press its trigger.</p><p>A changes location. B recenters. Left Y exits VR. Release the controls after entry or a tracking interruption.</p><p>This mode explores the environment. The saved story, boat crossing and keeper duties do not run here.</p><p>On desktop, choose Explore on desktop, then use WASD and the mouse.</p>';
}

app.init( ( p, text, until ) => ui.setLoading( p, text, until ) ).then( async () => {

	app.ui = new AppUI( app, ui );
	if ( app.playground ) {
		ui.startEl.querySelector( '.tw-start-title' ).textContent = 'KEEPER’S PLAYGROUND';
		ui.startEl.querySelector( '.tw-start-cta span:last-child' ).textContent = 'Unpack the questionable equipment';
	}
	// (before the story, which keeps the field of view it finds)
	if ( bookView ) app.book = ui.book = new GameBook( app, bookView );
	if ( ! app.isVRPreview && ! app.qs.has( 'bench' ) ) app.devMenu = new ( await import( './dev/DebugMenu.js' ) ).DebugMenu( app );
	// the first night on Eilean Mòr (the demo): not in the benchmark or the review shots, nor with ?nostory
	const story = app.flannan && ! app.qs.has( 'bench' ) && ! app.qs.has( 'nostory' );
	if ( story ) {

		app.story = new ( await import( './story/Story.js' ) ).Story( app );
		app.story.sound = app.stationSound;
		if ( ! app.qs.has( 'bench' ) && ! app.qs.has( 'vr' ) ) app.story.setTitleView( true );

	}
	ui.setLoading( 1, 'Ready' );
	if ( bookView ) {

		await bookView.ready;
		bookView.curtain();

	}
	await ui.hideLoader();
	app.startSceneWarmup();
	if ( app.qs.has( 'vr' ) && ! app.qs.has( 'bench' ) ) {

		await import( './xr/preview.css' );
		app.xr = new ( await import( './xr/XRPreview.js' ) ).XRPreview( app, ui );
		app.start();
		return;

	}
	if ( app.isMobile ) app.mobile = new ( await import( './mobile/MobileControls.js' ) ).MobileControls( app );
	if ( app.isWeatherPreview && ! app.qs.has( 'bench' ) ) app.weatherPreview = new ( await import( './weather/WeatherPreview.js' ) ).WeatherPreview( app );
	if ( app.book ) {

		app.book.title();
		return;

	}
	// frame-time benchmark and reference shots (see core/Bench.js): it drives the frames itself
	if ( app.qs.has( 'bench' ) ) ( await import( './core/Bench.js' ) ).startBench( app );
	else {
		if ( ! story && app.qs.has( 'view' ) ) window.__view( app.qs.get( 'view' ) );
		app.start();
	}
	await ui.showStartOverlay( () => {

		// Story screens need a free cursor. Capture it when their final page closes.
		if ( ! app.story ) app.input.requestLock();
		if ( app.audio ) app.audio.resume();
		app.mobile?.start();

	} );
	if ( app.story ) app.story.start();
	if ( app.qs.has( 'debug' ) ) app.devMenu?.show();

} ).catch( ( e ) => {

	console.error( e );
	ui.setLoadingError( 'Something went wrong: ' + e.message );

} );
