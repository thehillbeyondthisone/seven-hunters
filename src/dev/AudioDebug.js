// Session-only source isolation for tracking down an unfamiliar sound.
// These choices never change a saved watch or the player's sound settings.
const LAYERS = [
	[ 'glazing', 'Wind in tower glazing' ], [ 'machinery', 'Clockwork & burner' ],
	[ 'rain', 'Rain & wet glazing' ], [ 'interior', 'Coals & settling wood' ], [ 'foley', 'Clothing & wet boots' ],
	[ 'rattles', 'Storm fitting rattles' ], [ 'birds', 'Winter bird calls' ],
	[ 'wind', 'Recorded wind' ], [ 'surf', 'Sea & cliff impacts' ], [ 'music', 'Music' ],
];

export const AUDIO_DEBUG_HTML = `<details data-audio-debug><summary>Sound sources</summary>
	${ LAYERS.map( ( [ key, label ] ) => `<button type="button" data-audio-layer="${ key }" aria-pressed="false">${ label }: On</button>` ).join( '' ) }
	<button type="button" data-audio-restore>Restore all sources</button>
	<p>Turn sources off one at a time to identify a hum. Changes last for this session. Already playing short sounds finish naturally.</p>
	<output data-audio-status aria-live="off"></output></details>`;

export class AudioDebug {
	constructor( app, panel ) {
		this.app = app; this.panel = panel;
		for ( const button of panel.querySelectorAll( '[data-audio-layer]' ) ) button.onclick = () => {
			const s = app.audio; if ( ! s ) return;
			const key = button.dataset.audioLayer;
			if ( s.debugMutedLayers.has( key ) ) s.debugMutedLayers.delete( key ); else s.debugMutedLayers.add( key );
			this.sync();
		};
		panel.querySelector( '[data-audio-restore]' ).onclick = () => { app.audio?.debugMutedLayers.clear(); this.sync(); };
	}
	sync() {
		const s = this.app.audio;
		for ( const button of this.panel.querySelectorAll( '[data-audio-layer]' ) ) {
			const key = button.dataset.audioLayer, muted = !! s?.debugMutedLayers.has( key );
			button.disabled = ! s;
			button.textContent = `${ LAYERS.find( layer => layer[ 0 ] === key )[ 1 ] }: ${ muted ? 'Off' : 'On' }`;
			button.setAttribute( 'aria-pressed', String( muted ) );
		}
		this.panel.querySelector( '[data-audio-restore]' ).disabled = ! s;
		const station = this.app.stationSound;
		this.panel.querySelector( '[data-audio-status]' ).textContent = ! s ? 'Audio disabled for this preview.' : ! s.enabled ? 'Audio is waiting for a user gesture.' :
			`Glazing level: ${ ( station?.whistleGain?.gain.value || 0 ).toFixed( 3 ) } · Machinery: ${ ( station?.machineBus?.gain.gain.value || 0 ).toFixed( 3 ) }`;
	}
}
