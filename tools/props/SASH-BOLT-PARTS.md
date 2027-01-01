# Flannan lantern: sash and parapet-door drift-bolt study

The scope ends at this review. No optic sector or game asset replacement is
included. Build follows the [AnyMachine reference-first workflow](https://github.com/apekshik/anymachine/blob/main/PIPELINE.md):
inspect existing original drawings, write the parts, build explicit geometry,
compare, add detail, bake and re-import the delivered asset. Generated reference
views would not add historical evidence, so none are used.

## Evidence and measurement

Controlling references are Flannan lantern Sheets 1 and 4 in
`docs/references/flannan-interior/`. Source reading and normalized pixel traces
are in `sash-bolt-notes.md` there and
`public/asset-review/references/sash-bolt-trace.json`.

The resized reproduction does not support a secure reading of fractional
dimensions. The upper frame is illustrated at 1 m width, keeping the traced
242:678 width/height ratio; the lower triangle keeps 243:236. These are design
studies of visible geometry, not measured as-built replicas. Metal alloy,
coating colour, profile depth, glass thickness, hidden retention, installation
fixings and receiving bolt keepers remain unresolved. The gray coating and
clean metal are neutral inspection proposals, not asserted 1901 finishes.

## Coordinates and parts

Blender uses metres, Z up, front toward -Y. Exported JSON and glTF are Y up.
The groups are arranged separately for review; their spacing does not represent
an installed lantern bay. The drift bolts are labelled **on parapet doors** in
the source. They are not attached to the glass sashes.

| Group | Constructed parts | Evidence / limitation |
|---|---|---|
| Upper sash | Hourglass perimeter with opposed triangular openings, rebated profile, retaining fillet, two-ear head flange and holes, central waist connection | Outer proportions traced; section depth and hidden joints estimated. No unsupported hinges or waist screw pair. |
| Lower sash | Separate upright triangular frame, retaining fillet, apex projection, three-lug foot flange and holes | Same-width source family; the strip's separate orthographic view is seated on the foot, not duplicated as an extra stacked member. |
| Middle astragal | Profiled transverse member at the waist | Profile interpreted from the full-size section; small radii unreadable. |
| Horizontal door bolt | Shaped backing plate, shaft/stop, ring and attachment, three bored guide straps, four visible slotted heads | Guide/head positions use normalized source traces; round nose feature is not counted as an extra screw. |
| Vertical door bolt | Longer plate, shaft/stop, ring below first guide, three guides, five visible heads | Independently traced; not an identical rotated horizontal bolt. Obscured sixth head is omitted. |
| Glazing | Three thin triangular volumes seated beneath the rebates | 4 mm thickness and retention overlap are inspection estimates. Browser glass uses a simplified transparent reflection approximation; GLB carries transmission and IOR. |

Only shaft and operating ring move. The 25 mm travel demonstration is schematic;
the drawing establishes sliding movement but no readable travel dimension.
The Blender source and GLB include a closed/open/closed inspection animation.

## UV, bake and delivery contract

- Sweep UVs follow profile perimeter and path arclength in metres; rods and rings
  use cylindrical/arclength coordinates, with planar end caps.
- `SourceUV` is preserved and asserted unchanged. A separate `BakeUV` is packed
  across all opaque components at common physical density, with an 8 px margin.
- Runtime silhouettes and holes are real geometry. Separate high masters add
  finer edge rounding, round-section resolution and recessed slotted drives.
  Selected high/active low pairs isolate normal projection: 2.5 mm cage, 6 mm
  maximum ray distance. Source materials have no noise-to-bump/normal links.
- Color is baked as unlit emission, avoiding metal diffuse attenuation. Low
  contrast roughness variation affects reflections only. AO is baked separately
  in the assembled pose and packed R=AO, G=roughness, B=metallic.
- A 2048 px atlas at 32 Cycles samples is the default review bake. Glass uses
  small constant inspection swatches. These are separate from the legacy tiles.
- GLB export copies use `BakeUV` as `TEXCOORD_0`, with MikkTSpace tangent xyzw and
  explicit glTF occlusion binding. Source meshes retain both UV sets. The custom
  review consumes the exported tangent basis and applies AO to indirect light.
- The GLB is re-imported into an empty verification scene; mesh/triangle counts,
  dimensions and UV presence are checked. Six-view renders and bolt close-ups
  depict the delivered GLB material, not the unexported authoring graph.

## Rebuild

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' --background --factory-startup --python-exit-code 1 --python tools/props/build-sash-bolt.py -- --size 2048 --spp 32 --review
```

Use `--nobake` for the geometry/UV pass. The same script can run through live
Blender MCP; it creates an isolated scene and restores the active scene. Output:

- `public/asset-review/assets/sash-bolt.glb` and `sash-bolt.json`
- `public/asset-review/assets/sash-atlas-{basecolor,normal,metalrough}.png`
- `public/asset-review/assets/sash-bolt-views.png` and bolt close-ups
- `artifacts/historical-review/sash-bolt/sash-bolt-master.blend`

The review is deliberately separate from the game's renderer and saved watch.
In-game optical response, placement, collisions and production LODs are not
claimed by this approval-stage study.
