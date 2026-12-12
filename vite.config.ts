import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * P4: emite `dist/sw-assets.json` con los assets hasheados del build para que
 * el service worker los precachee. Sin dependencias PWA externas (ADR-011 D1).
 * Se excluyen los chunks de exportación bajo demanda (jsPDF/html2canvas/purify)
 * para no penalizar la primera instalación.
 */
function pluginSwAssets(): Plugin {
  return {
    name: 'snapflowh2o-sw-assets',
    apply: 'build',
    generateBundle(_opciones, bundle) {
      const diferidos = /(jspdf|html2canvas|purify|index\.es)/i
      const assets = Object.keys(bundle)
        .filter((archivo) => /\.(js|css|woff2?|ttf|png|svg|webmanifest)$/i.test(archivo))
        .filter((archivo) => !diferidos.test(archivo))
        .map((archivo) => `/${archivo}`)
        .sort()
      this.emitFile({
        type: 'asset',
        fileName: 'sw-assets.json',
        source: JSON.stringify(
          { version: 3, generado_en: new Date().toISOString(), assets },
          null,
          2,
        ),
      })
    },
  }
}

// En desarrollo (`npm run dev`) el frontend se sirve en :5173 y las peticiones
// /api se proxean a `wrangler pages dev` (:8788, script `npm run dev:cf`).
// En producción (Pages) frontend y Functions comparten origen: no hay proxy.
export default defineConfig({
  plugins: [react(), pluginSwAssets()],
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
