# The Atlantic Watch: sea and weather pass

Run `npm run dev`, then open <http://127.0.0.1:5189/?weatherPreview>. The preview begins on a raised
step above the west landing. It does not construct the story director or access a saved night.

Choose **Settled**, **Rising sea**, **Atlantic gale**, or **After the squall**. Conditions blend over
several seconds; swell takes longer to ease, and wet surfaces remain after rain stops. The authored
4 minute 20 second cycle rises from settled conditions to a gale, then eases. Location buttons take
you to the west flight, the station yard or the workroom. Click the scene for mouse look; WASD walks,
E opens and shuts doors, Esc releases the mouse, M mutes sound, and H opens settings. Collapse the
weather controls with the minus button without moving the camera.

`?weatherPreview&seaWeather=settled` starts with quieter conditions. `?noCliffSurf` disables the new
cliff layer for comparison. The weather preview is desktop-only; `?vr` retains its existing profile.

## Implementation

- `CliffImpact.js` derives impact sites from the existing terrain, with explicit wall traces for
  the narrow landing geos. Windward shores receive greater energy than the lee side.
- `CliffSurge.js` varies run-up height, spray, spindrift and impact sound with each wave in
  a seven-wave set. Four nearby cliffs use up to 12 spray requests per update. Story mode
  reserves up to two more for the closest landing within 250 m. That plume follows the
  landing's own clock and wave height. Foam lingers near the channel walls as the water drains,
  without changing the depth or current used for player movement.
- `SeaWeatherState.js` authors and blends wind, sea energy, cloud cover, visibility and rain.
  The preview uses a fixed storm-capable FFT spectrum with smooth amplitude changes to avoid
  phase resets. The same wind feeds cloud drift, rain, particles and sound.
- `SeaWeather.js` supplies wind-driven rain, exposed-material wetness, and shelter in the workroom,
  tower and lantern. Rain is omitted underwater and below the local terrain surface.
- `StationWindows.js` places the inside glass at the sash dimensions used by the sunlight
  simulation. A single instanced draw covers all twelve windows. The lantern's existing
  panes use the same film. Rain reaches the windward glass first, then trickles down in
  separate tracks. Beads linger as the weather clears. Cold edges retain mist between showers.
- `WetBoots.js` darkens the boards by the yard door and transfers water from each wet step
  to the floor. Up to ten marks fade in place. `WetSleeves.js` darkens the wool in rain and
  lets drops fall from a visible cuff for the first few seconds back inside. These transient
  effects clear on weather reset and never enter story saves.
- The normal desktop night gains cliff surf at its existing sea state. Its clock, weather visibility,
  dialogue, objectives and saves retain their existing behaviour. Tidewater and VR omit this layer.

These authored effects use an analytic approximation of run-up on the reconstructed coast.
The terrain and walkable collision surfaces remain unchanged.

## Verification

`npm run test:weather` checks preview isolation, weather continuity, swell and drying memory,
shelter, finite input handling, terrain-derived impact placement, windward exposure, bounded
spray emission, bootprint drying and shared sound/impact timing.
`npm run test:weather-render` draws the cliff, rain and wet-material shaders on WebGPU, checks
pixels on wet and clear glass and on marked boards, and tests sleeve wetting and falling drops.
`npm run shots:weather` renders four matched views in gale and settled conditions with strict
WebGPU validation, then writes the review images and result JSON.
`npm test` checks fishing regression, island/station geometry, the landing-to-walkway route,
the complete first night and crossing/save compatibility, guidance and the WebGPU engine smoke test.
`npm run build` validates the production bundle.

The review renders and comparison page are under `artifacts/sea-weather/`. Browser checks exercise
the weather presets, cycle and location controls. Rendering checks do not establish physical speaker
balance or sustained performance on a particular device.
