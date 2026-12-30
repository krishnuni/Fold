import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'classic' } },
  build: { assetsInlineLimit: 100000, modulePreload: false, chunkSizeWarningLimit: 900 },
})
