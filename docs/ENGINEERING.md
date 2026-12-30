# How a mesh becomes a blank

## Data flow and ownership

The React editor in `src/main.tsx` owns the inputs, active candidate, panel index, camera commands and playback fraction. Every constraint change starts a dedicated solve and retires the previous worker. This keeps stale responses from overwriting newer settings. Scrubbing and selecting a panel reuse the current result. Closing a scene releases geometry, materials, texture maps, shadow buffers and the resize observer. The payload is reused while the selected object stays the same.

`src/io/mesh.ts` reads binary and ASCII STL or position and face records from OBJ, including negative indices. The importer expects a coherent solid. It fan-triangulates polygon faces, so triangulate concave faces first. Separate shells are treated as one payload. The reader rejects corrupt indices, non-finite coordinates and excessive size. It cannot guarantee consistent winding, a closed surface, a usable centre of mass or the absence of self-intersections.

`src/view/objects.js` constructs the demonstration objects from extrusions, cylinders and surfaces. It flattens their actual triangle coordinates for the engine. The small printed camera marking has no mechanical role. The worker entry in `src/engine/worker.ts` receives a triangle soup and a settings record. The engine depends on neither React nor Three.js.

## Coordinates and floor support

Lengths are millimetres. Area is in square millimetres internally. The editor divides by 100 to display square centimetres. Right-handed world axes have +Z up. `geometry.ts` scales and rotates in X, Y, Z order, recentres the XY bounding rectangle and puts the lowest point at zero. The renderer offsets the payload by half the sheet thickness to rest on the upper face.

The monotone-chain hull of the projected vertices contains every point of every projected triangle. It discards recesses. A concavity could accept a smaller insert but also snag a straight downward loading path. The floor estimate uses a 48 by 48 XY grid. Barycentric interpolation marks each cell centre below a triangle region within 0.5 mm of the bottom. Count unique cells, multiply by cell area and divide by projected hull area. Small feet can be missed. A high value says nothing about stability or friction.

In Cradle mode, the same oriented triangles also drive a [finite-thickness section solver](CRADLE.md). It finds a removable grid with two X and two Y ribs. The floor percentage applies only to Floor mode. The grid reports projected near-contact length in millimetres.

## Designing the perimeter

For each outward unit normal n, compute h(n) as the maximum dot product of a hull vertex with n. Place the inner return centre plane at

```text
r(n) = h(n) + clearance + t/2 + cut tolerance + fold margin
       + extra space × max(0, dot(n, sensitive direction))
```

The additional term encloses the sweep of the hull translated along the chosen side. Removing a constraint can only enlarge that envelope. The reported minimum gap is the closest supporting plane after subtracting half the stock thickness. It is a conservative plane distance. Gaps at the ends of finite rails may be larger.

`envelope.ts` generates normal sets of 4, 6, 8, 10 and 12 directions aligned to the axes, long hull edges and half steps. Adjacent line intersections give the perimeter. Short edges cannot carry a working relief and tongue. Greedily drop a short plane with the smallest triangular area increase, rejecting unbounded or overly acute corners. A coordinate descent pass rotates one plane at a time on selected seeds with steps of 6°, 3°, 1.5°, 0.75° and 0.375°. Recompute offsets and accept a smaller valid area at fixed side count. Keep the original seed too. This is a bounded local search. A rejection does not establish that no manufacturable net exists.

`blank.ts` offsets each inner line by the bridge depth D to get the base score line. Its positive tangent u runs counterclockwise around the floor. A strip consists of a wall of height H, a tapered bridge of depth D and a return. End setbacks relieve the corners. The bridge narrows towards the usable inner span. Long runs receive two tabs. A glue-only design ends in a short foot instead. The strip length changes with object height, a nearby vertex-height estimate, reinforcement choice and stock. Thickness affects the offset, relief, minimum depth, return and aperture. These are geometric allowances, not measured bend deductions.

## The tab sweep and the hinges

`fold.ts` evaluates a strip in the plane spanned by its outward normal and +Z. A point on a panel at distance s from the parent seam has coordinates

```text
x = parent x + s cos(theta)
z = parent z + s sin(theta)
```

Here theta is the cumulative fold angle. The coordinate along the seam never changes. Compute the next seam at the end of this panel. Zero progress recovers the flat net. Positive quarter turns bend towards the printed face. The tab tips fold back under the floor with the opposite sign. The glue variant pre-folds the foot first.

For a locking rail, the return bends first and the bridge bends second. During wall lift by angle a, a point at distance q beyond the floor-height end of the return has coordinates

```text
x = -D sin(a) - q cos(a)
z =  D cos(a) - q sin(a)
```

At z = 0 the inward reach is sqrt(D² + q²). The extreme thickness corner gives the conservative slot limit sqrt((D + t/2)² + (t + tongue length)²) plus the cut tolerance. The near edge allows half the thickness and cut tolerance. This is why making the slot just as wide as the board can fail. The tip hinge sits one thickness below the floor mid-plane when fully raised. Its final turn brings it flat underneath. Retention depends on the material keeping the bend.

