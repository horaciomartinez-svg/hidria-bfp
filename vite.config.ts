import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo (`npm run dev`) el frontend se sirve en :5173 y las peticiones
// /api se proxean a `wrangler pages dev` (:8788, script `npm run dev:cf`).
// En producción (Pages) frontend y Functions comparten origen: no hay proxy.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8788',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
  },
})
