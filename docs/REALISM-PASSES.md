# Materials, rain, and light

5 November 2026. Four graphical passes deepen the material realism of the
existing winter island and maintained working station.

## What changed

- **Worn ground:** Flannan paths use compacted peaty fines and embedded mineral
  aggregate. The same filtered masks drive colour, roughness, shallow relief
  and small cavities. Detail fades with pixel footprint. Existing path
  boundaries, terrain geometry and collision remain the source of the route.
- **Station finishes:** Raw floorboards have small flush iron fixings at their
  ends. Planar and radial stone flag joints have shallow bevel normals.
  Lantern glazing has clearer centres, stronger grazing reflections, faint
  waviness and salt concentrated near the pane edges. These are maintained
  finishes, without new large flakes, cracks or damage.
- **Rain response:** Exposed surfaces use the same wind trajectory as the rain
  droplets. Downward and leeward faces stay dry; the existing station shelter
  volumes are retained. Stable world-space variation breaks up wetting.
  Porous surfaces darken more than metal, rough stone retains its grain, and
  upward surfaces receive a limited satin film. The existing slow wetness
  state still controls drying after a shower. Reset is exact identity.
- **Light on fine detail:** Normal variation within a pixel broadens unresolved
  highlights consistently for sun, local lamps and environment reflections.
  Base and clearcoat finishes are filtered once, before alpha-test discard;
  water keeps its existing slope-variance model. Sun and lantern shadow bias
  use the macro surface normal separately from the detail normal. Displaced
  terrain explicitly supplies its reconstructed heightfield normal.

No new geometry, texture maps, sampled texture bindings, draw calls or render
passes are introduced. These are shader changes, so that does not imply zero
GPU cost. No sustained frame-rate or physical-phone performance claim is made.

## Review

With the normal development server running, open
`/artifacts/realism-pass/index.html`. The local gallery has a before/after
divider and nine matched viewpoints: approach, tramway, floorboards, flags,
glazing, apparatus, night room, wet landing and wet gallery. It includes desktop
and 16-texture compatibility captures.

The original source is preserved locally under
`artifacts/realism-pass/baseline-src/src/`; it is intentionally ignored by Git.
All captures use the native game renderer, identical cameras and times,
a deterministic scene seed, stopped simulation and 48 settling frames.
Desktop output is 1280 × 800; the compatibility profile is 844 × 550 on the
desktop adapter, with mobile rendering selected and a 16-texture limit.

```powershell
# Requires the preserved pre-pass source snapshot for the before captures.
node tools/shots/realism-pass.mjs --baseline
node tools/shots/realism-pass.mjs --baseline --mobile

# Current source; does not read or write a saved watch.
npm run shots:realism
node tools/shots/realism-pass.mjs --mobile
```

The glass remains a blended thin-surface approximation. Waviness affects its
reflections; this pass does not add refraction of the scene behind the pane.
Rain shelter uses the existing authored station volumes rather than a general
world-wide roof-occlusion simulation.

## Verification

`npm run test:realism` runs numerical GPU fixtures for finish filtering and
rain response, the station material/map checks, maritime turf checks and the
existing weather render fixture. The new fixtures exercise the actual mesh
material pipeline, not only isolated shader helpers:

- Flat-normal finish identity, bounded roughness broadening, base/clearcoat
  filtering exactly once, alpha-cut surfaces and unchanged water filtering.
- A shadow-edge regression and a material-supplied macro-normal override,
  including the terrain's placeholder upward vertex normal.
- Dry/reset identity, station shelter, underside and lee exposure, reversed
  wind, porous/metal differences, bounded roughness, smooth deterministic
  wetting, and actual terrain macro-normal rain incidence.

The full game suite, production build, shadow filter, lantern light/shadow,
pipeline-sharing and XR adapter checks also pass. The matched desktop and
compatibility renders provide the visual review; device performance remains
outside this verification.
