#!/usr/bin/env node
/**
 * SnapFlowH2O — Orquestador de las pruebas D1/API de la fase P0
 * =============================================================================
 * `npm run test:d1`  (Windows, macOS, Linux y CI; no requiere secretos)
 *
 * Pasos:
 *   1. Verifica que dist/ esté construido (el CI hace `npm run build` antes).
 *   2. Limpia `.wrangler/test-state` (base D1 local aislada y reproducible).
 *   3. Aplica las migraciones:  npx wrangler d1 migrations apply bfp-db
 *                                 --local --persist-to .wrangler/test-state
 *   4. Levanta DOS instancias de `wrangler pages dev dist` con la MISMA base:
 *        - puerto 8789 sin BFP_API_TOKEN  → rutas abiertas
 *        - puerto 8790 con BFP_API_TOKEN  → rutas con Bearer (401/200)
 *      (los bindings se pasan con --binding; el entorno heredado no decide)
 *   5. Espera /api/health en ambos puertos (con Bearer en el segundo).
 *   6. Ejecuta `node --test tests/d1/api-p0.test.mjs` con BFP_TEST_*_URL.
 *   7. SIEMPRE termina los servidores (éxito, fallo, timeout o Ctrl+C) y
 *      devuelve el exit code correcto.
 *
 * Variables de entorno opcionales:
 *   BFP_TEST_PORT=8789            puerto del servidor abierto
 *   BFP_TEST_AUTH_PORT=8790       puerto del servidor con Bearer
 *   BFP_TEST_STARTUP_TIMEOUT_MS=120000
 *   BFP_TEST_TIMEOUT_MS=180000    límite de la corrida de node:test
 *   BFP_TEST_TOKEN=...            token de prueba (por defecto aleatorio)
 */

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  REPO_ROOT,
  log,
  logError,
  assertDistConstruido,
  applyLocalMigrations,
  resetPersistDir,
  puertoLibre,
  startPagesDev,
  waitForHealth,
  rutaRepo,
  volcarEsquema,
} from './lib/local-server.mjs';

const PERSIST_DIR = '.wrangler/test-state';
const PUERTO = Number(process.env.BFP_TEST_PORT ?? 8789);
const PUERTO_AUTH = Number(process.env.BFP_TEST_AUTH_PORT ?? 8790);
const STARTUP_TIMEOUT_MS = Number(process.env.BFP_TEST_STARTUP_TIMEOUT_MS ?? 120_000);
const TEST_TIMEOUT_MS = Number(process.env.BFP_TEST_TIMEOUT_MS ?? 180_000);
const TOKEN = process.env.BFP_TEST_TOKEN || `bfp-test-${randomUUID()}`;
const DIR_TESTS = path.join('tests', 'd1');
/** Volcado del esquema D1 (evidencia de la migración 0002) para los tests. */
const ARCHIVO_ESQUEMA = path.join(rutaRepo('.wrangler'), 'test-state-schema.json');
const ARCHIVO_CERRADURA = path.join(REPO_ROOT, '.wrangler', 'test-d1.lock');

/** Archivos `*.test.mjs` de tests/d1, ordenados para una ejecución determinista. */
function archivosDeTests() {
  const absoluto = path.join(REPO_ROOT, DIR_TESTS);
  return readdirSync(absoluto)
    .filter((archivo) => archivo.endsWith('.test.mjs'))
    .sort()
    .map((archivo) => path.join(DIR_TESTS, archivo));
}

/** true si el PID existe (o existe pero no tenemos permiso para señalizarlo). */
function pidVivo(pid) {
  if (!Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

/**
 * Cerradura de instancia única: las corridas comparten `.wrangler/test-state`
 * y dos procesos a la vez (p. ej. dos agentes en el mismo workspace) borrarían
 * la base mientras el otro migra. Si el dueño anterior ya no vive, se
 * considera obsoleta y se reemplaza.
 */
let cerraduraPropia = false;

function adquirirCerradura() {
  mkdirSync(path.dirname(ARCHIVO_CERRADURA), { recursive: true });
  if (existsSync(ARCHIVO_CERRADURA)) {
    let pid = null;
    try {
      pid = JSON.parse(readFileSync(ARCHIVO_CERRADURA, 'utf8'))?.pid ?? null;
    } catch {
      pid = null;
    }
    if (pid !== null && pid !== process.pid && pidVivo(pid)) {
      throw new Error(
        `ya hay otra corrida de test:d1 en curso (PID ${pid}). ` +
          'Espera a que termine; si quedó bloqueada, cierra ese proceso o borra ' +
          `.wrangler/test-d1.lock.`,
      );
    }
    rmSync(ARCHIVO_CERRADURA, { force: true });
  }
  writeFileSync(
    ARCHIVO_CERRADURA,
    JSON.stringify({ pid: process.pid, iniciada: new Date().toISOString() }),
  );
  cerraduraPropia = true;
}

function liberarCerradura() {
  // Solo se borra la cerradura si esta corrida la creó (si otra corrida está
  // activa no se debe tocar la suya).
  if (!cerraduraPropia) return;
  cerraduraPropia = false;
  try {
    rmSync(ARCHIVO_CERRADURA, { force: true });
  } catch {
    // Sin efecto: la cerradura se vuelve obsoleta por PID.
  }
}

/** Servidores levantados; se apagan siempre en el `finally`. */
const servidores = [];
let cerrando = false;

async function apagarServidores() {
  if (cerrando) return;
  cerrando = true;
  while (servidores.length > 0) {
    const servidor = servidores.pop();
    log(`apagando wrangler pages dev del puerto ${servidor.port}...`);
    try {
      await servidor.detener();
    } catch (error) {
      logError(`no se pudo terminar el servidor del puerto ${servidor.port}: ${error?.message ?? error}`);
    }
  }
}

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => {
    log(`señal ${senal} recibida; cerrando servidores...`);
    void apagarServidores().finally(() => {
      liberarCerradura();
      process.exit(130);
    });
  });
}

