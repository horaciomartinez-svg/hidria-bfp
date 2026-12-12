/**
 * Utilidades compartidas por `scripts/test-d1.mjs` y `scripts/serve-local.mjs`
 * =============================================================================
 * Arranque reproducible de la app con D1 emulada por wrangler (Windows/macOS/
 * Linux, local y CI). Sin dependencias fuera de Node y wrangler.
 *
 * Decisiones (ver docs/00/ADR/ADR-005-estrategia-pruebas-p0.md):
 *  - Nunca se usan credenciales de Cloudflare: `d1 migrations apply --local` y
 *    `pages dev` trabajan contra una base SQLite local.
 *  - El estado D1 se aísla por suite con `--persist-to`:
 *      .wrangler/test-state  (d1-tests)
 *      .wrangler/e2e-state   (Playwright)
 *    La MISMA ruta se pasa a `migrations apply` y a `pages dev`; de lo
 *    contrario el servidor no vería las tablas migradas (verificado con
 *    wrangler 4.162.0).
 *  - CI=1 evita la confirmación interactiva de `migrations apply`; el proceso
 *    nunca depende de un TTY.
 *  - BFP_API_TOKEN se inyecta SIEMPRE por `--binding` explícito: el servidor
 *    "abierto" recibe la cadena vacía y el de autenticación el token de prueba.
 *    Así el resultado no depende del entorno del desarrollador (.env/.dev.vars).
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Raíz del repositorio (este archivo vive en scripts/lib/). */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const PREFIJO_LOG = '[bfp-local]';
const MAX_LINEAS_LOG = 400;

export function log(mensaje) {
  process.stdout.write(`${PREFIJO_LOG} ${mensaje}\n`);
}

export function logError(mensaje) {
  process.stderr.write(`${PREFIJO_LOG} ${mensaje}\n`);
}

/** Entorno determinista para los procesos de wrangler. */
export function wranglerEnv(extra = {}) {
  const env = { ...process.env };
  // El token de autenticación de la app se decide por --binding, no por el
  // entorno heredado. Esto hace deterministas los tests 401/200.
  delete env.BFP_API_TOKEN;
  return {
    ...env,
    CI: '1', // sin prompts interactivos (migrations apply "continue?")
    WRANGLER_SEND_METRICS: 'false',
    ...extra,
  };
}

/**
 * Invocación de wrangler: usa el binario instalado en node_modules (lo que
 * hace `npm ci`/`npm install`), que es lo más robusto y no depende de npx en
 * Windows. Como último recurso cae a `npx wrangler`.
 */
function invocacionWrangler() {
  const cli = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (existsSync(cli)) {
    return { command: process.execPath, prefijo: [cli], shell: false };
  }
  return {
    command: 'npx',
    prefijo: ['--yes', 'wrangler'],
    // En Windows npx es npx.cmd y necesita shell para ejecutarse.
    shell: process.platform === 'win32',
  };
}

/** Lanza wrangler como proceso hijo (ver `invocacionWrangler`). */
export function spawnWrangler(args, options = {}) {
  const { env, ...resto } = options;
  const inv = invocacionWrangler();
  return spawn(inv.command, [...inv.prefijo, ...args], {
    cwd: REPO_ROOT,
    shell: inv.shell,
    windowsHide: true,
    ...resto,
    env: { ...wranglerEnv(), ...(env ?? {}) },
  });
}

/** Ejecuta wrangler y resuelve con el exit code (salida visible por defecto). */
export function runWrangler(args, options = {}) {
  const { stdio = 'inherit', ...resto } = options;
  return new Promise((resolve, reject) => {
    const hijo = spawnWrangler(args, { stdio, ...resto });
    hijo.on('error', reject);
    hijo.on('close', (codigo) => resolve(codigo ?? 1));
  });
}

/** Ejecuta wrangler capturando stdout/stderr (para consultas JSON). */
export function capturarWrangler(args, options = {}) {
  return new Promise((resolve, reject) => {
    const hijo = spawnWrangler(args, { stdio: ['ignore', 'pipe', 'pipe'], ...options });
    let stdout = '';
    let stderr = '';
    hijo.stdout?.setEncoding('utf8');
    hijo.stderr?.setEncoding('utf8');
    hijo.stdout?.on('data', (trozo) => {
      stdout += trozo;
    });
    hijo.stderr?.on('data', (trozo) => {
      stderr += trozo;
    });
    hijo.on('error', reject);
    hijo.on('close', (codigo) => resolve({ codigo: codigo ?? 1, stdout, stderr }));
  });
}

