// What the log book's settings and controls pages hold.

// the settings (Choices.js), a page at a time: playing, seeing and hearing, and what it costs the machine
export const CHAPTERS = [
	[ 'guidance', 'bob', 'look', 'fov' ],
	[ 'sound', 'volume', 'exposure', 'blur' ],
	[ 'auto', 'scale', 'aa', 'shadows' ],
];

export const KEYS = [
	[ [ 'W A S D', 'Move' ], [ 'Mouse', 'Look around' ], [ 'Shift', 'Hurry' ], [ 'Space', 'Jump' ], [ 'E', 'Use and read' ], [ 'Enter', 'Reach the landing' ], [ 'H', 'Settings' ], [ 'F1', 'These pages' ], [ 'Esc', 'Pause' ] ],
	[ [ 'B', 'Papers in your coat' ], [ 'L', 'Storm lantern' ], [ 'Right_mouse', 'Telescope, held' ], [ 'C', 'Brownie camera' ], [ 'Space', 'Finish the signal' ], [ 'F', 'Free camera' ], [ 'P', 'Photo mode' ], [ 'M', 'Sound off' ] ],
];

const NIGHT = 'Light the lamp at sunset, keep the machine wound, answer Gallan Head when the air is clear, and write up the journal in the morning.';
export const KEY_NOTES = [ 'Click the view to capture the mouse. Hold E to light the lamp or wind the machine.', NIGHT ];
export const THUMB_NOTES = [ 'Your thumbs control the watch. Turn the phone sideways for the clearest view.', NIGHT ];

export const THUMBS = [
	[ [ 'Move', 'Drag on the left to walk and on the right to look. Use both thumbs together.' ], [ 'Use things', 'Look at an object to see what it does. Hold the button to light or wind.' ] ],
	[ [ 'Leave the boat', 'Tap Go to landing, then Step ashore. Or wait for the boat to arrive.' ], [ 'Tools', 'Papers, lantern, telescope, Brownie, Hurry and Jump. Tap Telescope or Brownie again to put it away.' ] ],
];
