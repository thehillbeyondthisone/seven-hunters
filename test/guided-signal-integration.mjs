// First contact no longer requires the retired Morse lesson.
import assert from 'node:assert/strict';
import { fixture, TOWER } from './helpers/morning-fixture.mjs';
import { Watcher } from '../src/story/Watcher.js';
import { WATCHER } from '../src/story/Script.js';

const { s, app, step, place } = await fixture( false, { search: 'keeperPreview', morningStudy: false } );
s.setBeat( 'gallan' ); s.h = 17; s.paused = false;
s.watcher = new Watcher(); s.watcher.appear(); s.watcher.call();
let sent = 0;
s.watcher.onSent = ( text, minutes ) => { sent ++; s.h += minutes / 60; };
place( TOWER.signalStand.x, TOWER.deck, TOWER.signalStand.z );
let choose, offered;
s.ui.choose = options => { offered = options; return new Promise( resolve => { choose = resolve; } ); };
s._enterSignal();
assert.equal( s.watcher.state, 'sending', 'taking up the lamp starts the conversation immediately' );
assert.equal( s.guidedSignal, undefined, 'the story no longer installs a code lesson' );
step( 4.5 );
assert.equal( s.watcher.state, 'waiting', 'the incoming message completes at reading pace' );
assert.ok( offered.options.every( o => ! o.sub ), 'reply choices omit transmission homework' );
assert.equal( offered.cls, 'is-signal-reply' );
assert.ok( app.camera.fov > 15 && app.camera.fov < 17, 'conversation keeps a broad view of the sea' );
choose( 1 ); await Promise.resolve(); await Promise.resolve();
assert.equal( s.watcher.state, 'replying' );
assert.equal( s.watcher.manualReply, false, 'the selected first reply sends automatically' );
step( .5 );
const partial = s.watcher.save().progress.t;
const snapshot = JSON.parse( JSON.stringify( s._snapshot() ) );
s._leaveSignal();
assert.equal( app.player.busy, false ); assert.equal( app.input.enabled, true );
s._restore( snapshot ); s.paused = false; s._enterSignal();
assert.equal( s.watcher.save().progress.t, partial, 'returning preserves the chosen transmission' );
app.mobile = { paused: true }; s.update( .3 ); app.mobile.paused = false;
assert.equal( s.watcher.save().progress.t, partial, 'touch pause freezes transmission' );
s._key( { code: 'Space', repeat: false, preventDefault() {} } ); step( 1 / 60 );
assert.equal( sent, 1, 'one reply charges its watch minutes once' );
assert.equal( s.watcher.node, WATCHER.nodes.alone );
assert.notEqual( s.watcher.text, WATCHER.nodes.alone.her, 'finishing a reply does not finish the next message' );
assert.equal( s.watcher.log.filter( row => row.from === 'you' ).length, 1 ); s._leaveSignal();

// A save halfway through the former manual lesson keeps its choice and branch.
const legacy = new Watcher(); legacy.appear(); legacy.answer();
legacy.update( 0, { watched: true, hurry: true } ); legacy.reply( 1, { manual: true } ); legacy.manualMark( '-' );
s.watcher = legacy;
s._restore( JSON.parse( JSON.stringify( s._snapshot() ) ) ); s.paused = false;
assert.equal( s.watcher.manualReply, true ); s._enterSignal();
assert.equal( s.watcher.manualReply, false, 'old manual saves migrate to automatic sending' );
s.watcher.onSent = () => sent ++;
s.mobileCommand( 'read' ); step( 1 / 60 );
assert.equal( s.watcher.node, WATCHER.nodes.alone );
assert.equal( s.watcher.log.filter( row => row.from === 'you' ).length, 1 );
assert.equal( sent, 2 ); s._leaveSignal();

