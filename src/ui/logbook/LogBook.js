import './logbook.css';
import { CHAPTERS, KEYS, KEY_NOTES, THUMBS, THUMB_NOTES } from './Pages.js';

// The keeper's log book: Seven Hunters' main menu, settings, controls and pause, written on the two pages
// of a rendered book. This is the picture and its input only; GameBook.js connects it to the game, and
// test/log-book.html shows every state without it.
//
//   book.title( { saved: { when, duty } | null } )      the main menu
//   book.pause( { when, duty, log: [ [ time, text ] ], saved, kept }, chapter? )
//   book.leave( text )  → dark;  book.lift()  → gone;  book.close()  → straight back to the game
//   book.on.begin( 'start' | 'continue' | 'new' ), .resume(), .menu(), .change( key )
//
// The pages are 640 x 860. Their ruled lines are 61.8 apart; row( n ) is the baseline on line n.

const HAND = "'Playwrite GB S'", TITLE = "'Italianno'";
const HIT = '.page .b, .page .v';
const row = ( n ) => 64 + 61.8 * n;
const esc = ( t ) => String( t ?? '' ).replace( /[&<>"]/g, ( c ) => ( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } )[ c ] );

// "press E" and the game's "Enter · Step ashore": the key stands between ‹ › while a line is measured
const markKeys = ( t ) => String( t ?? '' ).replace( /\b(press|hold|use) (E|B)\b/gi, '$1 ‹$2›' ).replace( /(^|[.;] )(B|E|Enter)(?: ·|(?= opens| reads)) /g, '$1‹$2› ' ).replace( /(^|[.;] )B(?= (opens|reads)\b)/g, '$1‹B›' );
const inkKeys = ( t ) => esc( t ).replace( /‹(\w+)›/g, '<kbd>$1</kbd>' );
const caps = ( a ) => a.split( ' ' ).map( ( k ) => `<kbd>${ k.replace( '_', ' ' ) }</kbd>` ).join( '' );

// ---- the camera that took the picture, so a turning page keeps its perspective
const V = {
	sub: ( a, b ) => a.map( ( v, i ) => v - b[ i ] ),
	dot: ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ],
	cross: ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ],
	unit: ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) ),
};
const EYE = [ 0.1, 0.45, 0.4 ], AHEAD = V.unit( V.sub( [ 0.08, 0.02, - 0.135 ], EYE ) ), RIGHT = V.unit( V.cross( AHEAD, [ 0, 1, 0 ] ) ), UP = V.cross( RIGHT, AHEAD );
const FOCAL = 540 / Math.tan( 17.5 * Math.PI / 180 ), BOOK = [ 0.0493, - 0.0414, - 0.1941 ];
const see = ( p ) => {

	const v = V.sub( [ p[ 0 ] + BOOK[ 0 ], p[ 1 ] + BOOK[ 1 ], p[ 2 ] + BOOK[ 2 ] ], EYE ), z = V.dot( v, AHEAD );
	return [ 960 + FOCAL * V.dot( v, RIGHT ) / z, 540 - FOCAL * V.dot( v, UP ) / z, z ];

};

// the matrix that lays a w x h page on four corners of the picture
function quad( w, h, [ [ x0, y0 ], [ x1, y1 ], [ x2, y2 ], [ x3, y3 ] ] ) {

	const a1 = x1 - x2, a2 = x3 - x2, sx = x0 - x1 + x2 - x3, b1 = y1 - y2, b2 = y3 - y2, sy = y0 - y1 + y2 - y3;
	const d = a1 * b2 - a2 * b1, g = ( sx * b2 - a2 * sy ) / d, k = ( a1 * sy - sx * b1 ) / d;
	return `matrix3d(${ [ ( x1 - x0 + g * x1 ) / w, ( y1 - y0 + g * y1 ) / w, 0, g / w, ( x3 - x0 + k * x3 ) / h, ( y3 - y0 + k * y3 ) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1 ].map( ( v ) => + v.toFixed( 9 ) ) })`;

}

const STRIPS = 8, STRIP = 640 / STRIPS, TURN = 820; // a turning page is eight strips of bent paper

const line = ( n, x, cls, html, style = '' ) => `<p class="r ${ cls }" data-n="${ n }" data-x="${ x }"${ style && ` style="${ style }"` }>${ html }</p>`;
const btn = ( n, x, cls, act, html ) => `<button type="button" class="r b ${ cls }" data-n="${ n }" data-x="${ x }" data-act="${ act }"><span>${ html }</span></button>`;
const heading = ( t ) => `<h2 class="r name" style="font-size:176px" data-n="3" data-x="62">${ t }</h2>`;

export class LogBook {

