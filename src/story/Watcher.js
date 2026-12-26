import { WATCHER, CALL } from './Script.js';

// The Watcher on Gallan Head (docs/PLAN.md §3.4): her lamp, 33 km across the sea, and talking by it.
//
// Her lamp shows steady while she watches, goes dark and bright in Morse while she sends, and is dimmed or
// hidden by the haze between (the story gates on hazeTransmittance, the shader draws it: Beams.js far
// lights). Her messages decode letter by letter as they come: you read them through the telescope, and
// the reading only advances while her lamp is in view and can be seen.
//
//   w.state: 'away' | 'steady' | 'calling' | 'sending' | 'waiting' (for your answer) | 'replying' | 'done'
//   w.lamp: her lamp's brightness now (0..1)
//   w.text: what has been read of her current message
//   w.options: your answers, while waiting
//
// Timing is in real seconds: a Morse unit is UNIT long (a dot; a dash is three; letters are three apart,
// words seven).
export const UNIT = 0.045;

export const MORSE = {
	A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
	M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
	Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...',
	8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '\'': '.----.',
};

// a message as Morse: { on: [ [ t0, t1 ], ... ] lamp-on spans, letters: [ [ char, tEnd ] ], length } in units
export function morse( text ) {

	const on = [], letters = [], symbols = [];
	let t = 0;
	const words = String( text ).toUpperCase().split( /\s+/ ).filter( Boolean );
	words.forEach( ( w, wi ) => {

		if ( wi > 0 ) {

			t += 7; // seven units between words
			letters.push( [ ' ', t ] );

		}

		[ ...w ].forEach( ( ch, ci ) => {

			const code = MORSE[ ch ];
			if ( ! code ) return;
			if ( ci > 0 ) t += 3; // three between letters
			[ ...code ].forEach( ( e, ei ) => {

				if ( ei > 0 ) t += 1;
				const d = e === '.' ? 1 : 3;
				on.push( [ t, t + d ] );
				symbols.push( { mark: e === '.' ? '·' : '–', start: t, end: t + d, separator: ei > 0 ? '' : ci > 0 ? ' ' : wi > 0 ? ' / ' : '' } );
				t += d;

			} );
			letters.push( [ ch, t ] );

		} );

	} );

	return { on, letters, symbols, length: t + 1 };

}

// the dots and dashes of a message, as text (the strip's lamp line)
export function morseText( text ) {

	return String( text ).toUpperCase().split( /\s+/ ).map( ( w ) => [ ...w ].map( ( c ) => ( MORSE[ c ] || '' ).replace( /\./g, '·' ).replace( /-/g, '–' ) ).join( ' ' ) ).join( '   ' );

}

export class Watcher {

	constructor( script = WATCHER ) {

		this.script = script;
		this.state = 'away';
		this.node = null;
		this.lamp = 0;
		this.text = '';
		this.options = null;
		this.log = []; // [ { from: 'her' | 'you', text, minutes? } ]
		this.flags = {};
		this._m = null;
		this._t = 0;
		this._read = 0; // units of the message read so far (advances only while watched)
		this.onSent = null; // ( text, minutes ): your answer went (the story spends the clock)
		this.familiar = false;
		this._manual = null; // opt-in first reply lesson; ordinary exchanges keep their existing timing

	}

	// she lights her lamp and watches
	appear() {

		if ( this.state === 'away' ) this.state = 'steady';

	}

	// she flashes the call until it is answered
	call() {

		if ( this.state !== 'steady' ) return;
		this.state = 'calling';
		this._m = morse( CALL );
		this._t = 0;

	}

	// you take up the signal lamp and answer the call: she sends her first message
	answer() {

		if ( this.state !== 'calling' && this.state !== 'steady' ) return false;
		this._send( this.script.start );
		return true;

	}

	_send( id ) {

		this.node = this.script.nodes[ id ];
		this.state = 'sending';
		this._m = morse( this.node.wire || this.node.her );
		this._t = 0;
		this._read = 0;
		this.text = '';
		this.wireText = '';
		this.options = null;
		this._manual = null;

	}

