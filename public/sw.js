/*
 * SnapFlowH2O — service worker propio v3 (sin librerías externas, P4/ADR-011 D1).
 *  - install: precachea shell + fuentes + `sw-assets.json` (assets hasheados
 *    emitidos por el plugin de Vite). Si falta el manifiesto, degrada al shell.
 *  - navigate: network-first con caída a `/` cacheado (rutas SPA offline).
 *  - estáticos: stale-while-revalidate (caché inmediata + refresco en segundo plano).
 *  - /api/*: nunca se cachea (datos del BFD frescos).
 *  - skipWaiting + clients.claim para activar la versión nueva.
 */
const CACHE_NAME = 'snapflowh2o-v3'
const ENTRADA_APP = '/'
const SHELL = [
  ENTRADA_APP,
  '/manifest.webmanifest',
  '/favicon-64.png',
  '/apple-touch-icon.png',
  '/logo-snapflowh2o.png',
  '/logo-snapflowh2o-transparente.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/fonts/DejaVuSans.ttf',
  '/fonts/DejaVuSans-Bold.ttf',
]

async function assetsDelBuild() {
  try {
    const respuesta = await fetch('/sw-assets.json', { cache: 'no-store' })
    if (!respuesta.ok) return []
    const datos = await respuesta.json()
    const assets = Array.isArray(datos?.assets) ? datos.assets : []
    return assets.filter((ruta) => typeof ruta === 'string' && ruta.startsWith('/'))
  } catch {
    return []
  }
}

async function precachear() {
  const cache = await caches.open(CACHE_NAME)
  const assets = await assetsDelBuild()
  await Promise.all(
    [...new Set([...SHELL, ...assets])].map(async (ruta) => {
      try {
        const respuesta = await fetch(ruta, { cache: 'reload' })
        if (respuesta.ok) await cache.put(ruta, respuesta)
      } catch {
        /* sin red en install: el navegador mantiene su caché HTTP */
      }
    }),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(precachear().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) =>
        Promise.all(claves.filter((clave) => clave !== CACHE_NAME).map((clave) => caches.delete(clave))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((respuesta) => {
          if (respuesta.ok && respuesta.type === 'basic') {
            const copia = respuesta.clone()
            void caches.open(CACHE_NAME).then((cache) => cache.put(ENTRADA_APP, copia))
          }
          return respuesta
        })
        .catch(async () => (await caches.match(ENTRADA_APP)) || Response.error()),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cacheada) => {
      const red = fetch(request)
        .then((respuesta) => {
          if (respuesta && respuesta.status === 200 && respuesta.type === 'basic') {
            const copia = respuesta.clone()
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copia))
          }
          return respuesta
        })
        .catch(() => cacheada || Response.error())
      return cacheada || red
    }),
  )
})