	constructor( { touch = false, choices = {}, pictures = 'ui/logbook/', slow = 0, still = false, hold = 0 } = {} ) {

		Object.assign( this, { touch, choices, pictures, slow, hold } );
		this.on = {};
		this.calm = still || !! globalThis.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches;
		this.isOpen = false;
		this.place = 'title'; // 'title' | 'pause'
		this.view = 'menu'; // 'menu' | 'chapter'
		this.chapter = '';
		this.pageNo = 0;
		this.data = {};
		this._confirming = this._busy = false;
		this._base = { hand: 0.35, title: 0.3 }; // how far the baseline sits below the middle of a line, in ems

		const el = this.el = document.createElement( 'div' );
		el.className = 'lb';
		el.hidden = true;
		el.setAttribute( 'role', 'dialog' );
		el.setAttribute( 'aria-modal', 'true' );
		el.setAttribute( 'aria-label', 'Seven Hunters' );
		const desk = `<img src="${ pictures }desk.webp" alt="" draggable="false"><img class="low" src="${ pictures }desk-low.webp" alt="" draggable="false">`;
		el.innerHTML = `<div class="scene">${ desk }<div class="page left"></div><div class="page right"></div><div class="leaf" aria-hidden="true"></div><div class="lamp" aria-hidden="true">${ desk }</div></div>
			<div class="vig"></div><p class="ptitle" aria-hidden="true"></p><p class="pnote" aria-hidden="true"></p><div class="dark"></div><p class="wait" role="status"></p>`;
		const $ = ( s ) => el.querySelector( s );
		this.scene = $( '.scene' );
		this.L = $( '.page.left' );
		this.R = $( '.page.right' );
		this.leaf = $( '.leaf' );
		this.ptitle = $( '.ptitle' );
		this.pnote = $( '.pnote' );
		this.waitEl = $( '.wait' );
		this.L.style.transform = quad( 640, 860, [ [ 454, 294 ], [ 905, 284 ], [ 847, 764 ], [ 212, 767 ] ] );
		this.R.style.transform = quad( 640, 860, [ [ 927, 284 ], [ 1388, 313 ], [ 1529, 803 ], [ 882, 762 ] ] );
		this._measure = document.createElement( 'canvas' ).getContext( '2d' );
		this._buildStrips();
		this._bind();
		document.body.append( el );
		this.ready = this._prepare();

	}

	// Pictures and handwriting, or five seconds, whichever comes first: a slow connection must not keep anyone out.
	async _prepare() {

		const all = Promise.all( [
			...[ `400 40px ${ HAND }`, `400 40px ${ TITLE }`, "700 40px 'Old Standard TT'" ].map( ( f ) => document.fonts.load( f, 'Eò' ).catch( () => 0 ) ),
			...this._all( '.scene img' ).map( ( i ) => i.decode().catch( () => 0 ) ),
		] );
		const late = await Promise.race( [ all.then( () => false ), new Promise( ( r ) => setTimeout( r, 5000, true ) ) ] );
		this._metrics();
		// (the handwriting may still come: the page is written again in it)
		if ( late ) all.then( () => { this._metrics(); if ( this.isOpen && ! this._busy ) this._rewrite(); } );

	}

	_all( s, e = this.el ) { return [ ...e.querySelectorAll( s ) ]; }
	_act( a ) { return this.el.querySelector( `.page [data-act="${ a }"]` ); }

	_metrics() {

		for ( const [ k, f ] of [ [ 'hand', `${ HAND }, 'Segoe Print', cursive` ], [ 'title', `${ TITLE }, 'Snell Roundhand', cursive` ] ] ) {

			this._measure.font = '100px ' + f;
			const m = this._measure.measureText( 'H' );
			if ( m.fontBoundingBoxAscent ) this._base[ k ] = ( m.fontBoundingBoxAscent - m.fontBoundingBoxDescent ) / 200;

		}

	}

	// ---------------------------------------------------------------- what is written

	_wrap( text, px, size = 31 ) {

		const cv = this._measure, out = [ '' ];
		cv.font = `400 ${ size }px ${ HAND }, 'Segoe Print', cursive`;
		for ( const w of text.split( ' ' ) ) {

			const s = ( out.at( - 1 ) + ' ' + w ).trim();
			if ( cv.measureText( s ).width > px && out.at( - 1 ) ) out.push( w );
			else out[ out.length - 1 ] = s;

		}
		return out;

	}

	// the current duty, on lines 3 to 6; the longest are written smaller
	_duty( text ) {

		let lines = [], size = 0;
		for ( size of [ 31, 28, 25, 22 ] ) {

			lines = this._wrap( markKeys( text ), 505, size );
			if ( lines.length <= 4 ) break;

		}
		if ( lines.length > 4 ) lines = [ ...lines.slice( 0, 3 ), lines[ 3 ] + '…' ];
		return lines.map( ( t, i ) => line( 3 + i, 70, 's', inkKeys( t ), `font-size:${ size }px` ) ).join( '' );

	}

