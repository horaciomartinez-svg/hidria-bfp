/**
 * SnapFlowH2O — E2E P4: PWA final instalable y offline real
 * =============================================================================
 * ADR-011 D1 / API-P4 §4. Verifica con Chromium:
 *   - manifiesto definitivo (nombre, display standalone, ámbito, tema, iconos
 *     192/512 any+maskable con archivos reales),
 *   - service worker v3 registrado y controlando la página (scope `/`),
 *   - offline real tras la primera carga: recarga de `/` y navegación directa a
 *     una ruta SPA profunda (`/nuevo`) sin red,
 *   - `/api/*` no se sirve desde caché (las lecturas fallan offline, no hay
 *     datos obsoletos).
 *
 * La instalación del navegador (prompt) no es automatizable en headless; se
 * comprueban sus criterios (manifest + SW + iconos) y se documenta en ADR-005.
 */

import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

const MANIFIESTO = '/manifest.webmanifest';
const ICONOS = [192, 512];

async function manifiesto(request: APIRequestContext): Promise<any> {
  const respuesta = await request.get(MANIFIESTO);
  expect(respuesta.ok(), 'GET /manifest.webmanifest').toBe(true);
  return respuesta.json();
}

async function dimensionesPng(request: APIRequestContext, ruta: string) {
  const respuesta = await request.get(ruta);
  expect(respuesta.ok(), `GET ${ruta}`).toBe(true);
  const buffer = await respuesta.body();
  expect(buffer.toString('ascii', 1, 4)).toBe('PNG');
  return { ancho: buffer.readUInt32BE(16), alto: buffer.readUInt32BE(20) };
}

async function esperarServiceWorker(pagina: Page): Promise<{ scope: string; controlada: boolean }> {
  return pagina.evaluate(async () => {
    const registro = await navigator.serviceWorker.ready;
    // `clients.claim()` del SW activa el control sin esperar a otra navegación.
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        });
        setTimeout(resolve, 5_000);
      });
    }
    return { scope: registro.scope, controlada: Boolean(navigator.serviceWorker.controller) };
  });
}

test.describe('P4 · PWA instalable', () => {
  test('el manifiesto cumple los criterios de instalación y los iconos existen', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    const datos = await manifiesto(request);
    expect(datos.name).toContain('SnapFlowH2O');
    expect(datos.short_name).toBe('SnapFlowH2O');
    expect(datos.display).toBe('standalone');
    expect(datos.id).toBe('/');
    expect(datos.scope).toBe('/');
    expect(datos.start_url).toBe('/');
    expect(datos.lang).toBe('es');
    expect(datos.theme_color).toBe('#611232');
    expect(datos.background_color).toBe('#F7F4F5');

    for (const tamano of ICONOS) {
      for (const proposito of ['any', 'maskable']) {
        const icono = (datos.icons ?? []).find(
          (candidato: any) => candidato.sizes === `${tamano}x${tamano}` && candidato.purpose === proposito,
        );
        expect(icono, `manifiesto sin icono ${tamano} ${proposito}`).toBeTruthy();
        expect(icono.type).toBe('image/png');
        expect(await dimensionesPng(request, icono.src)).toEqual({ ancho: tamano, alto: tamano });
      }
    }

    // El documento enlaza el manifiesto y declara el tema institucional.
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest/);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#611232');
  });

  test('el SW v3 se registra, controla la página y precachea el shell', async ({ page }) => {
    await page.goto('/');
    const estado = await esperarServiceWorker(page);
    expect(estado.scope.replace(/\/$/, '')).toBe(new URL(page.url()).origin.replace(/\/$/, ''));
    expect(estado.controlada, 'el SW debe controlar la página (clients.claim)').toBe(true);

    const cache = await page.evaluate(async () => {
      const claves = await caches.keys();
      const detalle: Record<string, string[]> = {};
      for (const clave of claves) {
        const entradas = await (await caches.open(clave)).keys();
        detalle[clave] = entradas.map((entrada) => new URL(entrada.url).pathname);
      }
      return detalle;
    });
    const claves = Object.keys(cache);
    expect(claves.some((clave) => clave.includes('snapflowh2o-v3')), `cachés: ${claves.join(', ')}`).toBe(true);
    const rutas = Object.values(cache).flat();
    expect(rutas).toContain('/');
    expect(
      rutas.some((ruta) => /^\/assets\/.+\.(js|css)$/.test(ruta)) ||
        rutas.some((ruta) => ruta.startsWith('/fonts/')),
      'el precache debe incluir assets hasheados o fuentes',
    ).toBe(true);
  });
});

test.describe('P4 · offline real', () => {
  test('tras la primera carga, / y una ruta SPA profunda cargan sin red y /api no se cachea', async ({
    context,
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('SnapFlowH2O').first()).toBeVisible();
    const estado = await esperarServiceWorker(page);
    expect(estado.controlada).toBe(true);
    // Segunda navegación: ya con el SW controlando, se cachea el shell.
    await page.reload();
    await expect(page.getByText('SnapFlowH2O').first()).toBeVisible();

    await context.setOffline(true);
    try {
      // 1) Recarga de la raíz servida por el SW desde caché.
      await page.reload();
      await expect(page.getByText('SnapFlowH2O').first()).toBeVisible({ timeout: 20_000 });

      // 2) Ruta SPA profunda sin red (fallback a `/` cacheado).
      await page.goto('/nuevo');
      await expect(page.getByText('SnapFlowH2O').first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('#empresa')).toBeVisible({ timeout: 20_000 });

      // 3) /api/* nunca se cachea: la lectura falla offline (no datos obsoletos).
      const apiOffline = await page.evaluate(async () => {
        try {
          const respuesta = await fetch('/api/health', { cache: 'no-store' });
          return { ok: respuesta.ok, status: respuesta.status };
        } catch {
          return { ok: false, status: 0 };
        }
      });
      expect(apiOffline.ok, '/api/health no debe servirse desde caché offline').toBe(false);
    } finally {
      await context.setOffline(false);
    }

    // Al volver la red, la app sigue operativa.
    await page.reload();
    await expect(page.getByText('SnapFlowH2O').first()).toBeVisible();
  });
});
