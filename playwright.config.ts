import { defineConfig, devices } from '@playwright/test';

/**
 * SnapFlowH2O — configuración de Playwright (smoke E2E de P0)
 * =============================================================================
 * Contrato/plan: docs/00/API-P0.md §4, docs/00/Arquitectura_BFP_OHI.md §12
 * ADR: docs/00/ADR/ADR-005-estrategia-pruebas-p0.md
 *
 * El servidor lo levanta `scripts/serve-local.mjs`: D1 local migrada y limpia
 * en `.wrangler/e2e-state`, `wrangler pages dev dist` en el puerto 8788.
 * `reuseExistingServer` solo fuera de CI (desarrollo local).
 */

const PUERTO = Number(process.env.BFP_E2E_PORT ?? 8788);
const BASE_URL = `http://127.0.0.1:${PUERTO}`;
const ES_CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: ES_CI,
  retries: ES_CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: ES_CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/serve-local.mjs',
    url: `${BASE_URL}/api/health`,
    timeout: 240_000,
    reuseExistingServer: !ES_CI,
    // En POSIX Playwright envía SIGTERM al grupo y scripts/serve-local.mjs
    // detiene wrangler/workerd; en Windows Playwright ignora esto y mata el
    // árbol con taskkill (el launcher no necesita hacer nada extra).
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
