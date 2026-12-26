import assert from 'node:assert/strict';
import { NightVision } from '../src/player/NightVision.js';

const dark = { night: 1, outside: true };
const deck = new NightVision();
const lens = { origin: { x: 0, y: 101, z: 0 }, glow: 1, flashToward: () => 1 };
const eye = { position: { x: 0, y: 101, z: 2 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };
assert.equal( deck.lensGlare( eye, lens ), 1 );
eye.position.z = -2;
assert.equal( deck.lensGlare( eye, lens ), 0, 'looking away' );
eye.position.y = 97;
assert.equal( deck.lensGlare( eye, lens ), 0, 'stair is shielded' );
deck.update( 1, { night: 1, glare: 1 } );
assert.ok( deck.exposure > .78 && deck.exposure < .82, 'limited glare' );
const held = deck.dazzle;
deck.update( 3, { night: 1, paused: true } );
assert.equal( deck.dazzle, held );
deck.update( 6, { night: 1 } );
assert.ok( deck.exposure > .99, 'sensitivity returns' );
const simulate = ( eyes, seconds, state, fps = 60 ) => {
	for ( let i = 0; i < seconds * fps; i ++ ) eyes.update( 1 / fps, state );
};
for ( const fps of [ 30, 60, 120 ] ) {
	const eyes = new NightVision();
	simulate( eyes, 3, { ...dark, lit: true, glow: 1 }, fps );
	assert.equal( eyes.exposure, 1 );
	simulate( eyes, 1, dark, fps );
	assert( eyes.strength > .4 && eyes.strength < .5, 'detail emerges gradually, without a brightness jump' );
	simulate( eyes, 4, dark, fps );
	assert( eyes.strength > .94 && eyes.exposure < 2.5, 'eyes settle over about five seconds' );
	const held = eyes.strength;
	simulate( eyes, 5, { ...dark, paused: true }, fps );
	assert.equal( eyes.strength, held, 'pauses do not silently finish adaptation' );
	simulate( eyes, 1, { ...dark, lit: true }, fps );
	assert( eyes.strength < .06, 'relighting promptly removes sensitivity' );
	simulate( eyes, 5, dark, fps );
	eyes.update( 0, { ...dark, outside: false } ); assert.equal( eyes.exposure, 1, 'interiors keep their authored lighting' );
	eyes.update( 0, { ...dark, underwater: true } ); assert.equal( eyes.exposure, 1, 'no underwater brightening' );
	eyes.update( 0, { ...dark, night: 0 } ); assert.equal( eyes.exposure, 1, 'no daytime lift' );
}
console.log( 'PASS 30/60/120fps night adaptation, gradual five-second gain, relighting, pause, interior/day/water exclusion.' );
