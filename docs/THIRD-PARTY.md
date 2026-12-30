# Third-party components

The browser runs without a dependency CDN. Runtime copies and licences are under `src/vendor`. The build includes runtime notices in the standalone HTML and writes `dist/NOTICES.txt`.

- React and React DOM 18.3.1, MIT. Production browser bundles from [the WordPress 6.6 distribution](https://github.com/WordPress/WordPress/tree/6.6/wp-includes/js/dist/vendor). Only the React vendor bundles are used.
- [Three.js r160](https://github.com/mrdoob/three.js/tree/r160), MIT. Scene objects, camera matrices, ray casting, standard geometry and WebGL rendering.
- [Figtree](https://github.com/erikdkennedy/figtree), SIL Open Font License 1.1. The Latin WOFF2 and licence came from the existing portfolio.
- [DefinitelyTyped React 18 declarations](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react/v18), MIT. Development only. This project uses global React declarations and skips checking third-party declarations.
- Vite, TypeScript, Node type declarations and Prettier are development dependencies pinned through the lockfile.

The model meshes are generated in the project. No external packaging templates, geometry solver, stock-strength dataset, font service or remote file processor is used. The numerical weights and stock profiles are design choices.

## Format references

- [W3C absolute lengths](https://www.w3.org/TR/css-values-4/#absolute-lengths)
- [SVG coordinate systems](https://www.w3.org/TR/SVG2/coords.html)
- [PDF Association, ISO 32000 resources](https://pdfa.org/resource/iso-32000-pdf/)
