import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

const api = 'http://127.0.0.1:' + (process.env.PORT || 4100)
export default defineConfig({
  root: 'client',
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: [
      'monaco-editor/esm/vs/editor/editor.api.js',
      'monaco-editor/esm/vs/editor/contrib/find/browser/findController.js',
      'monaco-editor/esm/vs/basic-languages/html/html.contribution.js',
      'monaco-editor/esm/vs/basic-languages/xml/xml.contribution.js',
      'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js',
    ],
  },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    fs: { allow: [resolve('client'), resolve('shared'), resolve('node_modules')] },
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
  },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 3200 },
})
