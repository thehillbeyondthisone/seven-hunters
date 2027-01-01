// The log book's twelve settings. Ten of them drive the settings panel's own controls (AppUI.js), so the
// book and the panel are two views of one value; volume and look speed live in the sound and the input.
// A choice made in either place is kept in this browser and made again on the next visit.

const KEY = 'sevenhunters.settings.v1';
const percent = ( v ) => Math.round( v * 100 ) + '%';
const signed = ( v ) => ( v > 0 ? '+' : v < 0 ? '−' : '' ) + Math.abs( v ).toFixed( 1 );

function read() {

	try {

		const s = JSON.parse( globalThis.localStorage?.getItem( KEY ) || 'null' );
		return s && typeof s === 'object' && ! Array.isArray( s ) ? s : {};

	} catch { return {}; }

}

export function gameChoices( app, ui, { touch = false } = {} ) {

	const kept = read(), controls = [ ...ui.tabs.values() ].flatMap( ( t ) => t.controls() ), choices = {};
	const keep = ( k, v ) => {

		kept[ k ] = v;
		try { globalThis.localStorage?.setItem( KEY, JSON.stringify( kept ) ); } catch { /* this visit still has it */ }

	};

	// words: { t, note, ... }; the panel's control says whether this machine has the setting at all
	const panel = ( k, label, words, { from = ( v ) => v, to = ( v ) => v, own = false } = {} ) => {

		const c = controls.find( ( x ) => x.label === label );
		if ( ! c ) return;
		const get = () => from( c.value ), was = get(), changed = c.onChange;
		choices[ k ] = { ...words, was, get, set: ( v ) => c.setValue( to( v ) ) };
		if ( own ) return; // (kept by its own module)
		c.onChange = ( v, control ) => { changed?.( v, control ); keep( k, get() ); };

	};

	panel( 'guidance', 'Objective markers', { t: 'Objective markers', note: 'A small marker for the next task, and an arrow at the edge of the screen.' } );
	panel( 'bob', 'Camera bob', { t: 'Camera bob', note: 'Head movement while you walk and climb the tower.' }, { own: true } );
	panel( 'fov', 'Field of view', { t: 'Field of view', min: 35, max: 100, step: 1, f: ( v ) => Math.round( v ) + '°', note: 'How much you can see at once. Wider shows more, but everything looks smaller.' } );
	panel( 'exposure', 'Exposure', { t: 'Brightness', min: - 3, max: 3, step: 0.1, stride: 2, f: signed, note: 'Raise it if the night is too dark to see by.' } );
	panel( 'blur', 'Motion blur', { t: 'Motion blur', min: 0, max: 1, step: 0.05, f: ( v ) => v ? Math.round( v * 360 ) + '°' : 'Off', note: 'Blurs the picture as it moves. 180° looks like film.' } );
	panel( 'auto', 'Automatic resolution', { t: 'Automatic resolution', note: 'Draws the picture less finely when the game runs slowly, and finely again when there is room.' } );
	panel( 'scale', 'Render scale', { t: 'Render scale', min: 0.5, max: 1, step: 0.05, f: percent, note: 'How finely the picture is drawn. Lower runs faster but looks softer. Moving it turns automatic resolution off.' } );
	const SAMPLES = [ 0, 2, 4, 8, 16 ];
	panel( 'aa', 'Anti-aliasing', { t: 'Smooth edges', o: [ 'Off', '2×', '4×', '8×', '16×' ], note: 'Smooths jagged edges. Higher is steadier, but takes a moment longer to settle.' }, { from: ( v ) => Math.max( 0, SAMPLES.indexOf( Number( v ) ) ), to: ( v ) => SAMPLES[ v ] ?? 8 } );
	panel( 'shadows', 'Shadows', { t: 'Shadows', note: 'Shadows in the picture. Without them the game runs faster.' } );

	const { audio, input } = app;
	choices.look = {
		t: 'Look speed', min: 0.25, max: 2.5, step: 0.05, f: percent, was: 1, note: touch ? 'How far the view turns when you drag your thumb.' : 'How far the view turns when you move the mouse.',
		get: () => input.lookSpeed, set: ( v ) => { input.lookSpeed = v; keep( 'look', v ); },
	};
	if ( audio ) {

		choices.sound = { t: 'Sound', was: ! audio.muted, note: 'Turns all sound on or off.', get: () => ! audio.muted, set: ( v ) => { audio.setMuted( ! v ); keep( 'sound', v ); } };
		choices.volume = { t: 'Volume', min: 0, max: 1, step: 0.05, f: percent, was: audio.volume, note: 'How loud everything is.', get: () => audio.volume, set: ( v ) => { audio.setMasterVolume( v ); keep( 'volume', v ); } };
		// the M key mutes without asking either
		const setMuted = audio.setMuted;
		audio.setMuted = function ( m ) { setMuted.call( this, m ); if ( kept.sound !== ! m ) keep( 'sound', ! m ); };

	}

	// ---- the last visit's choices. A resolution in the address wins; an automatic one is not a choice.
	const last = { ...kept }, chosen = ! app.autoResolution;
	const valid = ( c, v ) => typeof v === typeof c.get() && ( typeof v !== 'number' || Number.isFinite( v ) && ( c.o ? !! c.o[ v ] : v >= c.min && v <= c.max ) );
	for ( const k of [ 'guidance', 'look', 'fov', 'sound', 'volume', 'exposure', 'blur', 'auto', 'scale', 'aa', 'shadows' ] ) {

		const c = choices[ k ];
		if ( ! c || ! valid( c, last[ k ] ) || last[ k ] === c.get() ) continue;
		if ( ( k === 'auto' || k === 'scale' ) && ( chosen || last.auto !== false ) ) continue;
		c.set( last[ k ] );

	}
	return choices;

}
