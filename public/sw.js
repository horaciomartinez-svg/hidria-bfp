/*
 * SnapFlowH2O — service worker propio (fase P0, sin librerías).
 * Estrategia:
 *  - install: precarga del shell estático (manifest, iconos, logos, index.html).
 *  - navigate: network-first con respaldo al index.html cacheado (offline).
 *  - estáticos: cache-first, actualizando la caché en segundo plano.
 *  - /api/*: nunca se cachea (los datos del BFD deben ser frescos).
 */
const CACHE_NAME = 'snapflowh2o-p0-v1'

const APP_SHELL = [
  '/',
  '/index.html',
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
        caches.match('/index.html').then((cached) => cached || Response.error()),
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
