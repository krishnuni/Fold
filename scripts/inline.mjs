import { marker } from '../src/io/guideFile.ts'
import { readFileSync, writeFileSync } from 'node:fs'
const read = (p) => readFileSync('dist/' + p, 'utf8')
const html = read('index.html')
  .replace(
    /<link rel="icon"[^>]+href="([^"]+)"[^>]*>/,
    (_, path) =>
      '<link rel="icon" href="data:image/svg+xml;base64,' +
      Buffer.from(read(path)).toString('base64') +
      '">',
  )
  .replace(/<link rel="canonical"[^>]*>|<meta\s+(?:property="og:[^"]+"|name="twitter:card")[^>]*>/g, '')
  .replace(
    /<script [^>]*src="([^"]+)"><\/script>/,
    (_, path) =>
      '<script type="module" id="fold-runtime">' +
      read(path).replaceAll('</script', '<\\/script') +
      '</script>',
  )
  .replace(
    /<link rel="stylesheet" [^>]*href="([^"]+)">/,
    (_, path) => '<style id="fold-css">' + read(path) + '</style>',
  )
if (html.includes('src="./assets') || html.includes('href="./assets'))
  throw Error('External assets remain')
const notices = ['react.LICENSE', 'three.LICENSE', 'OFL-Figtree.txt']
  .map((file) => file + '\n' + readFileSync('src/vendor/' + file, 'utf8'))
  .join('\n')
writeFileSync('dist/NOTICES.txt', notices)
const data = marker + '</script><script type="text/plain" id="fold-notices">' + notices + '</script>'
writeFileSync(
  'dist/Fold.html',
  html.replace(/<\/body>\s*<\/html>\s*$/, () => data + '</body></html>'),
)
