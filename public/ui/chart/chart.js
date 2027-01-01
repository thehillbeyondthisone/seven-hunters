// The loading screen of Seven Hunters (chart.css): the chart, the beams, the facts and the count.
// A plain script, run as the page is read. src/ui/UI.js drives it through window.__chart.
if ( document.documentElement.classList.contains( 'is-chart' ) ) window.__chart = ( () => {

	const EACH = 7.5; // seconds a fact stays (chart-fact in chart.css is timed to match: 23 facts)
	const FIRST = 'In December 1900, the three keepers of this lighthouse disappeared. No trace of them was found.';
	// Sources: the Northern Lighthouse Board's papers (nlb.org.uk/history/flannan-isles) and docs/PLAN.md
	const FACTS = [
		'This chart was drawn in 1898, the year before the lighthouse was first lit.',
		'The keepers had no radio. A gamekeeper on Lewis was asked to look for their light every night.',
		'The light was seen from Lewis on 12 December 1900. It was not seen again until the 26th.',
		'At midnight on 15 December 1900, the steamer Archtor passed these islands. Her captain saw no light.',
		'James Ducat made the last entry on the slate on the morning of 15 December 1900.',
		'The relief ship Hesperus arrived on 26 December 1900 and fired a rocket. Nobody answered.',
		'The missing keepers had left the lamp clean, filled with oil and ready to light.',
		'When the lighthouse was searched, the clock had stopped and no fire had been lit for days.',
		'The relief keeper went from room to room. Every bed was empty.',
		'Donald McArthur’s coat was still in the lighthouse. He seems to have gone out in his shirt sleeves.',
		'Thomas Marshall’s oilskins were gone from the lighthouse. So was James Ducat’s old waterproof coat.',
		'A box of ropes, wedged in the rocks 110 feet above the sea, had been washed away.',
		'At the west landing, a block of stone weighing about a ton had been torn loose and carried downhill.',
		'Donald McArthur was not one of the regular keepers. He was standing in for a man who was ill.',
		'Superintendent Muirhead visited on 7 December 1900. He was the last person to shake the keepers’ hands.',
		'Joseph Moore was ashore when the other keepers vanished. He was the first to enter the empty lighthouse.',
		'The famous log entries, with keepers weeping and praying, are almost certainly a later invention.',
		'Later stories describe an unfinished meal and a fallen chair. In fact, the kitchen had been left tidy.',
		'Bird hunters who came here in the 1600s would not say the islands’ name. They called them “the country”.',
		'Bird hunters landing here in the 1600s bared their heads and turned to follow the sun.',
		'In mid-December, these islands get less than six and a half hours of daylight.',
		'The light was first shown on 7 December 1899. A year later, its three keepers were gone.',
	];
	// [ chart position, mask, the per cent it is inked at ]; the last two also stand on the horizon
	const ISLES = [ [ 'west', 'i1', 8 ], [ 'west', 'i2', 20 ], [ 'west', 'i3', 32 ], [ 'south', 'i4', 45 ], [ 'south', 'i5', 57 ], [ 'east', 'i6', 71 ], [ 'east', 'i7', 88 ], [ 'view', 'h6', 71 ], [ 'view', 'h7', 88 ] ];
	// soundings: [ fathoms, x, y, per cent ]
	const SOUNDINGS = [ [ 27, 3.5, 12, 4 ], [ 25, 26, 7, 11 ], [ 16, 33, 30, 15 ], [ 24, 35.5, 6, 18 ], [ 27, 4, 37, 24 ], [ 12, 42, 38, 28 ], [ 22, 31, 41, 35 ], [ 12, 53, 38, 42 ], [ 25, 20, 41, 51 ], [ 23, 85, 5, 61 ], [ 22, 96, 10, 64 ], [ 19, 93, 20, 67 ], [ 13, 97, 28, 75 ], [ 20, 91, 36, 78 ], [ 17, 68, 65, 81 ], [ 22, 45, 67, 84 ], [ 15, 97, 41, 92 ] ];

	const el = ( cls, parent, tag = 'div' ) => { const e = document.createElement( tag ); e.className = cls; parent?.append( e ); return e; };
	const chart = el( 'chart' ), steps = [];
	el( 'sr', chart, 'h1' ).textContent = 'Seven Hunters';
	const plate = el( 'plate', chart );
	plate.setAttribute( 'aria-hidden', 'true' );
	for ( const c of [ 'view sea', 't t0 title', 't t1 title1', 't t2 title2' ] ) el( 'a ' + c, plate );
	for ( const [ where, mask, at ] of ISLES ) steps.push( [ el( `a isle ${ where } ${ mask }`, plate ), at ] );
	for ( const [ fathoms, x, y, at ] of SOUNDINGS ) {

		const s = el( 'snd', plate, 'span' );
		s.textContent = fathoms; s.style.left = x + 'cqw'; s.style.top = y + 'cqh';
		steps.push( [ s, at ] );

	}

	// the first is always the same; the rest are shuffled
	const facts = el( 'facts', chart );
	facts.setAttribute( 'aria-hidden', 'true' );
	for ( let i = FACTS.length - 1; i > 0; i -- ) { const j = Math.random() * ( i + 1 ) | 0; [ FACTS[ i ], FACTS[ j ] ] = [ FACTS[ j ], FACTS[ i ] ]; }
	[ FIRST, ...FACTS ].forEach( ( text, i ) => {

		const p = el( '', facts, 'p' );
		p.textContent = text.replace( /(\d+) (December)/g, '$1\u00a0$2' );
		p.style.setProperty( '--at', i * EACH + 's' );

	} );
	const count = el( 'count', chart, 'p' );
	count.setAttribute( 'aria-hidden', 'true' );
	const number = el( '', count, 'b' );
	el( '', count, 'i' ).textContent = 'per cent';

	// The light. Angles are clockwise from up: the wide beam lies at 165 degrees, a narrow one at 201.
	const disc = ( cls, stops ) => {

		const c = el( cls, chart, 'canvas' ), n = c.width = c.height = 1024, g = c.getContext( '2d' );
		const sweep = g.createConicGradient( - Math.PI / 2, n / 2, n / 2 );
		for ( const [ deg, colour ] of stops ) sweep.addColorStop( deg / 360, colour );
		g.fillStyle = sweep; g.fillRect( 0, 0, n, n );

	};
	const PAPER = '#d5c9b1', EDGE = [ [ -8, PAPER ], [ -4, '#c0b5a0' ], [ -1, '#958d7c' ], [ .3, '#3b3831' ], [ 3, '#14130f' ], [ 6, '#000' ] ];
	const beam = ( at, w ) => [ ...EDGE.map( ( [ d, c ] ) => [ at - w + d, c ] ), ...EDGE.map( ( [ d, c ] ) => [ at + w - d, c ] ).reverse() ];
	disc( 'beam', [ [ 0, PAPER ], ...beam( 165, 8 ), ...beam( 201, 8 ), [ 360, PAPER ] ] );
	const NIGHT = 'rgb(4 7 12 / .16)', CLEAR = 'rgb(4 7 12 / 0)';
	disc( 'dim', [ [ 0, NIGHT ], [ 149, NIGHT ], [ 161, CLEAR ], [ 169, CLEAR ], [ 181, NIGHT ], [ 185, NIGHT ], [ 197, CLEAR ], [ 205, CLEAR ], [ 217, NIGHT ], [ 360, NIGHT ] ] );
	el( 'tint', chart ); el( 'lamp', chart ); el( 'spark', chart );
	chart.insertAdjacentHTML( 'beforeend', '<svg class="mark" viewBox="-50 -50 100 100" aria-hidden="true"><path fill="#c4261d" d="M0-46 5-14 26-37 13-10 45-14 17 0 45 14 13 10 26 37 5 14 0 46-5 14-26 37-13 10-45 14-17 0-45-14-13-10-26-37-5-14Z"/><circle r="8" fill="#fff1cf"/></svg>' );
	steps.push( [ chart.lastElementChild, 100 ] );
	document.getElementById( 'loader' ).prepend( chart );

	let shown = - 1;
	const set = ( percent ) => {

		percent = Math.floor( percent );
		if ( percent <= shown ) return;
		shown = percent;
		number.textContent = percent;
		for ( const [ e, at ] of steps ) if ( percent >= at ) e.classList.add( 'on' );

	};
	set( 0 );
	return {
		set,
		hold: 1100, // ms: the light is marked before the chart fades
		error( message ) {

			chart.classList.add( 'failed' );
			facts.removeAttribute( 'aria-hidden' );
			facts.replaceChildren();
			el( 'wrong', facts, 'p' ).textContent = message;

		},
	};

} )();