	// The newest entries that fit whole, oldest at the top. One too long for its column runs the full
	// width; with none yet (on the boat) there is no heading either.
	_soFar( log ) {

		const out = [];
		let n = 0;
		for ( const [ time, text ] of [ ...log ].reverse() ) {

			let lines = this._wrap( text, 392 );
			const wide = lines.length > 6 && ! n;
			if ( wide ) lines = this._wrap( time + ' \u2002' + text, 500 ).slice( 0, 7 );
			if ( n && n + lines.length > 6 ) break;
			n += lines.length;
			out.unshift( [ time, lines, wide ] );
			if ( wide ) break;

		}
		if ( ! n ) return '';
		let r = n > 6 ? 5 : 6;
		return ( n > 6 ? '' : line( 5, 74, 's', 'The watch so far' ) ) + out.map( ( [ time, lines, wide ] ) =>
			( wide ? '' : line( r, 74, 's', time ) ) + lines.map( ( t ) => line( r ++, wide ? 74 : 184, 's', esc( t ) ) ).join( '' ) ).join( '' );

	}

	_homeLeft() {

		if ( this.place === 'pause' ) return heading( 'Paused' ) + this._soFar( this.data.log || [] )
			+ line( 12, 184, 's' + ( this.data.saved ? '' : ' red' ), this.data.saved ? 'Your watch is saved.' : 'It can’t be saved here.' );
		return `<h1 class="r name" data-n="2.5" data-x="84">Seven</h1><h1 class="r name" data-n="5.3" data-x="62">Hunters</h1>`
			+ line( 7, 96, 's', 'Eilean Mòr, January 1901' ) + line( 9, 74, 's', 'Best played with sound.' ) + line( 10, 74, 's', 'Your watch saves in this browser.' );

	}

	_homeRight( confirm ) {

		const d = this.data, small = btn( 7, 66, '', 'settings', 'Settings' ) + btn( 9, 66, '', 'controls', 'Controls' );
		if ( this.place === 'pause' ) return btn( 1, 66, 'back', 'resume', 'Return to the watch' ) + line( 2, 70, 's', esc( d.when ) ) + this._duty( d.duty )
			+ ( confirm ? line( 7, 70, 's', 'This moment can’t be saved.' ) + line( 8, 70, 's', d.kept ? 'You’d go back to your last save.' : 'You’d begin the watch again.' )
				+ btn( 10, 66, 'mid', 'keep', 'Stay here' ) + btn( 12, 66, 'mid', 'menu', 'Main menu' )
				: small + btn( 11, 66, '', 'quit', 'Main menu' ) );
		if ( d.failed ) return this._wrap( d.failed, 470, 42 ).map( ( t, i ) => line( 3 + i, 68, 'red', esc( t ), 'font-size:42px' ) ).join( '' );
		if ( ! d.saved ) return btn( 3, 66, 'big', 'start', 'Begin the watch' ) + btn( 6, 66, '', 'settings', 'Settings' ) + btn( 8, 66, '', 'controls', 'Controls' );
		return btn( 1, 66, 'big', 'continue', 'Continue' ) + line( 2, 70, 's', esc( d.saved.when ) ) + this._duty( d.saved.duty ) + btn( 7, 66, '', 'new', 'New watch' )
			+ ( confirm ? line( 8, 70, 's', 'This replaces your saved watch.' ) + btn( 10, 66, 'mid', 'keep', 'Keep this watch' ) + btn( 12, 66, 'mid', 'replace', 'Begin again' )
				: btn( 9, 66, '', 'settings', 'Settings' ) + btn( 11, 66, '', 'controls', 'Controls' ) );

	}

	// the settings this machine has, four to a page
	_pages( chapter ) {

		if ( chapter !== 'settings' ) return [ 0, 1 ];
		return CHAPTERS.map( ( p ) => p.filter( ( k ) => this.choices[ k ] ) ).filter( ( p ) => p.length );

	}

	_firstNote( ch, p ) { return ch === 'settings' ? this.choices[ this._pages( ch )[ p ][ 0 ] ].note : ( this.touch ? THUMB_NOTES : KEY_NOTES )[ p ]; }
	_noteLines( t ) { return this._wrap( markKeys( t ), 500 ).map( ( l, i ) => line( 6 + i, 74, 's note', inkKeys( l ) ) ).join( '' ); }
	_chapterLeft( ch, p ) { return heading( ch === 'settings' ? 'Settings' : 'Controls' ) + this._noteLines( this._firstNote( ch, p ) ) + line( 12, 400, 's', `Page ${ p + 1 } of ${ this._pages( ch ).length }` ); }

	_chapterRight( ch, p ) {

		const pages = this._pages( ch ), nav = btn( 1, 66, 'mid', 'back', 'Back' ) + ( p + 1 < pages.length ? btn( 1, 356, 'mid', 'next', 'Next page' ) : '' );
		if ( ch === 'settings' ) return nav + pages[ p ].map( ( k, i ) => `<button type="button" class="r v" data-n="${ 3.4 + 2.2 * i }" data-x="70" data-k="${ k }"><b>${ this.choices[ k ].t }</b><i></i><svg viewBox="0 0 520 118" aria-hidden="true"></svg></button>` ).join( '' );
		if ( this.touch ) return nav + THUMBS[ p ].map( ( [ h, t ], i ) => line( 3 + 5 * i, 68, 'big-s', h ) + this._wrap( t, 510 ).map( ( l, j ) => line( 4 + 5 * i + j, 70, 's', l ) ).join( '' ) ).join( '' );
		return nav + KEYS[ p ].map( ( [ k, t ], i ) => line( 3 + i, 70, 'k', caps( k ) ) + line( 3 + i, 300, 'k', t ) ).join( '' );

	}