/**
 * Vuelca el esquema real de la D1 local (migraciones aplicadas, tablas y
 * columnas) a un archivo JSON que consumen las suites `tests/d1/api-p1` y
 * `tests/d1/api-p2`. Es la evidencia verificable de las migraciones 0002 y
 * 0003 dentro del job `d1-tests`: el runner de tests habla solo HTTP, así que
 * la estructura se consulta aquí.
 */
export async function volcarEsquema(persistDir, archivoSalida) {
  const consulta = [
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    "SELECT name, type, [notnull] FROM pragma_table_info('bfp_corrientes')",
    "SELECT name, type, [notnull] FROM pragma_table_info('bfp_contadores_codigo')",
    "SELECT name, type, [notnull] FROM pragma_table_info('bfp_codigos_historicos')",
    'SELECT name FROM d1_migrations ORDER BY id',
    "SELECT name, type, [notnull] FROM pragma_table_info('bfp_disenos')",
  ].join('; ');

  const { codigo, stdout, stderr } = await capturarWrangler([
    'd1',
    'execute',
    'bfp-db',
    '--local',
    '--persist-to',
    persistDir,
    '--json',
    '--command',
    consulta,
  ]);
  if (codigo !== 0) {
    throw new Error(`"wrangler d1 execute" falló (código ${codigo}):\n${stderr.slice(-3000)}`);
  }

  let resultados;
  try {
    resultados = JSON.parse(stdout);
  } catch {
    throw new Error(`No se pudo parsear el JSON del volcado de esquema D1:\n${stdout.slice(0, 1000)}`);
  }
  if (!Array.isArray(resultados) || resultados.length < 6) {
    throw new Error(
      `Volcado de esquema D1 incompleto (${Array.isArray(resultados) ? resultados.length : 'no-array'} resultados).`,
    );
  }

  const [
    tablas,
    columnasCorrientes,
    columnasContadores,
    columnasHistoricos,
    migraciones,
    columnasDisenos,
  ] = resultados.map((resultado) => resultado?.results ?? []);

  const esquema = {
    generado_en: new Date().toISOString(),
    migraciones: (migraciones ?? []).map((fila) => fila.name),
    tablas: (tablas ?? []).map((fila) => fila.name),
    columnas_corrientes: columnasCorrientes ?? [],
    columnas_contadores: columnasContadores ?? [],
    columnas_historicos: columnasHistoricos ?? [],
    columnas_disenos: columnasDisenos ?? [],
  };
  writeFileSync(archivoSalida, JSON.stringify(esquema, null, 2));
  return esquema;
}

/** Ruta absoluta de una ruta relativa a la raíz del repo. */
export function rutaRepo(ruta) {
  return path.isAbsolute(ruta) ? ruta : path.join(REPO_ROOT, ruta);
}

/** Borra y recrea el directorio de persistencia D1 local. */
export function resetPersistDir(persistDir) {
  const absoluta = rutaRepo(persistDir);
  rmSync(absoluta, { recursive: true, force: true });
  mkdirSync(absoluta, { recursive: true });
  return absoluta;
}

/**
 * Aplica las migraciones D1 locales sobre `persistDir`.
 * Requiere migrations/ y wrangler.toml (los provee arquitecto-d1).
 */
export async function applyLocalMigrations(persistDir) {
  log(`aplicando migraciones D1 locales (--persist-to ${persistDir})...`);
  const codigo = await runWrangler([
    'd1',
    'migrations',
    'apply',
    'bfp-db',
    '--local',
    '--persist-to',
    persistDir,
  ]);
  if (codigo !== 0) {
    throw new Error(`"wrangler d1 migrations apply" terminó con código ${codigo}`);
  }
}

/** Falla con un mensaje accionable si dist/ no está construido. */
export function assertDistConstruido() {
  const index = path.join(REPO_ROOT, 'dist', 'index.html');
  if (!existsSync(index)) {
    throw new Error(
      'No existe dist/index.html: construye la app antes de correr las pruebas.\n' +
        '  npm run build\n' +
        '(En CI el job hace "npm run build" antes de test:d1/test:e2e.)',
    );
  }
}

/** true si el puerto está libre (nada responde en /api/health). */
export async function puertoLibre(puerto) {
  try {
    await fetch(`http://127.0.0.1:${puerto}/api/health`, { signal: AbortSignal.timeout(1500) });
    return false; // algo escuchó y respondió: puerto ocupado
  } catch {
    return true;
  }
}

/**
 * Levanta `wrangler pages dev dist --port <puerto> --persist-to <estado>`
 * con los bindings indicados, reenviando su log con prefijo.
 *
 * @returns {{child: import('node:child_process').ChildProcess, port: number,
 *            logs: () => string, detener: () => Promise<void>}}
 */
