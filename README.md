[![Fold • A camera in its fitted paper insert, with the matching flat cutting pattern](public/fold.png)](https://krishnuni.github.io/Fold/)

# Fold

**[Open the studio](https://krishnuni.github.io/Fold/) · [Try a fitted cradle](https://krishnuni.github.io/Fold/?example=cradle) · [Watch the assembly](https://krishnuni.github.io/Fold/Fold-cradle-guide.html)**

Fold turns a 3D model into a sheet you can cut, score and fold into an open-top insert. It fits hollow rails around the object and, for a curved underside, cuts four interlocking ribs from the same sheet. The model stays in your browser.

Two objects can have the same silhouette and need different supports. Try the tilted ellipsoid, choose **Profiles** and locate **Y2**. Compare its upper edge with **Y1**. Then press **Play folds** and jump to **Fit cradle** to see where the two pieces go.

![Four slotted ribs seat beneath a tilted ellipsoid](docs/Fold-cradle.gif)

## From screen to sheet

| Example | Inspect | Make |
| --- | --- | --- |
| [Clipped wedge](https://krishnuni.github.io/Fold/?example=wedge) · five rails, 20 folds | [Original OBJ](examples/wedge.obj) · [Step through the folds](https://krishnuni.github.io/Fold/Fold-wedge-guide.html) | [A4 PDF](examples/Fold-wedge.pdf) · [Full-size PDF](examples/Fold-wedge-full.pdf) · [SVG](examples/Fold-wedge.svg) |
| [Tilted ellipsoid](https://krishnuni.github.io/Fold/?example=cradle) · eight rails, 32 folds, four loose ribs | [How the ribs fit](docs/CRADLE.md) · [Step through the folds](https://krishnuni.github.io/Fold/Fold-cradle-guide.html) | [A4 PDF](examples/Fold-cradle.pdf) · [SVG](examples/Fold-cradle.svg) |

Both examples use 0.5 mm board. Print **page 2 at actual size**, measure the 50 mm reference and check a scrap joint first. Page 1 is the assembly key. Use black for cuts, dashed blue for valleys and dash-dot red for mountains. The [fabrication notes](docs/FABRICATION.md) include dimensions, assembly order and a physical test sheet.

**Prototype status** · The insert needs an outer container. It has no lid or restraint. The support estimates describe nominal contact geometry. Physical fit, retention and impact resistance remain untested.

## Design your own

1. Import a triangulated OBJ or an ASCII or binary STL, or start with a primitive. Check scale in millimetres and rotate the intended bearing surface down. Fold uses +Z up. Files are limited to 16 MiB and 100,000 triangles. Triangulate concave faces first. Separate shells are treated as one object.
2. Choose the stock, measured thickness, side clearance and joining method. **Advanced settings** includes sheet dimensions, cut tolerance, fold margin and extra clearance on a sensitive side. **Cradle lift** sets the designed height above the floor. The slider beside **Seat object** only separates the parts for inspection.
3. **Compare designs** to see what you give up to save material or reduce the number of folds. If no candidate fits, try another orientation, a larger sheet or a flat floor. The solver has a limited search space.
4. In **Split**, select a panel in either view and choose **Play crease**. Drag to orbit and scroll or pinch to zoom. With the viewport focused, use the arrow keys, plus, minus and Home. Space plays or pauses away from controls. Step through one fold at a time or use the timeline.
5. **Export** a PDF, SVG or an offline animated guide. The guide embeds the chosen geometry and, for imports, the mesh itself. Share a guide only if you intend to share the model.

## Inside the solver

A locking tab can line up with a slot in the final pose and still strike the floor on the way in. Fold sizes each opening from the path the tab travels during assembly. The same panel vertices and crease axes drive the animation, flat drawing and vector files.

| Stage | Implementation |
| --- | --- |
| Find the perimeter | [Fit and refine supporting planes](src/engine/envelope.ts) around the projected hull. Drop short edges that cannot carry a return or a joint. |
| Support the underside | [Clip triangles](src/engine/sections.ts) across the entire thickness of each proposed rib. [Compare up to 81 grids](src/engine/cradle.ts) using contact, balance and material estimates. |
| Choose a blank | [Construct strips and openings](src/engine/blank.ts), then [rank feasible alternatives](src/engine/solve.ts) for fit, area, coverage and assembly effort in a worker. |
| Assemble and export | [Rotate each panel about its parent crease](src/engine/fold.ts), [schedule individual folds](src/engine/guide.ts) and [write paths in millimetres](src/io/export.ts). |

The [engineering walkthrough](docs/ENGINEERING.md) derives the tab sweep and explains collision sampling, trade-offs and failure cases. The [cradle notes](docs/CRADLE.md) show why sampling the middle of a rib can miss a collision at its edge. See also the [original design decisions](docs/SCOPE.md), [visual design and motion](docs/DESIGN.md) and [test record and benchmarks](docs/VERIFICATION.md).

## Run locally

Use Node.js 24 and npm. The browser uses React, TypeScript and Three.js. The solver runs locally without a backend or an account.

```sh
npm ci
npm run verify
npm run dev
```

`npm run verify` runs the tests, type-checks and builds the app, compares both guides with the reference SVGs and PDFs, then exercises a 48-case cradle sweep. Keep the initial build for guide downloads in development. Rebuild after changing the runtime. Use `npm run preview` for the production site, `npm test` for the fast suite and `npm run bench` for timings.

A build also produces **Fold.html** and both standalone guides in `dist/`. Open those files directly in a desktop browser for offline use. The [Pages workflow and release checklist](docs/DEPLOYMENT.md) explain how the hosted and single-file versions stay in sync.

---

[**Vai Krishnan**](https://vai.is-a.dev/) · Design brief and product direction. Implementation, original example meshes, tests and documentation developed with OpenAI Codex. [Third-party code and font licences](docs/THIRD-PARTY.md).
