# First physical trial

**Status** · A digital pattern is supplied. No cutting, fit or retention test has been performed.

## Reproduce the example

Import `examples/wedge.obj`, a 54 × 34 × 17 mm chamfered wedge. Keep scale 1 and all rotations at zero. Choose ivory board, 0.5 mm thickness, 3 mm clearance, light reinforcement, locking tabs, 297 × 210 mm stock, 0.25 mm cut tolerance and 0.45 mm fold margin. Leave the sensitive side unset and use Balanced. The supplied pattern has five rails, five slots and a 181.54 × 165.54 mm blank. Run `node scripts/sample.ts` to regenerate the examples.

## Trial

1. Print page 2 of `Fold-wedge.pdf` on A4 at actual size. Page 1 is a reduced diagram. Verify the 50 mm bar and measure both overall dimensions. Transfer to stock of the specified thickness if necessary.
2. Mark the printed side. Score blue valleys and red dash-dot mountains. Remove the slot centres and cut the black perimeter. The grey printer frame is a registration aid.
3. With the printed side up, fold the returns up, then fold the bridges back so the returns run above the walls. Leave the end tabs straight. Raise each wall and feed its tongues through the matching slots.
4. Fold projecting tips under the floor towards the middle. Check the insert stands evenly. Inspect all corners and watch for lifted returns or torn slots.
5. Lower a disposable dummy from above. To make a conservative test block, cut a 54 × 34 mm rectangle, remove a 21 × 21 mm right triangle from one corner and stack layers to 17 mm. This matches the footprint and overestimates the tapered top. Measure the side gaps without forcing contact.

## Record before making any performance claim

| Observation | First trial | Repeat across grain |
| --- | --- | --- |
| Stock name, grain and measured thickness | | |
| Scale bar, blank width and depth | | |
| Score width and finished rail heights | | |
| Tightest side gap and its location | | |
| Slot interference, tear or springback | | |
| Tab retention after ten gentle handling cycles | | |
| Does the floor rock or bow? | | |

If a tab binds, measure the slot and inspect the score placement before changing the tolerance. If tabs spring back, test a glue-foot design. A satisfactory fit trial is still not a drop test or a shipping qualification.

## Curved test piece

The [cradle example](../examples/Fold-cradle.pdf) fits a 58 × 35 × 22 mm ellipsoid rotated +12° about Y. Keep the wedge stock and clearance values above, switch to Cradle, use 8 mm lift and select Material. The supplied candidate has eight rails. Its packed extent is 172.11 × 167.57 mm. The second page is the full pattern. Compare the orientation to **Fold-cradle-guide.html**.

1. Print at 100%, check the 50 mm scale and measure actual stock thickness. Transfer the rib IDs and + ends before separating pieces. Leave the dotted floor lines intact.
2. Cut a pair of scrap joints first. The pattern uses 1 mm wide slots on 0.5 mm board. X retains 3.875 mm below the slot and Y opens to 4.125 mm from the bottom. Check the fit after accounting for the cutter kerf. Adjust the cut tolerance and regenerate if necessary.
3. Set aside the loose pieces, complete the tray and check for a flat floor. With the printed plan upright, hold X1 at the front and X2 behind, both + ends to the right. Lower Y1 on the left and Y2 on the right with both + ends towards the back.
4. Verify that all four soles touch the floor. Lower a dimensionally matched dummy in the modelled orientation. Measure the lowest gap to the floor, inspect the contact edges and check for play, rocking and local crushing. Record failures as well as successes. Do not infer transport performance from a static fit.
