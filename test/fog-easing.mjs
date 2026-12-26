// The fog must lift and settle gradually in view, but be exact at once after a
// load, a sleep or any other cut. Easing must not restart the clouds each frame.
import assert from 'node:assert/strict';
import { fixture, E, TOWER } from './helpers/morning-fixture.mjs';
import { hazeDensityForVisibility } from '../src/post/AirHaze.js';

const { s, app, place } = await fixture( false, { search: 'chapterPreview=kitchen' } );
const n = s.next, haze = app.haze, clouds = app.clouds;
s.ui.read = async () => {}; s.save = () => {};
haze.shafts = { value: .8 };
const overcast = ( app.atmosphere = { ...app.atmosphere, overcast: { value: 0 }, overcastLight: { value: 1 } } ).overcast, light = app.atmosphere.overcastLight;
const FOG = hazeDensityForVisibility( .065 ), REMOTE = hazeDensityForVisibility( 2.5 ), CLEAR = hazeDensityForVisibility( 60 );
const told = []; s._updateWatcher = ( dt, density ) => told.push( density );
const near = ( a, b ) => Math.abs( a - b ) < 1e-9;
const begin = ( beat, h, state ) => { n.releaseFogLighting(); s.beat = beat; s.h = h; s.paused = false; s.signal = false; s.flags.nextWatch = state; place( -100, 40, 40 ); };
const fogRound = () => begin( 'd2rest', 36, { survey: true, fogThought: true, fogReturned: false } );
const clearing = { survey: true, fogThought: true };
s.watcher.state = 'done'; s.lamp.extinguish(); s.lamp.stop(); s.hand.setRest( new E.Vector3( -4.95, TOWER.floor + .74, 3.12 ), .4 );

fogRound(); n.update( 1 / 60, false );
assert.ok( near( haze.density.value, FOG ) && clouds.coverage.value === .82 && haze.shafts.value === 0 && overcast.value === 1, 'a fresh load starts in full fog under a grey sky' );
assert.ok( ! clouds.weatherContinuous );

// Coming home: gradual, one direction, no visible step, exact at the end.
n.state.fogReturned = true;
let last = haze.density.value, cover = clouds.coverage.value, frames = 0, biggest = 0, rayless = 0, settled = false, grey = overcast.value;
while ( ! settled && frames < 60 * 40 ) {
	n.update( 1 / 60, false ); frames ++;
	const density = haze.density.value, changed = clouds.coverage.value !== cover;
	assert.ok( density <= last + 1e-12 && clouds.coverage.value <= cover + 1e-12, 'fog only thins and cloud only opens' );
	assert.ok( cover - clouds.coverage.value < .01, 'cloud cover moves in small steps' );
	if ( changed ) assert.equal( clouds.weatherContinuous, true, 'every frame that changes the cloud keeps its history' );
	assert.ok( overcast.value <= grey && grey - overcast.value < .01, 'the grey leaves in small steps' ); grey = overcast.value;
	if ( density > FOG / 20 ) assert.equal( grey, 1, 'no blue sky inside thick fog' );
	assert.equal( told.at( -1 ), CLEAR, 'signal rules still use the settled weather' );
	biggest = Math.max( biggest, last / density );
	if ( haze.shafts.value === 0 ) rayless = density;
	last = density; cover = clouds.coverage.value; settled = near( density, CLEAR ) && haze.shafts.value === .8;
}
assert.ok( frames > 60 * 10 && frames < 60 * 30, `lifting takes seconds, not a frame (${ ( frames / 60 ).toFixed( 1 ) } s)` );
assert.ok( biggest < 1.02, `the largest single-frame change is small (${ biggest.toFixed( 4 ) }x)` );
assert.ok( rayless < FOG / 20, 'sun rays return only once the thick fog has gone' );
assert.equal( clouds.coverage.value, .62 ); assert.equal( overcast.value, 0, 'a clear day keeps its own sky' );
n.update( 1 / 60, false );
assert.ok( ! clouds.weatherContinuous, 'the cloud setting is handed back afterwards' );

// Reading, pausing or a photo holds the weather rather than finishing it unseen.
fogRound(); n.update( 1 / 60, false ); n.state.fogReturned = true;
for ( let i = 0; i < 300; i ++ ) n.update( 1 / 60, false );
const held = haze.density.value;
assert.ok( held < FOG && held > CLEAR );
s.paused = true; for ( let i = 0; i < 120; i ++ ) n.update( 1 / 60, false );
s.paused = false; n.update( 1 / 60, true );
assert.equal( haze.density.value, held, 'a pause or an open page holds the fog' );
n.update( 5, false );
assert.ok( haze.density.value > CLEAR * 2, 'one long stalled frame does not pop the fog' );

// Leaving mid-change hands every setting back immediately.
n.releaseFogLighting();
assert.equal( haze.shafts.value, .8 ); assert.ok( ! clouds.weatherContinuous ); assert.equal( overcast.value, 0 );

// Time skips, moved scenes and other weather writers are exact at once.
const midway = () => { fogRound(); n.update( 1 / 60, false ); n.state.fogReturned = true; for ( let i = 0; i < 120; i ++ ) n.update( 1 / 60, false ); assert.ok( haze.density.value > CLEAR * 2 ); };
for ( const [ why, cut ] of [
	[ 'sleep', () => { s.beat = 'd2light'; s.h = 39.12; } ],
	[ 'an earlier hour', () => { s.h = 33; } ],
	[ 'a placed scene', () => n.place( -2.2, TOWER.floor, 4.1, 0 ) ],
	[ 'a restored save', () => n.restore( s.watcher.save() ) ],
	[ 'other weather', () => { haze.density.value = 3; } ],
] ) {
	midway(); cut(); n.update( 1 / 60, false );
	assert.ok( near( haze.density.value, CLEAR ) && clouds.coverage.value === .62 && haze.shafts.value === .8 && overcast.value === 0 && ! clouds.weatherContinuous, `${ why } shows its own weather at once` );
}

// The unlit kitchen on the foggy morning needs more light from the grey sky than noon does.
begin( 'd2kitchen', 33.2, { fogReturned: false } ); n.update( 1 / 60, false );
assert.ok( overcast.value === 1 && light.value > 6 && light.value <= 7, 'the foggy morning is lifted' );
fogRound(); n.update( 1 / 60, false ); assert.equal( light.value, 1, 'noon is as measured' );
begin( 'd2kitchen', 33.2, { fogReturned: false } ); n.update( 1 / 60, false ); n.releaseFogLighting();
assert.ok( overcast.value === 0 && light.value === 1, 'and both are handed back' );

// Banking the stove starts the evening round; its thinner fog drifts in too.
begin( 'd3bank', 66, { ...clearing, fogReturned: true } ); s.hand.carried = true; n.update( 1 / 60, false );
assert.ok( near( haze.density.value, CLEAR ) );
await n.stove(); assert.equal( s.beat, 'd3remote' ); n.update( 1 / 60, false );
assert.ok( haze.density.value < CLEAR * 1.02 && haze.shafts.value === .8, 'the evening fog does not appear in one frame' );
for ( let i = 0; i < 60 * 30; i ++ ) n.update( 1 / 60, false );
assert.ok( near( haze.density.value, REMOTE ) && clouds.coverage.value === .82 );
console.log( `PASS fog easing: ${ ( frames / 60 ).toFixed( 1 ) } s to lift, largest frame step ${ ( ( biggest - 1 ) * 100 ).toFixed( 2 ) }%, exact after cuts, held while paused.` );
process.exit( 0 );