	// ---------------------------------------------------------------- the settings, drawn from their values

	_draw( e ) {

		const o = this.choices[ e.dataset.k ], v = o.get(), [ name, value, g ] = e.children, y0 = 59 + this._base.hand * 35, mid = y0 - 12;
		let d = `<path class="here" d="M-44 ${ mid - 11 }L-24 ${ mid }L-44 ${ mid + 11 }"/>`;
		name.style.top = value.style.top = 59 - 17.5 + 'px';
		e.setAttribute( 'aria-label', o.t );
		if ( typeof v === 'boolean' ) {

			value.textContent = v ? 'On' : 'Off';
			value.style.right = '56px';
			e.setAttribute( 'role', 'switch' );
			e.setAttribute( 'aria-checked', v );
			d += `<path class="box" d="M484 ${ y0 - 29 }L517 ${ y0 - 30 }L518 ${ y0 + 3 }L485 ${ y0 + 2 }Z"/>` + ( v ? `<path class="tick" d="M490 ${ y0 - 15 }L499 ${ y0 - 5 }L524 ${ y0 - 40 }"/>` : '' );

		} else if ( o.o ) {

			value.textContent = o.o[ v ];
			value.style.right = '30px';
			e.setAttribute( 'aria-label', `${ o.t }: ${ o.o[ v ] }` );
			d += `<path class="tick more" d="M504 ${ mid - 9 }L514 ${ mid }L504 ${ mid + 9 }"/>`;

		} else {

			const at = ( n ) => ( Math.min( o.max, Math.max( o.min, n ) ) - o.min ) / ( o.max - o.min ) * 520, x = at( v ), z = o.min < 0 ? at( 0 ) : 0, y = y0 + 40;
			value.textContent = o.f( v );
			for ( const [ a, n ] of [ [ 'role', 'slider' ], [ 'aria-valuemin', o.min ], [ 'aria-valuemax', o.max ], [ 'aria-valuenow', v ], [ 'aria-valuetext', o.f( v ) ] ] ) e.setAttribute( a, n );
			d += `<path class="rail" d="M0 ${ y }L520 ${ y }M0 ${ y - 9 }V${ y + 9 }M520 ${ y - 9 }V${ y + 9 }"/><circle class="was" cx="${ at( o.was ) }" cy="${ y }" r="6.5"/><path class="ink" d="M${ z } ${ y }Q${ ( z + x ) / 2 } ${ y - 1.5 } ${ x } ${ y }"/><path class="mark" d="M${ x + 3 } ${ y - 19 }L${ x - 3 } ${ y + 15 }"/>`;

		}
		g.innerHTML = d;

	}

	_change( k, v ) {

		const o = this.choices[ k ];
		if ( o.step ) v = + Math.min( o.max, Math.max( o.min, Math.round( v / o.step ) * o.step ) ).toFixed( 4 );
		if ( v === o.get() ) return;
		o.set( v );
		this.on.change?.( k );
		this._all( '.page .v' ).forEach( ( e ) => this._draw( e ) );

	}

	_nudge( k, d ) {

		const o = this.choices[ k ], v = o.get();
		if ( o.step ) this._change( k, v + d * o.step * ( o.stride || 1 ) );
		else if ( o.o ) this._change( k, Math.min( o.o.length - 1, Math.max( 0, v + d ) ) );
		else this._change( k, d > 0 );

	}

	_flip( k ) {

		const o = this.choices[ k ], v = o.get();
		if ( o.o ) this._change( k, ( v + 1 ) % o.o.length );
		else if ( ! o.step ) this._change( k, ! v );

	}

	// ---------------------------------------------------------------- writing it down

	_set( page, html, write ) {

		page.innerHTML = `<div class="sheet${ write && ! this.calm ? ' write' : '' }">${ html }</div><div class="shade"></div>`;
		this._lay( page );
		if ( ! write ) return;
		let d = 0;
		for ( const e of this._all( '.r', page ) ) {

			const t = Math.min( 0.42, 0.1 + e.textContent.length * 0.011 );
			e.style.setProperty( '--d', ( write + d ).toFixed( 2 ) + 's' );
			e.style.setProperty( '--t', t.toFixed( 2 ) + 's' );
			d += t * 0.28;

		}

	}

