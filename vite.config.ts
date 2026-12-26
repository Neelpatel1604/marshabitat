import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500, copyPublicDir: false, outDir: mode === 'phone' ? 'dist-phone' : 'dist', emptyOutDir: mode !== 'phone' },
  // The pipeline writes thousands of files there, which would keep the server busy.
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/data/**/*.png', '**/data/{sites,trek,shots,raw,venv,log}/**', '**/dist-phone/**'] } },
}))
