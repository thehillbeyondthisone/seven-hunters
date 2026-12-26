// Run from the repository root with ffmpeg on PATH. See README.md for sources.
import { readFileSync, writeFileSync } from 'node:fs';
import { SR, decode, writeWav, encode, makeLoop, fade, gain, momentary, peak } from './lib.mjs';

const sources = [], bank = {};
function read( id, start, duration, filters ) {
	const base = 'tools/audio/raw/' + id;
	const { title, user, url, license, preview } = JSON.parse( readFileSync( base + '.json' ) );
	if ( ! license.endsWith( '/publicdomain/zero/1.0/' ) ) throw Error( 'CC0 source required' );
	sources.push( { title, user, url, license, preview, start, duration } );
	const [ samples ] = decode( base + '.ogg', 1, start, duration, filters );
	if ( samples.length < Math.round( duration * SR ) ) throw Error( 'Short source ' + id );
	return samples;
}

function save( name, samples ) {
	const wav = 'tools/audio/raw/' + name + '.wav', file = name + '.ogg';
	writeWav( wav, [ samples ] );
	encode( wav, 'public/audio/' + file, 72, 1 );
	return decode( 'public/audio/' + file )[ 0 ];
}

const tenths = value => Math.round( 10 * value ) / 10;
for ( const [ id, name, start, length, filter ] of [
	[ 866354, 'window_rain', 6, 13, 'highpass=f=130,lowpass=f=8500' ],
	[ 717579, 'stove_coals', 8, 16, 'highpass=f=85,lowpass=f=5400' ],
] ) {
	const data = makeLoop( [ read( id, start, length + .5, filter ) ], SR * length, SR / 2 );
	const levels = momentary( data ).sort( ( a, b ) => a - b );
	gain( data, Math.min( .8 / peak( data ), 10 ** ( ( -23 - levels[ Math.floor( levels.length / 2 ) ] ) / 20 ) ) );
	const actual = momentary( [ save( name, data[ 0 ] ) ] ).sort( ( a, b ) => a - b );
	bank[ name ] = { file: name + '.ogg', loop: true, lufs: tenths( actual[ Math.floor( actual.length / 2 ) ] ) };
}

for ( const [ name, cuts, filter ] of [
	[ 'door_catch', [ [ 104020, .15, .8 ], [ 104018, 0, 1.14 ] ], 'highpass=f=65' ],
	[ 'match_strike', [ [ 237390, 0, .44 ] ], 'highpass=f=180' ],
	[ 'camera_action', [ [ 368177, .41, .44 ], [ 585477, 3.18, .62 ] ], 'highpass=f=135,lowpass=f=7900' ],
	[ 'coat', [ [ 118259, 7.87, .69 ], [ 118259, 9.09, .48 ], [ 118259, 10.23, .5 ],
		[ 118259, 15.63, .54 ], [ 118259, 24, .62 ], [ 118259, 32.09, .48 ] ], 'highpass=f=210,lowpass=f=7800' ],
] ) {
	const slices = [], clips = [];
	let size = 0;
	for ( const [ id, start, duration ] of cuts ) {
		const samples = read( id, start, duration, filter ).slice( 0, Math.round( duration * SR ) );
		fade( [ samples ], name === 'coat' ? 1600 : 96, 2600 );
		gain( [ samples ], .8 / peak( [ samples ] ) );
		clips.push( samples );
		slices.push( [ size / SR, duration ] );
		size += samples.length + .08 * SR;
	}
	const output = new Float32Array( size );
	clips.forEach( ( clip, i ) => output.set( clip, Math.round( slices[ i ][ 0 ] * SR ) ) );
	const actual = save( name, output );
	const lufs = slices.map( ( [ start, duration ] ) => tenths( Math.max( ...momentary( [
		actual.slice( Math.round( start * SR ), Math.round( ( start + duration ) * SR ) ),
	] ) ) ) );
	bank[ name ] = { file: name + '.ogg', slices, lufs };
}
writeFileSync( 'public/audio/station-sources.json', JSON.stringify( sources, null, 2 ) + '\n' );
console.log( JSON.stringify( bank ) );