	_lay( page, only = '.r' ) {

		for ( const e of this._all( only, page ) ) {

			const size = parseFloat( getComputedStyle( e ).fontSize ), k = this._base[ e.classList.contains( 'name' ) ? 'title' : 'hand' ];
			e.style.left = e.dataset.x + 'px';
			e.style.top = ( row( + e.dataset.n ) - e.offsetHeight / 2 - k * size ) + 'px';
			if ( e.matches( '.v' ) ) this._draw( e );
			if ( ! e.matches( '.b' ) ) continue;
			const span = e.firstElementChild, w = span.offsetWidth + 26;
			span.insertAdjacentHTML( 'beforeend', `<svg width="${ w }" viewBox="0 0 ${ w } 20" style="top:${ span.offsetHeight / 2 + k * size + 8 }px" aria-hidden="true"><path pathLength="1" d="M4 6C${ w * 0.3 } 1 ${ w * 0.62 } 3 ${ w - 6 } 4"/><path pathLength="1" d="M${ w - 24 } 9C${ w * 0.7 } 11 ${ w * 0.4 } 10 ${ w * 0.12 } 15"/></svg>` );

		}

	}

	_select( b, focus = true ) {

		if ( ! b ) return;
		this._all( '.page .sel' ).forEach( ( e ) => e !== b && e.classList.remove( 'sel' ) );
		b.classList.add( 'sel' );
		if ( b.dataset.k ) this._tell( this.choices[ b.dataset.k ].note );
		if ( focus && document.activeElement !== b ) b.focus( { preventScroll: true } );

	}

	// the note about the chosen setting: on the left page, or under the book on a phone
	_tell( t ) {

		this.pnote.innerHTML = inkKeys( markKeys( t ) );
		const sheet = this.L.querySelector( '.sheet' );
		if ( this.view === 'chapter' && sheet && sheet.dataset.t !== t ) {

			this._all( '.note', sheet ).forEach( ( e ) => e.remove() );
			sheet.insertAdjacentHTML( 'beforeend', this._noteLines( t ) );
			sheet.dataset.t = t;
			this._lay( this.L, '.note' );

		}
		this.frame();

	}

	_names() {

		const pause = this.place === 'pause';
		this.ptitle.textContent = this.view !== 'menu' ? ( this.chapter === 'settings' ? 'Settings' : 'Controls' ) : pause ? 'Paused' : 'Seven Hunters';
		if ( this.view === 'menu' ) this.pnote.innerHTML = pause ? ( this.data.saved ? 'Your watch is saved.' : 'Your watch can’t be saved here.' ) : 'Best played with sound.<br>Your watch saves in this browser.';
		this.frame();

	}

	_menu( write ) {

		this.view = 'menu';
		this.chapter = '';
		this._confirming = false;
		this._names();
		this._set( this.L, this._homeLeft(), write && 0.25 );
		this._set( this.R, this._homeRight(), write && 0.4 );
		this._select( this.el.querySelector( '.page .b' ) );

	}

	_rewrite() {

		if ( this.view === 'chapter' ) this._show( this.chapter, this.pageNo );
		else this._menu( false );

	}

	_show( ch, p ) {

		this._set( this.L, this._chapterLeft( ch, p ) );
		this._set( this.R, this._chapterRight( ch, p ) );
		this._settle( ch, p );

	}

	// ---------------------------------------------------------------- turning a page

	_buildStrips() {

		this.strips = [];
		for ( let i = 0; i < STRIPS; i ++ ) for ( const back of [ false, true ] ) {

			const e = document.createElement( 'div' ), side = back ? 'left' : 'right';
			e.className = 'strip';
			e.style.width = STRIP + 1.2 + 'px';
			e.innerHTML = `<div class="in ${ side }" style="left:${ - ( back ? 640 - STRIP * ( i + 1 ) : STRIP * i ) }px;background-image:url(${ this.pictures }page-${ side }.webp)"></div><div class="shade"></div>`;
			this.leaf.append( e );
			this.strips.push( { e, i, back, in: e.firstChild, shade: e.lastChild } );

		}

	}

