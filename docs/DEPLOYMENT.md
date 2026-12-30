# Releasing Fold

The [workflow](../.github/workflows/pages.yml) targets the independent GitHub Pages project at `https://krishnuni.github.io/Fold/`. The portfolio has its own deployment. Fold uses relative asset paths, a web worker and no server-side code. Changing the public URL also requires updating the canonical and social preview links in [index.html](../index.html) and the links in these docs.

## Local release check

Use Node 24 in a clean checkout.

```sh
npm ci
npm run verify
node scripts/sample.ts
git diff --exit-code -- examples
npm run preview
```

If a geometry change deliberately alters a pattern, regenerate it with `node scripts/sample.ts` before verification. Inspect the diff, render the PDFs, compare the drawings and update the fabrication dimensions and illustrations as needed. Building a guide from stale reference files fails the build.

| Output in `dist/` | Purpose |
| --- | --- |
| `index.html`, `assets/` | Browser editor, styles, icon and bundled worker |
| `Fold.html` | Offline editor and the shell fetched when saving a guide from the web |
| `Fold-cradle-guide.html`, `Fold-wedge-guide.html` | Standalone guides with a selected candidate and crease schedule |
| `NOTICES.txt`, `fold.png` | Runtime licences and link preview artwork |

Deploy the whole directory together. A missing or stale `Fold.html` can break guide export even when the editor opens. Imported data is assembled into the guide in the browser. Publishing a build does not require any user meshes.

## GitHub Pages

1. In the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source.
2. A pull request runs the checks only. A push to `main` or manually running **Check and publish Fold** on `main` also packages the verified directory. Only the publish job requests Pages write and identity token permissions.
3. Inspect both jobs for that commit. Open the environment URL and refresh it. Check the camera, Split view and fold playback. Open [the wedge](https://krishnuni.github.io/Fold/?example=wedge) and [the ellipsoid](https://krishnuni.github.io/Fold/?example=cradle). Expect 20 and 32 folds respectively.
4. Download a guide from the hosted editor. Reopen it offline, step through assembly and compare its cutting paths against the supplied SVG for the same example. Check the 50 mm bar before attempting a print.

If checks fail, inspect the first failing step and keep the previous release in place. If publication fails, check the Pages source, environment and job permissions. To roll back an incorrect release, revert its source commit on a branch, run the same checks and merge the revert. Do not commit the generated `dist/` directory.

The [verification record](VERIFICATION.md) distinguishes release checks from physical trials.
