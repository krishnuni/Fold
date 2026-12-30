import { embedGuide, marker, type Snapshot } from '../io/guideFile.ts'

export async function saveGuide(design: Snapshot) {
  const runtime = document.getElementById('fold-runtime')
  let shell: string
  if (runtime) {
    // Whitelist app-owned nodes only. Never copy browser extension scripts,
    // live form values, prior mesh data or WebGL canvases.
    const css = document.getElementById('fold-css')!
    const notices = document.getElementById('fold-notices')!
    shell =
      '<!doctype html><html lang="en-AU"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="theme-color" content="#161517"><title>Fold — Assembly guide</title>' +
      runtime.outerHTML +
      css.outerHTML +
      '</head><body><div id="root"></div>' +
      marker +
      '</script>' +
      notices.outerHTML +
      '</body></html>'
  } else {
    // The hosted build also ships the standalone runtime next to index.html.
    // This local GET contains no model, filename, or other project state.
    const response = await fetch(import.meta.env.DEV ? './dist/Fold.html' : './Fold.html')
    if (!response.ok) throw Error('Standalone runtime unavailable.')
    shell = await response.text()
  }
  return embedGuide(shell, design)
}