	// the sheet at t of its way over (0: lying on the right), bent as if lifted by its outer edge
	_pose( t ) {

		const len = 0.232 / STRIPS, lift = Math.sin( Math.PI * t ), th = - 0.047 + ( Math.PI + 0.094 ) * t;
		let x = 0.008 - 0.016 * t, y = 0.0453;
		const at = [ [ x, y ] ];
		for ( let i = 0; i < STRIPS; i ++ ) {

			const a = th + ( i / ( STRIPS - 1 ) - 0.42 ) * lift * 1.15 * ( 1 - 0.35 * t );
			x += len * Math.cos( a );
			y += len * Math.sin( a );
			at.push( [ x, Math.max( y, 0.034 ) ] );

		}
		for ( const s of this.strips ) {

			const a = at[ s.i ], b = at[ s.i + 1 ], p = ( q, z ) => see( [ q[ 0 ], q[ 1 ], z ] );
			const A = p( a, - 0.167 ), B = p( b, - 0.167 ), C = p( b, 0.167 ), D = p( a, 0.167 );
			const front = ( B[ 0 ] - A[ 0 ] ) * ( D[ 1 ] - A[ 1 ] ) - ( B[ 1 ] - A[ 1 ] ) * ( D[ 0 ] - A[ 0 ] ) > 0;
			s.e.style.visibility = front !== s.back ? 'visible' : 'hidden';
			if ( front === s.back ) continue;
			s.e.style.transform = quad( STRIP, 860, s.back ? [ B, A, D, C ] : [ A, B, C, D ] );
			s.e.style.zIndex = 1000 - Math.round( ( A[ 2 ] + B[ 2 ] + C[ 2 ] + D[ 2 ] ) * 200 );
			const ang = Math.atan2( b[ 1 ] - a[ 1 ], b[ 0 ] - a[ 0 ] ), lit = Math.max( 0, s.back ? Math.sin( ang ) * 0.2 - Math.cos( ang ) * 0.9 : Math.cos( ang ) * 0.9 + Math.sin( ang ) * 0.1 );
			s.shade.style.opacity = ( lift * 0.5 * ( 1 - lit ) ).toFixed( 3 );

		}
		this.L.querySelector( '.shade' ).style.opacity = ( t * lift * 0.55 ).toFixed( 3 );
		this.R.querySelector( '.shade' ).style.opacity = ( ( 1 - t ) * lift * 0.5 ).toFixed( 3 );

	}

	_copy( page, back ) {

		const h = page.querySelector( '.sheet' ).cloneNode( true );
		h.className = 'sheet';
		h.inert = true;
		this._all( '.sel', h ).forEach( ( e ) => e.classList.remove( 'sel' ) );
		for ( const s of this.strips ) if ( s.back === back ) s.in.replaceChildren( h.cloneNode( true ) );

	}

	// forward: on through the book
	async _turn( forward, left, right, after ) {

		if ( this._busy ) return;
		this._busy = true;
		const { L, R } = this, run = this._run = {};
		this._finishWriting();
		if ( this.calm ) {

			this._set( L, left );
			this._set( R, right );

		} else {

			if ( forward ) {

				this._copy( R, false );
				const was = L.innerHTML;
				this._set( L, left );
				this._copy( L, true );
				L.innerHTML = was;
				this._pose( 0 );
				this._set( R, right );

			} else {

				this._copy( L, true );
				const was = R.innerHTML;
				this._set( R, right );
				this._copy( R, false );
				R.innerHTML = was;
				this._pose( 1 );
				this._set( L, left );

			}
			const time = this.slow || TURN;
			this.el.classList.add( 'is-turning' );
			await new Promise( ( done ) => {

				let t0;
				const step = ( now ) => {

					t0 ??= now;
					if ( this._run !== run ) return done();
					const k = Math.min( 1, ( now - t0 ) / time ), e = k < 0.5 ? 4 * k ** 3 : 1 - ( - 2 * k + 2 ) ** 3 / 2;
					this._pose( forward ? e : 1 - e );
					if ( k < 1 ) requestAnimationFrame( step );
					else done();

				};
				requestAnimationFrame( step );

			} );
			if ( this._run !== run ) return; // closed or opened elsewhere meanwhile
			this._flatten();
			if ( forward ) this._set( L, left );
			else this._set( R, right );
			this._all( '.page .shade' ).forEach( ( s ) => { s.style.opacity = 0; } );

		}
		this._confirming = this._busy = false;
		after();

	}

	_flatten() {

		this.el.classList.remove( 'is-turning' );
		this.strips.forEach( ( s ) => { s.e.style.visibility = 'hidden'; } );

	}

	_settle( ch, p, focus ) {

		this.view = 'chapter';
		this.chapter = ch;
		this.pageNo = p;
		this._names();
		this._tell( this._firstNote( ch, p ) );
		this._select( focus ? this._act( focus ) : this.R.querySelector( '.v' ) || this._act( p + 1 < this._pages( ch ).length ? 'next' : 'back' ) );

	}

	openPage( ch, p = 0, forward = true, focus ) {

		return this._turn( forward, this._chapterLeft( ch, p ), this._chapterRight( ch, p ), () => this._settle( ch, p, focus ) );

	}

	_back() {

		if ( this.pageNo ) return this.openPage( this.chapter, this.pageNo - 1, false, 'next' );
		const from = this.chapter;
		return this._turn( false, this._homeLeft(), this._homeRight(), () => {

			this.view = 'menu';
			this.chapter = '';
			this._names();
			this._select( this._act( from ) );

		} );

	}

	_ask( open ) {

		if ( this._confirming === open ) return;
		this._confirming = open;
		this._set( this.R, this._homeRight( open ) );
		this._select( this._act( open ? 'keep' : this.place === 'pause' ? 'quit' : 'new' ) );

	}

	// ---------------------------------------------------------------- opening and closing

	_open( place, data ) {

		clearTimeout( this._timer );
		this._run = null;
		this._busy = false;
		this._flatten();
		Object.assign( this, { place, data, isOpen: true } );
		this.el.hidden = false;
		this.el.className = 'lb' + ( data.failed ? ' is-failed' : '' );
		this.waitEl.textContent = '';

	}

