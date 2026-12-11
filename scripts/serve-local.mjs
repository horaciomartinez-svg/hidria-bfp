#!/usr/bin/env node
/**
 * SnapFlowH2O — Arranque local de app + D1 para las pruebas E2E (Playwright)
 * =============================================================================
 * Lo usa `playwright.config.ts` como `webServer`; también sirve para abrir la
 * app a mano contra una base D1 local limpia:
 *
 *   node scripts/serve-local.mjs
 *   → http://127.0.0.1:8788
 *
 * Requiere `npm run build` (dist/). El estado D1 vive en `.wrangler/e2e-state`
 * y se recrea en cada arranque; no usa credenciales de Cloudflare ni toca la
 * base remota. Al recibir SIGINT/SIGTERM (Playwright al terminar la suite)
 * detiene también el proceso de wrangler.
 *
 * Variables de entorno opcionales:
 *   BFP_E2E_PORT=8788
 *   BFP_E2E_STATE=.wrangler/e2e-state
 *   BFP_E2E_STARTUP_TIMEOUT_MS=180000
 */

import {
  log,
  logError,
  assertDistConstruido,
  applyLocalMigrations,
  resetPersistDir,
  startPagesDev,
  waitForHealth,
  killProcessTree,
} from './lib/local-server.mjs';

const PUERTO = Number(process.env.BFP_E2E_PORT ?? 8788);
const PERSIST_DIR = process.env.BFP_E2E_STATE || '.wrangler/e2e-state';
const STARTUP_TIMEOUT_MS = Number(process.env.BFP_E2E_STARTUP_TIMEOUT_MS ?? 180_000);

let servidor = null;
let cerrando = false;

async function apagar(codigo) {
  if (cerrando) return;
  cerrando = true;
  if (servidor) {
    log('deteniendo wrangler pages dev...');
    try {
      await killProcessTree(servidor.child);
    } catch (error) {
      logError(`no se pudo terminar wrangler: ${error?.message ?? error}`);
    }
    servidor = null;
  }
  process.exit(codigo);
}

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => {
    log(`señal ${senal} recibida; cerrando...`);
    void apagar(0);
  });
}

try {
  assertDistConstruido();

  log(`preparando D1 local limpio en ${PERSIST_DIR}`);
  resetPersistDir(PERSIST_DIR);
  await applyLocalMigrations(PERSIST_DIR);

  log(`levantando la app en http://127.0.0.1:${PUERTO} ...`);
  servidor = startPagesDev({
    port: PUERTO,
    persistDir: PERSIST_DIR,
    // Sin token: la app se sirve para el smoke E2E (acceso abierto, §1).
    bindings: [['BFP_API_TOKEN', '']],
    label: `[${PUERTO}]`,
  });

  servidor.child.on('exit', (codigo) => {
    if (!cerrando) {
      log(`wrangler pages dev terminó con código ${codigo ?? 1}; apagando el launcher.`);
      process.exit(codigo ?? 1);
    }
  });

  await waitForHealth(PUERTO, {
    timeoutMs: STARTUP_TIMEOUT_MS,
    child: servidor.child,
    logs: servidor.logs,
  });

  log(`app lista para Playwright en http://127.0.0.1:${PUERTO} (estado D1: ${PERSIST_DIR})`);
} catch (error) {
  logError(`no se pudo arrancar la app: ${error?.message ?? error}`);
  await apagar(1);
}