export function startPagesDev({ port, persistDir, bindings = [], label = `[${port}]` }) {
  const args = [
    'pages',
    'dev',
    'dist',
    '--port',
    String(port),
    '--persist-to',
    persistDir,
    ...bindings.flatMap(([nombre, valor]) => ['--binding', `${nombre}=${valor}`]),
  ];

  const hijo = spawnWrangler(args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const lineas = [];

  const enganchar = (stream, salida) => {
    stream?.setEncoding('utf8');
    let pendiente = '';
    stream?.on('data', (trozo) => {
      lineas.push(trozo);
      if (lineas.length > MAX_LINEAS_LOG) lineas.shift();
      pendiente += trozo;
      const partes = pendiente.split(/\r?\n/);
      pendiente = partes.pop() ?? '';
      for (const linea of partes) salida.write(`${label} ${linea}\n`);
    });
  };
  enganchar(hijo.stdout, process.stdout);
  enganchar(hijo.stderr, process.stderr);
  hijo.on('error', (error) => lineas.push(`[error de spawn] ${error?.message ?? error}\n`));

  return {
    child: hijo,
    port,
    logs: () => lineas.join(''),
    detener: () => killProcessTree(hijo),
  };
}

const recortar = (texto, maximo = 8000) =>
  texto.length > maximo ? `…(recortado)…\n${texto.slice(-maximo)}` : texto;

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Espera a que /api/health responda 200 con `ok:true`.
 * @param {number} port
 * @param {{timeoutMs?: number, child?: import('node:child_process').ChildProcess,
 *          logs?: () => string, token?: string}} opciones
 */
export async function waitForHealth(port, opciones = {}) {
  const { timeoutMs = 120_000, child = null, logs = () => '', token = null } = opciones;
  const url = `http://127.0.0.1:${port}/api/health`;
  const limite = Date.now() + timeoutMs;
  let ultimo = 'sin intentos';

  while (Date.now() < limite) {
    if (child && (child.exitCode !== null || child.signalCode !== null)) {
      throw new Error(
        `wrangler pages dev (puerto ${port}) terminó antes de estar listo ` +
          `(exitCode=${child.exitCode}, signal=${child.signalCode}).\n--- salida del proceso ---\n${recortar(logs())}`,
      );
    }
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const respuesta = await fetch(url, { headers, signal: AbortSignal.timeout(2500) });
      if (respuesta.status === 200) {
        const cuerpo = await respuesta.json().catch(() => null);
        if (cuerpo?.ok === true) return cuerpo;
        ultimo = `HTTP 200 con cuerpo inesperado: ${JSON.stringify(cuerpo)}`;
      } else {
        ultimo = `HTTP ${respuesta.status}`;
      }
    } catch (error) {
      ultimo = error?.message ?? String(error);
    }
    await esperar(400);
  }

  throw new Error(
    `Ningún /api/health válido en ${url} tras ${timeoutMs} ms (último estado: ${ultimo}).\n` +
      `--- salida de wrangler (puerto ${port}) ---\n${recortar(logs())}`,
  );
}

/** Espera a que un hijo termine; devuelve false si vence el timeout. */
export function waitForExit(child, timeoutMs) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const temporizador = setTimeout(() => {
      child.removeListener('exit', alSalir);
      resolve(false);
    }, timeoutMs);
    function alSalir() {
      clearTimeout(temporizador);
      resolve(true);
    }
    child.once('exit', alSalir);
  });
}

/**
 * Termina un proceso y su árbol. En Windows `child.kill` no alcanza al
 * workerd que wrangler lanza como hijo, y matar primero al proceso raíz deja
 * huérfanos a npx/wrangler/workerd (que además retienen la base SQLite): por
 * eso en Windows se usa `taskkill /T /F` sobre la raíz ANTES de cualquier
 * kill individual. En POSIX se intenta SIGTERM y, si no cede, SIGKILL.
 */
export async function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;

  if (process.platform === 'win32' && child.pid) {
    // Un solo taskkill /T /F resuelve toda la cadena cmd → npx → wrangler →
    // workerd mientras la raíz sigue viva (si se mata antes, ya no se puede
    // enumerar el árbol y los nietos quedan huérfanos).
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch {
      // Sin taskkill disponible: se intenta el kill individual de abajo.
    }
    if (await waitForExit(child, 10_000)) return;
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // Puede haber terminado entre la comprobación y el kill.
    }
    if (await waitForExit(child, 10_000)) return;
  }

  try {
    child.kill('SIGKILL');
  } catch {
    // Ya terminó.
  }
  if (process.platform === 'win32' && child.pid) {
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch {
      // Ya terminó.
    }
  }
  await waitForExit(child, 5_000);
}

/** Mide milisegundos (utilidad para los mensajes del orquestador). */
export function ahoraMs() {
  return Number(process.hrtime.bigint() / 1_000_000n);
}
