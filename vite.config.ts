import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'

/** Leaves the full-detail models and pictures out of the phone version. */
const lighter = { name: 'lighter', enforce: 'pre' as const, load: (id: string) => (/plan\/models\/detailed\.ts$/.test(id) ? 'export const large = {}, full = {}' : null) }

/** Saving online while developing, through `wrangler dev`. See docs/bases.md. Without it the app hears that saving online is off. */
const API: ProxyOptions = {
  target: 'http://127.0.0.1:8787',
  // The live rooms of the game use WebSockets.
  ws: true,
  configure(proxy) {
    // The Worker only accepts changes from its own address, so requests from this page get that address.
    proxy.on('proxyReq', (out, req) => { if (req.headers.origin === `http://${req.headers.host}`) out.setHeader('origin', 'http://127.0.0.1:8787') })
    proxy.on('proxyReqWs', (out, req) => { if (req.headers.origin === `http://${req.headers.host}`) out.setHeader('origin', 'http://127.0.0.1:8787') })
    proxy.on('error', (_e, _req, res) => { if ('writeHead' in res && !res.headersSent) res.writeHead(503, { 'Content-Type': 'application/json' }).end('{"error":"off"}') })
  },
  changeOrigin: true,
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), mode === 'phone' && lighter],
  build: { chunkSizeWarningLimit: 1500, copyPublicDir: false, outDir: mode === 'phone' ? 'dist-phone' : 'dist', emptyOutDir: mode !== 'phone' },
  // The pipeline writes thousands of files there, which would keep the server busy.
  server: { port: 5173, strictPort: true, proxy: { '/api': API }, watch: { ignored: ['**/data/**/*.png', '**/data/{sites,trek,shots,raw,venv,log}/**', '**/dist-phone/**'] } },
}))
