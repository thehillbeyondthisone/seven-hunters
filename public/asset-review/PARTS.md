# Seven Hunters — replacement study 01

The new featured **sash and parapet-door drift bolts** use a separate,
drawing-led construction and material pipeline. See
[`tools/props/SASH-BOLT-PARTS.md`](../../tools/props/SASH-BOLT-PARTS.md) in the
repository for the parts, source limits, rebuild command and high/low bake
contract. Their 2048 px atlas is a geometric-detail bake, unlike the six
earlier generic studies below. The original drawings establish related
lantern components; they do not identify the door bolts as sash catches.

The three legacy atlas transfers have been corrected: their original source
UVs are preserved, a separate destination is packed, tangent vectors are
exported, and AO has an explicit glTF occlusion binding. This corrects transfer
and delivery, without improving the old procedural swatches themselves.

These are review candidates, separate from the game. The workflow follows the
reference-first, scripted construction and exported-asset verification used by
[AnyMachine Part 2](https://github.com/apekshik/anymachine/blob/main/PIPELINE.md#part-2-complicated-static-objects)
and the neighbouring GoodApollo project. Reference evidence takes precedence over
generated concept sheets. No generated images are used as historical evidence.

## Coordinates and construction

Blender source is in metres, Z up, with all prototypes at the origin. The GLB
and browser data are Y up. All sizes are artistic estimates except the slate
frame, based on the Museums Victoria equivalent. Dimensions are reported in
`assets/quality.json`. The editable library is saved separately under
`artifacts/historical-review/`, preserving the user's open Blender scene/file.

| Candidate | Primary pieces | Evidence | Second-pass detail and remaining differences |
|---|---|---|---|
| Oil can | Pressed/soldered reservoir, rolled base, shoulder seam, filler cap, spout, handle loop | NLB records oil vessels; museum's c1900 oiler is a period form comparison | Added body solder lap, spout attachment collar, individual cap grip flutes. Exact museum silhouette not claimed; dimensions and cap are reconstructed. |
| Tackle box | Individual floor, lid and wall boards, lid straps, handles, hasp, two hinges | NLB contemporary reports document a wooden rope/tackle box | Added hinge leaves, five interleaved knuckles per hinge, pins, fasteners and staple. Dimensions, board layout and metal straps inferred; west box had been washed away. |
| Rope coil | Three laid strands, four-and-a-half coils, binding turns | NLB reports coiled ropes, including coils found near west crane | Visible strand construction. Fibre species and lay not established. Requires low-detail bake/LOD before repeated game placement. |
| Timber stool | Circular seat, four splayed legs, four stretchers | General furnishing reconstruction; not documented Flannan inventory | Visible supports meet. Needs a dated British equivalent, board-oriented UVs and end grain before historical promotion. |
| Brush | Timber head, handle, ninety bristle tufts | NLB reports cleaned apparatus, not this tool | Tufts meet the head. Use and exact form unresolved. Merge/bake tuft detail before game integration. |
| Watch slate | Recessed slab, rounded timber frame, retaining strips, hanging holes, pegs, separate chalk | NLB documents the slate. Museums Victoria HT 49082, c1893–1903, provides period-equivalent frame proportions | Frame follows 180 × 259 × 9 mm equivalent, rounded end rails and holes. Chalk is a proposal. Later repairs and school markings omitted; this is not the original Flannan slate. |

## Reference register

- [Northern Lighthouse Board: Moore's letter and Muirhead's report](https://www.nlb.org.uk/history/flannan-isles/).
  Supports object types and condition, not dimensions or detailed hardware. The
  station was maintained, and had opened only in 1899.
- [Museums Victoria HT 49082](https://collections.museumsvictoria.com.au/items/2201295).
  School slate c1893–1903, period equivalent from Australia. Image by Benjamin
  Healley / Museums Victoria, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Unchanged local reference image, not a texture.
- [Science and Industry Museum, Textiles Gallery guide p.88](https://www.scienceandindustrymuseum.org.uk/sites/default/files/2021-12/SIM_LargePrintBook_TextilesGallery_UpperLevel_Book1-compressed.pdf#page=88).
  Oil can around 1900; equivalent type, not Flannan ownership.
- [Historic Environment Scotland LB48143](https://portal.historicenvironment.scot/designation/LB48143).
  Supports whitewashed rubble, cast-iron stair, timber handrail and boarded deck.
  Does not establish the proposed pine species or finish colours.

## UV and finish status

Meshes are triangulated, degenerate apex faces removed, and smart-projected per
component with island margin. Components intentionally share tile space. The
viewer exposes each component's UV triangles and a checker on the entire model.
These are not unique object bake atlases. All seven seamless 256 px map families
are authored previews: sRGB base colour; linear OpenGL +Y tangent normal; linear
packed G roughness / B metallic, R unused. They are not AO or high-to-low bakes.

The oil can, tackle box and slate also have **real Cycles atlas previews** under
the Finish selector. These join copies of the source components, pack a whole
object UV atlas, and bake 512 px raw base colour, tangent normal, self-occlusion,
roughness and metallic at eight samples. Base colour is emitted before baking
so metallic diffuse attenuation is not recorded into the colour. The packed
atlas map uses R self-AO, G roughness, B metallic. These are self-baked finish
previews, not final high-to-low geometric-detail bakes. `assets/bakes.json`
records the settings. Both variants remain downloadable; source construction
pieces remain editable in the original library.

Before replacement: align timber grain and rope UVs physically, set texel scale,
make asset-specific edge/contact wear, bake high detail into low meshes, create
LODs, then check the existing game lighting, collisions, pickup anchors and
moving pivots. The review does not change those game systems.

## Verification and editable source

`assets/roundtrip.json` records isolated GLB re-import checks for six component
studies and three atlas variants. Each exported asset is checked for exact
triangle and mesh counts, dimensions, UV presence and embedded PBR textures,
then rendered from front, right, rear, left, top and three-quarter views. The
six-view sheets shown in the gallery are rendered from the exported GLBs.

Rebuild with `tools/props/historical-review-mcp.py` through live Blender MCP,
then `historical-review-bake-mcp.py`, then `historical-review-render-mcp.py`.
All use isolated scenes and save library copies rather than overwriting the
user's open file. Editable outputs are
`artifacts/historical-review/historical-review-01.blend` and
`artifacts/historical-review/historical-review-atlas-studies.blend`.
