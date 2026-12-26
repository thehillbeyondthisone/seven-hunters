import assert from 'node:assert/strict';
import { BufferAttribute, Frustum, Matrix4, PerspectiveCamera, Quaternion, Sphere, Vector3 } from '../src/engine/index.js';
import { projectionDistanceScale } from '../src/core/ProjectionLOD.js';
import { Rocks } from '../src/world/Rocks.js';

const camera = new PerspectiveCamera( 70, 1.2, .1, 6000 );
camera.lookAt( new Vector3( 0, 0, -200 ) );
const mesh = () => ( { count: 0, matrices: [], geometry: { attributes: { iLod: new BufferAttribute( new Float32Array( 6 ), 2 ) } },
	instanceMatrix: new BufferAttribute( new Float32Array( 48 ), 16 ), setMatrixAt( index, matrix ) { this.matrices[ index ] = matrix; } } );
const near = mesh(), far = mesh();
const members = [ [ 0, 0, -200 ], [ 100, 0, -200 ], [ 0, 0, -1000 ] ].map( ( [ x, y, z ] ) => ( { x, y, z, radius: 1, size: 1, matrix: new Matrix4().makeTranslation( x, y, z ) } ) );
const rocks = Object.assign( Object.create( Rocks.prototype ), { _lastCam: new Vector3( 1e9, 0, 0 ), _lastQuat: new Quaternion(),
	_m4: new Matrix4(), _frustum: new Frustum(), _sphere: new Sphere(), buckets: [ { near, far, members } ] } );
rocks.update( camera );
assert.equal( near.count, 0 ); assert.equal( far.count, 2, 'ordinary view retains far geometry and world-distance fade' );
const position = camera.position.clone(), rotation = camera.quaternion.clone();
camera.fov = 3.5; camera.updateProjectionMatrix(); rocks.update( camera );
assert( camera.position.equals( position ) && camera.quaternion.equals( rotation ), 'zoom alone exercises the culling cache' );
assert.equal( near.count, 2, 'telescope uses near meshes for its on-axis rocks, including a distant magnified rock' );
assert.equal( far.count, 0, 'off-axis rocks are culled after a projection-only change' );
assert( ! near.matrices.slice( 0, near.count ).includes( members[ 1 ].matrix ) );
camera.fov = 70; camera.updateProjectionMatrix(); rocks.update( camera );
assert.equal( near.count, 0 ); assert.equal( far.count, 2, 'lowering the telescope restores ordinary LOD and the wider view' );
camera.fov = 60; camera.zoom = 2; camera.updateProjectionMatrix();
assert( projectionDistanceScale( camera ) < .51, 'effective FOV includes camera zoom' );
camera.fov = .01; camera.updateProjectionMatrix();
assert.equal( projectionDistanceScale( camera ), .05, 'extreme debug zoom cannot request unbounded detail' );
console.log( 'PASS telescope rock refinement, projection-only culling refresh, zoom restoration and bounded effective-FOV detail.' );