	// Dark, over whatever is on the screen: the main menu fades up out of it.
	curtain() {

		this.el.hidden = false;
		this.el.className = 'lb is-open is-sudden is-dark';

	}

	title( data = {}, { write = true } = {} ) {

		this._open( 'title', data );
		this.el.classList.add( 'is-open', 'is-sudden', 'is-dark' );
		this._menu( write );
		void this.el.offsetWidth;
		this.el.classList.remove( 'is-dark' );

	}

	pause( data, chapter ) {

		this._open( 'pause', data );
		void this.el.offsetWidth;
		this.el.classList.add( 'is-open' );
		this._openedAt = performance.now();
		this._menu( false );
		if ( chapter ) this._show( chapter, 0 );

	}

	// goes dark, and stays dark until lift() or another page; resolves once nothing of the desk is left
	leave( text = '', quick = false ) {

		this._busy = true;
		this.waitEl.textContent = text;
		this.el.classList.remove( 'is-sudden' );
		this.el.classList.toggle( 'is-quick', quick );
		this.el.classList.add( 'is-leaving' );
		document.activeElement?.blur();
		return new Promise( ( r ) => setTimeout( r, this.hold || ( quick ? 560 : 1300 ) ) );

	}

	_gone( ms ) {

		this.isOpen = false;
		this._busy = true;
		this._run = null;
		if ( this.el.contains( document.activeElement ) ) document.activeElement.blur();
		clearTimeout( this._timer );
		this._timer = setTimeout( () => { this.el.hidden = true; this._flatten(); }, ms );

	}

	lift() {

		this.el.classList.add( 'is-lifting' );
		this.el.classList.remove( 'is-open' );
		this._gone( 950 );

	}

	close() {

		this.el.classList.remove( 'is-sudden', 'is-open' );
		this._gone( 380 );

	}

	// ---------------------------------------------------------------- input: the red line follows the mouse and the keys alike

	_do( act ) {

		const on = this.on;
		if ( act === 'continue' || act === 'start' ) on.begin?.( act );
		else if ( act === 'replace' ) on.begin?.( 'new' );
		else if ( act === 'resume' ) on.resume?.();
		else if ( act === 'quit' ) this.data.saved ? on.menu?.() : this._ask( true );
		else if ( act === 'menu' ) on.menu?.();
		else if ( act === 'new' ) this._ask( ! this._confirming );
		else if ( act === 'keep' ) this._ask( false );
		else if ( act === 'next' ) this.openPage( this.chapter, this.pageNo + 1 );
		else if ( act === 'back' ) this._back();
		else this.openPage( act );

	}

	_finishWriting() { this._all( '.write' ).forEach( ( s ) => s.classList.add( 'done' ) ); }

	_bind() {

		const { scene } = this;
		let drag = null;
		// nothing on the book reaches the game behind it
		for ( const t of [ 'pointerdown', 'pointerup', 'mousedown', 'click', 'dblclick', 'wheel', 'touchstart', 'contextmenu' ] ) this.el.addEventListener( t, ( e ) => {

			e.stopPropagation();
			if ( t === 'contextmenu' ) e.preventDefault();

		}, { passive: t !== 'contextmenu' } );
		this.el.addEventListener( 'pointerdown', () => this._finishWriting() );
		// a click beside the writing keeps the choice
		this.el.addEventListener( 'mousedown', ( e ) => { if ( ! e.target.closest( HIT ) ) e.preventDefault(); } );

		scene.addEventListener( 'pointermove', ( e ) => {

			if ( drag ) {

				const x = this._onPage( e ).x - 70;
				if ( ! drag.moved && Math.abs( x - drag.x ) <= 5 ) return;
				drag.moved = true;
				this._change( drag.k, drag.v + ( x - drag.x ) / 520 * ( drag.o.max - drag.o.min ) );

			} else if ( e.pointerType === 'mouse' && ! this._busy ) this._select( e.target.closest( HIT ) );

		} );
		scene.addEventListener( 'focusin', ( e ) => { if ( e.target.matches( HIT ) ) this._select( e.target, false ); } );
		scene.addEventListener( 'click', ( e ) => {

			const b = e.target.closest( HIT );
			if ( ! b || this._busy ) return;
			this._select( b );
			if ( b.dataset.k ) this._flip( b.dataset.k );
			else this._do( b.dataset.act );

		} );
		scene.addEventListener( 'pointerdown', ( e ) => {

			const b = e.target.closest( '.page .v' );
			if ( ! b || this._busy || e.button || ! this.choices[ b.dataset.k ].step ) return;
			const k = b.dataset.k, o = this.choices[ k ], p = this._onPage( e ), x = p.x - b.offsetLeft;
			this._select( b );
			b.setPointerCapture( e.pointerId );
			// on the line itself the pen comes to the finger; on the words it is dragged from where it is
			const v = p.y - b.offsetTop > 80 ? o.min + x / 520 * ( o.max - o.min ) : o.get();
			this._change( k, v );
			drag = { k, x, v, o };

		} );
		for ( const t of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) scene.addEventListener( t, () => { drag = null; } );

		// First in line for every key while the book is open: the story, the panel and the debug menu get none.
		window.addEventListener( 'keydown', ( e ) => {

			if ( ! this.isOpen ) return;
			e.stopImmediatePropagation();
			if ( ! e.ctrlKey && ! e.metaKey && ! e.altKey ) this._key( e );

		}, true );
		window.addEventListener( 'resize', () => { if ( ! this.el.hidden ) this.frame(); } );

	}

