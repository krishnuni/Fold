# Fitting a removable cradle

Two parts can have the same silhouette and require different supports. A flat block and a block with a recessed underside are the first regression case in [cradle.test.ts](../tests/cradle.test.ts). Changing the recess changes the cut edges, even though the perimeter and overall dimensions match.

![Four slotted ribs form a fitted cradle under a tilted ellipsoid](Fold-cradle.gif)

Open [the animated guide](https://krishnuni.github.io/Fold/Fold-cradle-guide.html), jump to **Fit cradle**, or use **Back to design → Profiles**. The [printable version](../examples/Fold-cradle.pdf) uses one sheet of 0.5 mm board. The colour identifies the loose pieces in the viewer. They use the same stock as the rails.

## Geometry and search

The worker orients the triangles in millimetres before either solver runs. World Z is vertical. X ribs run along X at a fixed Y, and Y ribs run along Y at a fixed X. The station is the fixed coordinate. Both local section planes use axial distance u and height z above the top face of the floor.

1. [solve.ts](../src/engine/solve.ts) computes the projected convex hull. Its area centroid is a geometric reference. The mesh has no information about internal weights. The chosen object lift L is the clearance under the lowest object point.
2. [cradle.ts](../src/engine/cradle.ts) tests offsets of 12.5%, 21.5% and 29.5% of the transverse extent on either side of that centre, rounded to 0.1 mm. It computes 12 profiles once and combines them into at most 81 layouts. A section can bridge a missing corner inside the hull. Its reach must be at least 20 mm before trimming.
3. [sections.ts](../src/engine/sections.ts) clips each intersecting triangle against both faces of the board. For transverse station v and thickness t, keep the closed strip from v − t/2 to v + t/2. Retain the boundary of every clipped polygon projected onto (u,z). Internal shells and overlapping projections are treated conservatively. At any u the lowest surface limits the cut height.
4. Fit a piecewise linear top edge g(u) with 6 to 100 intervals. The nominal knot spacing is at least the larger of 1.4 mm and 1.6 times the thickness, subject to the interval limits. Cap the rise above L at the smaller of half the object height and 1.6L. Lower the profile in the selected sensitive strip and limit the absolute slope to 1.35 with forward and backward passes. These are design choices for cutting manageable shapes.
5. For every projected edge crossing a knot interval, evaluate the residual g(u) − L − z at the two clipped endpoints. Between the endpoints this residual is affine, so neither an interior point on the edge nor a point inside the clipped polygon can increase the maximum. Where a residual is positive, lower both knot values by at least that amount. After a minimum web clamp and a second slope pass, reject residuals above 0.000001 mm. The inequality also holds while the object is higher on the same vertical loading path. It says nothing about lateral or rotational loading.
6. Merge the projected intervals within 0.5 mm of the fitted edge and remove the cut openings. The orange strokes in [Profiles.tsx](../src/view/Profiles.tsx) visualise these intervals. The reported value sums their axial lengths. It neither measures bearing area nor predicts pressure. For geometric balance the tighter nominal contact threshold is 0.00001 mm. Project those endpoints onto rib centre planes. Require at least three touching ribs and a contact hull containing the footprint centroid with a margin greater than both 1.5 mm and 5% of the smaller footprint dimension.

The grid objective rewards the contact hull area fraction (weight 0.44), normalised centre margin (0.30) and near-contact length fraction (0.35, or 0.70 with Coverage). It subtracts rib area divided by 2L times the sum of footprint width and depth (0.12, or 0.80 with Material). Weights are heuristics. The highest-scoring grid is shared across perimeter alternatives. The solver increases rail heights by the lift, charges for rib stock and four joints, and counts wall coverage above the new seating height.

## Cutting and motion

For cut tolerance e, the slot width is t + 2e. Cut the X slots from above to height (L − e)/2. Cut the Y slots from below to (L + e)/2. The assembled joint leaves a vertical gap e. Raising a Y rib increases that gap, so it can slide into both X slots without bending. The tool checks the intact end webs, spacing between slots, minimum lift and the reach of the whole board against each cavity half-plane. The lock aperture sets a stricter edge limit for tabbed designs.

The tray and four closed loops share one sheet. Remove padded panel bounding rectangles from the free rectangles on the sheet. Try two stock orientations, two part orders and both orientations per part, with a gap of 1.2 + 2e mm. Keep the smallest resulting bounding area. This conservative search can reject a possible fit. It does not backtrack to a lower-ranked grid. A larger sheet, a different orientation or Floor mode may recover a rejected design.

The four loose faces carry part code 6 and rail indices −2 through −5. The floor is −1. [fold.ts](../src/engine/fold.ts) maps each local polygon to its packed position in the initial sheet. Once cut, the ribs are set aside. [guide.ts](../src/engine/guide.ts) schedules four translations after the rail folds. The progress scalar moves each upright rib along Z to the floor. The guide omits picking up and orienting the loose pieces by hand. The design view's lift slider separates the object visually and never changes the design or export.

[marks.ts](../src/io/marks.ts) maps the part IDs, positive ends and placement marks through the sheet transforms. The PDF adds these as printed guides. The [SVG](../examples/Fold-cradle.svg) contains only tool paths. Use the PDF to orient loose parts cut from SVG.

## Questions for a design review

**Why not take a mesh slice at the centre of the board?** A sloping face can clear the centre and hit the outside corner. The sloped-plane test checks a 2 mm thick rib against the lower edge using independent vertical rays.

**How do you know the grid will hold?** We know the nominal geometry can seat vertically on the specified mesh. A displaced mass centre, lateral forces, sloped contacts, crushed edges, inaccurate kerf or slack joints can still let it slide, rock, jam or buckle. The free-standing grid has no attachment to the floor. Check a physical dummy before accepting the design.

**What is the cost?** Each of 12 sections scans all triangles. An edge can cross up to 100 knot intervals. For K clipped edge intervals, storage is linear in K and merging contact ranges takes at most O(K log K). A section exceeding 500,000 edge intervals fails with a simplification suggestion. The outer candidate loop also pays for rectangle packing and collision checks. [Measured timings](VERIFICATION.md) include these costs.