/** Ejecuta `node --test` y resuelve con su exit code (124 si excede el límite). */
function ejecutarNodeTest() {
  return new Promise((resolve) => {
    // --test-concurrency=1: los archivos comparten la misma API/D1 y las
    // fixtures del Instructivo; correrlos en serie evita interferencias.
    const hijo = spawn(
      process.execPath,
      ['--test', '--test-reporter=spec', '--test-concurrency=1', ...archivosDeTests()],
      {
        cwd: REPO_ROOT,
        stdio: 'inherit',
        env: {
          ...process.env,
          BFP_TEST_BASE_URL: `http://127.0.0.1:${PUERTO}`,
          BFP_TEST_TOKEN_BASE_URL: `http://127.0.0.1:${PUERTO_AUTH}`,
          BFP_TEST_TOKEN: TOKEN,
          BFP_TEST_SCHEMA_FILE: ARCHIVO_ESQUEMA,
        },
      },
    );

    let temporizador = null;
    const limpiar = () => {
      if (temporizador) clearTimeout(temporizador);
      temporizador = null;
    };

    hijo.on('error', (error) => {
      limpiar();
      logError(`no se pudo ejecutar node --test: ${error?.message ?? error}`);
      resolve(1);
    });
    hijo.on('exit', (codigo) => {
      limpiar();
      resolve(codigo ?? 1);
    });

    temporizador = setTimeout(() => {
      logError(`node:test excedió ${TEST_TIMEOUT_MS} ms; terminando el runner...`);
      try {
        hijo.kill('SIGKILL');
      } catch {
        // Ya terminó.
      }
      resolve(124);
    }, TEST_TIMEOUT_MS);
  });
}

/**
 * Levanta un servidor y espera a que /api/health esté listo.
 * Reintenta UNA vez: los dos workerd de la suite comparten el mismo estado
 * SQLite local y abrir dos bases recién migradas a la vez puede dar
 * SQLITE_BUSY transitorio (ver ADR-005 §5). Los servidores se levantan en
 * serie (no en paralelo) por el mismo motivo.
 */
async function levantarServidor({ puerto, bindings, token = null }) {
  let ultimoError = null;
  for (let intento = 1; intento <= 2; intento += 1) {
    const servidor = startPagesDev({
      port: puerto,
      persistDir: PERSIST_DIR,
      bindings,
      label: `[${puerto}]`,
    });
    servidores.push(servidor);
    try {
      await waitForHealth(puerto, {
        timeoutMs: STARTUP_TIMEOUT_MS,
        child: servidor.child,
        logs: servidor.logs,
        token,
      });
      log(`servidor listo en http://127.0.0.1:${puerto}`);
      return servidor;
    } catch (error) {
      ultimoError = error;
      await servidor.detener();
      const indice = servidores.indexOf(servidor);
      if (indice >= 0) servidores.splice(indice, 1);
      if (intento === 1) {
        logError(`el servidor del puerto ${puerto} no arrancó (intento 1/2); reintentando en 2 s...`);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }
  throw ultimoError;
}

async function principal() {
  assertDistConstruido();
  adquirirCerradura();

  for (const puerto of [PUERTO, PUERTO_AUTH]) {
    if (!(await puertoLibre(puerto))) {
      throw new Error(
        `el puerto ${puerto} ya está ocupado por otro proceso. ` +
          'Cierra el servidor previo (o define BFP_TEST_PORT/BFP_TEST_AUTH_PORT) y reintenta.',
      );
    }
  }

  log(`preparando D1 local limpio en ${PERSIST_DIR} (${rutaRepo(PERSIST_DIR)})`);
  resetPersistDir(PERSIST_DIR);

  await applyLocalMigrations(PERSIST_DIR);

  // Evidencia de la migración 0002 para los tests: el runner habla solo HTTP,
  // así que el esquema (tablas/columnas/migraciones aplicadas) se vuelca aquí.
  log('volcando esquema D1 local (migración 0002) para las pruebas...');
  await volcarEsquema(PERSIST_DIR, ARCHIVO_ESQUEMA);

  log(`levantando app sin token en http://127.0.0.1:${PUERTO} ...`);
  await levantarServidor({
    puerto: PUERTO,
    // Cadena vacía explícita: contrato API-P0 §1 (token vacío ⇒ acceso abierto).
    bindings: [['BFP_API_TOKEN', '']],
  });

  log(`levantando app con Bearer en http://127.0.0.1:${PUERTO_AUTH} ...`);
  await levantarServidor({
    puerto: PUERTO_AUTH,
    bindings: [['BFP_API_TOKEN', TOKEN]],
    token: TOKEN,
  });

  log('servidores listos; ejecutando node:test (tests/d1/*.test.mjs)...');

  return ejecutarNodeTest();
}

let codigoSalida = 1;
try {
  codigoSalida = await principal();
} catch (error) {
  logError(`error de orquestación: ${error?.stack ?? error?.message ?? error}`);
  codigoSalida = 1;
} finally {
  await apagarServidores();
  liberarCerradura();
}

if (codigoSalida === 0) {
  log('resultado: OK — contratos API-P0, API-P1, API-P2, API-P3 y API-P4 en verde.');
} else {
  logError(`resultado: FALLÓ (exit code ${codigoSalida}).`);
}
process.exitCode = codigoSalida;