// Practice could also save a selected reply before starting its transmission.
s.watcher = new Watcher(); s.watcher.appear(); s.watcher.answer();
s.watcher.update( 0, { watched: true, hurry: true } ); s.flags.signalLesson = { pendingChoice: 1 };
s._enterSignal(); assert.equal( s.watcher.state, 'replying' );
assert.equal( s.flags.signalLesson.pendingChoice, undefined );
s._leaveSignal(); s._enterSignal();
assert.equal( s.watcher.log.filter( row => row.from === 'you' ).length, 1, 'returning cannot resend a migrated choice' ); s._leaveSignal();

// Ordinary incoming progress and offered branches still survive save/reload.
s.watcher = new Watcher(); s.watcher.appear(); s.watcher.answer();
s.watcher.update( 0, { watched: true, hurry: true } ); s.watcher.reply( 0 );
s.watcher.update( 0, { watched: true, hurry: true } ); s.watcher.update( .35, { watched: true } );
const partialWho = s.watcher.save(), rawWho = s.watcher.rawMorse;
s._restore( JSON.parse( JSON.stringify( s._snapshot() ) ) ); s.paused = false; s._enterSignal();
assert.equal( s.watcher.node, WATCHER.nodes.who );
assert.equal( s.watcher.save().progress.read, partialWho.progress.read ); assert.equal( s.watcher.rawMorse, rawWho );
s.watcher.update( 0, { watched: true, hurry: true } ); s.watcher.reply( 0 );
s.watcher.update( 0, { watched: true, hurry: true } ); s.watcher.update( 0, { watched: true, hurry: true } );
const decemberOption = s.watcher.options.findIndex( option => option.next === 'december' );
s._restore( JSON.parse( JSON.stringify( s._snapshot() ) ) ); s.paused = false; s._enterSignal();
assert.equal( s.watcher.node, WATCHER.nodes.ceit ); assert.equal( s.watcher.state, 'waiting' );
assert.equal( s.watcher.options[ decemberOption ].next, 'december' ); s._leaveSignal();

// Words follow the authored meaning even when the wire uses a station number.
const coded = new Watcher( { start: 'light', nodes: { light: { her: 'LIGHT SEEN. K', wire: '1 K', end: true } } } );
coded.appear(); coded.answer(); coded.update( 1.8, { watched: true, conversation: true } );
assert.equal( coded.text, 'LIGHT SEEN.' );

// Leaving a broad signal view widens immediately, without a scope-mask flash.
s.signal = true; app.camera.fov = 16; s.tel = 1; s._scopeMask = 0; s._leaveSignal();
let mask;
s.ui.telescope = k => { mask = k; };
for ( let i = 0; i < 20; i ++ ) {
	const before = app.camera.fov; s._updateOptics( 1 / 60 );
	assert.ok( app.camera.fov >= before, 'exit widens monotonically' ); assert.equal( mask, 0 );
}

// A translated turn keeps its meaning visible in the reply panel.
const translated = new Watcher( { start: 'thanks', nodes: { thanks: { her: 'TAPADH LEAT. K', translation: 'Thank you.', language: 'Gaelic', options: [ { text: 'GOOD NIGHT', next: 'end' } ] } } } );
translated.appear(); translated.answer(); translated.update( 0, { watched: true, hurry: true } );
s.watcher = translated; s._enterSignal(); s._choose();
assert.equal( offered.translation, 'Thank you.' );
assert.equal( offered.language, 'Gaelic' );
choose( null ); await Promise.resolve(); await Promise.resolve();

// Reading a final line must survive time spent in pause, settings or a reader.
s.watcher = coded; coded.update( 0, { watched: true, hurry: true } );
s._enterSignal(); s._leaveIn = 4;
s.paused = true; step( 5 );
assert.equal( s.signal, true ); assert.equal( s._leaveIn, 4 );
s.paused = false; app.mobile = { paused: true }; step( 5 );
assert.equal( s.signal, true ); assert.equal( s._leaveIn, 4 );
app.mobile.paused = false; s._leaveSignal();
console.log( 'Signal story: direct contact, automatic replies, broad view, pause, current-message skip, save/reload and legacy lesson migration passed.' );
process.exit( 0 );
