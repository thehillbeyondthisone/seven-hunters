import { GPU } from '../engine/gpu/GPU.js';

// Lowers the render resolution when the graphics card cannot hold 60 frames a second, and raises it
// again once there is clear room. Every change re-creates the render targets (one frame about 25 ms
// longer on a fast desktop card), so it changes rarely: a machine that keeps up never sees one.
//
// The frame interval alone cannot tell a slow card from a slow CPU, a 30 Hz screen or a throttled
// tab, and with vsync it never shows spare time. So both are used: frames must be late, and the
// measured GPU time must explain it.
export const BUDGET = 1000 / 60; // ms; a fixed target, so a 144 Hz screen does not lose sharpness for it
export const LEVELS = [ 1, 0.85, 0.7, 0.6 ];

const REFRESH = 20; // ms: one refresh of a 60 Hz screen and a little
const AWAY = 1000; // ms: a hidden page draws nothing, so its whole absence is one gap
const WINDOW = 1500, SETTLE = 500; // ms: judged at a time; ignored after a change
const RAISE_AFTER = 10000, RAISE_MAX = 160000, REGRET = 30000; // ms

const median = ( list ) => list.slice().sort( ( a, b ) => a - b )[ list.length >> 1 ];

// GPU time at scale `to`, from the time measured at `from`; share: the part that does not depend on
// the resolution (measured here: 30 to 45% of the time at full resolution)
export function predictGpu( ms, from, to, share ) {

	return ms * ( share + ( 1 - share ) * to * to ) / ( share + ( 1 - share ) * from * from );

}

export class AdaptiveResolution {

	constructor( { ceiling = 1, enabled = true } = {} ) {

		this.enabled = enabled;
		this.ceiling = ceiling;
		this.levels = [ ceiling, ...LEVELS.filter( ( s ) => s < ceiling - 0.01 ) ];
		this.reset();

	}

	get scale() {

		return this.levels[ this.level ];

	}

	// start over at the best resolution
	reset() {

		this.level = 0;
		this.raiseAfter = RAISE_AFTER;
		this.sinceRaise = Infinity;
		this.trial = null; // without GPU times: { level, interval } before the first lowering
		this.gaveUp = false;
		this._restart( 0 );

	}

	_restart( settle ) {

		this.settle = settle;
		this.room = 0;
		this._clear();

	}

	_clear() {

		this.elapsed = 0;
		this.intervals = [];
		this.gpuTimes = [];

	}

	_go( level ) {

		this.level = level;
		this._restart( SETTLE );
		return this.scale;

	}

	// once per frame. interval: ms since the last frame; gpu: a GPU frame time that arrived since the
	// last call, or null; timed: whether this machine can measure GPU time at all; active: false while
	// hidden or in a headset. Returns the new scale when it should change, else null.
	update( { interval, gpu = null, timed = true, active = true } ) {

		if ( ! this.enabled || this.gaveUp ) return null;
		if ( ! active || interval > AWAY ) {

			this._restart( SETTLE );
			return null;

		}

		this.sinceRaise += interval;
		if ( this.settle > 0 ) {

			this.settle -= interval;
			return null;

		}

		this.elapsed += interval;
		this.intervals.push( interval );
		if ( gpu > 0 ) this.gpuTimes.push( gpu );
		if ( this.elapsed < WINDOW || this.intervals.length < 8 ) return null;
		const every = median( this.intervals ), cost = this.gpuTimes.length >= 4 ? median( this.gpuTimes ) : null, span = this.elapsed;
		this._clear();
		return timed ? this._timed( every, cost, span ) : this._untimed( every );

	}

	_timed( every, cost, span ) {

		if ( cost === null ) return null;
		// (a frame waits for the next refresh of the screen after its GPU time, no longer: a tab the browser
		// throttles has long gaps, and its card slows down too)
		if ( every > BUDGET * 1.08 && cost > BUDGET * 0.92 && every < cost + REFRESH ) {

			this.room = 0;
			const last = this.levels.length - 1;
			if ( this.level === last ) return null;
			let next = this.level + 1;
			while ( next < last && predictGpu( cost, this.scale, this.levels[ next ], 0.45 ) > BUDGET * 0.9 ) next ++;
			// a raise that did not last: wait longer before the next one
			if ( this.sinceRaise < REGRET ) this.raiseAfter = Math.min( RAISE_MAX, this.raiseAfter * 2 );
			return this._go( next );

		}

		// (whether frames are late does not matter here: a slow CPU or a 50 Hz screen makes them always late)
		if ( this.level > 0 && predictGpu( cost, this.scale, this.levels[ this.level - 1 ], 0.3 ) < BUDGET * 0.8 ) {

			this.room += span;
			if ( this.room < this.raiseAfter ) return null;
			this.sinceRaise = 0;
			return this._go( this.level - 1 );

		}

		this.room = 0;
		return null;

	}

	// No GPU times: try lower resolutions, and if two steps bring nothing the card is not what is slow.
	// It cannot see spare time either, so it never raises again by itself.
	_untimed( every ) {

		if ( this.trial && every < this.trial.interval * 0.9 ) this.trial = null; // it helped
		if ( every < BUDGET * 1.15 ) return null;
		if ( this.trial && ( this.level - this.trial.level >= 2 || this.level === this.levels.length - 1 ) ) {

			this.gaveUp = true;
			return this._go( this.trial.level );

		}

		if ( this.level === this.levels.length - 1 ) return null;
		this.trial ??= { level: this.level, interval: every };
		return this._go( this.level + 1 );

	}

}

// GPU time of whole frames: a timestamp before the first pass and one after the last. Results arrive a
// few frames late, and frames are skipped while the read-back buffers are busy.
export class FrameTimer {

	constructor() {

		this.enabled = GPU.hasTimestamp;
		this._latest = null;
		this._open = false;
		if ( ! this.enabled ) return;
		const d = GPU.device;
		this.querySet = d.createQuerySet( { label: 'frame timer', type: 'timestamp', count: 2 } );
		this.resolve = d.createBuffer( { label: 'frame timer resolve', size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC } );
		this.ring = [ 0, 1, 2 ].map( () => ( { buffer: d.createBuffer( { label: 'frame timer read', size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } ), busy: false } ) );

	}

	// the newest result since the last call (ms), or null
	take() {

		const ms = this._latest;
		this._latest = null;
		return ms;

	}

	// call before a frame records anything; the end is recorded by its GPU.submit()
	begin() {

		if ( ! this.enabled || this._open ) return;
		const slot = this.ring.find( ( s ) => ! s.busy );
		if ( ! slot ) return;
		slot.busy = this._open = true;
		GPU.getEncoder().beginComputePass( { label: 'frame start', timestampWrites: { querySet: this.querySet, beginningOfPassWriteIndex: 0 } } ).end();
		GPU.onSubmit( ( encoder ) => {

			encoder.beginComputePass( { label: 'frame end', timestampWrites: { querySet: this.querySet, endOfPassWriteIndex: 1 } } ).end();
			encoder.resolveQuerySet( this.querySet, 0, 2, this.resolve, 0 );
			encoder.copyBufferToBuffer( this.resolve, 0, slot.buffer, 0, 16 );

		}, () => {

			this._open = false;
			slot.buffer.mapAsync( GPUMapMode.READ ).then( () => {

				const [ a, b ] = new BigInt64Array( slot.buffer.getMappedRange().slice( 0 ) );
				slot.buffer.unmap();
				slot.busy = false;
				if ( b > a ) this._latest = Number( b - a ) / 1e6;

			} ).catch( () => {

				slot.busy = false;

			} );

		} );

	}

}
