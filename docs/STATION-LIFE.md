# A watch on Eilean Mòr

## Playing the changes

Open the local game with `npm run dev`. During a watch, press **B** or use
**Papers**. The coat packet includes a pocket watch, duty notes, current log
entries and the 1898 chart. Select the chart repeatedly to inspect its four
quarters and return to the whole sheet. The notes use the same clock and
journal as the watch. Opening them pauses play and never signs the journal.

Try the following route.

1. Stand in the keepers' room and open the yard door. Listen at the threshold
   and watch the lamplight react to the draught. Visit the two west bedrooms
   when the story opens them. The personal arrangements are fictional.
2. Take the lantern upstairs. Look at the revolving optic, then out from the
   gallery. Watch the light cross the glass and brass. Pause near the outer
   rail and look down. Look directly at the lamp and turn away to feel the
   brief change in night sensitivity.
3. Answer the light across the sea. The receiver still decodes the actual
   transmission, with a compact ruled pad for replies. Incidental noises
   recede while signalling. No new Morse test is required.
4. In wet weather compare opposite windows, then walk back inside from the
   yard and check the boards and cuffs. Listen for drops against the nearest
   exposed glass. On the later watches compare the kitchen range before and
   after lighting it. The cold stove in the keepers' room stays cold.
5. At the west landing, watch the spray and draining foam through several
   waves. Use the normal brace action beside the intact sloping handrail.

For an isolated weather study, open `/?weatherPreview&seaWeather=gale`
on the local server. [Keeper gestures](KEEPER-PRESENCE.md) covers equipment,
contact conditions and the camera motion setting.

## Scope and checks

- The lens supplies the same four axes and burner state to haze, rain,
  surface lighting and the ocean. The near shore sits below the beam. Water
  catches the light farther out. The diamond lattice casts an approximate
  projected pattern. Room bounce and furniture shading are also approximations.
- Wet glass and sleeve effects run on the normal station renderer. The XR
  preview retains its simplified weather, water and hand presentation.
- The [audio credits](../public/audio/CREDITS.md) and
  [recording manifest](../public/audio/station-sources.json) identify the new
  recordings. The reserved writing, morning and story cues remain empty.
  The [review boundaries](REVIEW-IMPLEMENTATION.md) are unchanged.
- Run `npm run test:station-life`, `npm run test:review`, and `npm test`.
  Use `node test/signal-dialogue-browser.mjs --fixtures-only` for the pocket
  watch, chart, replies and staircase layouts. Run
  `node tools/shots/station-life.mjs` for eight native scene captures under
  `artifacts/station-life`. The stills use fixed cameras and weather for
  comparison. They are not measurements of sustained performance.
