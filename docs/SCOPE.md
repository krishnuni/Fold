# First design review

Fold tackles a narrower inverse problem than general origami. Find a single connected blank that can be cut, scored, turned into a set of perimeter buffers and loaded from above. The floor bears the payload. The rails stand off from the sides. This is an insert for a second container. It leaves the top open and does not immobilise the payload.

## Critical decisions before implementation

1. Mesh to support lines. A bounding box loses taper and diagonal faces. A raw projected hull can have thousands of unusably short flaps. Fit a small outer polygon and remove constraints where a return or fastening would be too short. Preserve containment at every step. A convex projection sacrifices concavities and undercuts in exchange for a clear loading path.
2. Support lines to manufacturable strips. Wall, bridge and return share a local frame. Keep neighbouring strips inside disjoint sectors, relieve corners and reserve stock for joining. Check the actual planar faces, slot positions and sheet dimensions. A good area score cannot compensate for impossible geometry.
3. Forward motion. Fold each chain about its parent crease. A tongue sweeps through the floor before the wall reaches vertical. Size its aperture from that path. A centreline model can reject obvious clashes but cannot predict score compression or lock retention.
4. One design record feeds the viewport, drawing, cutter and printer. React handles design intent, a worker handles geometric search and Three.js handles drawing. No mesh, state or fabrication service is needed.

## Sequence and release gates

- First prove a fixed orientation and one rolled section on simple solids. Check dimensional containment, crease invariance, tab insertion and the flat blank.
- Expand within the same family to asymmetric meshes, several normal sets, relief zones, alternative seams and weighted selection. Reject invalid states before ranking.
- Link both views, export vector paths and check print scale. Exercise the actual editor on representative screens.
- Cut coupons and representative full blanks. Measure bending offsets and retention before claiming physical validation. Defer lids, freeform inverse folding, drop ratings and automatic orientation search until then.


## Extension after the one-piece solver

The first solver leaves a curved object touching the floor at very few points. A removable grid lets us address this without adding captive joints to a moving crease chain. The new design space is four orthogonal slotted pieces cut alongside the tray. The constraints are vertical loading, finite stock thickness and a nominal geometric balance screen. The [cradle walkthrough](CRADLE.md) covers the search and the physical assumptions still to test.
