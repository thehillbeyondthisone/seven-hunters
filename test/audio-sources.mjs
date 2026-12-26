import assert from 'node:assert/strict';
import { SoundScape } from '../src/audio/SoundScape.js';
import { WinterBirdCalls } from '../src/audio/WinterBirdCalls.js';
import { RevealMusic } from '../src/audio/RevealMusic.js';

const scape = new SoundScape( { flannan: true } );
const gains = [], gain = { value: 1 };
scape._ramp = ( param, value ) => { param.value = value; gains.push( value ); };
scape._beds.set( 'wind', { gain: { gain }, src: { playbackRate: {} }, trim: 1 } );
scape.debugMutedLayers.add( 'wind' );
scape._bed( 'wind', .7, 0 ); assert.equal( gain.value, 0, 'mute fades an already running recorded wind bed' );
scape.debugMutedLayers.clear();
scape._bed( 'wind', .7, 0 ); assert.equal( gain.value, .7, 'restore returns to the authored wind level' );
let fetched = false; scape._want = () => { fetched = true; };
scape.debugMutedLayers.add( 'surf' ); scape._bed( 'surf_far', .5, 0 );
assert.equal( fetched, false, 'an isolated sea bed does not start or fetch a recording' );
assert.equal( scape._shot( 'surf_crash', 'crash', {}, -20 ), null, 'sea isolation also covers cliff impacts' );

const calls = new WinterBirdCalls( { agents: [ { visible: true, P: { pos: [ 0, 2, 0 ] } } ] }, () => .5 );
let count = 0; calls.call = () => count++;
const birdScape = { enabled: true, ctx: { state: 'running' }, env: { lx: 0, lz: 0, day: 1, u: 0, indoor: 0 }, debugMutedLayers: new Set( [ 'birds' ] ) };
calls.remaining = 0; calls.update( .1, birdScape ); assert.equal( count, 0, 'isolated birds cannot schedule calls' );
birdScape.debugMutedLayers.clear(); calls.update( .1, birdScape ); assert.equal( count, 1, 'restored birds retain their normal call scheduler' );

const musicScape = { ctx: { currentTime: 1, state: 'running' }, master: {}, debugMutedLayers: new Set( [ 'music' ] ) };
const music = new RevealMusic( () => musicScape, { file: 'existing.mp3', gain: .6, duration: 20, fadeIn: 0, fadeOut: 0 } );
music.loading = true; music.buffer = { duration: 20 }; music.source = {};
let musicGain; music.gain = { gain: { setTargetAtTime( value ) { musicGain = value; } } };
music.update( 5, false ); assert.equal( musicGain, 0, 'music source isolation shares the existing envelope' );
musicScape.debugMutedLayers.clear(); music.update( 6, false ); assert.equal( musicGain, .6, 'restoring music keeps its timeline and gain' );
assert.equal( new SoundScape().debugMutedLayers.size, 0, 'source isolation never persists to another session' );
console.log( 'PASS audio isolation: existing wind, sea beds/impacts, bird scheduling, music timeline, and session reset.' );
