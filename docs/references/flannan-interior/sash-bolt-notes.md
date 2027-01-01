# Original lantern sash and parapet-door bolts: source reading

Prepared 6 December 2026. Source expert review only; no Blender or runtime edits.

## Source and authority

The inspected scans are [Sheet 1](station-original-sheet-01.jpg) and
[Sheet 4](station-original-sheet-04.jpg), each explicitly titled **Flannan Isles
Lighthouse**; Sheet 1 is additionally headed **Lantern**. Both carry **Northern
Lights** and an engineer's signature/date area. The mirror describes them as
1895 drawings. We have not verified that date, the accession, or an as-built
revision against an archive master. The source pixels remain unchanged.

- Download source: [9001.lt compilation](https://9001.lt/1900/),
  [Sheet 1 image](https://9001.lt/1900/img/1895_01.jpg),
  [Sheet 4 image](https://9001.lt/1900/img/1895_04.jpg).
- [NLB archive guide](https://www.nlb.org.uk/history/archives/) confirms HES
  holds its Stevenson design plans.
- [HES/Trove station catalogue pointer](https://www.trove.scot/place/171215).
  The archive returned HTTP 403 during this research. Existing local catalogue
  leads DC 8667–8673 must not be presented as a newly verified match.
- These are scans of engineering evidence, not generated concept sheets.
  Their archive image rights have not been established. They are study
  references and are not used as game textures.

## Critical separation of assemblies

The bolt captions say **HORIZONTAL DRIFT BOLT ON PARAPET DOORS** and
**VERTICAL DRIFT BOLT ON PARAPET DOORS**, with **Half Full Size** beneath them.
They do not say sash catches. The drawing does not establish mounting those
bolts onto the triangular glazing frames. Present the sash and the bolts as
separate related lantern subassemblies, not one invented sash-lock mechanism.

The upper sash drawing is an **hourglass-shaped frame with two opposed
triangular openings**. Its narrow central neck is continuous in the front
view; the side elevation runs the full height. It is not a rectangular sash,
and it is not one diamond-shaped glazed opening. The lower sash is a separate
upright triangle. The glazing cadence in Sheet 1 corroborates that family of
diagonal framing, but does not by itself establish an opening hinge.

## Visible part breakdown

| Group | Source-visible pieces and relationships | Unresolved details |
|---|---|---|
| Upper sash frame | Two sloping sides around the upper inverted triangular opening; two sloping sides around the lower upright opening; narrow shared waist; top and bottom transverse rails; inset retaining/rebate lines; top fixing flange with two raised rounded ears and circular holes; central waist connection; full-height side elevation with projections at the head, waist and foot. | Which joints are cast integrally versus separately fastened; all rear fastening; glass thickness and exact retention; pivot/hinge and opening travel. |
| Lower sash frame | Upright triangular perimeter; top apex projection; bottom transverse foot; inset retaining lines; separate bottom strip view with three rounded lugs and circular holes; side/section view labelled on line A B. | Manufacturing split, exact fasteners, depth of glass seating and hidden attachment to the sole plate. |
| Middle astragal | Front/inside elevation and plan with shaped ends and central join; full-size section showing profiled metal holding adjacent glazing at different angles; central fastener/cap feature in section. | Exact profile radii and small dimensions; alloy; whether the illustrated angle is a projection of the complete lantern joint or a local section convention. |
| Horizontal parapet-door drift bolt | Backing plate with a shaped/rounded nose; straight sliding shaft; three guide straps around the shaft; circular operating ring; terminal boss/stop detail; slotted mounting heads; plan plus front elevation. Dashed extension indicates another shaft position. | Shaft diameter, stroke, plate thickness, material, keeper on the receiving leaf and hidden screw geometry. Visible screw placement should be traced; do not infer an unseen symmetric screw solely for aesthetics. |
| Vertical parapet-door drift bolt | Longer backing plate, straight shaft, three guides, circular operating ring near the upper portion, top terminal feature and slotted mounting heads; front and side elevations; dashed shaft continuation. | Same dimensional/material uncertainties. No separate spring or key lock is evidenced. |

Other Sheet 4 groups are **not sash hardware**: the left sole-plate/cornice/gutter
sections; handrail brackets and ladder/astragal connections at lower right; and
the **BATS FOR LIGHTNING ROD** at the bottom. They should not be silently
incorporated into a sash latch.

## Dimensions and materials

Confidently readable labels include the object captions, front/plan/side
elevations, **Full Size Section of Astragal**, and the **Half Full Size** detail
scale statements. Feet-and-inch dimension strings are visible on the sash
drawings, but their fractional numerals are not reliable at this scan's
resolution. In particular, the two horizontal dimension strings at the upper
fixing flange must not be transcribed into exact millimetres from guesswork.

The scan has been resized. A statement such as Half Full Size describes the
original paper drawing, not the physical size of pixels on a display. It does
not establish a metric size without a readable datum, ruler or known original
paper scale. Use source-traced normalized proportions and an explicitly
estimated physical width until an archive-quality sheet is available.

Approximate source-image landmarks are provided in
`public/asset-review/references/sash-bolt-trace.json`. The upper front outline
is approximately 242 pixels wide by 678 pixels high; the separate lower
triangle is approximately 243 pixels wide by 236 pixels high. This lower
triangle's side elevation at approximately x489 must not be included in its
front width. The upper rail ends lie around (519,232) and (761,232), its waist
around (638,572), and its lower rail around y910. These are visual trace
landmarks with several pixels of uncertainty, not exact engineering data.

No alloy, paint colour, patina, gasket material, glass thickness, bolt stroke,
lubricant or precise roughness value is securely legible in the relevant crop.
Cross-hatching distinguishes cut solid sections; it is not proof of brass or
cast iron. A neutral metal finish is an inspection choice, not a documented
1901 colour. Any 25 mm travel demo must be labelled unverified schematic
travel, and should move only the parapet-door bolt shaft/operating ring.

HES's cast-iron staircase and deck description does not establish the alloy
of the lantern glazing bars or drift bolts. A plate shown above a front view
or a foot strip shown below it is another orthographic view of that feature;
it must not become a second coincident or floating piece in the model.

## Inspection derivatives

The original Sheet 4 is 1491 × 1080 pixels. The following crops are direct
pixel copies, enlarged 3× with nearest-neighbour sampling for inspection;
there is no generative enhancement or alteration of the original files.

| Crop | Original pixel rectangle (x, y, width, height) |
|---|---|
| upper-sash.png | 505, 150, 355, 810 |
| lower-sash.png | 195, 640, 325, 385 |
| bolts.png | 880, 135, 560, 420 |
| astragal.png | 275, 405, 255, 265 |

Public review copies are under `public/asset-review/references/`: whole sheets
`sash-bolt-sheet-01.jpg`, `sash-bolt-sheet-04.jpg`, plus the four crop filenames
above. The source image/attribution contract is `sash-bolt-source.json` there.

## First builder comparison: corrections before baking

Read-only audit of `tools/props/build-sash-bolt.py`, 6 December 2026. These are
assembly/source issues identified in the first geometry pass, not claims about
the final corrected export.

1. **Pane-to-rebate contact.** The builder mixes the traced pane contours with
   an independently estimated narrow rail section. At the corrected upper
   height 678/242 m for a 1 m width, the pane top is about 37 mm below its top
   rail centreline while the rail's inward half-width is only 14 mm. That
   leaves roughly 23 mm of open air rather than seated glazing. The lower
   edge likewise needs contact checking. Match the source's inset/retaining
   lines with a consistent section, or adjust the illustrative glass to seat
   within the actual rebate; avoid unrelated contours that leave gaps.
2. **Guide/head attachment.** In the first bolt code, backing plate Y=.010 m
   with .004 m thickness puts its front face at Y=.008 m. Guide feet ending
   at Y=.006 m and head backs at Y=.006 m therefore float 2 mm in front of it.
   Contact should be corrected while preserving a clear shaft bore.
3. **Mounting-head trace.** Tighter original-pixel crops establish FOUR
   visible slotted heads on the horizontal bolt: near pair close to the
   operating ring and far pair close to the plate end. The near lower head
   is partly occluded by the operating ring; it was undercounted in the
   first broad-crop reading. The circular nose terminal is separate and is
   not counted as a screw. The vertical drawing shows FIVE visible slotted
   heads: upper-right, a middle pair, and a lower pair. Its upper-left
   region is covered by the ring; do not invent a sixth head by symmetry.
   The vertical bolt requires its own trace rather than reusing horizontal
   locations. See normalized coordinates below.
4. **Waist connection.** A central junction is visible; two vertically spaced
   slotted screws on a rectangular cover plate are not established by this
   reproduction. Remove them from the source-verified claim, or clearly mark
   the plate/fasteners as an illustrative construction interpretation.
5. **Fixing flange attachment.** The first head/foot strip placement puts its
   front at Y=.0245 m while the frame section reaches Y=.022 m at the rear.
   Without a visible connector, this creates another 2.5 mm separation.
   Seat the flange on the frame or identify the connecting construction;
   do not leave an unlabelled floating plate in the assembled pose.

The source does support three open shaft guides, a round sliding shaft,
operating ring and separate backing plate in each drift bolt. A U-shaped
guide with an open bore is a better source reading than three solid blocks
intersecting the shaft. Its exact wall thickness and method of joining the
plate remain estimated. The clean metal/coating materials are correctly
labelled inspection proposals rather than recovered historic finishes.

### Normalized bolt landmarks

These visual readings have about +/-0.02 normalized longitudinal uncertainty.
They are not measured hardware dimensions. Longitudinal `u` runs from the
backing plate's rounded nose toward its square end. For the builder's plate
range `[-.029, L-.025]`, convert with `x = -.029 + u * (L+.004)`.
Transverse positions below assume its illustrative 50 mm plate width.

| Bolt | Visible heads (u, transverse local z in metres) |
|---|---|
| Horizontal | (.342,+.0165), (.342,-.0175), (.846,+.0165), (.846,-.0145) |
| Vertical | (.237,+.016), (.634,-.0155), (.634,+.0155), (.878,-.0155), (.878,+.0155) |

The vertical operating ring centre is around u=.28, below the first guide,
not above it. Optional guide-centre readings are horizontal u=.245/.596/.94
and vertical u=.177/.578/.958. These differ slightly between the two
hardware drawings; the vertical bolt is not simply a rotated duplicate.
Tight inspection crops are retained in
`artifacts/sash-source/horizontal-heads.png` (source rectangle 900,190,230,90,
5x nearest neighbour) and `vertical-heads.png` (1330,160,110,375,4x).