	// your answer i (while waiting): you send it, then she replies with its next message
	reply( i, { manual = false } = {} ) {

		if ( this.state !== 'waiting' || ! this.options ) return null;
		const o = this.options[ i ];
		if ( ! o ) return null;
		this.log.push( { from: 'you', text: o.text, code: o.code, minutes: o.minutes } );
		if ( o.say ) this.flags.saidName = true;
		if ( o.flag ) this.flags[ o.flag ] = true;
		this.state = 'replying';
		this._m = morse( o.wire || o.text );
		this._t = 0;
		this._next = o.next;
		this._sent = o;
		this.options = null;
		this._manual = manual ? { letter: 0, symbol: 0, pressed: false } : null;
		return o;

	}

	// The lesson operates the existing chosen transmission. It never changes its
	// wording, advances a branch, or charges its minutes until every letter is sent.
	get manualReply() { return this.state === 'replying' && !! this._manual; }

	// Resume a chosen reply saved by the retired first-contact lesson, without
	// choosing it again or charging its watch minutes twice.
	resumeAutomaticReply() { this._manual = null; }

	get manualChunk() {
		if ( ! this.manualReply ) return null;
		const chunks = [ ...String( this._sent.wire || this._sent.text ).toUpperCase() ]
			.filter( letter => MORSE[ letter ] ).map( letter => ( { letter, code: MORSE[ letter ] } ) );
		const { letter, symbol } = this._manual;
		return { ...chunks[ letter ], index: letter, symbol, total: chunks.length, complete: letter >= chunks.length };
	}

	manualPress( pressed ) {
		if ( this.manualReply ) this._manual.pressed = !! pressed;
	}

	manualMark( mark ) {
		const chunk = this.manualChunk;
		if ( ! chunk || chunk.complete ) return false;
		if ( chunk.code[ chunk.symbol ] !== mark ) {
			this._manual.symbol = 0;
			this._manualTime();
			return false;
		}
		this._manual.symbol ++;
		if ( this._manual.symbol >= chunk.code.length ) {
			this._manual.letter ++;
			this._manual.symbol = 0;
		}
		this._manualTime();
		return true;
	}

	retryManualLetter() {
		if ( ! this.manualReply ) return;
		this._manual.symbol = 0;
		this._manual.pressed = false;
		this._manualTime();
	}

	_manualTime() {
		if ( ! this.manualReply ) return;
		const codes = [ ...String( this._sent.wire || this._sent.text ).toUpperCase() ].filter( letter => MORSE[ letter ] );
		const count = codes.slice( 0, this._manual.letter ).reduce( ( n, letter ) => n + MORSE[ letter ].length, 0 ) + this._manual.symbol;
		this._t = count ? this._m.symbols[ count - 1 ]?.end || 0 : 0;
	}

	finishManualReply() {
		if ( ! this.manualChunk?.complete ) return false;
		this._manual = null;
		if ( this.onSent ) this.onSent( this._sent.text, this._sent.minutes );
		this._send( this._next );
		return true;
	}

	// the haze closed in: she is lost mid-message
	lose() {

		if ( this.state === 'away' || this.state === 'done' ) return;
		if ( this.state === 'sending' && this.text ) this.log.push( { from: 'her', text: this.text + '…' } );
		this.state = 'done';
		this.lost = true;
		this.options = null;
		this._manual = null;

	}

	get talking() {

		return this.state === 'sending' || this.state === 'waiting' || this.state === 'replying';

	}