	_key( e ) {

		this._finishWriting();
		if ( [ 'Tab', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End', ' ', 'F1' ].includes( e.key ) && ( this._busy || ! [ ' ' ].includes( e.key ) ) ) e.preventDefault();
		if ( this._busy ) { if ( e.key === 'Enter' ) e.preventDefault(); return; }
		const list = this._all( HIT ), i = list.findIndex( ( x ) => x.classList.contains( 'sel' ) ), k = list[ i ]?.dataset.k;
		const d = e.key === 'Tab' ? ( e.shiftKey ? - 1 : 1 ) : { ArrowDown: 1, ArrowRight: 1, ArrowUp: - 1, ArrowLeft: - 1 }[ e.key ];
		if ( k && ( e.key === 'ArrowLeft' || e.key === 'ArrowRight' ) ) this._nudge( k, d );
		else if ( k && this.choices[ k ].step && ( e.key === 'Home' || e.key === 'End' ) ) this._change( k, this.choices[ k ][ e.key === 'Home' ? 'min' : 'max' ] );
		else if ( d && list.length ) this._select( list[ ( i + d + list.length ) % list.length ] );
		else if ( e.key === 'Escape' && ! e.repeat ) {

			if ( this.view === 'chapter' ) this._back();
			else if ( this._confirming ) this._ask( false );
			// (the Esc that opened the book must not close it again)
			else if ( this.place === 'pause' && performance.now() - this._openedAt > 300 ) this._do( 'resume' );

		} else if ( ( e.key === 'Enter' || e.key === ' ' ) && ! e.target.closest?.( '.b, .v' ) && list[ i ] ) {

			e.preventDefault();
			if ( ! e.repeat ) list[ i ].click();

		} else if ( e.key === 'Enter' && e.repeat ) e.preventDefault();

	}

	// where the pointer is on the right-hand page, back through the perspective
	_onPage( e ) {

		const m = new DOMMatrix( getComputedStyle( this.scene ).transform ).multiply( new DOMMatrix( this.R.style.transform ) ).translate( 60, 400 ).rotate( - 0.95 ).translate( - 60, - 400 );
		const [ a, b, c, d, f, g, h, i, j ] = [ m.m11, m.m21, m.m41, m.m12, m.m22, m.m42, m.m14, m.m24, m.m44 ], X = e.clientX, Y = e.clientY;
		const A = a - X * h, B = b - X * i, C = X * j - c, D = d - Y * h, E = f - Y * i, F = Y * j - g, k = A * E - B * D;
		return { x: ( C * E - B * F ) / k, y: ( A * F - C * D ) / k };

	}

	// ---------------------------------------------------------------- which part of the desk the window shows

	frame() {

		const w = this.el.clientWidth, h = this.el.clientHeight, a = w / h, tall = a < 0.95;
		if ( ! w || ! h ) return;
		let x, y, s;
		this.el.classList.toggle( 'is-portrait', tall );
		if ( tall ) { s = Math.min( w / 600, h / 900 ); x = 1188 - w / s / 2; y = 548 - h / s * 0.6; }
		else if ( h < 500 && a >= 1.5 ) { s = Math.min( w / 1200, h / 590 ); x = 905 - w / s / 2; y = 562 - h / s / 2; }
		else if ( a < 1.5 ) { s = Math.min( w / 1390, h / 630 ); x = 862 - w / s / 2; y = 572 - h / s / 2; }
		else { s = Math.min( w / 1790, h / 690 ); x = 1015 - w / s / 2; y = 590 - h / s * 0.47; }
		const keep = ( v, lo, hi ) => hi < lo ? ( lo + hi ) / 2 : Math.min( hi, Math.max( lo, v ) );
		x = keep( x, - 336, 2256 - w / s );
		y = keep( y, - 216, 1296 - h / s );
		this.scene.style.transform = `scale(${ s }) translate(${ - x }px, ${ - y }px)`;
		if ( ! tall ) return;
		const top = ( 284 - y ) * s;
		this.ptitle.style.top = Math.max( 44, top * 0.5 - Math.min( w * 0.21, h * 0.15 ) * 0.5 ) + 'px';
		this.pnote.style.top = Math.min( h - this.pnote.offsetHeight - 8, ( 880 - y ) * s ) + 'px';

	}

}
