import { LogBook } from './LogBook.js';
import { gameChoices } from './Choices.js';

// The log book in the game: the main menu before a watch and the pause during one.
//
// Paused means the frame loop is stopped and the sound suspended, the same state as a hidden browser tab,
// so nothing in the story needs to know about it. Main menu leaves the watch there, frozen under the
// title page, and Continue takes it up again without loading anything.

const FAILED = 'The watch could not be opened. Reload the page to try again.';
const frames = async ( n ) => { while ( n -- ) await new Promise( requestAnimationFrame ); };

export class GameBook {

	// early: the pictures and the handwriting load while the island does
	static open( app ) { return new LogBook( { touch: app.isMobile } ); }

	constructor( app, view ) {

		this.app = app;
		this.view = view;
		this.ui = app.ui.ui;
		this.playing = false; // a watch is under way (and may be paused)
		this.paused = false;
		view.choices = gameChoices( app, this.ui, { touch: app.isMobile } );
		view.on = {
			begin: ( choice ) => this._begin( choice ),
			resume: () => this.resume(),
			menu: () => this._mainMenu(),
			change: ( k ) => this._hear( k ),
		};
		// Esc while the mouse is captured reaches the page only as a lost capture
		document.addEventListener( 'pointerlockchange', () => { if ( ! document.pointerLockElement && ! app.isMobile && app.input.enabled ) this.pause(); } );
		window.addEventListener( 'keydown', ( e ) => { if ( e.code === 'Escape' && ! e.repeat && ! e.defaultPrevented && app.input.enabled ) this.pause(); } );

	}

	get story() { return this.app.story; }

	// ---------------------------------------------------------------- the main menu

	title() {

		this.ui.holdStart( true );
		this.view.title( { saved: this._waiting() } );

	}

	_waiting() {

		const s = this.story.savedSummary();
		return s && { when: `${ s.date }, ${ s.time }`, duty: this.story.dutyText( s.objective ) };

	}

	// (inside the click: the browser gives the mouse and the sound for nothing less)
	async _begin( choice ) {

		const { app, view, story } = this;
		if ( this.paused ) return this._again( choice );
		if ( choice === 'continue' ) app.input.requestLock();
		app.audio?.resume();
		app.mobile?.start();
		try {

			await view.leave( choice === 'continue' ? 'Returning to the watch…' : '' );
			app.start();
			await this._underWay( story.start( choice ) );
			await frames( 14 ); // the picture settles in the dark

		} catch ( error ) {

			console.error( 'The watch could not be opened:', error );
			app.engine.stop();
			view.title( { failed: FAILED } );
			return;

		}
		this.playing = true;
		this.ui.holdStart( false );
		view.lift();
		if ( app.qs.has( 'debug' ) ) app.devMenu?.show();

	}

	// a page to read is open, or the watch runs
	async _underWay( started ) {

		let failed = null, over = false;
		started.catch( ( error ) => { if ( over ) console.error( error ); else failed = { error }; } );
		while ( ! this.story.ui.open && this.story.paused ) {

			if ( failed ) throw failed.error;
			await frames( 1 );

		}
		over = true;

	}

	// from the main menu back into the watch that was left there, or on to a new one
	async _again( choice ) {

		if ( choice === 'new' ) {

			this.story.clearSave();
			return this._reload();

		}
		this._handBack();
		await this.view.leave( '', true );
		this._run();
		await frames( 4 );
		this.ui.holdStart( false );
		this.view.lift();

	}

	// ---------------------------------------------------------------- the pause

	// force: the phone went away, so whatever is happening stops
	canPause( force = false ) {

		const s = this.story, { app, ui, view } = this;
		if ( ! this.playing || this.paused || view.isOpen || s.ui.open || this.debugging ) return false;
		if ( force ) return true;
		return ! s.paused && ! this._scene && ! ui.panelOpen && ! ui.photoMode;

	}

	// something is being shown that a save would cut in half
	get _scene() { const s = this.story; return !! ( s.cinematic || s.islandReveal?.active || s.cutsceneReview?.active ); }

	pause( chapter = '', { force = false } = {} ) {

		if ( ! this.canPause( force ) ) return false;
		const { app, story: s } = this;
		this.paused = true;
		this.saved = ! this._scene && s.save() === true;
		this._enabled = app.input.enabled;
		app.input.enabled = false;
		app.input.reset();
		if ( document.pointerLockElement ) document.exitPointerLock();
		app.engine.stop();
		this._quiet();
		this.view.pause( {
			when: `${ s.dayText() }, ${ s.timeText }`, duty: s.dutyText( s.goal() ), log: s.logLines(),
			saved: this.saved, kept: !! s.loadSave(),
		}, chapter );
		return true;

	}

	// F1, and the "?" of the panel and its rail
	controls() {

		if ( this.debugging ) this.app.devMenu.close( false );
		this.ui.togglePanel( false );
		this.pause( 'controls' );

	}

	// the debug menu is up: H opens the panel of sea, sky and effects beside it, not the book
	get debugging() { return !! this.app.devMenu?.open; }

	resume() {

		if ( ! this.paused ) return;
		this._handBack();
		this.view.close();
		this._run();

	}

	_handBack() {

		const { app, story: s } = this;
		app.input.reset();
		app.input.enabled = this._enabled;
		clearTimeout( this._hearing );
		app.audio?.resume();
		if ( app.isMobile || ! this._enabled || s.ui.open || s.signal || s.lampStudy?.active ) return;
		app.input.requestLock();
		// a browser refuses the mouse for about a second after Esc: ask once more, then say what to do
		clearTimeout( this._locking );
		this._locking = setTimeout( () => {

			if ( ! this._loose ) return;
			if ( navigator.userActivation?.isActive ) app.input.requestLock();
			this._locking = setTimeout( () => { if ( this._loose ) this.ui.toast( 'Click to look around.' ); }, 350 );

		}, 1300 );

	}

	get _loose() { const { app, story: s } = this; return this.playing && ! this.paused && ! app.input.locked && app.input.enabled && ! s.ui.open && ! this.debugging && ! this.ui.panelOpen; }

	_run() {

		this.paused = false;
		this.app.input.reset();
		this.app.start();

	}

	// the sound settings are heard while they are changed
	_hear( k ) {

		if ( ! this.paused || k !== 'sound' && k !== 'volume' ) return;
		this.app.audio?.resume();
		clearTimeout( this._hearing );
		this._hearing = setTimeout( () => this._quiet(), 1600 );

	}

	_quiet() { if ( this.paused ) this.app.audio?.ctx?.suspend().catch( () => {} ); }

	async _mainMenu() {

		if ( ! this.saved ) return this._reload();
		clearTimeout( this._hearing );
		this._quiet();
		await this.view.leave( '', true );
		this.title();

	}

	async _reload() {

		await this.view.leave( '', true );
		location.reload();

	}

}