	// dt real seconds; watched: her lamp is in view and visible. A single hurry
	// request finishes only this transmission; choices and the next message wait.
	update( dt, { watched = false, hurry = false, conversation = false } = {} ) {

		const u = dt / UNIT;
		switch ( this.state ) {

			case 'away': this.lamp = 0; break;
			case 'steady':
			case 'waiting': this.lamp = 1; break;
			case 'done': this.lamp = Math.max( 0, this.lamp - dt / 20 ); break;
			case 'calling': {

				// the call over and over, a long pause between
				this._t = ( this._t + u ) % ( this._m.length + 30 );
				this.lamp = this._on( this._t ) ? 1 : 0;
				break;

			}

			case 'sending': {

				// her lamp keeps her own time; what you read of it advances only while you watch
				const pace = this.familiar ? 1.8 : 1;
				this._t += u * pace;
				this.lamp = this._on( this._t % this._m.length ) ? 1 : 0;
				const seconds = Math.max( 2.5, Math.min( 7, 1 + this.node.her.split( /\s+/ ).length * 0.28 ) );
				const reading = conversation ? dt * this._m.length / seconds : u * pace;
				if ( watched ) this._read = hurry ? this._m.length : Math.min( this._m.length, this._read + reading );
				this.wireText = this._m.letters.filter( ( [ , te ] ) => te <= this._read ).map( ( [ c ] ) => c ).join( '' );
				this.text = this.node.wire && this._read >= this._m.length ? this.node.her : this.wireText;
				if ( conversation && this._read < this._m.length ) {
					// Read the keeper's meaning, including station-code shorthand.
					// The wire representation continues to drive only the real flashes.
					const words = this.node.her.split( /\s+/ );
					this.text = words.slice( 0, Math.floor( words.length * this._read / this._m.length ) ).join( ' ' );
				}
				if ( this._read >= this._m.length ) {

					this.log.push( { from: 'her', text: this.node.her } );
					if ( this.node.end ) {

						this.state = 'done';

					} else {

						this.state = 'waiting';
						this.options = this.node.options;

					}

				}

				break;

			}

			case 'replying': {

				// your lamp sends; she is dark while she reads it
				this.lamp = 0;
				if ( this.manualReply ) break;
				this._t = hurry ? this._m.length : this._t + ( conversation ? dt * this._m.length / 2 : u * 3 );
				if ( this._t >= this._m.length ) {

					if ( this.onSent ) this.onSent( this._sent.text, this._sent.minutes );
					this._send( this._next );

				}

				break;

			}

		}

	}

	// your lamp now (while replying): on / off
	get rawMorse() {
		if ( ! this._m ) return '';
		const t = this.state === 'replying' || this.state === 'calling' ? this._t : this._read;
		return this._m.symbols.filter( e => e.end <= t ).map( e => e.separator + e.mark ).join( '' );
	}

	get translation() {
		return this.node?.translation && this._read >= this._m.length ? this.node.translation : '';
	}

	get yourLamp() {

		return this.manualReply ? Number( !! this._manual.pressed ) : this.state === 'replying' && this._on( this._t ) ? 1 : 0;

	}

	_on( t ) {

		for ( const [ a, b ] of this._m.on ) if ( t >= a && t < b ) return true;
		return false;

	}

	save() {

		return { state: this.state, node: this.node && Object.keys( this.script.nodes ).find( ( k ) => this.script.nodes[ k ] === this.node ), log: this.log, flags: this.flags, lost: !! this.lost, familiar: this.familiar,
			progress: { t: this._t, read: this._read, next: this._next, sent: this._sent,
				manual: this._manual ? { ...this._manual, pressed: false } : null } };

	}

	load( s ) {

		if ( ! s ) return;
		this._manual = null;
		this.log = s.log || [];
		this.flags = s.flags || {};
		this.lost = !! s.lost;
		this.familiar = !! s.familiar;
		// Older saves restart the current message. New saves retain the received
		// symbols and pending reply, so loading cannot repeat a choice or invent text.
		if ( s.state === 'sending' || s.state === 'waiting' || s.state === 'replying' ) {
			this._send( this.script.nodes[ s.node ] ? s.node : this.script.start );
			if ( s.progress ) {
				this._t = s.progress.t || 0; this._read = s.progress.read || 0;
				this.wireText = this._m.letters.filter( ( [ , te ] ) => te <= this._read ).map( ( [ c ] ) => c ).join( '' );
				this.text = this.node.wire && this._read >= this._m.length ? this.node.her : this.wireText;
				this.state = s.state;
				if ( s.state === 'waiting' ) this.options = this.node.options;
				if ( s.state === 'replying' && s.progress.sent ) {
					this._sent = s.progress.sent; this._next = s.progress.next;
					this._m = morse( this._sent.wire || this._sent.text );
					if ( s.progress.manual ) {
						const chunks = [ ...String( this._sent.wire || this._sent.text ).toUpperCase() ].filter( letter => MORSE[ letter ] );
						const letter = Math.max( 0, Math.min( chunks.length, Math.floor( s.progress.manual.letter || 0 ) ) );
						const symbol = letter < chunks.length ? Math.max( 0, Math.min( MORSE[ chunks[ letter ] ].length - 1, Math.floor( s.progress.manual.symbol || 0 ) ) ) : 0;
						this._manual = { letter, symbol, pressed: false };
						this._manualTime();
					}
				}
			}
		}
		else this.state = s.state === 'calling' ? 'steady' : s.state || 'away';

	}

}
