import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500, copyPublicDir: false, outDir: mode === 'phone' ? 'dist-phone' : 'dist', emptyOutDir: mode !== 'phone' },
  server: { port: 5173, strictPort: true },
}))
