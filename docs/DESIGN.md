# Drawing the fold

[Open the studio](https://krishnuni.github.io/Fold/) · [Return to the README](../README.md)

![The studio camera and the paths of two folding rails](camera.png)

The first view answers two questions. What am I folding, and where does the object sit? The camera gives a familiar sense of scale. Vermilion separates the payload from the warm board. The charcoal field, Figtree lettering and fine linework connect Fold to [Vai's portfolio](https://vai.is-a.dev/). The [wordmark](../src/view/identity.tsx) stacks open leaves into an F. The lower-case counters echo the lens.

## Show the path

The fine lines behind the camera sample moving panel edges at 22 positions in the fold. They show the space a rail sweeps through. Toggle the paths off for an unobstructed view. The two diagrams in [Examples](../src/view/Examples.tsx) use the actual cutting SVGs with thicker strokes for legibility at icon size. Exports retain their own line weights and physical units.

| Angle bracket during assembly | Pebble speaker with the rails closed |
| --- | --- |
| ![Raised returns on a bracket insert](bracket.png) | ![Different rail directions around an asymmetric speaker](speaker.png) |

In **Split**, a shared face index connects the drawing and the 3D scene. Selecting a score makes it possible to replay just that turn. Loose ribs use lavender to distinguish them from the connected blank. In **Profiles**, orange segments mark estimated near-contact. The inspection slider moves the object without altering the cutting file.

## Show the order

![Camera insert rising, locking underneath and accepting the payload](Fold-camera.gif)

The full guide follows the [crease schedule](../src/engine/guide.ts). It turns the view over to show the locking tabs, then returns above the sheet for loading. Users can pause, step, change speed, replay a crease or jump to a chapter. With reduced motion enabled, steps use discrete hinge endpoints. Small screens move the design controls into a drawer and retain the timeline beneath the scene.

The stills and condensed animations in this repository use the [software rendering path](../src/view/raster.js) and solved panel geometry. The editor uses [Three.js](../src/view/scene.js) when available. The cover combines a camera render and its cutting paths. Colour, the display scale of small direction arrows and the guide camera are presentation choices. Use the dimensioned files for fabrication.
