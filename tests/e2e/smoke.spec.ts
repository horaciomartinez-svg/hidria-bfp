import { test, expect } from '@playwright/test';

/**
 * SnapFlowH2O — Smoke E2E de la fase P0
 * =============================================================================
 * Mínimo exigido por API-P0 §4 y el plan de pruebas (Arquitectura §12):
 *  - la app carga en / con la marca SnapFlowH2O (título, heading, logo),
 *  - el manifiesto PWA se sirve con name "SnapFlowH2O" y los iconos 192/512
 *    responden 200,
 *  - /api/health responde ok.
 *
 * El servidor (D1 local migrada) lo levanta `playwright.config.ts` vía
 * `scripts/serve-local.mjs`. La suite se ampliará en P1 (flujo tablas → BFD).
 */

const CANDIDATOS_LOGO = 'img[alt*="SnapFlow" i], img[src*="logo" i], img[src*="snapflow" i]';

test.describe('P0 · smoke SnapFlowH2O', () => {
  test('la página principal carga con título, heading y logo de la marca', async ({ page }) => {
    const respuesta = await page.goto('/');
    expect(respuesta?.status(), 'GET / debe responder 200').toBe(200);

    await expect(page).toHaveTitle(/SnapFlowH2O/i);

    await expect(page.getByRole('heading', { name: /SnapFlowH2O/i }).first()).toBeVisible();

    const logo = page.locator(CANDIDATOS_LOGO).first();
    await expect(logo).toBeVisible();
    // El logo debe ser una imagen real (no un placeholder roto).
    await expect
      .poll(async () => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);

    await expect(page.locator('body')).toContainText('SnapFlowH2O');
  });

  test('el manifiesto PWA declara "SnapFlowH2O" y sus iconos 192/512 responden 200', async ({
    request,
    baseURL,
  }) => {
    const origen = baseURL ?? 'http://127.0.0.1:8788';
    const respuesta = await request.get('/manifest.webmanifest');
    expect(respuesta.status(), 'GET /manifest.webmanifest').toBe(200);

    const manifiesto = await respuesta.json();
    // P4 (ADR-011 D1): el name definitivo añade el descriptor del producto.
    expect(manifiesto.name).toContain('SnapFlowH2O');
    expect(manifiesto.short_name).toBe('SnapFlowH2O');
    expect(Array.isArray(manifiesto.icons)).toBe(true);
    expect(manifiesto.icons.length).toBeGreaterThan(0);

    for (const tamano of ['192x192', '512x512']) {
      const icono = (manifiesto.icons as Array<{ src: string; sizes?: string }>).find((candidato) =>
        String(candidato.sizes ?? '').includes(tamano),
      );
      expect(icono, `el manifiesto debe declarar un icono ${tamano}`).toBeTruthy();

      const urlIcono = new URL(icono!.src, origen).toString();
      const respuestaIcono = await request.get(urlIcono);
      expect(respuestaIcono.status(), `GET ${icono!.src}`).toBe(200);
      expect((await respuestaIcono.body()).length, `el icono ${tamano} no debe estar vacío`).toBeGreaterThan(0);
    }
  });

  test('GET /api/health responde ok con app y base bfp-db', async ({ request }) => {
    const respuesta = await request.get('/api/health');
    expect(respuesta.status()).toBe(200);

    const health = await respuesta.json();
    expect(health.ok).toBe(true);
    expect(health.app).toBe('SnapFlowH2O');
    expect(health.db).toBe('bfp-db');
    expect(['abierto', 'bearer']).toContain(health.auth);
  });
});
