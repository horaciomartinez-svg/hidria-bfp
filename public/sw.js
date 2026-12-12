/*
 * SnapFlowH2O — service worker propio (sin librerías).
 * Estrategia:
 *  - install: precarga del shell de la SPA ('/', manifest, iconos y logos).
 *    H-06: se precachea '/' y NO '/index.html'; el fallback de navegación usa
 *    la misma entrada ('/'), que es la que sirve Cloudflare Pages para las
 *    rutas del router (p. ej. /editar/:id/bloques).
 *  - navigate: network-first con respaldo a la entrada '/' cacheada (offline).
 *  - estáticos: cache-first, actualizando la caché en segundo plano.
 *  - /api/*: nunca se cachea (los datos del BFD deben ser frescos).
 */
const CACHE_NAME = 'snapflowh2o-p1-v1'
const ENTRADA_APP = '/'

const APP_SHELL = [
  ENTRADA_APP,
  '/manifest.webmanifest',
  '/favicon-64.png',
  '/apple-touch-icon.png',
  '/logo-snapflowh2o.png',
  '/logo-snapflowh2o-transparente.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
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
      fetch(request).catch(() =>
        caches.match(ENTRADA_APP).then((cached) => cached || Response.error()),
      ),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response
        }
        const copy = response.clone()
        void caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(request, copy))
          .catch(() => undefined)
        return response
      })
    }),
  )
})