The solver rejects overlapping flat convex faces using the separating axis test. It checks slot placement, aperture bounds, overlap of final tab tips, 24 poses of the simultaneous overview and five angular samples per individual crease in the guided order. At each pose bounding intervals eliminate distant pairs. Edges crossing another rail's plane are tested against its convex polygon. This check can miss coplanar overlap, inter-sample collisions, interference near a score, same-rail self-contact and deformation of thick stock. The payload is loaded last. The loading motion illustrates the intended direction. There is no dynamic contact or friction simulation.

## From score to instruction

`engine/guide.ts` builds a time-ordered list from the scored faces of the chosen blank. Locking designs pre-fold the returns and bridges, raise each wall and turn the tabs under the floor. Glue designs start with the feet. An unscored neck moves with its return. It never generates a separate instruction. Each cue holds a face index, rail index, direction and time interval. A fitted grid adds four vertical insertion cues after the rails close. A final loading interval carries no crease.

For time t in milliseconds, find the active interval. Give every preceding hinge value 1 and every future hinge value 0. For the active hinge, map the local fraction through the cubic smoothstep u²(3 − 2u), with short holds for reading. Multiply by π/2 with the appropriate sign. Timing is for legibility. Only the camera changes during the turn to the underside. Reduced motion steps between the two orientations and hinge endpoints.

`panelFrames` in `engine/fold.ts` accumulates strip rotations and translations in parent order. Two locking tongues can share one return. The return supplies the origin and inherited angle, then each tip adds its own rotation. Reusing one angle for the whole rail would close both tips at once. The renderer applies these frames to the extruded material. `view/print.js` samples the moving edge midpoint at 21 angles to draw its direction, enlarging tiny arrows about the crease midpoint to keep them legible. That enlargement affects only the annotation.

`io/guideFile.ts` serialises the chosen result and its alternatives, object parameters, orientation and stock. For an imported mesh it stores the original Float32 vertex bytes in base64. It escapes markup characters in inert JSON. The offline exporter assembles the app from its own runtime, stylesheet and notices. Re-export replaces the previous payload. Reopening it restores the original candidate directly so the first view and cutting paths do not depend on a new optimisation run. Editing constraints runs the worker again.

## Comparing candidates

`solve.ts` combines directional layouts, three rail sections and the permitted joins. Sheet fit considers 0° and 90° placement. The solver ranks candidates then validates them before returning up to four different options. The first is the current priority winner. The others favour area, coverage and simplicity, skipping repeats.

| Term | Definition |
| --- | --- |
| Material | 4A / (4A + B), with A the projected hull area and B the blank area excluding slots |
| Fit | Hull area divided by inner polygon area |
| Coverage | Sum of usable return lengths times capped wall heights divided by inner perimeter times object height |
| Assembly | 24 / (12 + effort), where effort is fold count plus 1.6 per floor slot or 3 per glue foot, plus 2 per cradle crossing |

Balanced mode weights these terms 26%, 34%, 23% and 17%. The other presets shift the weights towards the named goal. The weights are design preferences. The geometric efficiency readout divides approximate buffered volume by stock area, with units of length. Neither efficiency nor coverage predicts impact strength. The stock selector changes starting thickness, depth and appearance. It does not supply elastic constants.

## Rendering and output

`view/scene.js` applies the hinge frames to extruded Three.js faces. The orthographic camera fits the current geometry and preserves user zoom. `view/raster.js` is a CPU alternative with triangle interpolation, a depth buffer, depth-based occlusion and a blurred projected silhouette. It trades speed and surface detail for independence from a GPU context. Both use the same panel IDs as `view/widgets.tsx`.

`io/export.ts` reflects Y for SVG, joins the cut segments into closed contours, separates crease directions and maps PDF millimetres to points with 72 / 25.4. The SVG has physical width and height and a same-number viewBox. An A4 pattern frame is 190 by 267 mm. Neighbouring frames advance 180 and 257 mm, giving 10 mm of overlap. Scaling occurs only on the guide page.

## Questions worth being able to answer

**Why use a convex projection?** A half-plane constraint is cheap to check and conservative over a triangle. It guarantees a vertical clearance envelope at the price of wasted material around recesses. A concavity-aware design would also need a loading-path test.

**Where is the optimisation?** The numerical step moves support directions using a shrinking angular step. The discrete step explores topology, dimensions and fasteners. Neither searches all possible foldable surfaces. The test for refinement checks area improvement and preserves every support distance.

**Which part is expensive?** Sorting V projected vertices costs O(V log V). For each layout, local heights scan O(VN) for N normals. Angular refinement scans hull vertices. Collision testing is quadratic in the number of panels per sample before interval rejection. The bounded candidate family and worker keep this separate from ordinary camera motion.

**How can you distinguish a hinge animation from a plausible-looking morph?** Pick an off-axis crease, verify both hinge endpoints stay fixed throughout that interval, compare all edge lengths and check the end pose against a separately evaluated simultaneous closure. Change only one of two neighbouring tab angles and check that the sibling stays fixed.

**What would you test next?** Cut the wedge in measured stock. Measure the error between crease pitch and finished height, the insertion force and whether the feet stay folded. Repeat for grain directions. Use those observations to replace the present profile guesses with measured corrections.
