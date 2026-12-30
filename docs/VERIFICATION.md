# Verification record

## Automated coverage

Run `npm test` with Node 24. The 35 tests exercise the projected hull, scale and rotations, both STL encodings, OBJ indexing, malformed input, infeasible stock, missing joins, angle refinement, deterministic ranking, sensitive-side clearance, hinge and distance invariants, glue and lock heights, slot insertion, panel crossings, multiple orientations, every built-in model, closed cut loops, area reconciliation, SVG dimensions, PDF line lengths, scale marks and A4 tile spacing.

The guide tests cover both joining methods and all six built-in objects. They check the number and uniqueness of scored faces, crease endpoints during motion, sampled collisions, independent tabs, final coordinates against the simultaneous pose and discrete reduced-motion frames. File tests restore the wedge, check the exact A4 PDF and SVG, preserve alternative candidates, escape unusual filenames and remove unused imported vertices on re-export.

Nine cradle tests include paired flat and recessed OBJ fixtures with the same hull, a binary STL round trip, an inclined plane, independent barycentric ray checks across both board faces and centre on a tilted ellipsoid, sensitive-strip relief, small input rejection, complementary slot edges, rigid translation, same-sheet area accounting and a 1:1 PDF notch segment. They also cover all six default objects.

Run `node scripts/check-cradles.ts` for the broader smoke sweep. Across 48 deterministic combinations of built-in objects, orientations, board thickness and joins, the solver accepted 46 and checked 184 patterns for finite SVG paths, closed contours and bounds. The angle bracket failed the balance screen at XYZ rotations (2°, 16°, 160°) and (14°, 16°, 220°). This sample has no statistical interpretation for arbitrary uploaded models.

The wedge sample PDF was also parsed with pypdf and its pages rendered with PDFium. The A4 print page measures 210 × 297 mm. The custom full-size pattern page measures 205.54 × 199.54 mm including margins. The cradle PDF was also parsed and rendered. Both pages measure 210 × 297 mm. These checks establish digital dimensions only.

## Performance

Measured locally on an Apple A18 Pro, arm64 Darwin 27.3.0, Node v24.24.0. Run `npm run bench`. Each measurement used five warm-ups and 30 timed runs. The median averages the two central values. The p95 is the 29th sorted timing. Inputs were already decoded. Times include orientation, footprint analysis, candidate generation, ranking and validity checks. They exclude worker startup, data transfer, parsing, rendering, file writes and user interaction.

| Mesh | Triangles | Median solve | p95 solve | 101 overview poses, median | 101 guided poses, median | A4 PDF, median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Example wedge | 16 | 12.728 ms | 15.861 ms | 0.263 ms | 0.341 ms | 0.327 ms |
| Pebble speaker | 10,148 | 51.589 ms | 63.796 ms | 0.337 ms | 0.393 ms | 0.593 ms |
| Studio camera | 24,138 | 48.361 ms | 59.059 ms | 0.246 ms | 0.315 ms | 0.625 ms |

The table uses the flat floor. With the same settings and Cradle enabled at 10 mm lift, the complete solve measured as follows.

| Mesh | Median | p95 |
| --- | ---: | ---: |
| Example wedge | 42.280 ms | 92.648 ms |
| Pebble speaker | 139.897 ms | 317.000 ms |
| Studio camera | 69.759 ms | 79.095 ms |

Pose timings cover vertex transforms, plus evaluation of the hinge schedule in the guided column. The overview uses the original four simultaneous stages. The solver now checks both orders, including five samples per guided hinge. They are not frame rates. Mesh files with many hull vertices or many triangles crossing the bearing plane can take considerably longer. Memory and GPU performance remain unprofiled.

## Integration and limits

A local DOM harness exercised the built inline React app using a simulated worker transport and a canvas-backed software renderer. It opened Split and Pattern, selected and isolated a face, changed modes, stepped, played, paused, changed reinforcement and ranking, picked a candidate, opened export and assembly instructions, imported the wedge and checked the SVG download payload. The harness also exercised the selected crease button, independent next and previous folds, stage jumps, speed changes, replay, completion and reset. Reopening three guides (the A4 wedge, an alternate candidate, and a fresh OBJ import) reproduced their cutting SVGs byte for byte. The same harness enabled Cradle, seated and lifted the object, selected a profile, isolated a rib, replayed placement from both views and returned to Floor. It reopened the tilted ellipsoid guide and another guide exported from an imported OBJ with a fitted cradle, reproducing both SVGs byte for byte. These were development checks outside the standard Node suite.

The scene was also rendered directly with the fallback path, including a 375 × 390 underside view and a 1950 × 1000 work surface. The 201-frame camera GIF was decoded and spot-checked at five positions. The images in the README come from this path.

## Production preview

The production build was served locally with Vite preview. In the desktop browser, the responsive viewport was resized to the following CSS pixel dimensions. The fitted example had no horizontal document overflow at any of these widths.

| Viewport | Additional checks |
| --- | --- |
| 375 × 812 | Opened the clipped wedge from Examples, checked its 181.5 × 165.5 mm readout, followed the cradle deep link and downloaded the animated guide. |
| 390 × 844 | Checked the camera view, switched to Split and played and paused assembly. |
| 430 × 932, 768 × 1024 | Checked the header and cradle layout dimensions. |
| 1024 × 768, 1280 × 800 | Checked the available vertical space for the controls. |
| 1440 × 900 | Used the camera, Split, assembly and Profiles. Located Y2, then checked the revised sidebar fit and opened the tilted example. |
| 1920 × 1080, 3440 × 1440 | Checked the header and sidebar fit. |

These were browser viewport checks on one computer. Device input, mobile browser chrome, GPU performance and physical fit need separate testing. The local build used installed tools. A clean install and the hosted workflow require a separate run.

The [release check](../scripts/check-release.ts) verifies the relative asset paths, icon, artwork, inline runtimes and guide payloads. Reconstructing the selected designs from the two production guides matched both checked-in PDF and SVG pairs byte for byte. Regenerating the examples also left the full-size wedge PDF unchanged. These comparisons detect drift between representations. The separate analytical tests check dimensions and hinge invariants.

## Remaining manual checks

- Launch the standalone HTML and the multi-file build in current Safari and Chromium. Inspect 375–430 px phones, 768 px tablet, 1440 and 1920 px desktops and a 3440 × 1440 display. Rotate the phone. Check drawer scrolling, focus, scrubber, tool placement and contrast.
- Drag an OBJ and a binary STL. Check wheel, pinch, keyboard orbit, time scrubbing, visibility, isolate, both selection directions, invalid input, zoom and session recovery.
- Confirm the SVG imports into the intended cutter at physical size and assign both score layers. Check sheet fit, margins and kerf. Complete [the trial](FABRICATION.md).
