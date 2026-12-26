// Bounded native-render comparison for the unknown scoped screenshot.
// No story/save is started and no gameplay state is changed.
import '../../test/headless.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installBrowser } from './browser.mjs';
import { bgraShot, writePNG, writeSheet } from './png.mjs';

const width = 720, height = 600, out = resolve( 'artifacts/telescope-diagnosis', process.argv[ 2 ] || 'after' );
mkdirSync( out, { recursive: true } );
installBrowser( { search: '?bench&noAudio&setting=flannan&adapt', width, height, root: resolve( 'public' ) } );
await import( '../../src/core/BenchSeed.js' );
const { App } = await import( '../../src/App.js' );
const { GPU } = await import( '../../src/engine/gpu/GPU.js' );
const { Texture } = await import( '../../src/engine/gpu/Texture.js' );
const { readTexture } = await import( '../../src/engine/gpu/Readback.js' );
const { Vector3 } = await import( '../../src/engine/index.js' );
const errors = [], app = new App();
await app.init( ( p, label ) => { if ( label ) console.log( `${ Math.round( p * 100 ) }% ${ label }` ); } );
app.engine.stop(); app.setFreeCam( true ); app.handInView = false;
GPU.device.addEventListener( 'uncapturederror', event => errors.push( event.error.message ) );
GPU.device.pushErrorScope( 'validation' );
app.settings.timeOfDay = 15.12; app.settings.timeSpeed = 0;
app.post.autoExposure.snap.value = 1;
const identify = process.argv.includes( '--identify' );
if ( identify || process.argv.includes( '--inspect' ) ) app.post.taau.jitterScale = 0;
if ( process.argv.includes( '--no-flare' ) ) {
	const update = app.post.flare.update.bind( app.post.flare );
	app.post.flare.update = ( ...args ) => { update( ...args ); app.post.flare.strength.value = 0; };
}
const output = new Texture( { width, height, format: GPU.format, usage: [ 'render', 'copySrc', 'sample' ] } );
app.post.outputTexture = output;
app.arrival.begin( 90 ); app.arrival.departure = 25; app.arrival.pose( 0 );
const boat = app.arrival.group.position.clone().add( new Vector3( 0, .8, 0 ) );
const tower = new Vector3( 2.55, 99.83, 1.75 );
const islet = new Vector3( 164, 44.6, 540 );
const shots = [], views = [];
for ( const [ name, eye, target, fov ] of [
	[ 'islet-normal', tower, islet, 62 ],
	[ 'islet-scope', tower, islet, 3.5 ],
	[ 'boat-scope-from-tower', tower, boat, 3.5 ],
	[ 'boat-scope-from-stage', new Vector3( 128, 5, 51.5 ), boat, 3.5 ],
] ) {
	if ( ( identify || process.argv.includes( '--inspect' ) ) && name !== 'islet-scope' ) continue;
	const direction = target.clone().sub( eye ).normalize();
	app.fly.setPose( eye.clone(), Math.atan2( -direction.x, -direction.z ), Math.asin( direction.y ) );
	app.camera.fov = fov; app.camera.updateProjectionMatrix(); app.cameraCut();
	app.arrival.pose( 0 );
	const modes = identify ? [ 'all', 'terrain-only', ...app.scene.children.map( ( _, i ) => `root-${ i }` ) ]
		: process.argv.includes( '--inspect' ) ? [ 'all', 'terrain-only' ] : [ 'all' ];
	for ( const mode of modes ) {
	const render = app.sceneRenderer.render.bind( app.sceneRenderer );
	const only = mode.startsWith( 'root-' ) ? app.scene.children[ Number( mode.slice( 5 ) ) ] : null;
	const rootName = only === app.ocean ? 'Ocean' : only?.name;
	if ( mode !== 'all' ) app.sceneRenderer.render = () => {
		const visibility = app.scene.children.map( child => [ child, child.visible ] );
		for ( const child of app.scene.children ) if ( child !== app.terrain.mesh && child !== only ) child.visible = false;
		try { return render(); } finally { for ( const [ child, visible ] of visibility ) child.visible = visible; }
	};
	app.cameraCut();
	for ( let frame = 0; frame < ( identify ? 1 : 12 ); frame ++ ) { app.frame( 0 ); await GPU.queue.onSubmittedWorkDone(); }
	const raw = await readTexture( output ), bytes = new Uint8Array( 8 + raw.data.byteLength );
	new Uint32Array( bytes.buffer, 0, 2 ).set( [ width, height ] ); bytes.set( new Uint8Array( raw.data ), 8 );
	const shot = bgraShot( Buffer.from( bytes ) ); shots.push( shot );
	const file = name + ( mode === 'all' ? '' : `-${ mode }` );
	writePNG( resolve( out, `${ file }.png` ), width, height, shot.rgba );
	const depth = await readTexture( app.sceneRenderer.sceneRT.depthTexture );
	const depths = new Float32Array( depth.data ), depthSamples = [ [ 315, 302 ], [ 300, 300 ], [ 350, 300 ] ].map( ( [ x, y ] ) => {
		const z = depths[ Math.floor( y / height * depth.height ) * depth.width + Math.floor( x / width * depth.width ) ];
		return { pixel: [ x, y ], depth: z, world: new Vector3( x / width * 2 - 1, 1 - y / height * 2, z ).unproject( app.camera ).toArray() };
	} );
	views.push( { name, eye: eye.toArray(), target: target.toArray(), fov, terrainNodes: app.terrain.lod.count,
		terrainDistanceScale: app.terrain.lod.distanceScale, boatmanFar: app.arrival.boatman.far, flare: ! process.argv.includes( '--no-flare' ), mode,
		root: rootName, depthSamples } );
	app.sceneRenderer.render = render;
	console.log( 'captured', file, rootName || '', JSON.stringify( depthSamples ) );
	}
}
writeSheet( resolve( out, 'review.png' ), shots, 2 );
await GPU.pipelinesReady(); await GPU.queue.onSubmittedWorkDone();
const validation = await GPU.device.popErrorScope(); assert.equal( validation, null, validation?.message ); assert.deepEqual( errors, [] );
writeFileSync( resolve( out, 'verification.json' ), JSON.stringify( { views, gpuErrors: errors, method: 'Native WebGPU scene, 12 settling frames each. Scoped FOV matches gameplay; circular CSS mask omitted. Candidate comparison only: original camera unknown.' }, null, 2 ) );
console.log( 'PASS scoped candidate comparison; no GPU validation errors.' ); process.exit( 0 );
